# Tiến độ API 2.0

Sổ để phiên sau đọc rồi làm tiếp. Hợp đồng: `docs/api-2.0.md`.

## Đã xong

- Bảng và dữ liệu gốc: migration `1788489600000` đến `1788489900000`.
- Lõi chấm 20 dạng câu: `src/modules/exercise/core` (TypeScript thuần).
- Người học A1–A12: `platform`, `account`, `learn`, `lexicon`, `memory`, `engagement`, `ai`, `billing`, `assessment`, `learning`, `classroom`.
- Quản trị phần B: `studio` (soạn, duyệt, xuất bản), `operations` (giải đấu, nhiệm vụ, AI, người dùng, hệ thống, phân tích), `billing`.
- 25 mục bổ sung cho màn quản trị cũ.
- Nội dung mở đầu tiếng Anh A1, tiếng Trung HSK 1: `src/seed/content`, nạp bằng `yarn seed:content --publish`.
- Test e2e: `api`, `learner-v2`, `admin-v2`, `classroom-v2`.

## Chưa có hoặc chưa kiểm chứng

- Chưa chạy với dịch vụ thật: Azure Speech, AI, ngân hàng, thông báo đẩy. Mới thử bằng máy chủ giả lập hoặc chưa thử.
- Cấu trúc đề HSK mới có cấp 1, 2, 3; cấp 4, 5, 6 chưa đối chiếu được nên chưa thêm. Chưa kỳ thi nào có bảng quy đổi điểm.
- Bài nói, bài viết trong đề thi mà AI không chấm được thì chưa có màn cho giáo viên nhập điểm tay.
- Nội dung mở đầu cần giáo viên và người bản ngữ đọc lại; từ vựng chưa đối chiếu với danh sách HSK mới.
- Đăng nhập Google chưa kiểm tra `aud` của ID token.

## Quyết định kỹ thuật

- Việc nền dùng cron + khóa tư vấn của PostgreSQL (`JobLockService`), không thêm BullMQ.
- Bảng khóa học mới có tiền tố `learn_` để không đụng `courses` của v1.
- Khi cờ `billing` tắt, hạn mức thi thử và trò chuyện AI theo gói chưa áp dụng, vì người dùng chưa mua được gói.
- Bỏ dấu tiếng Việt, pinyin bằng hàm SQL `la_unaccent`, không cần cài extension.
- Giá trị tự đặt, chờ chủ dự án duyệt: thưởng mốc chuỗi 7/30/60/100/200/365 ngày (mốc 14 ngày = 50 theo thiết kế), hạn thanh toán đơn 30 phút, 10 bài viết mỗi ngày, ngưỡng nghi gian lận 1000 XP mỗi giờ, câu sai nhiều = từ 20 lượt và sai từ 50%, học viên cần chú ý = nghỉ từ 5 ngày.

## Chạy thử tại máy

`yarn migration:run && yarn build && node dist/seed/content --publish`, rồi bật API như trong `.github/workflows/ci.yml` (cần `BANK_WEBHOOK_SECRET=ci-bank-secret`), sau đó `yarn test:e2e`. Chạy lại trong vòng một phút sẽ vướng giới hạn tần suất.
