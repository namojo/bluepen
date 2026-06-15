// lib/postprocess.ts
// ─────────────────────────────────────────────────────────────────────────────
// 결정적 후처리 로직. 모델이 채운 "핵심 필드"를 받아 §4·§6 임계값 표로
// problem_count / overall_confidence / status / needs_user_confirmation /
// user_message / can_simplify / can_elaborate / enum 정규화를 backend가 직접 계산한다.
// 임계값 판단을 모델에 맡기지 않는다(일관성).
// ─────────────────────────────────────────────────────────────────────────────

import type { RecognitionCore, SolveCore } from "./prompts";
import {
  GRADE_BANDS,
  MISCONCEPTION_TAGS,
  SUBJECTS,
  type GradeBand,
  type MisconceptionTag,
  type RecognitionResult,
  type RecognizedProblem,
  type Solution,
  type SolutionStep,
  type SolveResult,
  type SimilarProblem,
  type Subject,
} from "./types";

// ── enum 정규화 헬퍼 (모델이 오타/미지원 값을 내도 안전하게 fallback) ────────────

function normGradeBand(v: unknown, fallback: GradeBand = "mid_basic"): GradeBand {
  return typeof v === "string" && (GRADE_BANDS as string[]).includes(v)
    ? (v as GradeBand)
    : fallback;
}

function normSubject(v: unknown, fallback: Subject = "math"): Subject {
  return typeof v === "string" && (SUBJECTS as string[]).includes(v)
    ? (v as Subject)
    : fallback;
}

function normTag(v: unknown): MisconceptionTag {
  return typeof v === "string" && (MISCONCEPTION_TAGS as string[]).includes(v)
    ? (v as MisconceptionTag)
    : "other";
}

function clamp01(v: unknown): number {
  const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
  return Math.min(1, Math.max(0, n));
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function normSteps(v: unknown): SolutionStep[] {
  if (!Array.isArray(v)) return [];
  return v.map((s, i) => ({
    n: typeof s?.n === "number" ? s.n : i + 1,
    explain: str(s?.explain),
    math: s?.math == null ? null : String(s.math),
  }));
}

// ── 단계 1: 인식 후처리 (§6.1 임계값 표) ──────────────────────────────────────

// 저확신/실패 메시지(스펙 §1.2, §7 예시 문구 그대로).
const MSG = {
  no_problem:
    "문제를 못 찾았어요. 한 문제가 또렷하게 보이게 다시 찍어 볼까요?",
  low_confidence:
    "사진이 조금 흐려요. 읽은 내용이 맞는지 확인하거나, 더 밝은 곳에서 다시 찍어 볼까요?",
  confirm_mid:
    "읽은 내용이 맞는지 한 번 더 봐 주세요.",
  multiple: "문제가 여러 개 보여요. 어떤 걸 풀까요?",
  not_supported:
    "이 과목은 연습문제 대신 풀이만 제공해요. 풀이를 만들어 드릴까요?",
} as const;

export function buildRecognitionResult(core: RecognitionCore): RecognitionResult {
  const rawProblems = Array.isArray(core?.problems) ? core.problems : [];

  const problems: RecognizedProblem[] = rawProblems.map((p, i) => {
    const studentAnswer =
      p?.student_answer && String(p.student_answer).trim()
        ? String(p.student_answer)
        : null;
    return {
      id: str(p?.id) || `p${i + 1}`,
      number_label:
        p?.number_label == null ? null : String(p.number_label),
      text: str(p?.text),
      math_latex: p?.math_latex == null ? null : String(p.math_latex),
      has_figure: Boolean(p?.has_figure),
      figure_description:
        p?.figure_description == null ? null : String(p.figure_description),
      student_answer: studentAnswer,
      student_answer_confidence: studentAnswer ? clamp01(p?.student_answer_confidence) : 0,
      recognition_confidence: clamp01(p?.recognition_confidence),
      bbox:
        p?.bbox &&
        typeof p.bbox.x === "number" &&
        typeof p.bbox.y === "number" &&
        typeof p.bbox.w === "number" &&
        typeof p.bbox.h === "number"
          ? { x: p.bbox.x, y: p.bbox.y, w: p.bbox.w, h: p.bbox.h }
          : null,
    };
  });

  const problemCount = problems.length;
  const inferredGradeBand = normGradeBand(core?.inferred_grade_band);
  const inferredSubject = normSubject(core?.inferred_subject);
  const gradeBandReason = str(core?.grade_band_reason);

  // overall_confidence = 핵심 문제(최저 recognition_confidence) 값.
  const overallConfidence =
    problemCount === 0
      ? 0
      : Math.min(...problems.map((p) => p.recognition_confidence));

  // ── §6.1 결정적 status / needs_user_confirmation / user_message ──
  let status: RecognitionResult["status"];
  let needsConfirm: boolean;
  let userMessage: string | null;

  if (problemCount === 0 || overallConfidence < 0.4) {
    // 문제 못 찾음 또는 < 0.40 → no_problem_found (E1). 에러 아님, HTTP 200.
    status = "no_problem_found";
    needsConfirm = true;
    userMessage = MSG.no_problem;
  } else if (problemCount >= 2) {
    // 문제 2개 이상 → multiple_problems (S2-b)
    status = "multiple_problems";
    needsConfirm = true;
    userMessage = MSG.multiple;
  } else if (overallConfidence < 0.65) {
    // 0.40 ~ 0.65 → low_confidence (텍스트 수정 허용)
    status = "low_confidence";
    needsConfirm = true;
    userMessage = MSG.low_confidence;
  } else if (overallConfidence < 0.85) {
    // 0.65 ~ 0.85 → ok + 강한 확인
    status = "ok";
    needsConfirm = true;
    userMessage = MSG.confirm_mid;
  } else {
    // >= 0.85 그리고 문제 1개 → ok, 자동 진행
    status = "ok";
    needsConfirm = false;
    userMessage = null;
  }

  // 과목 != math 이고 위에서 치명적 분기(no_problem/multiple/low)가 아니면
  // not_supported_subject 로 표시(풀이는 진행 가능). multiple_problems 는 우선.
  if (
    inferredSubject !== "math" &&
    (status === "ok") &&
    problemCount === 1
  ) {
    status = "not_supported_subject";
    // 풀이는 진행하므로 강한 차단은 아님. 확인 플래그는 confidence 규칙을 따른다.
    userMessage = MSG.not_supported;
  }

  return {
    problems,
    problem_count: problemCount,
    inferred_grade_band: inferredGradeBand,
    grade_band_reason: gradeBandReason,
    inferred_subject: inferredSubject,
    overall_confidence: overallConfidence,
    needs_user_confirmation: needsConfirm,
    status,
    user_message: userMessage,
  };
}

// ── 단계 2+3: 풀이 후처리 (§3 can_simplify/can_elaborate 결정) ────────────────

export interface SolvePostInput {
  gradeBand: GradeBand;
  subject: Subject;
  problemId: string;
  // 손글씨 답 신뢰도 게이트(§5): < 0.5 면 misconception 생략.
  studentAnswerConfidence?: number;
  hasStudentAnswer: boolean;
}

export function buildSolveResult(
  core: SolveCore,
  input: SolvePostInput,
): SolveResult {
  const s = core?.solution ?? {};
  const ss = core?.similar_set ?? {};

  // can_simplify / can_elaborate 는 backend 가 결정적으로 계산(§3, §4.2).
  const canSimplify = input.gradeBand !== "elem_high";
  const canElaborate = input.gradeBand !== "mid_adv";

  // 오개념 게이트(§5): 손글씨 답이 없거나 신뢰도 < 0.5 면 misconception 미생성.
  const answerConfOk =
    input.hasStudentAnswer &&
    (input.studentAnswerConfidence == null ||
      input.studentAnswerConfidence >= 0.5);

  const rawMis = s?.misconception;
  const misconception =
    answerConfOk && rawMis && (rawMis.what || rawMis.why || rawMis.how)
      ? {
          tag: normTag(rawMis.tag),
          what: str(rawMis.what),
          why: str(rawMis.why),
          how: str(rawMis.how),
        }
      : null;

  const solution: Solution = {
    problem_id: input.problemId,
    grade_band: input.gradeBand,
    subject: input.subject,
    concept: str(s?.concept),
    answer: str(s?.answer),
    answer_latex: s?.answer_latex == null ? null : String(s.answer_latex),
    steps: normSteps(s?.steps),
    key_point: str(s?.key_point),
    misconception,
    can_simplify: canSimplify,
    can_elaborate: canElaborate,
  };

  // 유사문제: 비수학이면 강제로 빈 배열 + 사유(§3, D7).
  const isMath = input.subject === "math";
  const rawItems = Array.isArray(ss?.items) ? ss.items : [];

  const items: SimilarProblem[] = isMath
    ? rawItems.map((it, i) => {
        const diff = it?.difficulty;
        const difficulty: SimilarProblem["difficulty"] =
          diff === "easier" || diff === "same" || diff === "harder"
            ? diff
            : "same";
        return {
          id: str(it?.id) || `s${i + 1}`,
          text: str(it?.text),
          math_latex: it?.math_latex == null ? null : String(it.math_latex),
          difficulty,
          targets_misconception: Boolean(it?.targets_misconception),
          answer: str(it?.answer),
          answer_latex: it?.answer_latex == null ? null : String(it.answer_latex),
          solution_steps: normSteps(it?.solution_steps),
        };
      })
    : [];

  // misconception_tag: 풀이의 오개념이 있으면 그것으로 복사(§5 결선). 없으면 모델값/ null.
  const misconceptionTag = misconception
    ? misconception.tag
    : ss?.misconception_tag != null && (MISCONCEPTION_TAGS as string[]).includes(ss.misconception_tag)
      ? (ss.misconception_tag as MisconceptionTag)
      : null;

  const similar_set = {
    problem_id: input.problemId,
    concept: str(ss?.concept) || solution.concept,
    misconception_tag: misconceptionTag,
    items,
    similar_unavailable_reason: isMath
      ? null
      : str(ss?.similar_unavailable_reason) ||
        "이 과목은 연습문제 대신 풀이만 제공해요",
  };

  return { solution, similar_set, status: "ok" };
}
