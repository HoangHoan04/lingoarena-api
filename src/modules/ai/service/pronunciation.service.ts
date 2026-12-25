import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { ApiException } from '~/common/systems/exceptions';
import { PronunciationAttemptEntity } from '~/entities';
import { startOfLocalDay } from '../../platform/helpers';
import { PlatformService, QuotaService } from '../../platform/service';
import { AssessPronunciationDto } from '../dto';
import { compareTranscript, PronResult, readAzure } from './pronunciation.rules';
import { IPA_SOUNDS, SAPI_TO_IPA, ZH_SOUNDS } from './sounds';
import { isSpeechConfigured, isWav, recognize } from './speech.client';

type VoiceInput = { audioBase64?: string; transcript?: string };

@Injectable()
export class PronunciationService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly quota: QuotaService,
  ) {}

  /** Âm thanh chỉ được gửi ra dịch vụ ngoài khi người học đã đồng ý. */
  private async usableAudio(userId: string, input: VoiceInput): Promise<Buffer | null> {
    if (!input.audioBase64 || !isSpeechConfigured()) return null;
    const { privacy } = await this.platform.userSettings(userId);
    if (!privacy.voiceConsent) {
      if (input.transcript) return null;
      throw new ApiException(
        'Bạn cần đồng ý xử lý giọng nói trước khi chấm phát âm',
        HttpStatus.FORBIDDEN,
        { code: 'VOICE_CONSENT_REQUIRED' },
      );
    }
    const audio = Buffer.from(input.audioBase64.replace(/^data:[^,]*,/, ''), 'base64');
    return isWav(audio) ? audio : null;
  }

  async evaluate(
    userId: string,
    text: string,
    lang: string,
    input: VoiceInput,
    passScore = 60,
  ): Promise<PronResult> {
    const audio = await this.usableAudio(userId, input);
    if (audio) {
      const payload = await recognize(audio, lang, text);
      if (payload) {
        const result = readAzure(payload, passScore);
        for (const word of result.words || []) {
          word.phonemes = word.phonemes?.map(item => ({
            ...item,
            symbol: SAPI_TO_IPA[item.symbol] || item.symbol,
          }));
          const worst = word.phonemes?.slice().sort((a, b) => a.score - b.score)[0];
          if (worst && worst.score < 80) {
            word.tip = IPA_SOUNDS.find(sound => sound.symbol === worst.symbol)?.tip;
          }
        }
        return result;
      }
    }
    if (input.transcript !== undefined) return compareTranscript(text, input.transcript, passScore);
    return { available: false, method: 'none', heard: false };
  }

  /** Chỉ chép lời, dùng cho câu trả lời tự do. */
  async transcribe(userId: string, lang: string, input: VoiceInput): Promise<string | null> {
    const audio = await this.usableAudio(userId, input);
    if (audio) {
      const payload = await recognize(audio, lang);
      if (payload) return payload.NBest?.[0]?.Display || payload.DisplayText || '';
    }
    return input.transcript ?? null;
  }

  async assess(userId: string, dto: AssessPronunciationDto) {
    const remaining = await this.quota.consume(userId, 'pronunciation');
    let result: PronResult;
    try {
      result = await this.evaluate(userId, dto.text, dto.lang, dto);
    } catch (error) {
      await this.quota.refund(userId, 'pronunciation');
      throw error;
    }
    if (!result.available || !result.heard) {
      await this.quota.refund(userId, 'pronunciation');
      return { ...result, id: null, remaining: remaining === null ? null : remaining + 1 };
    }
    const { privacy } = await this.platform.userSettings(userId);
    const keep = Boolean(
      dto.audioBase64 && privacy.voiceConsent && (dto.keepRecording ?? privacy.keepRecordings),
    );
    const repo = this.ds.getRepository(PronunciationAttemptEntity);
    const row = await repo.save(
      repo.create({
        userId,
        text: dto.text,
        lang: dto.lang,
        method: result.method,
        score: result.score,
        result,
        durationMs: dto.durationMs,
        hasAudio: keep,
        audio: keep
          ? Buffer.from(dto.audioBase64.replace(/^data:[^,]*,/, ''), 'base64')
          : undefined,
        createdBy: userId,
      }),
    );
    return { ...result, id: row.id, remaining };
  }

  async overview(userId: string, lang = 'en') {
    const today = await this.platform.today(userId);
    const timezone = await this.platform.timezone(userId);
    const [scores, [count], usage, config] = await Promise.all([
      this.ds.query(
        `SELECT p->>'symbol' AS symbol, round(avg((p->>'score')::numeric))::int AS score, count(*)::int AS count
         FROM pronunciation_attempts a
         CROSS JOIN LATERAL jsonb_array_elements(COALESCE(a.result->'words', '[]')) w
         CROSS JOIN LATERAL jsonb_array_elements(COALESCE(w->'phonemes', '[]')) p
         WHERE a."userId" = $1 AND a.lang = $2 AND a."createdAt" > now() - interval '90 days'
         GROUP BY 1`,
        [userId, lang],
      ),
      this.ds.query(
        `SELECT count(*)::int AS n FROM pronunciation_attempts WHERE "userId" = $1 AND "createdAt" >= $2`,
        [userId, startOfLocalDay(today, timezone)],
      ),
      this.quota.usage(userId, 'pronunciation'),
      this.platform.appConfig(),
    ]);
    const bySymbol = new Map<string, any>(scores.map((row: any) => [row.symbol, row]));
    const base =
      lang === 'en'
        ? IPA_SOUNDS.filter(sound => sound.tip).map(sound => ({
            sound: sound.symbol,
            examples: sound.examples,
            commonMistake: sound.tip,
          }))
        : ZH_SOUNDS;
    return {
      sounds: base.map(sound => ({
        ...sound,
        score: bySymbol.get(sound.sound)?.score ?? null,
        count: bySymbol.get(sound.sound)?.count ?? 0,
      })),
      todayCount: count.n,
      dailyLimit: usage.limit,
      assessment: config.voice.assessment,
    };
  }

  ipa() {
    return IPA_SOUNDS.map(({ symbol, type, example, tip }) => ({ symbol, type, example, tip }));
  }

  async sentences(lang = 'en', sound?: string, limit = 5) {
    const take = Math.min(Math.max(Number(limit) || 5, 1), 20);
    const words = IPA_SOUNDS.find(item => item.symbol === sound)?.examples || [];
    const rows = await this.ds.query(
      `SELECT text, translation, reading FROM (
         SELECT i.key AS text, i."meaningVi" AS translation, i.reading, i.key AS word, i.reading AS ipa
         FROM learning_items i WHERE i.language = $1 AND i.kind = 'sentence'
           AND i."isDeleted" = false AND i."ownerUserId" IS NULL
         UNION ALL
         SELECT e->>'text', e->>'translation', e->>'reading', i.key, i.reading
         FROM learning_items i CROSS JOIN LATERAL jsonb_array_elements(COALESCE(i.data->'examples', '[]')) e
         WHERE i.language = $1 AND i.kind = 'word' AND i."isDeleted" = false AND i."ownerUserId" IS NULL
       ) s
       WHERE length(text) BETWEEN 2 AND 160
         AND ($2::text IS NULL OR ipa LIKE '%' || $2 || '%' OR lower(word) = ANY($3::text[]))
       ORDER BY random() LIMIT $4`,
      [lang, sound || null, words, take],
    );
    const found = rows.map((row: any) => ({
      text: row.text,
      lang,
      reading: row.reading || undefined,
      translation: row.translation || undefined,
      ttsText: row.text,
    }));
    // Âm chưa có câu mẫu trong kho: luyện bằng từ đơn của bảng âm.
    if (!found.length)
      return words.slice(0, take).map(word => ({ text: word, lang, ttsText: word }));
    return found;
  }
}
