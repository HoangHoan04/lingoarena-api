import { googleClaimsError, isFacebookTokenForApp, parseClientIds } from './oauth-claims.helper';

const claims = {
  aud: 'web-id',
  iss: 'https://accounts.google.com',
  exp: '2000',
  email_verified: 'true',
};
const check = (extra = {}, ids = ['web-id']) =>
  googleClaimsError({ ...claims, ...extra }, ids, 1000);

describe('googleClaimsError', () => {
  it('nhận token cấp cho đúng ứng dụng', () => {
    expect(check()).toBeNull();
    expect(check({ aud: 'ios-id', iss: undefined }, parseClientIds('web-id, ios-id'))).toBeNull();
  });

  it('từ chối token của ứng dụng khác, kể cả khi chưa khai báo client id', () => {
    expect(check({ aud: 'other' })).toBe('AUDIENCE');
    expect(check({ aud: undefined }, [])).toBe('AUDIENCE');
    expect(check({}, parseClientIds(''))).toBe('AUDIENCE');
    expect(googleClaimsError(null, ['web-id'])).toBe('AUDIENCE');
  });

  it('từ chối nơi cấp lạ, hết hạn, email chưa xác minh', () => {
    expect(check({ iss: 'https://evil.example' })).toBe('ISSUER');
    expect(check({ exp: '999' })).toBe('EXPIRED');
    expect(check({ exp: undefined })).toBe('EXPIRED');
    expect(check({ email_verified: 'false' })).toBe('EMAIL_NOT_VERIFIED');
  });
});

describe('isFacebookTokenForApp', () => {
  it('chỉ nhận token hợp lệ của đúng ứng dụng', () => {
    expect(isFacebookTokenForApp({ is_valid: true, app_id: '12' }, '12')).toBe(true);
    expect(isFacebookTokenForApp({ is_valid: true, app_id: '13' }, '12')).toBe(false);
    expect(isFacebookTokenForApp({ is_valid: false, app_id: '12' }, '12')).toBe(false);
    expect(isFacebookTokenForApp({ is_valid: true }, '')).toBe(false);
  });
});
