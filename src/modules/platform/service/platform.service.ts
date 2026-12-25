import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { ApiException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  FeatureFlagEntity,
  NotificationEntity,
  ProductEventEntity,
  SystemSettingEntity,
  UserEntity,
  UserProfileEntity,
  UserSettingEntity,
} from '~/entities';
import { isLlmConfigured } from '~/common/helpers/llm.helper';
import {
  DEFAULT_SYSTEM_SETTINGS,
  DEFAULT_TIMEZONE,
  DEFAULT_USER_SETTINGS,
  localDate,
  mergeKnown,
  SystemSettings,
  UserSettings,
} from '../helpers';
import { isChannelOn } from '../../notification/helpers';
import { PushService } from './push.service';

const CACHE_MS = 15000;

/** Phần nền dùng chung cho mọi tính năng 2.0: cờ, cấu hình, cài đặt người dùng, thông báo. */
@Injectable()
export class PlatformService {
  private flagCache?: { at: number; rows: FeatureFlagEntity[] };
  private settingCache?: { at: number; value: SystemSettings };

  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly push: PushService,
  ) {}

  clearCache() {
    this.flagCache = undefined;
    this.settingCache = undefined;
  }

  private async flagRows() {
    if (!this.flagCache || Date.now() - this.flagCache.at > CACHE_MS) {
      const rows = await this.ds.getRepository(FeatureFlagEntity).find();
      this.flagCache = { at: Date.now(), rows };
    }
    return this.flagCache.rows;
  }

  private evaluate(flag: FeatureFlagEntity, user?: Partial<UserDto> | null): boolean {
    if (!flag.isEnabled || flag.audience === 'NONE') return false;
    const email = String(user?.email || '').toLowerCase();
    if (email && (flag.allowEmails || []).some(item => item.toLowerCase() === email)) return true;
    if (flag.audience === 'ALL') return true;
    if (flag.audience === 'INTERNAL') return Boolean(user?.isAdmin);
    if (flag.audience === 'PERCENT')
      return Boolean(user?.id) && bucket(`${flag.key}:${user.id}`) < flag.percent;
    return false;
  }

  async isOn(key: string, user?: Partial<UserDto> | null): Promise<boolean> {
    const flag = (await this.flagRows()).find(item => item.key === key);
    return flag ? this.evaluate(flag, user) : false;
  }

  async flags(user?: Partial<UserDto> | null): Promise<Record<string, boolean>> {
    const rows = await this.flagRows();
    return Object.fromEntries(rows.map(flag => [flag.key, this.evaluate(flag, user)]));
  }

  async requireFlag(key: string, user?: Partial<UserDto> | null) {
    if (!(await this.isOn(key, user))) {
      throw new ApiException('Tính năng này đang tạm tắt', HttpStatus.FORBIDDEN, {
        code: 'FEATURE_OFF',
        feature: key,
      });
    }
  }

  async settings(): Promise<SystemSettings> {
    if (!this.settingCache || Date.now() - this.settingCache.at > CACHE_MS) {
      const row = await this.ds.getRepository(SystemSettingEntity).findOneBy({ key: 'system' });
      this.settingCache = {
        at: Date.now(),
        value: mergeKnown(DEFAULT_SYSTEM_SETTINGS, row?.value, undefined),
      };
    }
    return this.settingCache.value;
  }

  async updateSettings(patch: Record<string, any>, actorId?: string): Promise<SystemSettings> {
    const repo = this.ds.getRepository(SystemSettingEntity);
    const row = (await repo.findOneBy({ key: 'system' })) || repo.create({ key: 'system' });
    row.value = mergeKnown(DEFAULT_SYSTEM_SETTINGS, row.value, patch);
    row.updatedBy = actorId;
    await repo.save(row);
    this.clearCache();
    return this.settings();
  }

  async userSettings(userId: string): Promise<UserSettings> {
    const row = await this.ds.getRepository(UserSettingEntity).findOneBy({ userId });
    return mergeKnown(DEFAULT_USER_SETTINGS, row?.data, undefined);
  }

  async updateUserSettings(userId: string, patch: Record<string, any>): Promise<UserSettings> {
    const current = await this.userSettings(userId);
    const next = mergeKnown(DEFAULT_USER_SETTINGS, current, patch);
    if (next.privacy.voiceConsent && !current.privacy.voiceConsent) {
      next.privacy.voiceConsentAt = new Date().toISOString();
    }
    if (!next.privacy.voiceConsent) {
      next.privacy.voiceConsentAt = null;
      next.privacy.keepRecordings = false;
      next.privacy.allowVoiceImprovement = false;
    }
    await this.ds
      .getRepository(UserSettingEntity)
      .upsert({ userId, data: next as any, createdBy: userId }, ['userId']);
    return next;
  }

  async timezone(userId: string): Promise<string> {
    const user = await this.ds
      .getRepository(UserEntity)
      .findOne({ where: { id: userId }, select: { id: true, timezone: true } });
    return user?.timezone || DEFAULT_TIMEZONE;
  }

  async today(userId: string): Promise<string> {
    return localDate(new Date(), await this.timezone(userId));
  }

  /**
   * Tạo thông báo trong app và đẩy tới các trình duyệt đã đăng ký, theo tùy chọn của người nhận.
   * Tín hiệu đẩy không kèm nội dung (trình duyệt tự đọc thông báo mới nhất), nên tắt trong app thì
   * cũng không đẩy.
   */
  async notify(userId: string, type: string, title: string, body: string, actionUrl?: string) {
    const profile = await this.ds.getRepository(UserProfileEntity).findOneBy({ userId });
    const prefs = profile?.notificationPrefsJson;
    if (!isChannelOn(prefs, 'in_app', type)) return;
    await this.ds
      .getRepository(NotificationEntity)
      .insert({ userId, type, title, body, actionUrl, createdBy: userId });
    if (isChannelOn(prefs, 'push', type)) void this.push.sendToUser(userId);
  }

  async track(
    events: { name: string; anonId?: string; props?: Record<string, any> }[],
    userId?: string,
  ) {
    const rows = events
      .filter(event => /^[a-z0-9_]{2,50}$/.test(String(event?.name || '')))
      .slice(0, 50)
      .map(event => ({
        name: event.name,
        anonId: event.anonId ? String(event.anonId).slice(0, 64) : undefined,
        userId,
        props: JSON.stringify(event.props || {}).length <= 2000 ? event.props : undefined,
      }));
    if (rows.length) await this.ds.getRepository(ProductEventEntity).insert(rows);
    return rows.length;
  }

  async appConfig(user?: UserDto | null) {
    const [flags, settings] = await Promise.all([this.flags(user), this.settings()]);
    return {
      flags,
      registrationOpen: settings.allowSignup,
      maintenance: {
        enabled: settings.maintenanceMode,
        message: settings.maintenanceMessage || undefined,
      },
      banner: {
        enabled: Boolean(settings.bannerText),
        text: settings.bannerText || undefined,
        href: settings.bannerHref || undefined,
      },
      learning: {
        minDayXp: settings.minXpForStreakDay,
        maxFreezes: settings.maxStreakFreezes,
        maxReviewPerDay: settings.maxDailyReviewCards,
      },
      voice: {
        assessment: process.env.AZURE_SPEECH_KEY ? 'azure' : 'transcript',
        recordingRetentionDays: settings.voiceRetentionDays,
      },
      ai: { available: isLlmConfigured() },
      billing: { bankConfigured: isBankConfigured(settings) },
      push: { publicKey: this.push.publicKey },
    };
  }
}

export function isBankConfigured(settings: SystemSettings): boolean {
  return Boolean(settings.bank.bankBin && settings.bank.accountNumber && settings.bank.accountName);
}

/** Chia ổn định một chuỗi vào 0..99. */
export function bucket(value: string): number {
  return createHash('sha1').update(value).digest().readUInt32BE(0) % 100;
}
