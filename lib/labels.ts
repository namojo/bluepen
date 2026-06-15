// lib/labels.ts — GradeBand / Subject 한국어 라벨. 화면·인쇄 공통.
import type { GradeBand, Subject } from "@/lib/types";

export const GRADE_BAND_LABEL: Record<GradeBand, string> = {
  elem_high: "초등 고학년",
  mid_basic: "중등 기초",
  mid_adv: "중등 심화",
};

// 화면 배지에 친근한 보조 표현
export const GRADE_BAND_HINT: Record<GradeBand, string> = {
  elem_high: "초5~6 수준",
  mid_basic: "중1~2 수준",
  mid_adv: "중2~3 수준",
};

export const SUBJECT_LABEL: Record<Subject, string> = {
  math: "수학",
  korean: "국어",
  english: "영어",
  science: "과학",
  social: "사회",
  other: "기타",
};
