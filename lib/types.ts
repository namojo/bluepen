// lib/types.ts
// ─────────────────────────────────────────────────────────────────────────────
// solver-architect 의 02_solver_engine.md §1 "확정 JSON 출력 스키마(계약)" 의 1:1 TS 표현.
// 이 파일이 backend(응답) · frontend(소비) · print(매핑) 의 단일 계약이다.
// 필드명/타입/enum 을 임의로 바꾸지 말 것 — 변경은 solver-architect 통지 후에만.
// ─────────────────────────────────────────────────────────────────────────────

// 학년대 — 3단계 고정 (grade-level-pedagogy)
export type GradeBand = "elem_high" | "mid_basic" | "mid_adv";

// 과목 — MVP는 math 보장, 그 외는 풀이만
export type Subject =
  | "math"
  | "korean"
  | "english"
  | "science"
  | "social"
  | "other";

// 오개념 유형 태그 — 유사문제 표적 결선 + 진도(S6) 집계 키. enum 고정.
export type MisconceptionTag =
  | "fraction_add_denominator" // 분모끼리 더함
  | "fraction_common_denom" // 통분 누락/오류
  | "sign_error" // 부호 실수
  | "order_of_operations" // 연산 순서
  | "unit_conversion" // 단위 환산
  | "carry_borrow" // 받아올림/내림
  | "equation_transpose" // 이항 부호
  | "decimal_place" // 소수점 자리
  | "ratio_proportion" // 비/비례 설정
  | "geometry_formula" // 도형 공식 적용
  | "misread_problem" // 문제 오독
  | "calculation_slip" // 단순 계산 실수
  | "other"; // 위에 없음(설명은 misconception에)

// 모든 MisconceptionTag 값 — 모델 출력 검증/정규화용 런타임 배열.
export const MISCONCEPTION_TAGS: readonly MisconceptionTag[] = [
  "fraction_add_denominator",
  "fraction_common_denom",
  "sign_error",
  "order_of_operations",
  "unit_conversion",
  "carry_borrow",
  "equation_transpose",
  "decimal_place",
  "ratio_proportion",
  "geometry_formula",
  "misread_problem",
  "calculation_slip",
  "other",
] as const;

export const GRADE_BANDS: readonly GradeBand[] = [
  "elem_high",
  "mid_basic",
  "mid_adv",
] as const;

export const SUBJECTS: readonly Subject[] = [
  "math",
  "korean",
  "english",
  "science",
  "social",
  "other",
] as const;

// 단계별 풀이 한 줄
export interface SolutionStep {
  n: number; // 1부터. 화면/인쇄 순서.
  explain: string; // 쉬운 말 설명(grade_band 어휘 기준). 한국어.
  math?: string | null; // 선택적 수식(LaTeX). 없으면 null.
}

// ── 단계 1 — 인식 결과 (/api/recognize 응답) ────────────────────────────────

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
} // 0~1 정규화(원본 이미지 비율 기준)

export interface RecognizedProblem {
  id: string; // "p1","p2" ... 사진 내 문제 식별자
  number_label: string | null; // 학습지에 인쇄된 문항번호. 없으면 null.
  text: string; // 문제 본문(수식 LaTeX 인라인 가능). 한국어.
  math_latex: string | null; // 핵심 수식만 따로. 없으면 null.
  has_figure: boolean; // 도형/그래프/표 포함 여부
  figure_description: string | null; // 도형 텍스트 묘사(인쇄 흑백 보조). 없으면 null.
  student_answer: string | null; // 아이 손글씨 답. 감지 못하면 null.
  student_answer_confidence: number; // 0~1. 손글씨 판독 확신도. null이면 0.
  recognition_confidence: number; // 0~1. 이 문제 본문 인식 확신도.
  bbox: BBox | null; // 사진 내 영역(S2-b 하이라이트용). 추정 못하면 null.
}

export type RecognitionStatus =
  | "ok" // 고확신. 자동 진행 가능.
  | "low_confidence" // 0.40~0.65. needs_user_confirmation=true.
  | "multiple_problems" // 2개 이상 감지. S2-b 분기.
  | "no_problem_found" // 문제로 인식 가능한 내용 없음 → E1
  | "not_supported_subject"; // 인식됐으나 유사문제 보장 안 되는 과목(풀이는 진행)

export interface RecognitionResult {
  problems: RecognizedProblem[]; // 1개 이상. 빈 배열이면 status로 처리.
  problem_count: number; // problems.length. 2 이상이면 frontend가 S2-b 분기.
  inferred_grade_band: GradeBand; // 자동 추론. 추론불가 시 "mid_basic".
  grade_band_reason: string; // 배지 근거 한 줄.
  inferred_subject: Subject; // 과목 추론.
  overall_confidence: number; // 0~1. 가장 낮은 핵심 문제 기준.
  needs_user_confirmation: boolean; // true면 풀이 자동진행 금지.
  status: RecognitionStatus;
  user_message: string | null; // status가 비-ok일 때 화면 노출 안내문. 한국어.
}

// ── 단계 2+3 — 풀이 + 유사문제 (/api/solve 응답) ───────────────────────────

export interface Misconception {
  // student_answer 있을 때만 non-null
  tag: MisconceptionTag; // 유사문제 표적 결선 + 진도 집계 키
  what: string; // 무엇을 틀렸나(어느 단계). 한국어.
  why: string; // 왜 그렇게 생각했을지(탓하지 않는 말투).
  how: string; // 어떻게 고치나(올바른 단계).
}

export interface Solution {
  problem_id: string; // RecognizedProblem.id 와 동일(연결)
  grade_band: GradeBand; // 이 풀이가 생성된 학년대(배지·재생성 추적)
  subject: Subject;
  concept: string; // 핵심 개념명. 인쇄 머리글·유사문제·진도 유형.
  answer: string; // 정답(간결). 한국어/수식 가능.
  answer_latex: string | null; // 정답 수식 표현. 없으면 null.
  steps: SolutionStep[]; // band별 단계 수 차등
  key_point: string; // 핵심 한 줄 요약(S3 ④, 인쇄 강조박스)
  misconception: Misconception | null; // 아이 답안 없으면 null
  can_simplify: boolean; // [더 쉽게] 가능 여부(elem_high면 false)
  can_elaborate: boolean; // [더 자세히] 가능 여부(mid_adv면 false)
}

export interface SimilarProblem {
  id: string; // "s1","s2","s3"
  text: string; // 유사 문제 본문(한국어, 수식 LaTeX 가능)
  math_latex: string | null;
  difficulty: "easier" | "same" | "harder"; // 원문제 대비. scaffolding 순서.
  targets_misconception: boolean; // 원문제 오개념을 표적하는지(스펙 4.2 라벨)
  answer: string; // 정답(채점용). 인쇄 정답란/S4 정답확인.
  answer_latex: string | null;
  solution_steps: SolutionStep[]; // 간단 해설(인쇄 해설 모음·S4 정답확인)
}

export interface SimilarSet {
  problem_id: string; // 원문제 연결
  concept: string; // 동일 개념 복사(인쇄 머리글 편의)
  misconception_tag: MisconceptionTag | null; // 표적 오개념(없으면 일반 유형 연습)
  items: SimilarProblem[]; // 기본 3개(요청 count). 비수학이면 빈 배열.
  similar_unavailable_reason: string | null; // 빈 배열일 때 사유.
}

export interface SolveResult {
  solution: Solution;
  similar_set: SimilarSet;
  status: "ok" | "solve_failed";
}

// ── 요청 바디 (계약 보강) ────────────────────────────────────────────────────

export type ImageMimeType = "image/jpeg" | "image/png" | "image/webp";

// POST /api/recognize  (JSON: { imageBase64, mimeType })
export interface RecognizeRequest {
  imageBase64: string;
  mimeType: ImageMimeType;
}

export type RegenerateHint =
  | "simpler"
  | "more_detail"
  | "different_similar"
  | null;

// POST /api/solve
export interface SolveRequest {
  problem: {
    text: string;
    math_latex?: string | null;
    student_answer?: string | null;
    has_figure?: boolean;
    figure_description?: string | null;
  };
  grade_band: GradeBand;
  subject: Subject;
  similar_count: 3 | 5; // 기본 3 (스펙 A6)
  regenerate?: RegenerateHint; // 재생성 의도(로깅/프롬프트 힌트)
  problem_id?: string; // 선택 문제 id(없으면 "p1")
}

// ── 에러 바디 (§6.2) ─────────────────────────────────────────────────────────

export type ApiErrorCode =
  | "RECOGNITION_FAILED"
  | "SOLVE_FAILED"
  | "QUOTA_EXCEEDED" // 업스트림 429 — 이용량/쿼터 초과(재시도 금지)
  | "TIMEOUT" // 타임아웃/AbortError — 처리 지연
  | "IMAGE_TOO_LARGE"
  | "UNSUPPORTED_FORMAT"
  | "BAD_REQUEST"
  | "NO_API_KEY"; // Gemini API 키 미입력/빈 문자열 (정적 사이트: 사용자가 키 직접 입력)

export interface ApiError {
  error: ApiErrorCode;
  message: string; // 화면에 그대로 노출 가능한 한국어 안내문.
}
