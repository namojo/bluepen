// lib/client/gemini-browser.ts
// ─────────────────────────────────────────────────────────────────────────────
// 브라우저에서 직접 Gemini 3.5 flash 를 호출하는 멀티모달 클라이언트.
//
// 정적 export(GitHub Pages)에는 서버 라우트가 없다. 그래서 과거 app/api/recognize
// 와 app/api/solve 가 하던 일(인식·풀이+유사문제)을 동일한 결과로 브라우저에서
// 수행한다. 사용자가 자기 Gemini API 키를 입력하면 그 키로 브라우저가 Gemini 를
// 직접 호출한다.
//
// 서버 lib/gemini.ts 와의 차이:
// - API 키는 env 가 아니라 호출 인자(opts.apiKey)로 받는다. 정적 사이트엔 서버 env 가
//   없다. 키 없음/빈 문자열은 NO_API_KEY 로 분류한다.
// - 타임아웃은 Node setTimeout 레이스가 아니라 AbortController 로 건다.
// - sharp/lib/image.ts(Node 전용)를 import 하지 않는다. 입력은 이미 리사이즈된
//   base64 (frontend 가 canvas 로 처리).
//
// 결정적 필드 계산(problem_count / overall_confidence / status /
// needs_user_confirmation / user_message / can_simplify / can_elaborate /
// misconception_tag 등)은 서버와 동일하게 lib/postprocess.ts 를 재사용한다.
// 프롬프트도 lib/prompts.ts 를 그대로 재사용한다 — 두 파일 모두 순수 함수이고
// Node API 를 쓰지 않아 브라우저 안전하다.
// ─────────────────────────────────────────────────────────────────────────────

import { GoogleGenAI } from "@google/genai";
import {
  buildSolvePrompt,
  RECOGNITION_PROMPT,
  type RecognitionCore,
  type SolveCore,
} from "@/lib/prompts";
import {
  buildRecognitionResult,
  buildSolveResult,
} from "@/lib/postprocess";
import {
  GRADE_BANDS,
  SUBJECTS,
  type ApiErrorCode,
  type GradeBand,
  type ImageMimeType,
  type RecognitionResult,
  type RegenerateHint,
  type SolveRequest,
  type SolveResult,
  type Subject,
} from "@/lib/types";

// 모델 기본값. 출시 시점에 따라 식별자가 다를 수 있으므로 상수로 분리.
// 정적 사이트엔 서버 env 가 없으므로 env 접근 금지. 폴백이 필요하면
// "gemini-2.5-flash" 를 model 인자로 넘긴다.
const DEFAULT_MODEL = "gemini-3.5-flash";
// const FALLBACK_MODEL = "gemini-2.5-flash"; // 3.5 식별자 미지원 시 호출부에서 지정.
const DEFAULT_TIMEOUT_MS = 30_000;

// ── 에러 분류 (lib/gemini.ts 의 kind 로직 이식 + NO_API_KEY 신설) ──────────────
// - "no_api_key": 키 없음/빈 문자열. 재시도 무의미.
// - "quota":      업스트림 429(이용량/쿼터 초과). 재시도 금지(쿼터만 소모).
// - "timeout":    타임아웃/Abort. 일시적 → 1회 재시도.
// - "upstream":   그 외 5xx/네트워크/SDK 오류. 일시적 → 1회 재시도.
// - "config":     기타 설정 오류. 재시도 무의미.
type BrowserGeminiErrorKind =
  | "no_api_key"
  | "quota"
  | "timeout"
  | "upstream"
  | "config";

// 호출 실패를 타입 있는 형태로 던진다. frontend 는 code + message 를 그대로 쓴다.
// code 는 lib/types 의 ApiErrorCode (NO_API_KEY 포함). message 는 화면 노출용 한국어.
export class BrowserGeminiError extends Error {
  readonly code: ApiErrorCode;
  readonly kind: BrowserGeminiErrorKind;
  constructor(
    code: ApiErrorCode,
    message: string,
    options?: { kind?: BrowserGeminiErrorKind; cause?: unknown },
  ) {
    super(message);
    this.name = "BrowserGeminiError";
    this.code = code;
    this.kind = options?.kind ?? "upstream";
    this.cause = options?.cause;
  }
}

// 모델이 JSON 을 냈으나 파싱 불가일 때 내부적으로 쓰는 에러. 재시도 대상.
class GeminiParseError extends Error {
  constructor(
    message: string,
    readonly raw?: string,
  ) {
    super(message);
    this.name = "GeminiParseError";
  }
}

// 사용자 노출 메시지(서버 라우트와 동일 톤).
const MSG = {
  no_api_key:
    "Gemini API 키가 필요해요. 설정에서 키를 입력해 주세요.",
  quota:
    "지금 이용량이 많아 잠시 쉬고 있어요. 조금 뒤에 다시 시도해 주세요.",
  timeout: "처리가 오래 걸렸어요. 다시 시도해 주세요.",
  recognition_failed:
    "사진을 읽지 못했어요. 더 밝은 곳에서 다시 찍어 볼까요?",
  solve_failed: "풀이를 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
} as const;

// ── 업스트림 status / detail 추출 (lib/gemini.ts readUpstreamStatus 이식) ──────
// @google/genai 의 ApiError 등은 status 또는 message 안 JSON({"error":{"code":429}})
// 으로 status 를 담는다. instanceof 는 번들 경계에서 깨질 수 있어 구조적으로 본다.
function readUpstreamStatus(e: unknown): { status: number | null; detail: string } {
  if (!e || typeof e !== "object") {
    return { status: null, detail: String(e) };
  }
  const err = e as { status?: unknown; message?: unknown; name?: unknown };

  let status: number | null =
    typeof err.status === "number" ? err.status : null;

  const message = typeof err.message === "string" ? err.message : "";

  if (message && status == null) {
    try {
      const parsed = JSON.parse(message) as {
        error?: { code?: unknown; status?: unknown };
      };
      const code = parsed?.error?.code;
      if (typeof code === "number") status = code;
    } catch {
      // message 가 JSON 이 아니면 무시.
    }
  }

  const detail = message || String(err.name ?? e);
  return { status, detail };
}

// 잡힌 업스트림 오류를 분류된 BrowserGeminiError 로 변환하고, 원본을 콘솔에 남긴다.
// label("인식"|"풀이")에 따라 RECOGNITION_FAILED / SOLVE_FAILED 로 떨어진다.
function classifyUpstream(
  e: unknown,
  label: string,
  failCode: ApiErrorCode,
  failMsg: string,
): BrowserGeminiError {
  // 이미 분류된 우리 에러는 그대로 통과(타임아웃/키없음 등).
  if (e instanceof BrowserGeminiError) return e;

  const { status, detail } = readUpstreamStatus(e);
  const name = (e as { name?: unknown })?.name;
  const isAbort = name === "AbortError" || /abort|timeout/i.test(detail);

  // 개발자 콘솔에 진짜 원인 기록(키 값은 절대 로깅하지 않음).
  console.error(
    `[gemini:${label}] upstream ${status ?? "?"}: ${detail.slice(0, 500)}`,
  );

  if (status === 429) {
    return new BrowserGeminiError("QUOTA_EXCEEDED", MSG.quota, {
      kind: "quota",
      cause: e,
    });
  }
  // 401/403 은 보통 잘못된/만료된 키 → 사용자에게 키 재확인 안내.
  if (status === 401 || status === 403) {
    return new BrowserGeminiError("NO_API_KEY", MSG.no_api_key, {
      kind: "no_api_key",
      cause: e,
    });
  }
  if (isAbort) {
    return new BrowserGeminiError("TIMEOUT", MSG.timeout, {
      kind: "timeout",
      cause: e,
    });
  }
  return new BrowserGeminiError(failCode, failMsg, {
    kind: "upstream",
    cause: e,
  });
}

// 모델 응답 텍스트에서 코드펜스/잡텍스트를 걷어내고 JSON 본문만 추출.
// responseMimeType:json 이면 보통 순수 JSON 이지만 방어적으로 처리(서버와 동일).
function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = trimmed.search(/[[{]/);
  if (firstBrace > 0) {
    const lastBrace = Math.max(trimmed.lastIndexOf("}"), trimmed.lastIndexOf("]"));
    if (lastBrace > firstBrace) return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

interface CallOptions {
  apiKey: string;
  model: string;
  // 멀티모달: 이미지 inlineData 가 있으면 함께 전송(인식). 없으면 텍스트 전용(풀이).
  image?: { mimeType: ImageMimeType; base64: string };
  prompt: string;
  label: string; // 에러/로깅용 ("인식" | "풀이")
  failCode: ApiErrorCode; // 호출 실패 시 떨어질 코드(RECOGNITION_FAILED/SOLVE_FAILED)
  failMsg: string;
  timeoutMs: number;
}

// 단일 generateContent 호출 → 응답 텍스트 반환. (재시도 없음)
// 브라우저 타임아웃은 AbortController 로 건다.
async function callOnce(opts: CallOptions): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: opts.apiKey });

  const parts: Array<
    { inlineData: { mimeType: string; data: string } } | { text: string }
  > = [];
  if (opts.image) {
    parts.push({
      inlineData: { mimeType: opts.image.mimeType, data: opts.image.base64 },
    });
  }
  parts.push({ text: opts.prompt });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);

  let response;
  try {
    response = await ai.models.generateContent({
      model: opts.model,
      contents: [{ role: "user", parts }],
      config: {
        responseMimeType: "application/json",
        // 풀이는 약간의 창의성, 인식은 결정성. 둘 다 안정 우선으로 낮게(서버와 동일).
        temperature: opts.image ? 0.1 : 0.4,
        abortSignal: controller.signal,
      },
    });
  } catch (e) {
    // Abort(타임아웃)는 classifyUpstream 에서 isAbort 로 잡혀 TIMEOUT 으로 분류된다.
    throw classifyUpstream(e, opts.label, opts.failCode, opts.failMsg);
  } finally {
    clearTimeout(timer);
  }

  const text = response.text;
  if (!text || !text.trim()) {
    throw new BrowserGeminiError(opts.failCode, opts.failMsg, {
      kind: "upstream",
    });
  }
  return text;
}

// 호출 → 파싱. 실패(호출/파싱) 시 1회 재시도. 429/키없음/설정 오류는 재시도 금지.
async function generateJson<T>(opts: CallOptions): Promise<T> {
  let lastErr: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await callOnce(opts);
      try {
        return JSON.parse(extractJsonText(raw)) as T;
      } catch {
        // 파싱 실패도 재시도 대상.
        lastErr = new GeminiParseError(`${opts.label} 응답 JSON 파싱 실패`, raw);
        continue;
      }
    } catch (callErr) {
      lastErr = callErr;
      // 429(쿼터)/키없음/설정 오류는 재시도해도 무의미.
      if (
        callErr instanceof BrowserGeminiError &&
        (callErr.kind === "quota" ||
          callErr.kind === "no_api_key" ||
          callErr.kind === "config")
      ) {
        throw callErr;
      }
      // 타임아웃/5xx/네트워크 같은 일시적 오류만 재시도.
      continue;
    }
  }

  // 파싱까지 끝내 실패하면 호출 실패 코드로 떨어뜨린다.
  if (lastErr instanceof BrowserGeminiError) throw lastErr;
  throw new BrowserGeminiError(opts.failCode, opts.failMsg, {
    kind: "upstream",
    cause: lastErr,
  });
}

// 빈/공백 키를 NO_API_KEY 로 차단.
function requireApiKey(apiKey: string | undefined | null): string {
  const key = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!key) {
    throw new BrowserGeminiError("NO_API_KEY", MSG.no_api_key, {
      kind: "no_api_key",
    });
  }
  return key;
}

export interface BrowserCallOpts {
  apiKey: string;
  model?: string; // 기본 gemini-3.5-flash. 폴백 필요시 "gemini-2.5-flash".
  timeoutMs?: number; // 기본 30s.
}

// ── 단계 1 — 인식 (이미지 base64 → RecognitionResult) ─────────────────────────
// 과거 POST /api/recognize 와 동일 결과. 입력 base64 는 frontend 가 canvas 로
// 리사이즈/인코딩한 것(여기선 sharp 미사용). no_problem_found 등은 에러가 아니라
// status 필드로 정상 반환된다(서버와 동일).
export async function recognizeInBrowser(
  imageBase64: string,
  opts: BrowserCallOpts & { mimeType?: ImageMimeType },
): Promise<RecognitionResult> {
  const apiKey = requireApiKey(opts.apiKey);
  const base64 = stripDataUrl(imageBase64);
  if (!base64) {
    // 빈 이미지는 인식 실패로(서버 BAD_REQUEST 와 동일 취지의 친화 메시지).
    throw new BrowserGeminiError(
      "RECOGNITION_FAILED",
      "이미지가 없어요. 사진을 다시 올려 주세요.",
      { kind: "config" },
    );
  }
  const mimeType: ImageMimeType = opts.mimeType ?? "image/jpeg";

  const core = await generateJson<RecognitionCore>({
    apiKey,
    model: opts.model?.trim() || DEFAULT_MODEL,
    image: { mimeType, base64 },
    prompt: RECOGNITION_PROMPT,
    label: "인식",
    failCode: "RECOGNITION_FAILED",
    failMsg: MSG.recognition_failed,
    timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  });

  // 결정적 후처리(서버와 동일 함수) → RecognitionResult.
  return buildRecognitionResult(core);
}

// ── 단계 2+3 — 풀이 + 유사문제 (SolveRequest → SolveResult) ────────────────────
// 과거 POST /api/solve 와 동일 결과. 이미지 재전송 없음. [더 쉽게]/[더 자세히] 도
// grade_band/regenerate 만 바꿔 재호출(서버 라우트와 동일 입력 검증/기본값).
export async function solveInBrowser(
  req: SolveRequest,
  opts: BrowserCallOpts,
): Promise<SolveResult> {
  const apiKey = requireApiKey(opts.apiKey);

  // ── 입력 정규화·기본값 (app/api/solve/route.ts 와 동일 규칙) ──
  const problem = req?.problem;
  const problemText =
    typeof problem?.text === "string" ? problem.text.trim() : "";
  if (!problemText) {
    throw new BrowserGeminiError("SOLVE_FAILED", "풀 문제 내용이 없어요.", {
      kind: "config",
    });
  }

  const gradeBand: GradeBand = (GRADE_BANDS as string[]).includes(
    req?.grade_band as string,
  )
    ? (req.grade_band as GradeBand)
    : "mid_basic";
  const subject: Subject = (SUBJECTS as string[]).includes(req?.subject as string)
    ? (req.subject as Subject)
    : "math";
  const similarCount: 3 | 5 = req?.similar_count === 5 ? 5 : 3;
  const regenerate: RegenerateHint =
    req?.regenerate === "simpler" ||
    req?.regenerate === "more_detail" ||
    req?.regenerate === "different_similar"
      ? req.regenerate
      : null;
  const problemId =
    typeof req?.problem_id === "string" && req.problem_id ? req.problem_id : "p1";

  const studentAnswer =
    typeof problem?.student_answer === "string" && problem.student_answer.trim()
      ? problem.student_answer.trim()
      : null;
  const mathLatex =
    typeof problem?.math_latex === "string" ? problem.math_latex : null;
  const hasFigure = Boolean(problem?.has_figure);
  const figureDescription =
    typeof problem?.figure_description === "string"
      ? problem.figure_description
      : null;

  // 손글씨 신뢰도: 명시 입력이면 1 로 간주(서버와 동일). frontend 가 별도 신뢰도를
  // 넘기는 경로는 서버에도 없었으므로 동일하게 유지.
  const studentAnswerConfidence = studentAnswer ? 1 : 0;

  const prompt = buildSolvePrompt({
    problemText,
    mathLatex,
    gradeBand,
    subject,
    studentAnswer,
    similarCount,
    hasFigure,
    figureDescription,
    regenerate,
    problemId,
  });

  const core = await generateJson<SolveCore>({
    apiKey,
    model: opts.model?.trim() || DEFAULT_MODEL,
    prompt,
    label: "풀이",
    failCode: "SOLVE_FAILED",
    failMsg: MSG.solve_failed,
    timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  });

  // 결정적 후처리(서버와 동일 함수) → SolveResult.
  return buildSolveResult(core, {
    gradeBand,
    subject,
    problemId,
    studentAnswerConfidence,
    hasStudentAnswer: studentAnswer != null,
  });
}

// data URL 또는 순수 base64 에서 base64 본문만 추출(브라우저 안전 — 정규식만 사용).
// lib/image.ts(sharp) 를 import 하지 않기 위해 여기 작은 헬퍼로 둔다.
function stripDataUrl(input: string): string {
  if (typeof input !== "string") return "";
  const m = input.match(/^data:[^;]+;base64,(.*)$/s);
  return (m?.[1] ?? input).trim();
}
