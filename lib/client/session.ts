// lib/client/session.ts — 무계정 흐름 상태(A1). 라우트 간 데이터 전달용.
// 현재 풀이 세션은 sessionStorage(탭 닫으면 사라짐), 진도 이력은 localStorage.
// 사진(A9)은 영구 저장하지 않는다 — 썸네일은 현재 세션에서만 보관.
import type {
  GradeBand,
  RecognitionResult,
  SolveResult,
  Subject,
} from "@/lib/types";

const SESSION_PREFIX = "bluepen:session:";
const HISTORY_KEY = "bluepen:history";

// S2-a 에서 확정한 "풀 문제" + 인식 메타. /api/solve 호출에 필요한 모든 것.
export interface ConfirmedProblem {
  problem_id: string;
  text: string;
  math_latex: string | null;
  student_answer: string | null;
  has_figure: boolean;
  figure_description: string | null;
  grade_band: GradeBand;
  subject: Subject;
}

// 하나의 풀이 세션(라우트 간 공유). id 로 /solution/[id], /print/[id] 접근.
export interface FlowSession {
  id: string;
  createdAt: number;
  recognition: RecognitionResult;
  thumbnailDataUrl: string | null; // 현재 세션 한정 미리보기(미저장)
  confirmed: ConfirmedProblem | null; // S2-a 확정 후 채움
  solve: SolveResult | null; // /api/solve 결과
  gradeBand: GradeBand; // 현재 표시 band([더쉽게]/[더자세히]로 변동)
}

export function newSessionId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function saveSession(s: FlowSession): void {
  if (!isBrowser()) return;
  try {
    sessionStorage.setItem(SESSION_PREFIX + s.id, JSON.stringify(s));
  } catch {
    // 용량 초과(썸네일 큼) 시 썸네일 빼고 재시도
    try {
      sessionStorage.setItem(
        SESSION_PREFIX + s.id,
        JSON.stringify({ ...s, thumbnailDataUrl: null }),
      );
    } catch {
      /* 무시: 흐름은 메모리 state 로도 진행 가능 */
    }
  }
}

export function loadSession(id: string): FlowSession | null {
  if (!isBrowser()) return null;
  const raw = sessionStorage.getItem(SESSION_PREFIX + id);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as FlowSession;
  } catch {
    return null;
  }
}

// ── 진도/이력 (S6) — localStorage. 사진 없음. 오개념 태그로 "자주 틀리는 유형" 집계.
export interface HistoryEntry {
  id: string; // 세션 id (재열람용)
  date: number;
  concept: string;
  gradeBand: GradeBand;
  subject: Subject;
  misconceptionTag: string | null;
  problemText: string;
}

export function loadHistory(): HistoryEntry[] {
  if (!isBrowser()) return [];
  const raw = localStorage.getItem(HISTORY_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as HistoryEntry[];
  } catch {
    return [];
  }
}

export function addHistory(entry: HistoryEntry): void {
  if (!isBrowser()) return;
  const list = loadHistory().filter((e) => e.id !== entry.id);
  list.unshift(entry);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    /* 무시 */
  }
}
