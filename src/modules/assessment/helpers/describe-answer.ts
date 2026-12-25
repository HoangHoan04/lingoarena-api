type Option = { optionKey?: string; content?: string };

/** Câu trả lời dạng chữ cho người chấm đọc. Không bao giờ trả đường dẫn bản ghi. */
export function describeAnswer(
  json?: Record<string, any> | null,
  options?: Option[],
): string | null {
  if (!json) return null;
  const label = (key: unknown) => {
    const option = options?.find(item => item.optionKey === String(key));
    return option?.content ? `${key}. ${option.content}` : String(key);
  };
  if (Array.isArray(json.optionKeys)) return json.optionKeys.map(label).join('; ') || null;
  if (json.optionKey) return label(json.optionKey);
  if (Array.isArray(json.accepted)) {
    return json.accepted.map((list: unknown) => [list].flat().join(' / ')).join('; ');
  }
  if (Array.isArray(json.blanks)) return json.blanks.join('; ') || null;
  if (Array.isArray(json.acceptedAnswers)) return json.acceptedAnswers.join(' / ') || null;
  if (json.pairs && typeof json.pairs === 'object') {
    return Object.entries(json.pairs)
      .map(([left, right]) => `${left} = ${right}`)
      .join('; ');
  }
  const text = json.transcript || json.text || json.value;
  if (text) return String(text);
  return json.hasAudio || json.audioUrl || json.audioAssetId ? 'Đã nộp bản ghi giọng nói' : null;
}
