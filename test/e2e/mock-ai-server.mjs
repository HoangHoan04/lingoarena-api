#!/usr/bin/env node
/**
 * Máy chủ giả lập API OpenAI cho test e2e (không gọi AI thật, không tốn tiền).
 *   node test/e2e/mock-ai-server.mjs          # cổng 5055
 * Trả JSON đúng định dạng mà trợ lý AI và chấm bài yêu cầu.
 */
import http from 'node:http';

const port = Number(process.env.MOCK_AI_PORT || 5055);

/** Trả lời cho các lời nhắc 2.0, nhận ra nhau qua câu mở đầu của lời nhắc gốc. */
function teacherReply(prompt) {
  if (prompt.includes('Giải thích ngắn gọn')) {
    return { explanation: 'Vì nghĩa của câu là như vậy.', examples: [{ text: 'Hello', translation: 'Xin chào' }], followUps: ['Khi nào dùng?'] };
  }
  if (prompt.includes('trợ lý học tập của LingoArena')) {
    if (prompt.includes('làm hỏng')) return {};
    return { reply: prompt.includes('Người học: Câu một') ? 'Trả lời tiếp' : 'Trả lời đầu' };
  }
  if (prompt.includes('chấm bài viết')) {
    return {
      overall: 6,
      criteria: [{ code: 'TASK', score: 6, comment: 'Đủ ý' }, { code: 'GRAMMAR', score: 5, comment: 'Sai chia động từ' }],
      highlights: [{ text: 'I goes', type: 'FIX', suggestion: 'I go', note: 'I đi với go' }, { text: 'không có trong bài', type: 'GOOD', note: '' }],
      priorities: [{ title: 'Chia động từ', note: 'Xem lại hiện tại đơn' }],
      summary: 'Bài ngắn, rõ ý.',
    };
  }
  if (prompt.includes('câu trả lời nói')) return { correct: true, score: 85, feedback: 'Tốt', corrections: [] };
  if (prompt.includes('Bạn chọn từ vựng')) {
    const n = Date.now().toString(36);
    const count = Number(/Chọn (\d+) từ/.exec(prompt)?.[1] || 1);
    const word = (headword, partOfSpeech = 'noun') => ({ headword, partOfSpeech, meaningVi: `nghĩa của ${headword}`, definitionEn: `meaning of ${headword}`, ipaUs: '/x/', ipaUk: '/x/', exampleEn: `This is ${headword}.`, exampleVi: `Đây là ${headword}.` });
    return { items: Array.from({ length: count }, (_, i) => word(`mock ${n} ${i}`, i ? 'noun' : 'lạ')) };
  }
  if (prompt.includes('Bạn viết câu hỏi luyện thi')) {
    const n = Date.now().toString(36);
    return {
      items: [
        { prompt: `She ___ home. ${n}`, options: [{ text: 'goes', correct: true }, { text: 'go', correct: false }, { text: 'going', correct: false }], answer: 'goes', explanation: 'Ngôi ba số ít.' },
        { prompt: `Câu hỏng ${n}`, options: [{ text: 'a', correct: false }, { text: 'b', correct: false }] },
      ],
    };
  }
  if (prompt.includes('Bạn soạn bài tập')) {
    return { items: [{ prompt: 'hello', options: [{ text: 'xin chào', correct: true }, { text: 'tạm biệt', correct: false }] }, { prompt: '', options: [] }] };
  }
  return { correct: true, feedback: 'Cũng đúng', corrections: [], suggestions: [], score: 5, comment: 'Khá' };
}

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      const payload = JSON.parse(body || '{}');
      const system = String(payload.messages?.[0]?.content || '');
      const last = String(payload.messages?.at(-1)?.content || '');
      const content = system.includes('careful language teacher')
        ? teacherReply(last)
        : system.includes('exam grader')
        ? { overallScore: 6.5, generalFeedback: 'Bài viết rõ ý.', criterionScores: [] }
        : {
            reply: `Nice! You said "${last}". What do you like to do on weekends?`,
            translationVi: 'Hay lắm! Bạn thích làm gì vào cuối tuần?',
            correction: last.includes('goed') ? 'Quá khứ của "go" là "went".' : null,
            correctedSentence: last.includes('goed') ? last.replace('goed', 'went') : null,
          };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          model: 'mock-model',
          choices: [{ message: { content: JSON.stringify(content) } }],
          usage: { prompt_tokens: 100, completion_tokens: 50 },
        }),
      );
    });
  })
  .listen(port, () => console.log(`mock AI listening on ${port}`));
