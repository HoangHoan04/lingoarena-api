/** `linhanh@example.com` thành `li•••@example.com`. */
export function maskEmail(email?: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf('@');
  if (at < 1) return `${email.slice(0, 2)}•••`;
  return `${email.slice(0, Math.min(2, at - 1) || 1)}•••${email.slice(at)}`;
}
