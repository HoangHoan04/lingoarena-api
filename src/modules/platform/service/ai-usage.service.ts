import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { LlmResult } from '~/common/helpers/llm.helper';
import { AiUsageLogEntity } from '~/entities';
import { PlatformService } from './platform.service';

type UsageInput = {
  feature: string;
  userId?: string;
  promptVersion?: number;
  /** Số token và thời gian của lượt gọi; null khi gọi lỗi. */
  result: Pick<LlmResult, 'model' | 'promptTokens' | 'completionTokens' | 'durationMs'> | null;
  latencyMs?: number;
  isSuccess?: boolean;
};

/** Nhật ký mọi lượt gọi AI, nguồn của trang Chi phí AI. */
@Injectable()
export class AiUsageService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
  ) {}

  async log({ result, ...input }: UsageInput) {
    const { aiPricing } = await this.platform.settings();
    const priced = aiPricing.inputPerMillion !== null && aiPricing.outputPerMillion !== null;
    await this.ds.getRepository(AiUsageLogEntity).insert({
      feature: input.feature,
      model: result?.model,
      promptVersion: input.promptVersion,
      userId: input.userId,
      promptTokens: result?.promptTokens || 0,
      completionTokens: result?.completionTokens || 0,
      latencyMs: result?.durationMs ?? input.latencyMs ?? 0,
      cost:
        result && priced
          ? (result.promptTokens * aiPricing.inputPerMillion +
              result.completionTokens * aiPricing.outputPerMillion) /
            1e6
          : null,
      isSuccess: input.isSuccess ?? Boolean(result),
    });
  }

  async cacheHit(feature: string, userId?: string) {
    await this.ds.getRepository(AiUsageLogEntity).insert({ feature, userId, isCached: true });
  }
}
