import { chatCompletion, parseJsonLoose } from '~/common/helpers/llm.helper';

export type AiGradeResult = {
  overallScore: number;
  generalFeedback: string;
  criterionScores: Array<{ code: string; score: number; comment?: string }>;
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
  durationMs: number;
  rawContent?: string;
};

/**
 * Chấm bài bằng AI. Trả về null khi chưa cấu hình AI, AI lỗi, hoặc câu trả lời không có điểm hợp lệ,
 * để bài nộp giữ trạng thái chờ chấm thay vì bị lưu điểm 0.
 */
export async function gradeWithChatCompletion(input: {
  prompt: string;
}): Promise<AiGradeResult | null> {
  const result = await chatCompletion({
    temperature: 0.2,
    maxTokens: 1200,
    json: true,
    timeoutMs: 60000,
    messages: [
      {
        role: 'system',
        content:
          'You are an exam grader. Reply with JSON only: {"overallScore":number,"generalFeedback":string,"criterionScores":[{"code":string,"score":number,"comment":string}]}. Write feedback and comments in Vietnamese.',
      },
      { role: 'user', content: input.prompt },
    ],
  });
  if (!result) return null;

  const parsed = parseJsonLoose<Record<string, any>>(result.content);
  if (!parsed) return null;
  const overall = Number(parsed.overallScore ?? parsed.band);
  if (!Number.isFinite(overall)) return null;

  const criterionScores = Array.isArray(parsed.criterionScores)
    ? parsed.criterionScores.map((item: any) => ({
        code: String(item?.code || ''),
        score: Number(item?.score || 0),
        comment: item?.comment ? String(item.comment) : undefined,
      }))
    : [];

  return {
    overallScore: overall,
    generalFeedback: String(parsed.generalFeedback || parsed.feedback || ''),
    criterionScores,
    modelUsed: result.model,
    promptTokens: result.promptTokens,
    completionTokens: result.completionTokens,
    durationMs: result.durationMs,
    rawContent: result.content,
  };
}
