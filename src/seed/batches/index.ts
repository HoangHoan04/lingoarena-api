/**
 * Nạp nội dung theo lô từ `src/assets/content/*.json`.
 *   yarn seed:batches                    nạp mọi lô, truyện và bài học vào hàng chờ duyệt
 *   yarn seed:batches --publish          nạp và mở luôn cho người học
 *   yarn seed:batches --only=en-a1       chỉ các lô có mã bắt đầu bằng en-a1
 *   yarn seed:batches --check            chỉ kiểm tệp, không đụng cơ sở dữ liệu
 *   yarn seed:batches --remove=<mã lô>   gỡ một lô
 *   yarn seed:batches --remove-license=<giấy phép>   gỡ mọi lô theo giấy phép
 * Chạy lại không tạo bản trùng và không ghi đè mục quản trị viên đã sửa.
 */
import { NestFactory } from '@nestjs/core';
import * as dotenv from 'dotenv';
import 'extensionsjs/lib';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { addTransactionalDataSource, initializeTransactionalContext } from 'typeorm-transactional';
import { AppModule } from '../../app.module';
import { ContentBatchEntity, UserEntity } from '../../entities';
import { LexiconService } from '../../modules/lexicon/service';
import { CourseBuilderService, LibraryService, PublishService } from '../../modules/studio/service';
import { dataSource } from '../../typeorm';
import { BatchLoader } from './loader';
import { readBatches } from './read';
import { validateBatches } from './validate';

dotenv.config();
const COURSE = 'tieng-anh';

const option = (name: string) =>
  process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const has = (name: string) => process.argv.includes(`--${name}`);
const log = (line: string) => console.log(line);

async function main() {
  const batches = readBatches();
  const { errors, warnings } = validateBatches(batches);
  for (const item of warnings) log(`Cảnh báo ${item.code} · ${item.item}: ${item.message}`);
  for (const item of errors) log(`Lỗi ${item.code} · ${item.item}: ${item.message}`);
  if (errors.length) throw new Error(`${errors.length} lỗi trong tệp nội dung, chưa nạp gì`);
  log(`Đã kiểm ${batches.length} lô, ${warnings.length} cảnh báo`);
  if (has('check')) return;

  initializeTransactionalContext();
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  addTransactionalDataSource(dataSource);
  const ds = app.get<DataSource>('DATA_SOURCE', { strict: false });
  const admin = await ds.getRepository(UserEntity).findOne({
    where: { isAdmin: true, isDeleted: false },
    order: { createdAt: 'ASC' },
  });
  if (!admin) throw new Error('Chưa có tài khoản quản trị');
  const user = { id: admin.id, name: 'Nội dung theo lô', isAdmin: true };
  const loader = new BatchLoader({
    ds,
    builder: app.get(CourseBuilderService, { strict: false }),
    library: app.get(LibraryService, { strict: false }),
    publisher: app.get(PublishService, { strict: false }),
    lexicon: app.get(LexiconService, { strict: false }),
  });

  const license = option('remove-license');
  const target = option('remove');
  if (license || target) {
    const rows = await ds
      .getRepository(ContentBatchEntity)
      .findBy(license ? { license } : { code: target });
    const loaded = rows.filter(row => row.status !== 'REMOVED');
    if (!loaded.length) throw new Error('Không có lô nào khớp để gỡ');
    for (const row of loaded) {
      const { affected } = await loader.remove(row.code);
      log(`- ${row.code}: gỡ ${affected} mục`);
    }
    if (loaded.some(row => row.kind === 'unit')) {
      await loader.publishCourse(COURSE, user, 'Gỡ lô nội dung');
    }
  } else {
    const only = option('only');
    const publish = has('publish');
    const chosen = batches.filter(batch => !only || batch.code.startsWith(only));
    if (!chosen.length) throw new Error(`Không có lô nào bắt đầu bằng ${only}`);
    const before = await ds
      .getRepository(ContentBatchEntity)
      .findBy({ kind: 'unit', status: 'DONE' });
    for (const batch of chosen) await loader.load(batch, { publish, user, log });
    await loader.linkLexicon();
    const after = await ds
      .getRepository(ContentBatchEntity)
      .findBy({ kind: 'unit', status: 'DONE' });
    if (publish && after.length > before.length) {
      await loader.publishCourse(COURSE, user, 'Thêm đơn vị theo lô');
    }
  }
  await app.close();
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch(error => {
      console.error(error?.message || error);
      process.exit(1);
    });
}
