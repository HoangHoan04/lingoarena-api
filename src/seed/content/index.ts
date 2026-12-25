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
import { toPinyin } from '../../modules/lexicon/service';
import { dataSource } from '../../typeorm';
import { buildLessons } from './builder';
import { EN_A1 } from './en-a1';
import { SeedCourse } from './types';
import { HANZI, ZH_HSK1 } from './zh-hsk1';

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
  const { ds, builder, library, publisher } = services;
  if (await ds.getRepository(LearnCourseEntity).existsBy({ slug: seed.slug, isDeleted: false })) {
    console.log(`Bỏ qua ${seed.name}: đã có khóa này`);
    return;
  }
  const rows: Record<string, any>[] = [];
  for (const unit of seed.sections.flatMap(section => section.units)) {
    for (const [key, ipa, vi, pos] of unit.words) {
      const sample = unit.sentences.find(([text]) =>
        text.replace(/\s+/g, '').toLowerCase().includes(key.replace(/\s+/g, '').toLowerCase()),
      );
      const text = sample && (seed.toLang === 'en' ? sample[0] : sample[0].replace(/\s+/g, ''));
      rows.push({
        kind: 'word',
        key,
        data: {
          ...(seed.toLang === 'en' ? { ipa } : { pinyin: toPinyin(key) }),
          pos,
          examples: text ? [{ text, reading: toPinyin(text), translation: sample[1] }] : [],
        },
        translations: { vi },
      });
    }
    for (const [text, vi] of unit.sentences) {
      const key = seed.toLang === 'en' ? text : text.replace(/\s+/g, '');
      rows.push({ kind: 'sentence', key, translations: { vi } });
    }
  }
  if (seed.toLang === 'zh-Hans') {
    for (const [key, vi, hanViet, strokes, radical, components, confusables] of HANZI) {
      rows.push({
        kind: 'char',
        key,
        data: { hanViet, strokes, radical, components, confusables },
        translations: { vi },
      });
    }
  }
  const common = { language: seed.toLang, level: seed.level, source: SOURCE, license: 'Nội bộ' };
  const imported = await library.importItems(
    rows.map(row => ({ ...common, ...row })),
    user,
  );
  if (imported.errors.length) throw new Error(JSON.stringify(imported.errors.slice(0, 5)));
  const itemRows = await ds.query(
    `SELECT id, key FROM learning_items WHERE language = $1 AND kind = 'word' AND "isDeleted" = false AND "ownerUserId" IS NULL`,
    [seed.toLang],
  );
  const itemId = new Map<string, string>(itemRows.map((row: any) => [row.key, row.id]));

  const course = await builder.saveCourse(seed, user);
  let count = 0;
  for (const section of seed.sections) {
    const { id: sectionId } = await builder.saveSection({ ...section, courseId: course.id }, user);
    for (const unit of section.units) {
      const { id: unitId } = await builder.saveUnit(
        {
          sectionId,
          name: unit.name,
          canDo: unit.canDo,
          grammarTip: { blocks: unit.tips },
          itemIds: unit.words.map(word => itemId.get(word[0])),
        },
        user,
      );
      for (const lesson of buildLessons(seed, unit)) {
        const { id: lessonId } = await builder.saveLesson({ ...lesson, unitId }, user);
        for (const { words, ...exercise } of lesson.exercises) {
          await builder.saveExercise(
            { ...exercise, lessonId, itemIds: words.map(word => itemId.get(word)) },
            user,
          );
          count++;
        }
      }
      if (!isPublish) await builder.submit('unit', unitId, user);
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
