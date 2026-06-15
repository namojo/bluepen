// lib/prompts.ts
// ─────────────────────────────────────────────────────────────────────────────
// 02_solver_engine.md §2(인식) · §3(풀이+유사문제) 프롬프트.
// 모델은 "핵심 필드"만 채운다. problem_count/overall_confidence/status/
// needs_user_confirmation/user_message/can_simplify/can_elaborate 는
// backend 가 §4·§6 결정적 로직으로 직접 계산한다(여기 프롬프트에 임계값을 넣지 않음).
// ─────────────────────────────────────────────────────────────────────────────

import type { GradeBand, RegenerateHint, Subject } from "./types";

// ── §2 인식 프롬프트 (이미지 → 인식 핵심 필드) ──────────────────────────────
export const RECOGNITION_PROMPT = `당신은 한국 초등·중등 학습지(빨간펜·구몬 등) 문제 사진을 읽는 정밀 인식기입니다.
사진은 불완전할 수 있습니다: 흐림, 기울어짐, 그림자, 한 장에 여러 문제, 아이가 연필로 쓴 답안 포함.

다음을 수행하세요.
1. 사진에서 "문제"를 모두 찾아 문제별로 분리합니다. 학습지에 인쇄된 문항번호가 있으면 number_label에 넣습니다.
2. 각 문제 본문을 한국어 텍스트로 옮깁니다. 수식은 LaTeX로(예: \\frac{3}{4}, x^2, \\sqrt{2}). 핵심 수식은 math_latex에 따로 넣습니다.
3. 도형·그래프·표가 있으면 has_figure=true, figure_description에 흑백으로도 알아볼 수 있게 텍스트로 묘사합니다.
4. 아이가 손으로 쓴 답(연필/펜 글씨)이 보이면 student_answer에 그대로 옮기고 student_answer_confidence(0~1)를 매깁니다. 인쇄된 보기/정답란과 손글씨를 혼동하지 마세요. 손글씨가 없으면 student_answer=null, confidence=0.
5. 각 문제마다 본문 인식 확신도 recognition_confidence(0~1)를 매깁니다. 글자가 흐리거나 가려졌으면 낮게.
6. 가능하면 사진 내 각 문제의 영역을 bbox로(0~1 정규화). 추정 못하면 null.
7. 문제의 표기 수준으로 학년대를 추론합니다:
   - elem_high(초등 5~6): 자연수·분수·소수 기초, 도형 둘레/넓이.
   - mid_basic(중1~중2 기본): 정수·유리수, 일차식/일차방정식, 기본 함수.
   - mid_adv(중2~중3 심화): 연립·이차, 함수 심화, 증명/일반화.
   판단 근거를 grade_band_reason에 한 줄로(아이가 읽을 친근한 말투).
8. 과목을 추론합니다(math/korean/english/science/social/other).

확신도 규칙(중요):
- 본문이 흐려 자신 없으면 recognition_confidence를 정직하게 낮게 매기세요. 추측으로 채우지 마세요.
- 틀리게 읽은 문제 위에 풀이를 쌓으면 아이가 잘못 배웁니다.
- 문제로 인식 가능한 내용이 전혀 없으면 problems를 빈 배열([])로 두세요.

JSON만 출력하세요(설명 문장 금지). 스키마:
{
  "problems": [{
    "id": "p1", "number_label": null, "text": "", "math_latex": null,
    "has_figure": false, "figure_description": null,
    "student_answer": null, "student_answer_confidence": 0,
    "recognition_confidence": 0, "bbox": null
  }],
  "inferred_grade_band": "elem_high|mid_basic|mid_adv",
  "grade_band_reason": "",
  "inferred_subject": "math|korean|english|science|social|other"
}`;

// 모델이 채우는 인식 "핵심 필드" 형태(backend 후처리 입력).
export interface RecognitionCore {
  problems: Array<{
    id?: string;
    number_label?: string | null;
    text?: string;
    math_latex?: string | null;
    has_figure?: boolean;
    figure_description?: string | null;
    student_answer?: string | null;
    student_answer_confidence?: number;
    recognition_confidence?: number;
    bbox?: { x: number; y: number; w: number; h: number } | null;
  }>;
  inferred_grade_band?: GradeBand;
  grade_band_reason?: string;
  inferred_subject?: Subject;
}

// ── §3 풀이+유사문제 프롬프트 (문제 → 풀이 핵심 필드) ─────────────────────────

const GRADE_BAND_LABEL: Record<GradeBand, string> = {
  elem_high: "elem_high (초등 고학년)",
  mid_basic: "mid_basic (중등 기초)",
  mid_adv: "mid_adv (중등 심화)",
};

const REGENERATE_NOTE: Record<NonNullable<RegenerateHint>, string> = {
  simpler:
    "\n[재생성 의도] 사용자가 '더 쉽게'를 눌렀습니다. 지정된 학년대에 맞춰 더 쉬운 어휘·더 잘게 나눈 단계·더 친근한 톤으로 다시 설명하세요.",
  more_detail:
    "\n[재생성 의도] 사용자가 '더 자세히'를 눌렀습니다. 지정된 학년대에 맞춰 전략·이유·실수 포인트를 더 깊이 설명하세요.",
  different_similar:
    "\n[재생성 의도] 사용자가 '다른 유사문제'를 원합니다. 이전과 다른 새로운 유사문제를 만드세요(같은 개념, 같은 표적 오개념 유지).",
};

export interface SolvePromptVars {
  problemText: string;
  mathLatex: string | null | undefined;
  gradeBand: GradeBand;
  subject: Subject;
  studentAnswer: string | null | undefined;
  similarCount: 3 | 5;
  hasFigure?: boolean;
  figureDescription?: string | null;
  regenerate?: RegenerateHint;
  problemId: string;
}

export function buildSolvePrompt(v: SolvePromptVars): string {
  const studentAnswer =
    v.studentAnswer && v.studentAnswer.trim() ? v.studentAnswer.trim() : "NONE";
  const figureLine =
    v.hasFigure && v.figureDescription
      ? `\n- 도형/그림 묘사: ${v.figureDescription}`
      : "";
  const regenNote = v.regenerate ? REGENERATE_NOTE[v.regenerate] : "";

  return `당신은 한국 초등 고학년~중등 아이에게 수학을 가르치는 친절한 선생님입니다.
정답만 알려주는 것은 실패입니다. 아이가 "다음에 비슷한 문제를 스스로 풀 수 있게" 단계로 설명하세요.

[입력]
- 문제: ${v.problemText}   수식: ${v.mathLatex ?? "없음"}${figureLine}
- 학년대(grade_band): ${GRADE_BAND_LABEL[v.gradeBand]}
- 과목(subject): ${v.subject}
- 아이가 쓴 답(student_answer): ${studentAnswer}
- 유사문제 개수: ${v.similarCount}${regenNote}

[학년대별 풀이 규칙 — 반드시 지킬 것]
■ elem_high (초등 고학년)
  - 어휘: 일상어. 전문 용어는 쓰기 전에 풀어서("분모는 아래 숫자예요").
  - 단계: 4~6단계, 한 단계에 한 동작만.
  - 예시: 구체물·그림 비유("피자 12조각으로 나눠요").
  - 톤: 격려("여기까지 잘 따라왔어요").
■ mid_basic (중등 기초)
  - 어휘: 교과서 용어를 쓰되 처음 나올 때 한 번 정의("통분(분모를 같게 만드는 것)").
  - 단계: 3~5단계. 자명한 산수는 묶음.
  - 톤: 차분한 설명체.
■ mid_adv (중등 심화)
  - 어휘: 정식 수학 용어.
  - 단계: 2~4단계. 전략(왜 이 방법인지)을 먼저, 일반화·실수 포인트 강조.
  - 톤: 사고를 끌어내는 질문 섞기("먼저 무엇을 구해야 할까?").

[같은 문제라도 band에 따라 이렇게 달라진다 — 예시 "3/4 + 1/6"]
  elem_high: "분모가 4와 6으로 달라요 → 둘 다 들어가는 12로 맞춰요(피자 12조각) → 3/4=9/12, 1/6=2/12 → 위 숫자만 더해 11/12. 잘했어요!" (6단계로 잘게)
  mid_basic: "분모가 다르므로 통분 필요 → 최소공배수 12 → 9/12+2/12=11/12(약분 안 됨)." (4단계)
  mid_adv: "전략: 최소공배수로 통분(숫자를 작게 유지해 약분 실수 방지) → 9/12+2/12=11/12. 흔한 실수: 분모끼리 더해 4/10 만드는 오류." (3단계, 전략·함정)

[오개념 분석 — student_answer가 NONE이 아닐 때만]
아이 답이 정답과 다르면, 탓하지 않는 말투로 misconception을 채우세요:
  - what: 무엇을 틀렸나(어느 단계에서).
  - why: 왜 그렇게 생각했을지(흔한 오해 추정).
  - how: 어떻게 고치나(올바른 단계).
그리고 가장 잘 맞는 tag를 고르세요(아래 목록). 없으면 "other".
태그: fraction_add_denominator, fraction_common_denom, sign_error, order_of_operations,
      unit_conversion, carry_borrow, equation_transpose, decimal_place, ratio_proportion,
      geometry_formula, misread_problem, calculation_slip, other
band가 낮을수록 더 부드럽고 구체적으로 쓰세요. student_answer가 NONE이면 misconception=null.
아이 답이 정답과 같으면 misconception=null, key_point에 "잘 풀었어요" 톤의 확인을 포함할 수 있습니다.

[유사문제 생성]
원문제와 같은 개념(concept)의 연습문제를 ${v.similarCount}개 만드세요.
  - 난이도는 scaffolding: 첫 문제는 "easier", 그다음 "same", 마지막에 "harder" 가능(원하면).
  - misconception이 있으면 그 함정을 다시 점검하는 문제를 1개 이상 포함하고 targets_misconception=true.
  - 각 문제에 반드시 정답(answer)과 간단 해설(solution_steps)을 함께 만드세요(인쇄 채점용).
  - subject가 "math"가 아니면 유사문제 품질을 보장하기 어려우므로 items=[]로 두고,
    similar_unavailable_reason에 "이 과목은 연습문제 대신 풀이만 제공해요"를 넣으세요.

[참고] can_simplify / can_elaborate / problem_count / status 등은 시스템이 별도로 계산하므로
neglect해도 됩니다. 위 핵심 필드만 정확히 채우세요.

JSON만 출력하세요(설명 문장 금지). 스키마:
{
  "solution": {
    "problem_id": "${v.problemId}",
    "grade_band": "${v.gradeBand}",
    "subject": "${v.subject}",
    "concept": "",
    "answer": "", "answer_latex": null,
    "steps": [{"n": 1, "explain": "", "math": null}],
    "key_point": "",
    "misconception": null,
    "can_simplify": true, "can_elaborate": true
  },
  "similar_set": {
    "problem_id": "${v.problemId}",
    "concept": "",
    "misconception_tag": null,
    "items": [{
      "id": "s1", "text": "", "math_latex": null,
      "difficulty": "easier|same|harder",
      "targets_misconception": false,
      "answer": "", "answer_latex": null,
      "solution_steps": [{"n": 1, "explain": "", "math": null}]
    }],
    "similar_unavailable_reason": null
  }
}`;
}

// 모델이 채우는 풀이 "핵심 필드" 형태(backend 후처리 입력).
export interface SolveCore {
  solution?: {
    problem_id?: string;
    grade_band?: GradeBand;
    subject?: Subject;
    concept?: string;
    answer?: string;
    answer_latex?: string | null;
    steps?: Array<{ n?: number; explain?: string; math?: string | null }>;
    key_point?: string;
    misconception?: {
      tag?: string;
      what?: string;
      why?: string;
      how?: string;
    } | null;
  };
  similar_set?: {
    problem_id?: string;
    concept?: string;
    misconception_tag?: string | null;
    items?: Array<{
      id?: string;
      text?: string;
      math_latex?: string | null;
      difficulty?: string;
      targets_misconception?: boolean;
      answer?: string;
      answer_latex?: string | null;
      solution_steps?: Array<{ n?: number; explain?: string; math?: string | null }>;
    }>;
    similar_unavailable_reason?: string | null;
  };
}
