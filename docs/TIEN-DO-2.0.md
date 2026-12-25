# Tiến độ API 2.0

Sổ để phiên sau đọc rồi làm tiếp. Hợp đồng: `docs/api-2.0.md`.

## Đã xong

- 46 bảng mới, migration `1788489600000` (bảng) và `1788489700000` (dữ liệu gốc: cờ, gói chưa có giá, nhiệm vụ, huy hiệu).
- Lõi chấm 20 dạng câu: `src/modules/exercise/core` (TypeScript thuần).
- Người học A1–A11: `platform`, `account`, `learn`, `lexicon`, `memory`, `engagement`, `ai`, `billing`.
- Webhook ngân hàng, VietQR, hết hạn đơn, nhắc hết hạn gói.
- Khóa tài khoản (`users.suspendedAt`) và công tắc đăng ký (`allowSignup`).

## Đang làm

- A12 (luyện thi, lỗi sai, lớp học), toàn bộ phần B (quản trị), 15 trường bổ sung cho màn quản trị cũ.
- Nội dung mở đầu tiếng Anh A1, tiếng Trung HSK 1.
- Test e2e cho luồng 2.0.

## Quyết định kỹ thuật

- Việc nền dùng cron + khóa tư vấn của PostgreSQL (`JobLockService`), không thêm BullMQ.
- Bảng khóa học mới có tiền tố `learn_` để không đụng `courses` của v1.
- Khi cờ `billing` tắt, hạn mức thi thử và trò chuyện AI theo gói chưa áp dụng, vì người dùng chưa mua được gói.
- Bỏ dấu tiếng Việt, pinyin bằng hàm SQL `la_unaccent`, không cần cài extension.
- Giá trị tự đặt, chờ chủ dự án duyệt: thưởng mốc chuỗi 7/30/60/100/200/365 ngày (mốc 14 ngày = 50 theo thiết kế), hạn thanh toán đơn 30 phút, 10 bài viết mỗi ngày.

## Chạy thử tại máy

`yarn migration:run && yarn build`, rồi bật API như trong `.github/workflows`, sau đó `yarn test:e2e`.
