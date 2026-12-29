import { Column, Entity, Index } from 'typeorm';
import { ContentBaseEntity, PrimaryBaseEntity } from '../base.entity';

/**
 * Nội dung khóa học 2.0 (khóa → chặng → đơn vị → bài → câu).
 * Tiền tố `learn_` vì `courses`, `course_sections`, `lessons` là khóa học video của v1.
 * Người học không đọc các bảng này trực tiếp mà đọc ảnh chụp trong `learn_course_versions`.
 */
@Entity('learn_courses')
@Index('uq_learn_courses_slug_alive', ['slug'], { unique: true, where: '"isDeleted" = false' })
export class LearnCourseEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 100 })
  slug: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 10, default: 'vi' })
  fromLang: string;

  @Column({ type: 'varchar', length: 10 })
  toLang: string;

  @Column({ type: 'varchar', length: 10 })
  levelFramework: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  /** DRAFT khi chưa xuất bản lần nào, PUBLISHED khi đã có bản cho người học. */
  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: string;
}

@Entity('learn_sections')
@Index('idx_learn_sections_course', ['courseId', 'sortOrder'])
export class LearnSectionEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 20 })
  levelCode: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;
}

@Entity('learn_units')
@Index('idx_learn_units_section', ['sectionId', 'sortOrder'])
@Index('idx_learn_units_course', ['courseId'])
export class LearnUnitEntity extends ContentBaseEntity {
  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'uuid' })
  sectionId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  levelCode?: string;

  @Column({ type: 'text', nullable: true })
  canDo?: string;

  /** `{ blocks: TipBlock[] }` */
  @Column({ type: 'jsonb', nullable: true })
  grammarTip?: Record<string, any>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  itemIds: string[];

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: string;
}

@Entity('learn_lessons')
@Index('idx_learn_lessons_unit', ['unitId', 'sortOrder'])
@Index('idx_learn_lessons_course', ['courseId'])
export class LearnLessonEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'uuid' })
  unitId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'NEW' })
  lessonType: string;

  @Column({ type: 'int', default: 10 })
  xpReward: number;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: string;
}

/** Câu bài tập E01–E20. `payload` lưu dạng soạn của trang quản trị. */
@Entity('exercises')
@Index('idx_exercises_lesson', ['lessonId', 'sortOrder'])
@Index('idx_exercises_course', ['courseId'])
export class ExerciseEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'uuid' })
  lessonId: string;

  @Column({ type: 'varchar', length: 5 })
  type: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  itemIds: string[];

  @Column({ type: 'int', default: 1 })
  difficulty: number;

  @Column({ type: 'text', nullable: true })
  hint?: string;

  @Column({ type: 'text', nullable: true })
  explanationVi?: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: string;

  /** EDITOR hoặc AI: nguồn tạo câu. */
  @Column({ type: 'varchar', length: 20, default: 'EDITOR' })
  source: string;
}

/** Ảnh chụp bất biến của khóa khi xuất bản. Người học luôn đọc từ đây. */
@Entity('learn_course_versions')
@Index('uq_learn_course_versions_no', ['courseId', 'versionNo'], { unique: true })
@Index('idx_learn_course_versions_status', ['courseId', 'status'])
export class LearnCourseVersionEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'int' })
  versionNo: number;

  @Column({ type: 'jsonb', select: false })
  snapshot: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  note?: string;

  @Column({ type: 'int', default: 0 })
  changeCount: number;

  /** LIVE | ROLLOUT | SUPERSEDED */
  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ type: 'int', default: 100 })
  rolloutPercent: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  publishedByName?: string;

  @Column({ type: 'timestamptz' })
  publishedAt: Date;
}

/** Mục kiến thức dùng chung hai ngôn ngữ, là đơn vị của lịch ôn. */
@Entity('learning_items')
@Index('uq_learning_items_key', ['language', 'kind', 'key'], {
  unique: true,
  where: '"isDeleted" = false AND "ownerUserId" IS NULL',
})
@Index('idx_learning_items_owner', ['ownerUserId'])
@Index('idx_learning_items_legacy', ['legacyVocabularyId'])
export class LearningItemEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 10 })
  language: string;

  /** word | char | grammar | sentence | sound */
  @Column({ type: 'varchar', length: 20 })
  kind: string;

  @Column({ type: 'varchar', length: 255 })
  key: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  reading?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  level?: string;

  @Column({ type: 'text' })
  meaningVi: string;

  @Column({ type: 'text', nullable: true })
  meaningEn?: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  data: Record<string, any>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  audioUrls: string[];

  @Column({ type: 'varchar', length: 255, nullable: true })
  source?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  license?: string;

  /** Chuỗi không dấu để tìm: từ, pinyin không thanh, nghĩa tiếng Việt. */
  @Column({ type: 'text', default: '' })
  searchText: string;

  /** Mục sinh từ từ điển v1. */
  @Column({ type: 'uuid', nullable: true })
  legacyVocabularyId?: string;

  /** Có giá trị khi là từ riêng trong sổ tay của một người học. */
  @Column({ type: 'uuid', nullable: true })
  ownerUserId?: string;
}

@Entity('hanzi_characters')
@Index('uq_hanzi_characters_char', ['char'], { unique: true })
export class HanziCharacterEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 4 })
  char: string;

  @Column({ type: 'varchar', length: 50 })
  pinyin: string;

  @Column({ type: 'text', nullable: true })
  meaningVi?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  hanViet?: string;

  @Column({ type: 'int', nullable: true })
  strokeCount?: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  radical?: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  components: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  confusables: string[];

  @Column({ type: 'varchar', length: 50, nullable: true })
  decomposition?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  level?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  source?: string;
}

@Entity('graded_stories')
@Index('idx_graded_stories_lang', ['language', 'level', 'status'])
export class GradedStoryEntity extends ContentBaseEntity {
  @Column({ type: 'varchar', length: 10 })
  language: string;

  @Column({ type: 'varchar', length: 20 })
  level: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  titleVi?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  icon?: string;

  @Column({ type: 'int', default: 3 })
  minutes: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  pages: Record<string, any>[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  questions: Record<string, any>[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  itemIds: string[];

  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: string;

  @Column({ type: 'timestamptz', nullable: true })
  nativeApprovedAt?: Date;

  /** Tác giả, họa sĩ: giấy phép CC bắt buộc hiện cho người đọc. */
  @Column({ type: 'text', nullable: true })
  credit?: string;

  @Column({ type: 'text', nullable: true })
  sourceUrl?: string;
}

/** Sổ ghi các lô nội dung đã nạp bằng `yarn seed:batches`. */
@Entity('content_batches')
@Index('uq_content_batches_code', ['code'], { unique: true })
export class ContentBatchEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 100 })
  code: string;

  /** vocabulary | deck | grammar | unit | story */
  @Column({ type: 'varchar', length: 20 })
  kind: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 255 })
  source: string;

  @Column({ type: 'varchar', length: 100 })
  license: string;

  /** Mã băm của tệp lô: tệp đổi thì lần sau nạp lại từ đầu. */
  @Column({ type: 'varchar', length: 64 })
  checksum: string;

  @Column({ type: 'int', default: 0 })
  totalRows: number;

  /** Số dòng đã xử lý, cũng là chỗ làm tiếp khi đứt giữa chừng. */
  @Column({ type: 'int', default: 0 })
  doneRows: number;

  /** Dòng bỏ qua vì đã có mục nhập tay hoặc mục đã được quản trị viên sửa. */
  @Column({ type: 'int', default: 0 })
  skippedRows: number;

  /** RUNNING | DONE | FAILED | REMOVED */
  @Column({ type: 'varchar', length: 20, default: 'RUNNING' })
  status: string;

  @Column({ type: 'text', nullable: true })
  error?: string;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt?: Date;
}

@Entity('content_reviews')
@Index('idx_content_reviews_status', ['status', 'submittedAt'])
@Index('idx_content_reviews_target', ['targetType', 'targetId'])
export class ContentReviewEntity extends PrimaryBaseEntity {
  /** exercise | unit | story | item */
  @Column({ type: 'varchar', length: 20 })
  targetType: string;

  @Column({ type: 'uuid' })
  targetId: string;

  @Column({ type: 'uuid', nullable: true })
  courseId?: string;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  location?: string;

  @Column({ type: 'varchar', length: 5, nullable: true })
  exerciseType?: string;

  /** EDITOR | AI | LEARNER */
  @Column({ type: 'varchar', length: 20, default: 'EDITOR' })
  source: string;

  /** PENDING | CHANGES_REQUESTED | APPROVED | REPORTED */
  @Column({ type: 'varchar', length: 20, default: 'PENDING' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  submittedById?: string;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  submittedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewedById?: string;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt?: Date;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  comments: { author: string; authorId?: string; body: string; createdAt: string }[];
}

@Entity('content_audios')
@Index('uq_content_audios_text', ['courseId', 'lang', 'voice', 'textHash'], { unique: true })
@Index('idx_content_audios_status', ['status'])
export class ContentAudioEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'varchar', length: 40 })
  textHash: string;

  @Column({ type: 'varchar', length: 10 })
  lang: string;

  @Column({ type: 'varchar', length: 50 })
  voice: string;

  @Column({ type: 'text', nullable: true })
  audioUrl?: string;

  /** MISSING | REVIEW | OK | REJECTED */
  @Column({ type: 'varchar', length: 20, default: 'MISSING' })
  status: string;

  @Column({ type: 'text', nullable: true })
  note?: string;
}

@Entity('ai_draft_jobs')
@Index('idx_ai_draft_jobs_status', ['status', 'runAfter'])
export class AiDraftJobEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  unitId: string;

  @Column({ type: 'uuid' })
  lessonId: string;

  @Column({ type: 'jsonb' })
  counts: Record<string, number>;

  @Column({ type: 'text', nullable: true })
  note?: string;

  @Column({ type: 'varchar', length: 20, default: 'QUEUED' })
  status: string;

  @Column({ type: 'text', nullable: true })
  error?: string;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  runAfter: Date;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  items: Record<string, any>[];
}
