import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dữ liệu nền bắt buộc để hệ thống chạy được (không phải nội dung học).
 * Chạy lại nhiều lần không tạo bản ghi trùng.
 */
const ROLES = [
  { code: 'student', name: 'Học viên', nameEn: 'Student', description: 'Người học trên hệ thống' },
  {
    code: 'teacher',
    name: 'Giáo viên',
    nameEn: 'Teacher',
    description: 'Quản lý lớp học, chấm bài',
  },
];

const EXAM_TYPES = [
  {
    code: 'TOEIC',
    name: 'TOEIC',
    description: 'Bài thi tiếng Anh giao tiếp quốc tế (Listening & Reading)',
    scoreMin: 10,
    scoreMax: 990,
    scoreStep: 5,
    sortOrder: 1,
  },
  {
    code: 'IELTS',
    name: 'IELTS',
    description: 'Hệ thống kiểm tra tiếng Anh quốc tế, thang band 0–9',
    scoreMin: 0,
    scoreMax: 9,
    scoreStep: 0.5,
    sortOrder: 2,
  },
  {
    code: 'VSTEP',
    name: 'VSTEP',
    description: 'Khung năng lực ngoại ngữ 6 bậc dùng cho Việt Nam (bậc 3–5)',
    scoreMin: 0,
    scoreMax: 10,
    scoreStep: 0.5,
    sortOrder: 3,
  },
  {
    code: 'APTIS',
    name: 'Aptis',
    description: 'Bài thi tiếng Anh của Hội đồng Anh, quy đổi theo CEFR',
    scoreMin: 0,
    scoreMax: 250,
    scoreStep: 1,
    sortOrder: 4,
  },
];

export class SeedBaseData1788489500000 implements MigrationInterface {
  name = 'SeedBaseData1788489500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const role of ROLES) {
      await queryRunner.query(
        `INSERT INTO roles (code, name, "nameEn", description, "isSystem", "permissionCodes", "createdAt", "updatedAt", "isDeleted")
         SELECT $1::varchar, $2::varchar, $3::varchar, $4::text, true, '[]'::jsonb, NOW(), NOW(), false
         WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = $1::varchar AND "isDeleted" = false)`,
        [role.code, role.name, role.nameEn, role.description],
      );
    }

    for (const t of EXAM_TYPES) {
      await queryRunner.query(
        `INSERT INTO exam_types (code, name, "nameEn", description, "scoreMin", "scoreMax", "scoreStep", "sortOrder")
         SELECT $1::varchar, $2::varchar, $2::varchar, $3::text, $4::numeric, $5::numeric, $6::numeric, $7::int
         WHERE NOT EXISTS (SELECT 1 FROM exam_types WHERE code = $1::varchar AND "isDeleted" = false)`,
        [t.code, t.name, t.description, t.scoreMin, t.scoreMax, t.scoreStep, t.sortOrder],
      );
    }
  }

  public async down(): Promise<void> {
    // Không xoá: dữ liệu khác có thể đã tham chiếu tới các bản ghi này.
  }
}
