// lib/client/api.ts — 정적 사이트(GitHub Pages)용 클라이언트.
// 서버 라우트(/api/*)가 없으므로 브라우저가 Gemini 를 직접 호출한다
// (lib/client/gemini-browser.ts). API 키는 사용자가 입력해 localStorage 에 보관한
// 것을 읽어 주입한다(lib/client/apiKey.ts). 반환 타입(RecognitionResult/SolveResult)
// 과 recognize/solve 시그니처는 그대로 유지 → 화면 로직 변경 없음.
import type {
  ApiErrorCode,
  RecognitionResult,
  RecognizeRequest,
  SolveRequest,
  SolveResult,
} from "@/lib/types";
import {
  recognizeInBrowser,
  solveInBrowser,
  BrowserGeminiError,
} from "@/lib/client/gemini-browser";
import { getApiKey } from "@/lib/client/apiKey";

// 호출 실패 시 던지는 예외. message 는 사용자에게 그대로 노출 가능한 한국어 안내문.
// code 는 BrowserGeminiError.code(NO_API_KEY 포함) 또는 NETWORK/UNKNOWN.
export class ApiCallError extends Error {
  code: ApiErrorCode | "NETWORK" | "UNKNOWN";
  constructor(code: ApiCallError["code"], message: string) {
    super(message);
    this.code = code;
    this.name = "ApiCallError";
  }
}

// BrowserGeminiError → ApiCallError 로 변환(code + message 유지). 그 외는 UNKNOWN.
function toApiError(e: unknown, fallbackMsg: string): ApiCallError {
  if (e instanceof BrowserGeminiError) {
    return new ApiCallError(e.code, e.message);
  }
  if (e instanceof ApiCallError) return e;
  return new ApiCallError("UNKNOWN", fallbackMsg);
}

// 이미지 → 인식 결과. no_problem_found 등은 예외가 아니라 status 필드로 정상 반환.
// 키 미설정/빈 키는 gemini-browser 가 NO_API_KEY 로 던진다 → 화면이 키 입력으로 유도.
export async function recognize(
  req: RecognizeRequest,
): Promise<RecognitionResult> {
  try {
    return await recognizeInBrowser(req.imageBase64, {
      apiKey: getApiKey(),
      mimeType: req.mimeType,
    });
  } catch (e) {
    throw toApiError(
      e,
      "사진을 읽지 못했어요. 더 밝은 곳에서 다시 찍어 볼까요?",
    );
  }
}

// 확정 문제 → 풀이 + 유사문제.
export async function solve(req: SolveRequest): Promise<SolveResult> {
  try {
    return await solveInBrowser(req, { apiKey: getApiKey() });
  } catch (e) {
    throw toApiError(
      e,
      "풀이를 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
    );
  }
}
