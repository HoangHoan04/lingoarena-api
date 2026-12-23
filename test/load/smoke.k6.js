/**
 * Load test với k6 (https://k6.io). Chạy trên STAGING, không chạy trên production đang có người dùng.
 *   k6 run -e API=https://api.staging.lingoarena.vn test/load/smoke.k6.js
 * Mục tiêu theo kế hoạch: 100 người dùng đồng thời, p95 < 800 ms, lỗi < 1%.
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

const API = (__ENV.API || 'http://localhost:4300').replace(/\/$/, '');

export const options = {
  stages: [
    { duration: '1m', target: 50 },
    { duration: '3m', target: 100 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<800'],
    http_req_failed: ['rate<0.01'],
  },
};

const json = { headers: { 'Content-Type': 'application/json' } };
const page = JSON.stringify({ skip: 0, take: 20, where: {} });

export default function () {
  check(http.get(`${API}/health`), { 'health 200': r => r.status === 200 });
  check(http.post(`${API}/api/user/vocabulary/decks/pagination`, page, json), {
    'decks < 500': r => r.status < 500,
  });
  check(http.post(`${API}/api/user/grammar/topics/pagination`, page, json), {
    'grammar < 500': r => r.status < 500,
  });
  sleep(1);
}
