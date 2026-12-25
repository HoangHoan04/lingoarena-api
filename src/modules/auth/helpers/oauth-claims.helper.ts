const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/** Nhiều ứng dụng (web, iOS, Android) dùng chung máy chủ thì khai báo cách nhau bằng dấu phẩy. */
export function parseClientIds(raw?: string): string[] {
  return (raw || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

/**
 * Lý do từ chối token Google, null nếu hợp lệ. Token cấp cho ứng dụng khác phải bị từ chối, nếu
 * không thì chủ ứng dụng đó đăng nhập được vào tài khoản của người dùng tại đây.
 * Access token không có `iss` nên chỉ kiểm tra khi có.
 */
export function googleClaimsError(
  claims: Record<string, any> | null | undefined,
  clientIds: string[],
  nowSeconds = Date.now() / 1000,
): string | null {
  if (!claims || !clientIds.includes(String(claims.aud || ''))) return 'AUDIENCE';
  if (claims.iss && !GOOGLE_ISSUERS.includes(claims.iss)) return 'ISSUER';
  if (!(Number(claims.exp) > nowSeconds)) return 'EXPIRED';
  if (String(claims.email_verified) !== 'true') return 'EMAIL_NOT_VERIFIED';
  return null;
}

export function isFacebookTokenForApp(debug: Record<string, any> | null, appId: string): boolean {
  return Boolean(appId) && debug?.is_valid === true && String(debug.app_id) === appId;
}
