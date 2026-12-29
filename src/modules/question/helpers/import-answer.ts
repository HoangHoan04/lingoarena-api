import { enumData } from '~/common/enums/base.enum';
import { BusinessException } from '~/common/systems/exceptions';

const Q = enumData.QUESTION_TYPE_CODE;
const TRUTH: Record<string, string> = {
  true: 'TRUE',
  t: 'TRUE',
  đúng: 'TRUE',
  false: 'FALSE',
  f: 'FALSE',
  sai: 'FALSE',
  'not given': 'NOT_GIVEN',
  not_given: 'NOT_GIVEN',
  ng: 'NOT_GIVEN',
};

/**
 * Đọc cột "Đáp án đúng" của một dòng nhập hàng loạt.
 * - Trắc nghiệm: chữ cái của phương án, đã đánh dấu sẵn trong `options`.
 * - Điền khuyết: các ô trống cách nhau bằng dấu chấm phẩy, các cách viết được chấp nhận cách nhau bằng dấu gạch chéo.
 *   Ví dụ `go/goes; to`.
 * - True, False, Not Given: ghi `True`, `False` hoặc `NG`.
 */
export function readImportAnswer(
  type: string,
  raw: unknown,
  prompt: string,
  options: { isCorrect: boolean }[],
): Record<string, unknown> | undefined {
  const text = String(raw ?? '').trim();
  if (type === Q.SINGLE_CHOICE.code || type === Q.MULTI_CHOICE.code) {
    if (options.length < 2) throw new BusinessException('Cần ít nhất hai phương án');
    const right = options.filter(option => option.isCorrect).length;
    if (!right)
      throw new BusinessException('Đáp án đúng phải là chữ cái của một phương án đã điền');
    if (type === Q.SINGLE_CHOICE.code && right > 1) {
      throw new BusinessException('Dạng một đáp án chỉ có một phương án đúng');
    }
    return undefined;
  }
  if (type === Q.TRUE_FALSE_NG.code) {
    const value = TRUTH[text.toLowerCase()];
    if (!value) throw new BusinessException('Đáp án đúng phải là True, False hoặc NG');
    return { value };
  }
  if (type === Q.FILL_BLANK.code) {
    const accepted = text.split(';').map(blank =>
      blank
        .split('/')
        .map(word => word.trim())
        .filter(Boolean),
    );
    const need = Math.max(1, (prompt.match(/_{2,}/g) || []).length);
    if (accepted.length !== need || accepted.some(words => !words.length)) {
      throw new BusinessException(
        need > 1
          ? `Đề có ${need} ô trống, cần ${need} đáp án cách nhau bằng dấu chấm phẩy`
          : 'Chưa có đáp án cho ô trống',
      );
    }
    return { blanks: accepted.map(words => words[0]), accepted };
  }
  return undefined;
}
