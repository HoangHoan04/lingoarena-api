import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { isLlmConfigured } from '~/common/helpers/llm.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { FeatureFlagEntity } from '~/entities';
import { CacheService } from '../../cache/cache.service';
import { SystemSettings } from '../../platform/helpers';
import { AuditService, isBankConfigured, PlatformService } from '../../platform/service';

const AUDIENCES = ['ALL', 'PERCENT', 'INTERNAL', 'GROUP', 'NONE'];
type Health = { key: string; name: string; status: string; detail: string };

@Injectable()
export class SystemService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly audit: AuditService,
    private readonly cache: CacheService,
  ) {}

  // ---------- Cờ tính năng ----------

  private flagRepo() {
    return this.ds.getRepository(FeatureFlagEntity);
  }

  private flagView(row: FeatureFlagEntity) {
    return {
      key: row.key,
      name: row.name,
      enabled: row.isEnabled,
      audience: row.audience,
      percent: row.percent,
      allowEmails: row.allowEmails,
      endsAt: row.endsAt || null,
    };
  }

  async flags() {
    const rows = await this.flagRepo().find({ order: { createdAt: 'ASC', key: 'ASC' } });
    return rows.map(row => this.flagView(row));
  }

  async saveFlag(body: Record<string, any>, user: UserDto, key?: string) {
    let row = await this.flagRepo().findOneBy({ key: key || body.key });
    if (key && !row) throw new NotFoundException('Không tìm thấy cờ tính năng');
    if (!key) {
      if (row) throw new BusinessException('Mã cờ đã có');
      if (!/^[a-z][a-z0-9_]{1,49}$/.test(body.key || '')) {
        throw new BusinessException('Mã gồm chữ thường, số và gạch dưới');
      }
      row = this.flagRepo().create({ key: body.key, name: body.key, createdBy: user.id });
    }
    if (body.name !== undefined) {
      if (!String(body.name).trim()) throw new BusinessException('Cần có tên');
      row.name = String(body.name).trim().slice(0, 255);
    }
    if (body.enabled !== undefined) row.isEnabled = body.enabled === true;
    if (body.audience !== undefined) {
      if (!AUDIENCES.includes(body.audience)) throw new BusinessException('Đối tượng không hợp lệ');
      row.audience = body.audience;
    }
    if (body.percent !== undefined) {
      const percent = Number(body.percent);
      if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
        throw new BusinessException('Phần trăm từ 0 đến 100');
      }
      row.percent = percent;
    }
    if (body.allowEmails !== undefined) {
      const emails = (Array.isArray(body.allowEmails) ? body.allowEmails : [])
        .map((item: unknown) => String(item).trim().toLowerCase())
        .filter(Boolean);
      const wrong = emails.find((item: string) => !/^\S+@\S+\.\S+$/.test(item));
      if (wrong) throw new BusinessException(`Email không đúng: ${wrong}`);
      row.allowEmails = [...new Set<string>(emails)].slice(0, 500);
    }
    if (body.endsAt !== undefined) row.endsAt = body.endsAt ? new Date(body.endsAt) : null;
    row.updatedBy = user.id;
    const saved = await this.flagRepo().save(row);
    this.platform.clearCache();
    const view = this.flagView(saved);
    await this.audit.log(
      user,
      key ? 'UPDATE' : 'CREATE',
      'FeatureFlag',
      saved.id,
      `${key ? 'Sửa' : 'Thêm'} cờ "${saved.name}": ${saved.isEnabled ? 'bật' : 'tắt'}, ${saved.audience}${
        saved.audience === 'PERCENT' ? ` ${saved.percent}%` : ''
      }`,
      { enabled: view.enabled, audience: view.audience, percent: view.percent },
    );
    return view;
  }

  // ---------- Cấu hình ----------

  async settings() {
    const { leagueNext: _next, ...settings } = await this.platform.settings();
    return { ...settings, bankConfigured: isBankConfigured(settings as SystemSettings) };
  }

  async saveSettings(body: Record<string, any>, user: UserDto) {
    // Luật giải đấu và mức chặn AI có màn hình riêng với cách kiểm tra riêng.
    const { league: _league, leagueNext: _next, aiGuards: _guards, ...patch } = body;
    const ranges: Record<string, [number, number]> = {
      minXpForStreakDay: [1, 1000],
      maxStreakFreezes: [0, 10],
      maxDailyReviewCards: [10, 2000],
      voiceRetentionDays: [1, 3650],
      aiMonthlyBudget: [0, 1e12],
      leaguePromoteReward: [0, 10000],
    };
    for (const [key, [min, max]] of Object.entries(ranges)) {
      const value = patch[key];
      if (value === undefined || value === null) continue;
      if (typeof value !== 'number' || value < min || value > max) {
        throw new BusinessException(`Giá trị "${key}" phải từ ${min} đến ${max}`);
      }
    }
    if (patch.bank) {
      if (patch.bank.bankBin && !/^\d{6}$/.test(patch.bank.bankBin)) {
        throw new BusinessException('Mã BIN ngân hàng gồm 6 chữ số');
      }
      if (patch.bank.accountNumber && !/^[0-9A-Za-z]{1,19}$/.test(patch.bank.accountNumber)) {
        throw new BusinessException('Số tài khoản không đúng');
      }
    }
    await this.platform.updateSettings(patch, user.id);
    await this.audit.log(
      user,
      'UPDATE',
      'SystemSetting',
      null,
      `Đổi cấu hình: ${Object.keys(patch).join(', ')}`,
      patch,
    );
    return this.settings();
  }

  // ---------- Tình trạng ----------

  private async probe(key: string, name: string, run: () => Promise<string>): Promise<Health> {
    try {
      return { key, name, status: 'OK', detail: await run() };
    } catch (error: any) {
      return { key, name, status: 'DOWN', detail: String(error?.message || error).slice(0, 200) };
    }
  }

  /** Dịch vụ ngoài chỉ kiểm tra đã khai báo hay chưa, không gọi thử để tránh tốn tiền. */
  private declared(key: string, name: string, isSet: unknown, missing: string): Health {
    return isSet
      ? { key, name, status: 'OK', detail: 'Đã khai báo' }
      : { key, name, status: 'NOT_CONFIGURED', detail: missing };
  }

  async health(): Promise<Health[]> {
    const { env } = process;
    const settings = await this.platform.settings();
    const [database, cache, [ai]] = await Promise.all([
      this.probe('database', 'Cơ sở dữ liệu', async () => {
        const started = Date.now();
        await this.ds.query('SELECT 1');
        return `Phản hồi ${Date.now() - started} ms`;
      }),
      this.probe('redis', 'Bộ nhớ đệm', async () => {
        const value = String(Date.now());
        await this.cache.setCacheKey('health-check', value);
        if ((await this.cache.getCacheKey('health-check')) !== value) {
          throw new Error('Ghi rồi đọc lại không khớp');
        }
        return env.REDIS_HOST ? 'Đọc ghi được' : 'Đang dùng bộ nhớ của tiến trình';
      }),
      this.ds.query(
        `SELECT count(*)::int AS calls, count(*) FILTER (WHERE NOT "isSuccess")::int AS failed
         FROM ai_usage_logs WHERE NOT "isCached" AND "createdAt" > now() - interval '1 hour'`,
      ),
    ]);
    const llm = this.declared('ai', 'AI', isLlmConfigured(), 'Chưa có khóa AI');
    if (llm.status === 'OK' && ai.calls) {
      llm.detail = `${ai.calls} lượt trong 1 giờ qua, ${ai.failed} lượt lỗi`;
      if (ai.failed === ai.calls) llm.status = 'DOWN';
    }
    return [
      database,
      cache,
      llm,
      this.declared(
        'speech',
        'Chấm phát âm (Azure)',
        env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION,
        'Chưa có khóa, đang so chữ nghe được',
      ),
      this.declared(
        'email',
        'Email',
        env.EMAIL_VALIDATE_ACCOUNT && env.EMAIL_VALIDATE_PASSWORD,
        'Chưa có tài khoản gửi thư',
      ),
      this.declared(
        'storage',
        'Lưu tệp (Cloudinary)',
        env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
        'Chưa khai báo',
      ),
      this.declared(
        'push',
        'Thông báo đẩy',
        env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY,
        'Chưa có cặp khóa VAPID',
      ),
      this.declared('google', 'Đăng nhập Google', env.GOOGLE_CLIENT_ID, 'Chưa khai báo'),
      this.declared(
        'bank',
        'Tài khoản nhận tiền',
        isBankConfigured(settings),
        'Chưa nhập trong Cấu hình',
      ),
      this.declared(
        'bank_webhook',
        'Báo có từ ngân hàng',
        env.BANK_WEBHOOK_SECRET,
        'Chưa có khóa webhook, phải duyệt đơn bằng tay',
      ),
    ];
  }

  async auditLog({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const params = [
      where?.keyword ? `%${where.keyword}%` : null,
      where?.action || null,
      where?.from || null,
      where?.to || null,
    ];
    const from = `FROM action_logs WHERE ($1::text IS NULL OR description ILIKE $1 OR "actorName" ILIKE $1)
      AND ($2::text IS NULL OR "actionType" = $2)
      AND ($3::timestamptz IS NULL OR "createdAt" >= $3) AND ($4::timestamptz IS NULL OR "createdAt" < $4)`;
    const [[count], data] = await Promise.all([
      this.ds.query(`SELECT count(*)::int AS n ${from}`, params),
      this.ds.query(
        `SELECT id, "createdAt" AS at, "actorName", "actionType" AS action, description AS target, "entityType", "entityId"
         ${from} ORDER BY "createdAt" DESC OFFSET $5 LIMIT $6`,
        [...params, skip, Math.min(take || 20, 200)],
      ),
    ]);
    return { data, total: count.n };
  }
}
