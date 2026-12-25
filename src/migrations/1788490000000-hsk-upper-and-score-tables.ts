import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cấu trúc HSK 4, 5, 6 và các phần của HSK 2 theo tài liệu "新版HSK（1-6级）考试结构与样题示例" của 汉考国际
 * (12/2025), thời gian và điểm theo trang chinesetest.cn/HSK/<cấp>. Trang của cấp 5, 6 không nêu điểm đạt nên
 * mô tả cũng không nêu.
 */
type Skill = [
  code: string,
  name: string,
  nameEn: string,
  count: number,
  minutes: number,
  parts: number[],
];

const EXAMS: { code: string; name: string; description: string; skills: Skill[] }[] = [
  {
    code: 'HSK4',
    name: 'HSK 4',
    description: 'Bài thi năng lực Hán ngữ cấp 4: 70 câu, 80 phút, đạt từ 180/300',
    skills: [
      ['LISTENING', 'Nghe', 'Listening', 32, 20, [14, 18]],
      ['READING', 'Đọc', 'Reading', 32, 30, [10, 15, 7]],
      ['WRITING', 'Viết', 'Writing', 6, 25, [5, 1]],
    ],
  },
  {
    code: 'HSK5',
    name: 'HSK 5',
    description: 'Bài thi năng lực Hán ngữ cấp 5: 72 câu, 105 phút, điểm tối đa 300',
    skills: [
      ['LISTENING', 'Nghe', 'Listening', 35, 25, [19, 16]],
      ['READING', 'Đọc', 'Reading', 35, 35, [10, 10, 15]],
      ['WRITING', 'Viết', 'Writing', 2, 40, [1, 1]],
    ],
  },
  {
    code: 'HSK6',
    name: 'HSK 6',
    description: 'Bài thi năng lực Hán ngữ cấp 6: 82 câu, 120 phút, điểm tối đa 300',
    skills: [
      ['LISTENING', 'Nghe', 'Listening', 40, 30, [8, 20, 12]],
      ['READING', 'Đọc', 'Reading', 40, 40, [10, 10, 20]],
      ['WRITING', 'Viết', 'Writing', 2, 45, [1, 1]],
    ],
  },
];

const HSK2_PARTS: Record<string, number[]> = {
  LISTENING: [5, 10, 10],
  READING: [5, 5, 10, 5],
  WRITING: [5, 5],
};

/**
 * IELTS chỉ công bố số câu đúng trung bình của vài band tròn, từng đề có thể lệch chút ít. TOEIC, Aptis,
 * VSTEP và HSK không công bố bảng đổi từ số câu đúng nên không có bảng ở đây.
 */
const IELTS_SCHEMA = {
  sourceUrl: 'https://ielts.org/organisations/ielts-for-organisations/ielts-scoring-in-detail',
  isApproximate: true,
  sections: {
    LISTENING: {
      questionCount: 40,
      marks: [
        [16, 5],
        [23, 6],
        [30, 7],
        [35, 8],
      ],
    },
    READING_ACADEMIC: {
      questionCount: 40,
      marks: [
        [15, 5],
        [23, 6],
        [30, 7],
        [35, 8],
      ],
    },
    READING_GENERAL: {
      questionCount: 40,
      marks: [
        [15, 4],
        [23, 5],
        [30, 6],
        [35, 7],
      ],
    },
  },
};

export class HskUpperAndScoreTables1788490000000 implements MigrationInterface {
  name = 'HskUpperAndScoreTables1788490000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [index, exam] of EXAMS.entries()) {
      const [created] = await queryRunner.query(
        `INSERT INTO exam_types (code, name, "nameEn", description, "scoreMin", "scoreMax", "scoreStep", "sortOrder")
         SELECT $1::varchar, $2::varchar, $2::varchar, $3::text, 0, 300, 1, $4::int
         WHERE NOT EXISTS (SELECT 1 FROM exam_types WHERE code = $1::varchar AND "isDeleted" = false)
         RETURNING id`,
        [exam.code, exam.name, exam.description, 14 + index],
      );
      if (!created) continue;
      for (const [order, [code, name, nameEn, count, minutes, parts]] of exam.skills.entries()) {
        const [node] = await queryRunner.query(
          `INSERT INTO exam_structures ("examTypeId", code, name, "nameEn", "nodeType", "questionCount", "sortOrder", "durationSeconds")
           VALUES ($1, $2, $3, $4, 'SKILL', $5, $6, $7) RETURNING id`,
          [created.id, code, name, nameEn, count, order + 1, minutes * 60],
        );
        await this.addParts(queryRunner, created.id, { id: node.id, code, name, nameEn }, parts);
      }
    }

    const skills = await queryRunner.query(
      `SELECT x.id, x.code, x.name, x."nameEn", x."examTypeId" FROM exam_structures x
       JOIN exam_types t ON t.id = x."examTypeId"
       WHERE t.code = 'HSK2' AND t."isDeleted" = false AND x."nodeType" = 'SKILL' AND x."isDeleted" = false
         AND NOT EXISTS (SELECT 1 FROM exam_structures c WHERE c."examTypeId" = t.id AND c."nodeType" <> 'SKILL')`,
    );
    for (const skill of skills) {
      await this.addParts(queryRunner, skill.examTypeId, skill, HSK2_PARTS[skill.code] || []);
    }

    await queryRunner.query(
      `UPDATE exam_types SET "scoreSchema" = $1::jsonb
       WHERE code = 'IELTS' AND "isDeleted" = false AND ("scoreSchema" IS NULL OR "scoreSchema" = '{}'::jsonb)`,
      [JSON.stringify(IELTS_SCHEMA)],
    );
  }

  private async addParts(
    queryRunner: QueryRunner,
    examTypeId: string,
    skill: { id: string; code: string; name: string; nameEn?: string },
    parts: number[],
  ) {
    for (const [index, count] of parts.entries()) {
      const no = index + 1;
      await queryRunner.query(
        `INSERT INTO exam_structures ("examTypeId", code, name, "nameEn", "nodeType", "parentId", "partNumber", "questionCount", "sortOrder")
         VALUES ($1, $2, $3, $4, 'PART', $5, $6, $7, $6)`,
        [
          examTypeId,
          `${skill.code}_${no}`,
          `${skill.name} phần ${no}`,
          `${skill.nameEn || skill.code} ${no}`,
          skill.id,
          no,
          count,
        ],
      );
    }
  }

  public async down(): Promise<void> {
    // Không xoá: đề thi có thể đã tham chiếu tới các bản ghi này.
  }
}
