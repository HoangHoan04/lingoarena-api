import { maskEmail } from './masking';

describe('maskEmail', () => {
  it('không để lộ phần tên', () => {
    expect(maskEmail('linhanh@example.com')).toBe('li•••@example.com');
    expect(maskEmail('ab@example.com')).toBe('a•••@example.com');
    expect(maskEmail('a@example.com')).toBe('a•••@example.com');
    expect(maskEmail(null)).toBeNull();
  });
});
