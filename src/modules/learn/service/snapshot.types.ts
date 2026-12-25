import { Exercise } from '../../exercise/core';

export type SnapshotLesson = {
  id: string;
  order: number;
  title: string;
  type: string;
  xpReward: number;
  exercises: Exercise[];
};
export type SnapshotUnit = {
  id: string;
  /** Số thứ tự trong cả khóa, bắt đầu từ 1. */
  order: number;
  title: string;
  canDo: string;
  tips: Record<string, any>[];
  itemIds: string[];
  lessons: SnapshotLesson[];
};
export type SnapshotSection = {
  id: string;
  order: number;
  levelCode: string;
  title: string;
  description: string;
  units: SnapshotUnit[];
};
export type CourseSnapshot = {
  course: {
    id: string;
    slug: string;
    title: string;
    description: string;
    fromLang: string;
    toLang: 'en' | 'zh-Hans';
    levelFramework: string;
    levels: string[];
    unitCount: number;
  };
  sections: SnapshotSection[];
};

export const unitsOf = (snapshot: CourseSnapshot) =>
  snapshot.sections.flatMap(section => section.units);
export const sectionOf = (snapshot: CourseSnapshot, unitId: string) =>
  snapshot.sections.find(section => section.units.some(unit => unit.id === unitId));
