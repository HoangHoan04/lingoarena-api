import { compareTranscript, readAzure } from './pronunciation.rules';
import { readWritingResult } from './writing.rules';

test('so bản chép lời, không bịa điểm từng âm', () => {
  const result = compareTranscript('I would like a coffee.', 'I like a coffee');
  expect(result).toMatchObject({ heard: true, score: 80, passed: true });
  expect(result.words.map(w => w.status)).toEqual(['GOOD', 'BAD', 'GOOD', 'GOOD', 'GOOD']);
  expect(result.words[0].score).toBeUndefined();
  expect(compareTranscript('你好吗', '你好').score).toBe(67);
  expect(compareTranscript('hello', '').heard).toBe(false);
});
test('đọc kết quả Azure ở cả hai kiểu trường', () => {
  const base = { RecognitionStatus: 'Success' };
  const flat = readAzure({
    ...base,
    NBest: [
      {
        Display: 'Hi.',
        PronScore: 72.4,
        FluencyScore: 90,
        Words: [{ Word: 'hi', AccuracyScore: 55, ErrorType: 'Mispronunciation' }],
      },
    ],
  });
  expect(flat).toMatchObject({
    score: 72,
    fluency: 90,
    passed: true,
    words: [{ word: 'hi', status: 'BAD' }],
  });
  const nested = readAzure({
    ...base,
    NBest: [{ PronunciationAssessment: { PronScore: 88 }, Words: [] }],
  });
  expect(nested.score).toBe(88);
  expect(readAzure({ RecognitionStatus: 'InitialSilenceTimeout' }).heard).toBe(false);
});
test('kết quả chấm viết bị kẹp thang điểm và bỏ trích dẫn bịa', () => {
  const input = { criteria: [{ code: 'A', name: 'A' }], scaleMax: 9, content: 'I goes home.' };
  const raw = {
    overall: 12,
    criteria: [{ code: 'A', score: 6.3 }],
    highlights: [{ text: 'I goes' }, { text: 'không có' }],
  };
  expect(readWritingResult(raw, input)).toMatchObject({
    overall: 9,
    criteria: [{ score: 6.5 }],
    highlights: [{ text: 'I goes', type: 'FIX' }],
  });
  expect(readWritingResult({}, input)).toBeNull();
});
