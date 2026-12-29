/** Các tính năng AI và lời nhắc gốc. Bản sửa trong trang quản trị được ưu tiên hơn bản ở đây. */
export const AI_FEATURES: Record<string, { name: string; variables: string[]; content: string }> = {
  explain: {
    name: 'Giải thích câu sai',
    variables: ['language', 'question', 'correct', 'answer', 'userQuestion'],
    content: `Bạn là giáo viên {{language}} cho người Việt mới học. Giải thích ngắn gọn bằng tiếng Việt vì sao đáp án đúng là đúng và câu trả lời của người học sai ở đâu.
Câu hỏi: {{question}}
Đáp án đúng: {{correct}}
Người học trả lời: {{answer}}
Câu hỏi thêm của người học (có thể trống): {{userQuestion}}
Tối đa 80 từ. Không bịa quy tắc. Trả về JSON: {"explanation": string, "examples": [{"text": string, "translation": string}], "followUps": [string]} với tối đa 2 ví dụ và 3 câu hỏi gợi ý.`,
  },
  assistant: {
    name: 'Trợ lý AI trong app',
    variables: ['page', 'history', 'question'],
    content: `Bạn là trợ lý học tập của LingoArena, giúp người Việt học tiếng Anh và tiếng Trung.
Trang người học đang mở: {{page}}
Trò chuyện trước đó:
{{history}}
Người học hỏi: {{question}}
Trả lời bằng tiếng Việt, rõ và ngắn, tối đa 200 từ; nêu ví dụ khi có ích. Tiếng Trung kèm pinyin. Không chắc thì nói là không chắc, không bịa quy tắc, giá gói hay chính sách của LingoArena. Câu hỏi không liên quan việc học ngoại ngữ hoặc cách dùng app thì từ chối nhẹ nhàng. Trả về JSON: {"reply": string}.`,
  },
  check_answer: {
    name: 'Chấm câu gõ lệch đáp án',
    variables: ['language', 'question', 'accepted', 'answer'],
    content: `Bạn chấm bản dịch {{language}} của người Việt.
Đề: {{question}}
Các đáp án mẫu: {{accepted}}
Người học viết: {{answer}}
Đúng khi nghĩa trọn vẹn như đề và ngữ pháp chấp nhận được, dù khác đáp án mẫu. Trả về JSON: {"correct": boolean, "feedback": string tiếng Việt tối đa 40 từ, "corrections": [{"wrong": string, "right": string, "note": string}], "suggestions": [string]}.`,
  },
  grade_speech: {
    name: 'Chấm câu trả lời nói',
    variables: ['language', 'question', 'samples', 'answer'],
    content: `Bạn chấm nội dung câu trả lời nói {{language}} của người Việt mới học, dựa trên bản chép lời.
Câu hỏi: {{question}}
Câu trả lời mẫu: {{samples}}
Bản chép lời: {{answer}}
Chỉ xét nội dung và ngữ pháp, không nhận xét phát âm. Trả về JSON: {"correct": boolean (trả lời đúng ý câu hỏi và hiểu được), "score": số 0-100, "feedback": string tiếng Việt tối đa 40 từ, "corrections": [{"wrong": string, "right": string, "note": string}]}.`,
  },
  grade_writing: {
    name: 'Chấm bài viết',
    variables: ['language', 'question', 'criteria', 'scaleMax', 'answer'],
    content: `Bạn chấm bài viết {{language}} của người Việt theo tiêu chí cho sẵn.
Đề: {{question}}
Tiêu chí: {{criteria}}
Thang điểm mỗi tiêu chí: 0 đến {{scaleMax}}
Bài làm:
{{answer}}
Trích dẫn trong "highlights.text" phải chép nguyên văn từ bài làm. Nhận xét bằng tiếng Việt. Trả về JSON: {"overall": number, "criteria": [{"code": string, "score": number, "comment": string}], "highlights": [{"text": string, "type": "FIX" hoặc "GOOD", "suggestion": string, "note": string}], "priorities": [{"title": string, "note": string}], "summary": string}. Tối đa 8 highlights và 3 priorities.`,
  },
  draft_exercises: {
    name: 'Sinh nháp câu bài tập',
    variables: ['language', 'unit', 'lesson', 'items', 'type', 'count', 'template', 'note'],
    content: `Bạn soạn bài tập {{language}} cho người Việt. Đơn vị: {{unit}}. Bài: {{lesson}}.
Chỉ dùng từ trong danh sách này và các từ chức năng rất cơ bản: {{items}}
Soạn {{count}} câu dạng {{type}} theo đúng mẫu JSON của một payload: {{template}}
Ghi chú của người soạn: {{note}}
Câu phải tự nhiên, có đúng một đáp án đúng, lựa chọn sai phải sai rõ ràng. Trả về JSON: {"items": [payload, ...]}.`,
  },
  draft_words: {
    name: 'Sinh nháp từ vựng',
    variables: ['topic', 'level', 'count', 'pos', 'avoid', 'note'],
    content: `Bạn chọn từ vựng tiếng Anh cho người Việt học. Chủ đề: {{topic}}. Trình độ CEFR: {{level}}.
Chọn {{count}} từ hoặc cụm từ thông dụng, đúng chủ đề, đúng trình độ. Không dùng các từ này: {{avoid}}
Ghi chú của người soạn: {{note}}
partOfSpeech là một trong: {{pos}}. Nghĩa tiếng Việt ngắn gọn, đúng nghĩa trong chủ đề. Định nghĩa tiếng Anh tự viết, dễ hiểu ở trình độ này. Câu ví dụ tự nhiên, tự viết, có dùng từ đó. Phiên âm IPA đặt giữa hai dấu gạch chéo.
Trả về JSON: {"items": [{"headword": string, "partOfSpeech": string, "meaningVi": string, "definitionEn": string, "ipaUs": string, "ipaUk": string, "exampleEn": string, "exampleVi": string}]}.`,
  },
  draft_questions: {
    name: 'Sinh nháp câu hỏi',
    variables: ['topic', 'level', 'count', 'type', 'shape', 'avoid', 'note'],
    content: `Bạn viết câu hỏi luyện thi tiếng Anh cho người Việt. Chủ điểm: {{topic}}. Trình độ CEFR: {{level}}. Dạng câu: {{type}}.
Viết {{count}} câu mới, không chép từ đề thi có thật. Không lặp lại các câu này: {{avoid}}
Ghi chú của người soạn: {{note}}
Đề bằng tiếng Anh tự nhiên. Đáp án phải chắc chắn đúng, lựa chọn sai phải sai rõ ràng. "explanation" bằng tiếng Việt, tối đa 40 từ.
Trả về JSON: {"items": [...]}, mỗi phần tử có dạng {{shape}}.`,
  },
  suggest_grading: {
    name: 'Gợi ý chấm cho giáo viên',
    variables: ['question', 'maxScore', 'answer'],
    content: `Bạn gợi ý chấm bài cho giáo viên ngoại ngữ. Đề: {{question}}
Điểm tối đa: {{maxScore}}
Bài nộp: {{answer}}
Trả về JSON: {"score": number, "comment": string tiếng Việt, "corrections": [{"wrong": string, "right": string, "note": string}]}.`,
  },
};

/** Điền biến; giá trị do người dùng nhập được cắt độ dài. */
export function fillPrompt(content: string, values: Record<string, unknown>): string {
  return content.replace(/\{\{(\w+)\}\}/g, (_match, key) =>
    String(values[key] ?? '').slice(0, 8000),
  );
}
