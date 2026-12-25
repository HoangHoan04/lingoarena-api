/** Biểu thức SQL xếp một lượt trả lời (`answer_events`) vào kỹ năng. */
export const SKILL_BY_TYPE = `CASE
  WHEN "exerciseType" IN ('E06','E07','E14','E15') THEN 'LISTENING'
  WHEN "exerciseType" IN ('E10','E11') THEN 'SPEAKING'
  WHEN "exerciseType" IN ('E16','E17','E20') THEN 'WRITING'
  WHEN "exerciseType" IN ('E12','E13') THEN 'READING'
  WHEN "exerciseType" IN ('E03','E04','E05','E08') THEN 'GRAMMAR'
  ELSE 'VOCABULARY' END`;
