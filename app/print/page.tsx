"use client";

// app/print/page.tsx — S5 인쇄 미리보기 + 인쇄 전용 뷰(@media print, 04 P1).
// 정적 export 용: 동적 세그먼트(/print/[id]) 대신 쿼리파라미터(/print?id=...).
// useSearchParams 는 Next15 정적 export 에서 Suspense 경계 필수 → 아래서 래핑.
// 화면 컨트롤(.no-print)로 옵션 선택 → 동일 DOM 을 인쇄. 별도 PDF 서버 없음.
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import ExplanationSheet from "@/components/print/ExplanationSheet";
import PracticeWorksheet, {
  type SpaceSize,
} from "@/components/print/PracticeWorksheet";
import { loadSession, type FlowSession } from "@/lib/client/session";

type DocChoice = "both" | "explanation" | "practice";

function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function PrintPage() {
  return (
    <Suspense fallback={<main className="screen">불러오는 중…</main>}>
      <PrintInner />
    </Suspense>
  );
}

function PrintInner() {
  const id = useSearchParams().get("id") ?? "";
  const [session, setSession] = useState<FlowSession | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [docChoice, setDocChoice] = useState<DocChoice>("both");
  const [includeAnswers, setIncludeAnswers] = useState(false);
  const [spaceSize, setSpaceSize] = useState<SpaceSize>("normal");

  useEffect(() => {
    setSession(loadSession(id));
    setLoaded(true);
  }, [id]);

  if (loaded && (!session || !session.solve || !session.confirmed)) {
    return (
      <main className="screen">
        <section className="card center">
          <div style={{ fontSize: 40 }}>🗂️</div>
          <h2>인쇄할 내용을 찾을 수 없어요</h2>
          <p className="muted">먼저 문제 풀이를 만들어 주세요.</p>
          <Link href="/upload" className="btn btn-primary btn-block">
            📷 문제 올리기
          </Link>
        </section>
      </main>
    );
  }

  if (!session || !session.solve || !session.confirmed) {
    return <main className="screen">불러오는 중…</main>;
  }

  const { solution, similar_set } = session.solve;
  const date = today();
  const showExplanation = docChoice === "both" || docChoice === "explanation";
  const showPractice = docChoice === "both" || docChoice === "practice";

  return (
    <>
      {/* 인쇄 옵션 바 (화면 전용) */}
      <div className="no-print" style={{ background: "var(--surface)", borderBottom: "1px solid var(--line)" }}>
        <div className="screen" style={{ padding: "14px 18px 18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <Link href={`/solution?id=${id}`} className="chip" style={{ textDecoration: "none" }}>
              ← 풀이로
            </Link>
            <strong>인쇄 미리보기</strong>
            <button className="btn btn-primary" style={{ padding: "10px 18px", fontSize: 15 }} onClick={() => window.print()}>
              🖨️ 인쇄
            </button>
          </div>

          <div style={{ display: "grid", gap: 12 }}>
            <OptionRow label="무엇을 인쇄할까요?">
              <Seg
                value={docChoice}
                options={[
                  ["both", "둘 다"],
                  ["explanation", "해설지"],
                  ["practice", "연습문제지"],
                ]}
                onChange={(v) => setDocChoice(v as DocChoice)}
              />
            </OptionRow>

            {showPractice && similar_set.items.length > 0 && (
              <>
                <OptionRow label="연습문제지에 정답·해설 포함">
                  <Seg
                    value={includeAnswers ? "yes" : "no"}
                    options={[
                      ["no", "빼기 (먼저 풀게)"],
                      ["yes", "넣기 (채점용)"],
                    ]}
                    onChange={(v) => setIncludeAnswers(v === "yes")}
                  />
                </OptionRow>
                <OptionRow label="풀이 공간 크기">
                  <Seg
                    value={spaceSize}
                    options={[
                      ["narrow", "좁게"],
                      ["normal", "보통"],
                      ["wide", "넓게"],
                    ]}
                    onChange={(v) => setSpaceSize(v as SpaceSize)}
                  />
                </OptionRow>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 인쇄 DOM (화면에선 종이 미리보기) */}
      <div className="print-stage">
        {showExplanation && (
          <ExplanationSheet
            solution={solution}
            problem={{
              text: session.confirmed.text,
              math_latex: session.confirmed.math_latex,
              has_figure: session.confirmed.has_figure,
              figure_description: session.confirmed.figure_description,
            }}
            date={date}
          />
        )}
        {showPractice && (
          <PracticeWorksheet
            similarSet={similar_set}
            gradeBand={solution.grade_band}
            includeAnswers={includeAnswers}
            spaceSize={spaceSize}
            date={date}
          />
        )}
      </div>
    </>
  );
}

function OptionRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 6, fontWeight: 600 }}>
        {label}
      </div>
      {children}
    </div>
  );
}

function Seg({
  value,
  options,
  onChange,
}: {
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <div style={{ display: "inline-flex", border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden", flexWrap: "wrap" }}>
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          style={{
            border: "none",
            padding: "10px 14px",
            fontSize: 14,
            fontWeight: 700,
            fontFamily: "inherit",
            cursor: "pointer",
            background: value === v ? "var(--brand)" : "#fff",
            color: value === v ? "#fff" : "var(--ink)",
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
