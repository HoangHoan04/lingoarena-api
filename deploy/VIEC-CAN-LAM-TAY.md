# Việc cần làm tay trước khi ra mắt

Code đã xong phần có thể tự động hoá. Những việc dưới đây cần chính bạn làm vì liên quan tới tài khoản, tiền, pháp lý hoặc nội dung. Làm theo thứ tự; mục nào có dấu ⏳ thì nên bắt đầu sớm vì phải chờ.

## A. Ngay bây giờ (bảo mật)

- [ ] Nếu đã từng chạy API ở bất kỳ đâu với bản cũ: đặt `ADMIN_BOOTSTRAP_PASSWORD` mới rồi chạy migration. Migration `RotateLegacyAdminPassword` sẽ thay mật khẩu `admin123@` và đăng xuất mọi phiên của admin.
- [ ] Cân nhắc chuyển repo `lingoarena-api` sang **private** (Settings > General > Danger Zone). Mật khẩu cũ đã nằm trong lịch sử Git công khai.

## B. Tài khoản và dịch vụ ⏳

- [ ] Mua tên miền, trỏ DNS về VPS (xem `deploy/README.md` mục 1).
- [ ] Thuê VPS 2 vCPU / 4 GB ở Singapore, bật backup của nhà cung cấp.
- [ ] Tạo tài khoản Cloudinary (bắt buộc).
- [ ] Tạo Google OAuth client, thêm redirect URI `https://api.<DOMAIN>/api/auth/google/callback`. ⏳ Màn hình xin quyền (OAuth consent screen) cần chuyển sang **In production** trước khi người ngoài đăng nhập được.
- [ ] Tạo OpenAI API key, **đặt giới hạn chi tiêu tháng** trong trang Billing. Đặt `AI_MONTHLY_TOKEN_LIMIT` trong `api.env` thấp hơn mức đó.
- [ ] Dịch vụ email giao dịch: Gmail App Password chỉ hợp cho thử nghiệm. Khi ra mắt nên dùng Brevo, Amazon SES hoặc Google Workspace và cấu hình SPF, DKIM, DMARC cho tên miền ⏳ (DNS mất vài giờ để có hiệu lực).
- [ ] (Tuỳ chọn) Bot Telegram để nhận cảnh báo deploy; Cloudflare R2 hoặc Backblaze B2 để lưu backup ngoài VPS.
- [ ] (Tuỳ chọn) Azure Translator hoặc Google Translate API key cho tính năng dịch (production không dùng MyMemory).

## C. GitHub

- [ ] Nếu job `docker` báo `denied: permission_denied` khi đẩy image: vào GitHub > ảnh đại diện > **Packages** > chọn package (ví dụ `lingoarena-api`) > **Package settings** > **Manage Actions access** > thêm repo cùng tên với quyền **Write**. Hoặc xoá package cũ rồi chạy lại workflow.
- [ ] Settings > Actions > General > Workflow permissions: chọn **Read and write permissions** cho cả 3 repo.
- [ ] Thêm secret `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` cho cả 3 repo.
- [ ] Thêm variable `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_OPERATOR_NAME` (customer) và `VITE_API_URL` (admin).
- [ ] Trên VPS: `docker login ghcr.io` bằng token chỉ có quyền `read:packages` (hoặc đổi các package sang Public).

## D. Triển khai

- [ ] Làm theo `deploy/README.md` mục 2 → 7.
- [ ] Đăng nhập Admin, đổi mật khẩu admin.
- [ ] Đặt cron backup và **thử khôi phục một lần** (`scripts/restore.sh`) trên dữ liệu thử.
- [ ] Thêm giám sát uptime (UptimeRobot) cho 3 địa chỉ.
- [ ] Chạy load test trên staging: `k6 run -e API=https://api.<staging> test/load/smoke.k6.js`.

## E. Nội dung (chỉ bạn làm được)

Trang người học sẽ trống cho tới khi có nội dung. Nhập qua Admin:

- [ ] 1 bài placement test, slug `placement-toeic`
- [ ] 10 bộ từ vựng, 20 chủ điểm ngữ pháp
- [ ] 5 bài đọc, 5 bài nghe YouTube
- [ ] 1 đề thi thử cho mỗi loại TOEIC, IELTS, VSTEP, Aptis
- [ ] 1 khoá học
- [ ] 3 nhân vật AI (Hội thoại > Persona), có câu chào `welcomeMessage`

Lưu ý bản quyền: tự biên soạn hoặc dùng nguồn có giấy phép; không chép đề của ETS, IDP, British Council.

## F. Pháp lý

- [ ] Đọc lại trang **Quyền riêng tư**, **Điều khoản**, **Quy chế hoạt động** (Customer, thư mục `src/app/[locale]/(public)/`). Nội dung viết theo đúng những gì hệ thống đang xử lý, nhưng chưa qua luật sư. Nên nhờ người có chuyên môn rà theo quy định bảo vệ dữ liệu cá nhân hiện hành của Việt Nam.
- [ ] Đặt `NEXT_PUBLIC_OPERATOR_NAME` là tên cá nhân/hộ kinh doanh/công ty vận hành thật.
- [ ] Nếu thu tiền (v1.1): cần đăng ký hộ kinh doanh hoặc doanh nghiệp, và tài khoản ngân hàng nhận tiền.

## G. Kiểm thử trước khi công bố

- [ ] Chạy kịch bản smoke test 7 bước trong tài liệu kế hoạch trên production.
- [ ] Mời 20–30 người dùng thử, thu phản hồi.
- [ ] Kiểm tra email OTP vào hộp thư chính của Gmail và Outlook (không vào spam).
