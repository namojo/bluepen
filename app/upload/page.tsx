"use client";

// app/upload/page.tsx — S2 업로드 → recognize(브라우저 Gemini) → S2-a 확인 /
// S2-b 선택 / E1 재촬영. 인식 결과 status 로 분기(03 계약 §1 표). 확정 후 세션
// 저장 → /solution?id=... 이동. 키 없으면(NO_API_KEY) 키 입력 모달로 유도.
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import ImagePicker, { type PickedImage } from "@/components/upload/ImagePicker";
import { MathText, MathBlock, hasDisplayMath } from "@/components/MathText";
import ApiKeyModal from "@/components/ApiKeyModal";
import { GRADE_BAND_LABEL, GRADE_BAND_HINT, SUBJECT_LABEL } from "@/lib/labels";
import { recognize, ApiCallError } from "@/lib/client/api";
import {
  saveSession,
  newSessionId,
  type FlowSession,
  type ConfirmedProblem,
} from "@/lib/client/session";
import type { RecognitionResult, RecognizedProblem } from "@/lib/types";

type Phase = "pick" | "recognizing" | "confirm" | "error";

const RETRY_TIPS = [
  "💡 밝은 곳에서 찍어요.",
  "💡 문제 한 개만 화면에 꽉 차게.",
  "💡 글씨가 비뚤어지지 않게 수평으로.",
];

export default function UploadPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("pick");
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [result, setResult] = useState<RecognitionResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [keyModal, setKeyModal] = useState(false);

  async function runRecognize(img: PickedImage) {
    setPicked(img);
    setPhase("recognizing");
    try {
      // ImagePicker 가 canvas 로 리사이즈/재인코딩한 jpeg dataUrl 을 그대로 전달.
      const res = await recognize({
        imageBase64: img.dataUrl,
        mimeType: img.mimeType,
      });
      setResult(res);
      // no_problem_found 는 에러 아님 → confirm 화면에서 E1 안내로 표현
      setPhase("confirm");
    } catch (e) {
      // 키 미설정/잘못된 키 → 키 입력 모달로 유도(에러 화면 대신).
      if (e instanceof ApiCallError && e.code === "NO_API_KEY") {
        setKeyModal(true);
        setPhase("pick");
        return;
      }
      const msg =
        e instanceof ApiCallError
          ? e.message
          : "사진을 읽지 못했어요. 잠시 후 다시 시도해 주세요.";
      setErrorMsg(msg);
      setPhase("error");
    }
  }

  // 사진 읽기/리사이즈 실패(HEIC 등) — 친화 메시지로 에러 화면.
  function onPickError(message: string) {
    setErrorMsg(message);
    setPhase("error");
  }

  // 키 저장 후: 모달 닫고 직전에 고른 사진으로 인식 재시도.
  function onKeySaved() {
    setKeyModal(false);
    if (picked) void runRecognize(picked);
  }

  function reset() {
    setPicked(null);
    setResult(null);
    setErrorMsg("");
    setPhase("pick");
  }

  // S2-a [네] / S2-b 카드 선택 → 세션 저장 후 풀이로 이동
  function confirmProblem(p: RecognizedProblem, rec: RecognitionResult) {
    const confirmed: ConfirmedProblem = {
      problem_id: p.id,
      text: p.text,
      math_latex: p.math_latex,
      student_answer: p.student_answer,
      has_figure: p.has_figure,
      figure_description: p.figure_description,
      grade_band: rec.inferred_grade_band,
      subject: rec.inferred_subject,
    };
    const id = newSessionId();
    const session: FlowSession = {
      id,
      createdAt: Date.now(),
      recognition: rec,
      thumbnailDataUrl: picked?.dataUrl ?? null,
      confirmed,
      solve: null,
      gradeBand: rec.inferred_grade_band,
    };
    saveSession(session);
    router.push(`/solution?id=${id}`);
  }

  return (
    <>
      <header className="app-bar">
        <Link href="/" className="chip no-print" style={{ textDecoration: "none" }}>
          ← 홈
        </Link>
        <span className="brand" style={{ fontSize: 16 }}>
          사진 올리기
        </span>
        <span style={{ width: 44 }} />
      </header>

      <main className="screen">
        {phase === "pick" && (
          <PickView
            picked={picked}
            onPick={runRecognize}
            onPickError={onPickError}
            onRetry={reset}
          />
        )}

        {phase === "recognizing" && <RecognizingView thumb={picked?.dataUrl} />}

        {phase === "error" && (
          <ErrorView message={errorMsg} onRetry={reset} />
        )}

        {phase === "confirm" && result && (
          <ConfirmView
            result={result}
            thumb={picked?.dataUrl ?? null}
            onConfirm={confirmProblem}
            onRetry={reset}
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

// ── S2: 사진 고르기
function PickView({
  picked,
  onPick,
  onPickError,
  onRetry,
}: {
  picked: PickedImage | null;
  onPick: (img: PickedImage) => void;
  onPickError: (message: string) => void;
  onRetry: () => void;
}) {
  return (
    <section className="card center">
      <h2 style={{ marginTop: 0 }}>문제 사진을 올려요</h2>
      <p className="muted">문제 한 개가 또렷하게 보이게 찍어요.</p>
      {picked ? (
        <img
          src={picked.dataUrl}
          alt="고른 사진"
          style={{ maxWidth: "100%", borderRadius: 12, margin: "12px 0" }}
        />
      ) : (
        <div
          style={{
            border: "2px dashed var(--line)",
            borderRadius: 14,
            padding: "36px 12px",
            margin: "12px 0",
            color: "var(--muted)",
          }}
        >
          여기에 사진이 들어가요
        </div>
      )}
      <ImagePicker onPick={onPick} onError={onPickError} />
      {picked && (
        <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={onRetry}>
          다른 사진 고르기
        </button>
      )}
    </section>
  );
}

// ── S2: 업로드·인식 중
function RecognizingView({ thumb }: { thumb?: string | null }) {
  return (
    <section className="card center" style={{ paddingTop: 36, paddingBottom: 36 }}>
      {thumb && (
        <img
          src={thumb}
          alt=""
          style={{ maxWidth: 220, borderRadius: 12, marginBottom: 18, opacity: 0.85 }}
        />
      )}
      <div className="spinner" />
      <p style={{ fontWeight: 700, marginTop: 16 }}>문제를 읽고 있어요…</p>
      <p className="muted" style={{ margin: 0 }}>잠깐만 기다려 주세요.</p>
    </section>
  );
}

// ── 진짜 에러(호출 실패) — 재시도
function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className="card center">
      <div style={{ fontSize: 40 }}>😢</div>
      <h2>문제가 생겼어요</h2>
      <div className="notice notice-danger" style={{ textAlign: "left", margin: "12px 0" }}>
        {message}
      </div>
      <button className="btn btn-primary btn-block" onClick={onRetry}>
        다시 시도하기
      </button>
    </section>
  );
}

// ── S2-a / S2-b / E1 분기
function ConfirmView({
  result,
  thumb,
  onConfirm,
  onRetry,
}: {
  result: RecognitionResult;
  thumb: string | null;
  onConfirm: (p: RecognizedProblem, r: RecognitionResult) => void;
  onRetry: () => void;
}) {
  // E1: 문제 못 찾음 → 재촬영 안내
  if (result.status === "no_problem_found" || result.problems.length === 0) {
    return (
      <section className="card center">
        <div style={{ fontSize: 40 }}>🔍</div>
        <h2>문제를 못 찾았어요</h2>
        <div className="notice notice-warn" style={{ textAlign: "left", margin: "12px 0" }}>
          {result.user_message ?? "사진이 흐려요. 더 밝은 곳에서 다시 찍어 볼까요?"}
        </div>
        <ul style={{ textAlign: "left", color: "var(--muted)", paddingLeft: 18, margin: "0 0 16px" }}>
          {RETRY_TIPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <button className="btn btn-primary btn-block" onClick={onRetry}>
          📷 다시 찍기
        </button>
      </section>
    );
  }

  // S2-b: 여러 문제 → 문제 선택
  if (result.status === "multiple_problems" || result.problems.length > 1) {
    return (
      <section>
        <div className="notice notice-info" style={{ marginBottom: 14 }}>
          {result.user_message ?? "문제가 여러 개 보여요. 어떤 걸 풀까요?"}
        </div>
        {result.problems.map((p, i) => (
          <button
            key={p.id}
            className="card"
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              cursor: "pointer",
              marginBottom: 12,
            }}
            onClick={() => onConfirm(p, result)}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <strong>문제 {p.number_label ?? i + 1}</strong>
              <span className="chip">고르기 →</span>
            </div>
            <p style={{ margin: "8px 0 0", whiteSpace: "pre-wrap" }}>
              <MathText>{p.text}</MathText>
            </p>
          </button>
        ))}
        <button className="btn btn-ghost btn-block" style={{ marginTop: 4 }} onClick={onRetry}>
          다른 사진 올리기
        </button>
      </section>
    );
  }

  // S2-a: 단일 문제 확인. ok+needs_confirmation=false 면 가벼운 확인, 그 외 강한 확인.
  const p = result.problems[0];
  const strong = result.needs_user_confirmation;
  return (
    <section>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>이 문제 맞아요?</h2>
          <span className="grade-badge" title={result.grade_band_reason}>
            {GRADE_BAND_LABEL[result.inferred_grade_band]}
          </span>
        </div>

        {strong && result.user_message && (
          <div className="notice notice-warn" style={{ marginBottom: 12 }}>
            {result.user_message}
          </div>
        )}

        <div className="problem-box" style={{ background: "#fafbff" }}>
          <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 17 }}>
            <MathText>{p.text}</MathText>
          </p>
          {p.math_latex && !hasDisplayMath(p.text) && (
            <span className="math-block">
              <MathBlock latex={p.math_latex} />
            </span>
          )}
        </div>

        {p.has_figure && p.figure_description && (
          <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>
            🖼️ 그림: {p.figure_description}
          </p>
        )}

        {p.student_answer && (
          <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>
            ✏️ 내가 쓴 답: <strong>{p.student_answer}</strong>
          </p>
        )}

        {result.inferred_subject !== "math" && (
          <div className="notice notice-info" style={{ marginTop: 12, fontSize: 14 }}>
            {SUBJECT_LABEL[result.inferred_subject]} 문제예요. 풀이는 도와드리지만 연습 문제는 수학만 만들어 드려요.
          </div>
        )}

        {thumb && (
          <details style={{ marginTop: 10 }}>
            <summary className="muted" style={{ cursor: "pointer", fontSize: 14 }}>
              원본 사진 보기
            </summary>
            <img src={thumb} alt="원본" style={{ maxWidth: "100%", borderRadius: 10, marginTop: 8 }} />
          </details>
        )}
      </div>

      <div className="btn-row" style={{ marginTop: 14 }}>
        <button className="btn btn-ghost" onClick={onRetry}>
          아니에요, 다시
        </button>
        <button className="btn btn-primary" onClick={() => onConfirm(p, result)}>
          네, 풀어 주세요
        </button>
      </div>
    </section>
  );
}
