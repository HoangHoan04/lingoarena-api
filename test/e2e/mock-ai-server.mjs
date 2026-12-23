#!/usr/bin/env node
/**
 * Máy chủ giả lập API OpenAI cho test e2e (không gọi AI thật, không tốn tiền).
 *   node test/e2e/mock-ai-server.mjs          # cổng 5055
 * Trả JSON đúng định dạng mà trợ lý AI và chấm bài yêu cầu.
 */
import http from 'node:http';

const port = Number(process.env.MOCK_AI_PORT || 5055);

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      const payload = JSON.parse(body || '{}');
      const system = String(payload.messages?.[0]?.content || '');
      const last = String(payload.messages?.at(-1)?.content || '');
      const content = system.includes('exam grader')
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
