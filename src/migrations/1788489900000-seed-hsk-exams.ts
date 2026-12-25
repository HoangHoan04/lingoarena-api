import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cấu trúc đề HSK áp dụng từ 13/12/2026. Chỉ có cấp 1, 2, 3 vì mới đối chiếu được các cấp này; cấp
 * khác thêm ở trang quản trị sau khi kiểm tra. `parts` là số câu của từng phần, bỏ trống khi chưa
 * đối chiếu được. Thời gian từng phần chưa gồm vài phút điền thông tin và phiếu trả lời.
 */
type Skill = {
  code: string;
  name: string;
  nameEn: string;
  count: number;
  minutes: number;
  parts: number[];
};

const EXAMS: {
  code: string;
  name: string;
  scoreMax: number;
  sortOrder: number;
  description: string;
  skills: Skill[];
}[] = [
  {
    code: 'HSK1',
    name: 'HSK 1',
    scoreMax: 200,
    sortOrder: 11,
    description: 'Bài thi năng lực Hán ngữ cấp 1: 40 câu, 35 phút, đạt từ 120/200',
    skills: [
      {
        code: 'LISTENING',
        name: 'Nghe',
        nameEn: 'Listening',
        count: 20,
        minutes: 12,
        parts: [5, 5, 5, 5],
      },
      {
        code: 'READING',
        name: 'Đọc',
        nameEn: 'Reading',
        count: 20,
        minutes: 20,
        parts: [5, 5, 5, 5],
      },
    ],
  },
  {
    code: 'HSK2',
    name: 'HSK 2',
    scoreMax: 300,
    sortOrder: 12,
    description: 'Bài thi năng lực Hán ngữ cấp 2: 60 câu, khoảng 60 phút, đạt từ 180/300',
    skills: [
      { code: 'LISTENING', name: 'Nghe', nameEn: 'Listening', count: 25, minutes: 17, parts: [] },
      { code: 'READING', name: 'Đọc', nameEn: 'Reading', count: 25, minutes: 25, parts: [] },
      { code: 'WRITING', name: 'Viết', nameEn: 'Writing', count: 10, minutes: 10, parts: [] },
    ],
  },
  {
    code: 'HSK3',
    name: 'HSK 3',
    scoreMax: 300,
    sortOrder: 13,
    description: 'Bài thi năng lực Hán ngữ cấp 3: 70 câu, 78 phút, đạt từ 180/300',
    skills: [
      {
        code: 'LISTENING',
        name: 'Nghe',
        nameEn: 'Listening',
        count: 30,
        minutes: 23,
        parts: [10, 10, 10],
      },
      {
        code: 'READING',
        name: 'Đọc',
        nameEn: 'Reading',
        count: 30,
        minutes: 30,
        parts: [10, 10, 10],
      },
      { code: 'WRITING', name: 'Viết', nameEn: 'Writing', count: 10, minutes: 20, parts: [5, 5] },
    ],
  },
];

export class SeedHskExams1788489900000 implements MigrationInterface {
  name = 'SeedHskExams1788489900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const exam of EXAMS) {
      const [created] = await queryRunner.query(
        `INSERT INTO exam_types (code, name, "nameEn", description, "scoreMin", "scoreMax", "scoreStep", "sortOrder")
         SELECT $1::varchar, $2::varchar, $2::varchar, $3::text, 0, $4::numeric, 1, $5::int
         WHERE NOT EXISTS (SELECT 1 FROM exam_types WHERE code = $1::varchar AND "isDeleted" = false)
         RETURNING id`,
        [exam.code, exam.name, exam.description, exam.scoreMax, exam.sortOrder],
      );
      if (!created) continue;
      for (const [order, skill] of exam.skills.entries()) {
        const insert = (code: string, name: string, nameEn: string, extra: unknown[]) =>
          queryRunner.query(
            `INSERT INTO exam_structures ("examTypeId", code, name, "nameEn", "nodeType", "parentId", "partNumber", "questionCount", "sortOrder", "durationSeconds")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
            [created.id, code, name, nameEn, ...extra],
          );
        const [node] = await insert(skill.code, skill.name, skill.nameEn, [
          'SKILL',
          null,
          null,
          skill.count,
          order + 1,
          skill.minutes * 60,
        ]);
        for (const [index, count] of skill.parts.entries()) {
          const no = index + 1;
          await insert(`${skill.code}_${no}`, `${skill.name} phần ${no}`, `${skill.nameEn} ${no}`, [
            'PART',
            node.id,
            no,
            count,
            no,
            null,
          ]);
        }
      }
    }
  }

  public async down(): Promise<void> {
    // Không xoá: đề thi có thể đã tham chiếu tới các bản ghi này.
  }
}
