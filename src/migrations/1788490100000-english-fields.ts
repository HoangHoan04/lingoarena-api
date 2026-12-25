import { MigrationInterface, QueryRunner } from 'typeorm';

const COLUMNS: [table: string, column: string, type: string][] = [
  ['taxonomies', 'descriptionEn', 'text'],
  ['assessments', 'titleEn', 'varchar(255)'],
  ['assessments', 'descriptionEn', 'text'],
  ['achievements', 'nameEn', 'varchar(255)'],
  ['achievements', 'descriptionEn', 'text'],
  ['question_groups', 'instructionsEn', 'text'],
  ['questions', 'instructionsEn', 'text'],
  ['vocabulary_decks', 'descriptionEn', 'text'],
];

/** Các trường tiếng Anh mà form quản trị đã gửi nhưng trước đây không có chỗ lưu. */
export class EnglishFields1788490100000 implements MigrationInterface {
  name = 'EnglishFields1788490100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column, type] of COLUMNS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "${column}" ${type}`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of COLUMNS) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "${column}"`);
    }
  }
}
