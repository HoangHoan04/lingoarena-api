#!/usr/bin/env node
/**
 * Kiểm tra mọi route của API khi KHÔNG gửi token.
 * Route nào trả về khác 401/403/404 mà không nằm trong danh sách công khai sẽ làm script thất bại.
 *
 * Cách dùng: node scripts/audit-public-routes.mjs http://localhost:4300
 * Danh sách route lấy từ Swagger JSON (cần SWAGGER_ENABLED hoặc môi trường dev).
 */
const base = process.argv[2] || 'http://localhost:4300';
const auth = 'Basic ' + Buffer.from(`${process.env.SWAGGER_USER || 'dev'}:${process.env.SWAGGER_PASSWORD || 'devpass'}`).toString('base64');

// Route được phép gọi không cần đăng nhập (đăng ký, đăng nhập, catalog công khai...).
const PUBLIC = [
  /^GET \/health$/,
  /^GET \/$/,
  /^GET \/(favicon\.ico|socket\.io)$/,
  /^GET \/api\/(user|admin)\/auth\/get-token-id$/,
  /^GET \/api\/auth\/(google|facebook)\/callback$/,
  /^POST \/api\/(user|admin)\/auth\/(login|register|refresh-token|send-otp|verify-otp|reset-password|google-login|facebook-login|forgot-password.*|logout)$/,
  /^GET \/api\/user\/auth\/(google|facebook)(\/callback)?$/,
  /^(GET|POST) \/api\/user\/(google|facebook)-auth.*$/,
  /^(GET|POST) \/api\/user\/(vocabulary|grammar|question|course|exam|leaderboard|media|cms|content-pages?)\//,
  /^(POST \/api\/user\/assessment\/pagination|GET \/api\/user\/assessment\/by-slug\/\{slug\})$/,
  /^(GET|POST) \/api\/user\/(support|translate)(\/|$)/,
  /^(GET|POST) \/api\/user\/notify\//,
  // 2.0: cấu hình ứng dụng, danh mục khóa, từ điển, tìm kiếm, truyện, bảng giá
  /^GET \/api\/user\/(app-config|sources|search)$/,
  /^POST \/api\/user\/events$/,
  /^GET \/api\/user\/learn\/(courses|pinyin)$/,
  /^GET \/api\/user\/(dictionary|hanzi)\//,
  /^(GET \/api\/user\/stories\/\{id\}|POST \/api\/user\/stories\/pagination)$/,
  /^GET \/api\/user\/pronunciation\/ipa$/,
  /^GET \/api\/user\/seo\/words(\/\{slug\})?$/,
  /^GET \/api\/user\/billing\/plans$/,
];

const res = await fetch(`${base}/swagger-json`, { headers: { authorization: auth } });
if (!res.ok) {
  console.error(`Không lấy được /swagger-json (${res.status})`);
  process.exit(2);
}
const spec = await res.json();
const failures = [];
let checked = 0;
for (const [path, ops] of Object.entries(spec.paths)) {
  for (const method of Object.keys(ops)) {
    const key = `${method.toUpperCase()} ${path}`;
    const url = base + path.replace(/\{[^}]+\}/g, '00000000-0000-0000-0000-000000000000');
    let r;
    try {
      r = await fetch(url, {
        method: method.toUpperCase(),
        redirect: 'manual',
        headers: { 'content-type': 'application/json' },
        body: ['get', 'head'].includes(method) ? undefined : '{}',
        signal: AbortSignal.timeout(15000),
      });
    } catch (e) {
      failures.push(`ERR ${key} (${e.cause?.code || e.message})`);
      continue;
    }
    checked++;
    if ([401, 403, 404].includes(r.status)) continue;
    if (PUBLIC.some(rx => rx.test(key))) continue;
    failures.push(`${r.status} ${key}`);
  }
}
console.log(`Đã kiểm tra ${checked} route.`);
if (failures.length) {
  console.error(`Route mở không cần đăng nhập ngoài danh sách cho phép:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log('OK: không có route nhạy cảm nào mở công khai.');
