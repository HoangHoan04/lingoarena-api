/**
 * Nạp nội dung mở đầu (tiếng Anh A1, tiếng Trung HSK 1).
 *   yarn seed:content             nạp rồi gửi vào hàng chờ duyệt
 *   yarn seed:content --publish   nạp, coi như đã duyệt và xuất bản ngay
 * Khóa đã có (trùng đường dẫn) thì bỏ qua, không ghi đè.
 */
import { NestFactory } from '@nestjs/core';
import * as dotenv from 'dotenv';
import 'extensionsjs/lib';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { addTransactionalDataSource, initializeTransactionalContext } from 'typeorm-transactional';
import { ExerciseEntity, LearnCourseEntity, UserEntity } from '../../entities';
import { AppModule } from '../../app.module';
import { CourseBuilderService, LibraryService, PublishService } from '../../modules/studio/service';
import { dataSource } from '../../typeorm';
import { EN_A1 } from './en-a1';
import { importUnitItems, seedUnit } from './seed-unit';
import { SeedCourse } from './types';
import { ZH_HSK1 } from './zh-hsk1';

dotenv.config();
const SOURCE = 'LingoArena';
const isPublish = process.argv.includes('--publish');

async function seedCourse(
  seed: SeedCourse,
  user: any,
  services: {
    ds: DataSource;
    builder: CourseBuilderService;
    library: LibraryService;
    publisher: PublishService;
  },
) {
  const { ds, builder, publisher } = services;
  if (await ds.getRepository(LearnCourseEntity).existsBy({ slug: seed.slug, isDeleted: false })) {
    console.log(`Bỏ qua ${seed.name}: đã có khóa này`);
    return;
  }
  await importUnitItems(
    services,
    seed,
    seed.sections.flatMap(section => section.units),
    seed.level,
    { source: SOURCE, license: 'Nội bộ' },
    user,
  );

  const course = await builder.saveCourse(seed, user);
  let count = 0;
  for (const section of seed.sections) {
    const { id: sectionId } = await builder.saveSection({ ...section, courseId: course.id }, user);
    for (const unit of section.units) {
      const made = await seedUnit(services, seed, unit, sectionId, user);
      count += made.count;
      if (!isPublish) await builder.submit('unit', made.unitId, user);
    }
  }
  if (isPublish) {
    await ds
      .getRepository(ExerciseEntity)
      .update({ courseId: course.id, isDeleted: false }, { status: 'APPROVED' });
    await publisher.publish(course.id, { note: 'Nội dung mở đầu' }, user);
  }
  console.log(`${seed.name}: ${count} câu, ${isPublish ? 'đã xuất bản' : 'đang chờ duyệt'}`);
}

async function main() {
  initializeTransactionalContext();
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  addTransactionalDataSource(dataSource);
  const ds = app.get<DataSource>('DATA_SOURCE', { strict: false });
  const admin = await ds.getRepository(UserEntity).findOne({
    where: { isAdmin: true, isDeleted: false },
    order: { createdAt: 'ASC' },
  });
  if (!admin) throw new Error('Chưa có tài khoản quản trị');
  const user = { id: admin.id, name: 'Nội dung mở đầu', isAdmin: true };
  const services = {
    ds,
    builder: app.get(CourseBuilderService, { strict: false }),
    library: app.get(LibraryService, { strict: false }),
    publisher: app.get(PublishService, { strict: false }),
  };
  for (const seed of [EN_A1, ZH_HSK1]) await seedCourse(seed, user, services);
  await app.close();
}

main()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error);
    process.exit(1);
  });
