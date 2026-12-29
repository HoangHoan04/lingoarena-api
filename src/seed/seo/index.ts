/**
 * Mở trang từ vựng cho công cụ tìm kiếm.
 *   yarn seed:seo               mở cho tới khi đủ 500 từ
 *   yarn seed:seo --limit 1500  nâng lên 1500 từ, từ đã mở giữ nguyên
 * Chỉ chọn mục từ đủ kỹ (xem GOOD_WORD_SQL). Chạy lại sau mỗi lần nạp thêm từ.
 */
import * as dotenv from 'dotenv';
import 'reflect-metadata';
import { SeoService } from '../../modules/seo/service';
import { dataSource } from '../../typeorm';

dotenv.config();

async function main() {
  const at = process.argv.indexOf('--limit');
  const limit = at < 0 ? 500 : Number(process.argv[at + 1]);
  if (!Number.isInteger(limit) || limit < 1) throw new Error('--limit phải là số nguyên dương');
  await dataSource.initialize();
  const { added, total, waiting } = await new SeoService(dataSource).openWords(limit);
  console.log(
    `Mở thêm ${added.length} từ, đang mở ${total} từ. Còn ${waiting} từ đủ điều kiện đang chờ.`,
  );
  await dataSource.destroy();
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
