# Tiến độ API 2.0

Sổ để phiên sau đọc rồi làm tiếp. Hợp đồng: `docs/api-2.0.md`.

## Đã xong

- Bảng và dữ liệu gốc: migration `1788489600000` đến `1788490400000`.
- Lõi chấm 20 dạng câu: `src/modules/exercise/core` (TypeScript thuần).
- Người học A1–A12: `platform`, `account`, `learn`, `lexicon`, `memory`, `engagement`, `ai`, `billing`, `assessment`, `learning`, `classroom`.
- Quản trị phần B: `studio` (soạn, duyệt, xuất bản), `operations` (giải đấu, nhiệm vụ, AI, người dùng, hệ thống, phân tích), `billing`.
- 25 mục bổ sung cho màn quản trị cũ.
- Nội dung mở đầu tiếng Anh A1, tiếng Trung HSK 1: `src/seed/content`, nạp bằng `yarn seed:content --publish`.
- Mở trang từ vựng cho Google: `yarn seed:seo` (mặc định tới 500 từ, thêm `--limit` để nâng), chạy lại sau mỗi lần nạp từ. Chỉ chọn từ có phiên âm, nghĩa, trình độ, hai ví dụ và cụm từ hoặc giải nghĩa.
- Test e2e: `api`, `learner-v2`, `admin-v2`, `classroom-v2`, `arena-v2`.

## Chưa có hoặc chưa kiểm chứng

- Chưa chạy với dịch vụ thật: Azure Speech, AI, ngân hàng, thông báo đẩy. Mới thử bằng máy chủ giả lập hoặc chưa thử.
- Điểm quy đổi: chỉ IELTS Nghe và Đọc có bảng, và chỉ ở vài band tròn vì [ielts.org](https://ielts.org/organisations/ielts-for-organisations/ielts-scoring-in-detail) chỉ công bố mức trung bình. Để trống có chủ ý:
  - TOEIC: [ETS](https://ets.org/pdfs/toeic/toeic-listening-reading-score-user-guide.pdf) đổi điểm bằng thủ tục thống kê, không công bố bảng.
  - Aptis: [British Council](https://www.britishcouncil.org/sites/default/files/aptis_scoring_system_v2.1.pdf) chỉ công bố ngưỡng CEFR trên thang 0–50, không công bố cách đổi từ số câu đúng.
  - VSTEP: [Quyết định 729](https://hoatieu.vn/phap-luat/quyet-dinh-729-qd-bgddt-nam-2015-ve-dang-de-thi-danh-gia-nang-luc-su-dung-tieng-anh-tu-bac-3-den-bac-5-111605) có thang 0–10 và ngưỡng bậc, không có cách đổi từ số câu đúng.
  - HSK: tài liệu và trang chinesetest.cn không nêu cách tính điểm từng câu.
- HSK 5, 6: trang chính thức không nêu điểm đạt nên mô tả không ghi. HSK 7–9 chưa thêm.
- Người chấm chỉ đọc phần chép lời của bài nói, không nghe được bản ghi: người học mới đồng ý cho hệ thống lưu, chưa đồng ý cho người khác nghe.
- Đấu trường: thời gian trả lời do trình duyệt gửi lên, người cố ý gian lận có thể khai nhanh hơn thật.
- Nội dung mở đầu cần giáo viên và người bản ngữ đọc lại; từ vựng chưa đối chiếu với danh sách HSK mới.
- Đăng nhập Google, Facebook đã kiểm tra token đúng ứng dụng (có test cho phần xét điều kiện), chưa thử với tài khoản thật.

## Quyết định kỹ thuật

- Việc nền dùng cron + khóa tư vấn của PostgreSQL (`JobLockService`), không thêm BullMQ.
- Bảng khóa học mới có tiền tố `learn_` để không đụng `courses` của v1.
- Khi cờ `billing` tắt, hạn mức thi thử và trò chuyện AI theo gói chưa áp dụng, vì người dùng chưa mua được gói.
- Bỏ dấu tiếng Việt, pinyin bằng hàm SQL `la_unaccent`, không cần cài extension.
- Giá trị tự đặt, chờ chủ dự án duyệt: thưởng mốc chuỗi 7/30/60/100/200/365 ngày (mốc 14 ngày = 50 theo thiết kế), hạn thanh toán đơn 30 phút, 10 bài viết mỗi ngày, ngưỡng nghi gian lận 1000 XP mỗi giờ, câu sai nhiều = từ 20 lượt và sai từ 50%, học viên cần chú ý = nghỉ từ 5 ngày.

## Chạy thử tại máy

`yarn migration:run && yarn build && node dist/seed/content --publish`, rồi bật API như trong `.github/workflows/ci.yml` (cần `BANK_WEBHOOK_SECRET=ci-bank-secret`), sau đó `yarn test:e2e`. Chạy lại trong vòng một phút sẽ vướng giới hạn tần suất.
