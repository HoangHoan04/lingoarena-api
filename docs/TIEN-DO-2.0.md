# Tiến độ API 2.0

Sổ để phiên sau đọc rồi làm tiếp. Hợp đồng: `docs/api-2.0.md`.

## Đã xong

- Bảng và dữ liệu gốc: migration `1788489600000` đến `1788490400000`.
- Lõi chấm 20 dạng câu: `src/modules/exercise/core` (TypeScript thuần).
- Người học A1–A12: `platform`, `account`, `learn`, `lexicon`, `memory`, `engagement`, `ai`, `billing`, `assessment`, `learning`, `classroom`.
- Quản trị phần B: `studio` (soạn, duyệt, xuất bản), `operations` (giải đấu, nhiệm vụ, AI, người dùng, hệ thống, phân tích), `billing`.
- 25 mục bổ sung cho màn quản trị cũ.
- Nội dung mở đầu tiếng Anh A1, tiếng Trung HSK 1: `src/seed/content`, nạp bằng `yarn seed:content --publish`.
- Nội dung A1, A2 theo lô (29/12/2026): 2.570 từ, 44 bộ từ, 42 chủ đề ngữ pháp, 30 đơn vị, 29 truyện. Tệp ở `src/assets/content/*.json`, nạp bằng `yarn seed:batches --publish` sau `yarn seed:content --publish`.
  - Bỏ `--publish` thì truyện và đơn vị vào hàng chờ duyệt. `--check` chỉ kiểm tệp. `--only=en-a1` chỉ nạp các lô có mã bắt đầu như vậy.
  - Chạy lại không tạo bản trùng, đứt giữa chừng thì làm tiếp, không ghi đè mục quản trị viên đã sửa. Riêng đơn vị đã nạp thì sửa trong trang soạn, đổi tệp không cập nhật.
  - Gỡ: `--remove=<mã lô>` hoặc `--remove-license="CC BY"`. Mỗi mục ghi nguồn, giấy phép và mã lô.
- Nội dung B1 (29/12/2026): 2.436 từ (mỗi từ 1 ví dụ), 16 bộ từ, 20 chủ đề ngữ pháp, 20 đơn vị, 20 truyện (7 truyện tranh).
- Nội dung B2 (29/12/2026): 2.738 từ (mỗi từ 1 ví dụ), 18 chủ đề ngữ pháp, 11 truyện. Tổng: 80 chủ đề ngữ pháp, 60 truyện. Chưa có bộ từ và đơn vị B2.
- Đề luyện thi tự soạn (29/12/2026): 6 đề TOEIC Reading 100 câu, 15 đề VSTEP Đọc 40 câu, tổng 1.200 câu, câu nào cũng có giải thích. Loại lô `exam`, cần migration `1788491100000`.
  - Đề không có hàng chờ duyệt: nạp xong là người học thấy ngay, kể cả khi bỏ `--publish`. Lệnh nạp tự thêm nhánh Reading của TOEIC và VSTEP vào cấu trúc kỳ thi nếu chưa có, nhánh quản trị viên đã nhập thì giữ nguyên.
  - `POST /user/question/practice/start` giữ các câu chung đoạn đọc đi cùng nhau, và nhận thêm `assessmentId` để luyện trọn một đề.
  - Chưa quy ra điểm TOEIC hay bậc VSTEP, chỉ báo số câu đúng. Chưa có phần nghe. Chưa có giáo viên đọc lại.
  - Nguồn: danh sách từ và cấp độ CEFR-J, phiên âm CMU, 16 truyện tranh African Storybook (CC BY, tên tác giả hiện trong trang đọc, tranh ở `public/stories` của lingoarena-customer). Nghĩa, câu ví dụ, ngữ pháp, bài học và 13 truyện còn lại do Claude soạn, chưa có giáo viên đọc lại.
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

`yarn migration:run && yarn build && node dist/seed/content --publish && node dist/seed/batches --publish`, rồi bật API như trong `.github/workflows/ci.yml` (cần `BANK_WEBHOOK_SECRET=ci-bank-secret`), sau đó `yarn test:e2e`. Chạy lại trong vòng một phút sẽ vướng giới hạn tần suất.
