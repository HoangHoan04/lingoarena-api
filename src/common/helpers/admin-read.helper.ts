/** Chỉ cần `query`, nên nhận được cả DataSource lẫn `repo.manager` đang trong transaction. */
type Queryable = { query(sql: string, params?: unknown[]): Promise<any> };

export type UserBrief = { id: string; fullName: string | null; username: string };

/** `sql` trả về các dòng `{ id, n }`, nhận danh sách id ở `$1`. */
export async function countById(
  db: Queryable,
  sql: string,
  ids: string[],
): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows: { id: string; n: string | number }[] = await db.query(sql, [ids]);
  return new Map(rows.map(row => [row.id, Number(row.n)]));
}

/** Tên người dùng cho màn quản trị. */
export async function usersById(
  db: Queryable,
  userIds: (string | null | undefined)[],
): Promise<Map<string, UserBrief>> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const rows: UserBrief[] = await db.query(
    `SELECT u.id, u.username, COALESCE(NULLIF(p."fullName", ''), p."displayName") AS "fullName"
     FROM users u LEFT JOIN user_profiles p ON p."userId" = u.id WHERE u.id = ANY($1::uuid[])`,
    [ids],
  );
  return new Map(rows.map(row => [row.id, row]));
}
