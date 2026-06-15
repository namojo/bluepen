"use client";

// app/solution/page.tsx — S3 수준별 풀이 + S4 유사문제.
// 정적 export 용: 동적 세그먼트(/solution/[id]) 대신 쿼리파라미터(/solution?id=...).
// useSearchParams 는 Next15 정적 export 에서 Suspense 경계 필수 → 아래서 래핑.
// 세션 로드 → solve() 호출(브라우저 Gemini). [더 쉽게]/[더 자세히] = grade_band 한
// 단계 + regenerate 재호출. 키 없으면(NO_API_KEY) 키 입력 모달로 유도.
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import StepList from "@/components/solution/StepList";
import MisconceptionCard from "@/components/solution/MisconceptionCard";
import SimilarProblems from "@/components/solution/SimilarProblems";
import { MathText, MathBlock } from "@/components/MathText";
import ApiKeyModal from "@/components/ApiKeyModal";
import { GRADE_BAND_LABEL } from "@/lib/labels";
import { solve, ApiCallError } from "@/lib/client/api";
import {
  loadSession,
  saveSession,
  addHistory,
  type FlowSession,
} from "@/lib/client/session";
import type { GradeBand, RegenerateHint, SolveResult } from "@/lib/types";

// 사다리: mid_adv ⇄ mid_basic ⇄ elem_high
function bandStep(band: GradeBand, dir: "simpler" | "more_detail"): GradeBand {
  const order: GradeBand[] = ["elem_high", "mid_basic", "mid_adv"];
  const i = order.indexOf(band);
  if (dir === "simpler") return order[Math.max(0, i - 1)];
  return order[Math.min(order.length - 1, i + 1)];
}

type State =
  | { phase: "loading" }
  | { phase: "missing" }
  | { phase: "solving"; band: GradeBand }
  | { phase: "ready"; result: SolveResult }
  | { phase: "error"; message: string };

export default function SolutionPage() {
  return (
    <Suspense fallback={<main className="screen">불러오는 중…</main>}>
      <SolutionInner />
    </Suspense>
  );
}

function SolutionInner() {
  const id = useSearchParams().get("id") ?? "";
  const [session, setSession] = useState<FlowSession | null>(null);
  const [state, setState] = useState<State>({ phase: "loading" });
  const [keyModal, setKeyModal] = useState(false);
  const startedRef = useRef(false);

  // 풀이 호출(최초 + 재생성 공용)
  const runSolve = useCallback(
    async (s: FlowSession, band: GradeBand, regenerate: RegenerateHint) => {
      if (!s.confirmed) return;
      setState({ phase: "solving", band });
      try {
        const res = await solve({
          problem: {
            text: s.confirmed.text,
            math_latex: s.confirmed.math_latex,
            student_answer: s.confirmed.student_answer,
            has_figure: s.confirmed.has_figure,
            figure_description: s.confirmed.figure_description,
          },
          grade_band: band,
          subject: s.confirmed.subject,
          similar_count: 3,
          regenerate,
          problem_id: s.confirmed.problem_id,
        });
        setState({ phase: "ready", result: res });

        // 세션 갱신 + 진도 기록(사진 없음)
        const updated: FlowSession = { ...s, solve: res, gradeBand: band };
        setSession(updated);
        saveSession(updated);
        addHistory({
          id: s.id,
          date: Date.now(),
          concept: res.solution.concept,
          gradeBand: res.solution.grade_band,
          subject: res.solution.subject,
          misconceptionTag: res.solution.misconception?.tag ?? null,
          problemText: s.confirmed.text,
        });
      } catch (e) {
        // 키 미설정/잘못된 키 → 키 입력 모달로 유도. 기존 풀이가 있으면 유지해
        // 보여주고, 없으면 에러 화면 + 모달(키 저장 시 onKeySaved 가 재시도).
        if (e instanceof ApiCallError && e.code === "NO_API_KEY") {
          setKeyModal(true);
          if (s.solve) setState({ phase: "ready", result: s.solve });
          else setState({ phase: "error", message: e.message });
          return;
        }
        const msg =
          e instanceof ApiCallError
            ? e.message
            : "풀이를 만들지 못했어요. 잠시 후 다시 시도해 주세요.";
        setState({ phase: "error", message: msg });
      }
    },
    [],
  );

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const s = loadSession(id);
    if (!s || !s.confirmed) {
      setState({ phase: "missing" });
      return;
    }
    setSession(s);
    // 이미 풀이가 있으면(재방문/이어보기) 재호출 없이 표시
    if (s.solve) {
      setState({ phase: "ready", result: s.solve });
    } else {
      void runSolve(s, s.gradeBand, null);
    }
  }, [id, runSolve]);

  function regenerate(dir: "simpler" | "more_detail") {
    if (!session || state.phase !== "ready") return;
    const next = bandStep(session.gradeBand, dir);
    void runSolve({ ...session, gradeBand: next }, next, dir);
  }

  function retry() {
    if (session) void runSolve(session, session.gradeBand, null);
  }

  // 키 저장 후: 모달 닫고 풀이 재시도
  function onKeySaved() {
    setKeyModal(false);
    if (session) void runSolve(session, session.gradeBand, null);
  }

  return (
    <>
      <header className="app-bar">
        <Link href="/" className="chip no-print" style={{ textDecoration: "none" }}>
          ← 홈
        </Link>
        <span className="brand" style={{ fontSize: 16 }}>
          풀이 보기
        </span>
        <Link href="/upload" className="chip no-print" style={{ textDecoration: "none" }}>
          새 문제
        </Link>
      </header>

      <main className="screen">
        {state.phase === "loading" && <Centered>불러오는 중…</Centered>}

        {state.phase === "missing" && (
          <section className="card center">
            <div style={{ fontSize: 40 }}>🗂️</div>
            <h2>풀이를 찾을 수 없어요</h2>
            <p className="muted">세션이 만료되었을 수 있어요. 사진을 다시 올려 주세요.</p>
            <Link href="/upload" className="btn btn-primary btn-block">
              📷 문제 올리기
            </Link>
          </section>
        )}

        {state.phase === "solving" && (
          <section className="card center" style={{ paddingTop: 36, paddingBottom: 36 }}>
            <div className="spinner" />
            <p style={{ fontWeight: 700, marginTop: 16 }}>
              {GRADE_BAND_LABEL[state.band]} 수준으로 풀이를 만들고 있어요…
            </p>
          </section>
        )}

        {state.phase === "error" && (
          <section className="card center">
            <div style={{ fontSize: 40 }}>😢</div>
            <h2>풀이를 못 만들었어요</h2>
            <div className="notice notice-danger" style={{ textAlign: "left", margin: "12px 0" }}>
              {state.message}
            </div>
            <button className="btn btn-primary btn-block" onClick={retry}>
              다시 풀이 만들기
            </button>
          </section>
        )}

        {state.phase === "ready" && session && (
          <SolutionView
            result={state.result}
            sessionId={session.id}
            onSimpler={() => regenerate("simpler")}
            onElaborate={() => regenerate("more_detail")}
          />
        )}
      </main>

      <ApiKeyModal
        open={keyModal}
        onClose={() => setKeyModal(false)}
        onSaved={onKeySaved}
      />
    </>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <section className="card center" style={{ paddingTop: 36, paddingBottom: 36 }}>
      {children}
    </section>
  );
}

function SolutionView({
  result,
  sessionId,
  onSimpler,
  onElaborate,
}: {
  result: SolveResult;
  sessionId: string;
  onSimpler: () => void;
  onElaborate: () => void;
}) {
  const { solution, similar_set } = result;
  return (
    <>
      {/* 헤더: 개념 + 학년대 배지 */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <strong style={{ fontSize: 18 }}>{solution.concept}</strong>
          <span className="grade-badge">{GRADE_BAND_LABEL[solution.grade_band]}</span>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          정답:{" "}
          <strong style={{ color: "var(--ink)" }}>
            {solution.answer_latex ? <MathBlock latex={solution.answer_latex} /> : solution.answer}
          </strong>
        </p>
      </div>

      {/* 수준 조절 버튼 — can_simplify/can_elaborate 플래그로만 판단 */}
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button
          className="btn btn-ghost"
          disabled={!solution.can_simplify}
          onClick={onSimpler}
          title={solution.can_simplify ? "" : "가장 쉬운 설명이에요"}
        >
          🙂 더 쉽게
        </button>
        <button
          className="btn btn-ghost"
          disabled={!solution.can_elaborate}
          onClick={onElaborate}
          title={solution.can_elaborate ? "" : "가장 자세한 설명이에요"}
        >
          🔎 더 자세히
        </button>
      </div>
      {(!solution.can_simplify || !solution.can_elaborate) && (
        <p className="muted center" style={{ fontSize: 13, margin: "8px 0 0" }}>
          {!solution.can_simplify && "가장 쉬운 설명이에요. "}
          {!solution.can_elaborate && "가장 자세한 설명이에요."}
        </p>
      )}

      {/* 단계별 풀이 */}
      <section className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>풀이</h3>
        <StepList steps={solution.steps} />
      </section>

      {/* 핵심 개념 한 줄 */}
      <div
        className="card"
        style={{ marginTop: 14, background: "var(--brand-soft)", border: "none" }}
      >
        <strong style={{ color: "var(--brand-dark)" }}>💡 핵심 한 줄</strong>
        <p style={{ margin: "4px 0 0" }}>
          <MathText>{solution.key_point}</MathText>
        </p>
      </div>

      {/* 오개념 카드(있을 때만) */}
      {solution.misconception && (
        <div style={{ marginTop: 14 }}>
          <MisconceptionCard m={solution.misconception} />
        </div>
      )}

      {/* S4 유사문제 */}
      <section style={{ marginTop: 24 }}>
        <h3 style={{ margin: "0 0 12px" }}>비슷한 문제로 연습하기</h3>
        <SimilarProblems set={similar_set} />
      </section>

      {/* CTA */}
      <div className="btn-row" style={{ marginTop: 20 }}>
        <Link href={`/print?id=${sessionId}`} className="btn btn-primary">
          🖨️ 인쇄용으로 보기
        </Link>
        <Link href="/upload" className="btn btn-ghost">
          📷 다른 문제
        </Link>
      </div>
    </>
  );
}
