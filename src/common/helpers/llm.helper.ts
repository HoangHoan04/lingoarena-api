import { configEnv } from '~/config/env';

export type LlmMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type LlmResult = {
  content: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  durationMs: number;
};

/** Có cấu hình nhà cung cấp AI hay chưa (OpenAI hoặc Azure OpenAI). */
export function isLlmConfigured(): boolean {
  const env = configEnv();
  return Boolean(
    env.OPENAI_API_KEY ||
    (env.AZURE_OPENAI_KEY && env.AZURE_OPENAI_ENDPOINT && env.AZURE_OPENAI_DEPLOYMENT),
  );
}

/**
 * Gọi Chat Completions (OpenAI hoặc Azure OpenAI). Trả về null khi chưa cấu hình hoặc gọi lỗi,
 * để nơi gọi tự quyết định cách xử lý thay vì làm hỏng cả request.
 */
export async function chatCompletion(input: {
  messages: LlmMessage[];
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  timeoutMs?: number;
  /** Đổi model cho riêng lượt gọi này (không áp dụng với Azure, vì model gắn với deployment). */
  model?: string;
}): Promise<LlmResult | null> {
  const env = configEnv();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  // OPENAI_BASE_URL cho phép dùng dịch vụ tương thích OpenAI (OpenRouter, Groq, máy chủ nội bộ...)
  let url = `${(process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`;
  let model = input.model || process.env.OPENAI_MODEL || 'gpt-4o-mini';

  if (env.AZURE_OPENAI_KEY && env.AZURE_OPENAI_ENDPOINT && env.AZURE_OPENAI_DEPLOYMENT) {
    const base = env.AZURE_OPENAI_ENDPOINT.replace(/\/$/, '');
    url = `${base}/openai/deployments/${env.AZURE_OPENAI_DEPLOYMENT}/chat/completions?api-version=2024-06-01`;
    headers['api-key'] = env.AZURE_OPENAI_KEY;
    model = env.AZURE_OPENAI_DEPLOYMENT;
  } else if (env.OPENAI_API_KEY) {
    headers.Authorization = `Bearer ${env.OPENAI_API_KEY}`;
  } else {
    return null;
  }

  const started = Date.now();
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(input.timeoutMs ?? 30000),
      body: JSON.stringify({
        model,
        temperature: input.temperature ?? 0.7,
        max_tokens: input.maxTokens ?? 400,
        messages: input.messages,
        ...(input.json ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.error(`[llm] ${response.status} ${body.slice(0, 300)}`);
      return null;
    }
    const payload = (await response.json()) as Record<string, any>;
    const content = String(payload?.choices?.[0]?.message?.content || '').trim();
    if (!content) return null;
    return {
      content,
      model: String(payload?.model || model),
      promptTokens: Number(payload?.usage?.prompt_tokens || 0),
      completionTokens: Number(payload?.usage?.completion_tokens || 0),
      durationMs: Date.now() - started,
    };
  } catch (error: any) {
    console.error(
      `[llm] lỗi gọi AI (${url.split('?')[0]}): ${error?.message || error} ${error?.cause?.code || ''}`,
    );
    return null;
  }
}

/** Đọc JSON từ câu trả lời của model, chịu được việc model bọc thêm chữ. */
export function parseJsonLoose<T = Record<string, unknown>>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}
