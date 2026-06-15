"use client";

// app/progress/page.tsx — S6 진도/이력. localStorage 기반. 사진 없음.
// 최근 푼 문제 목록 + "자주 틀리는 유형"(오개념 태그 집계). 항목 → 풀이 재열람.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { GRADE_BAND_LABEL } from "@/lib/labels";
import { loadHistory, type HistoryEntry } from "@/lib/client/session";
import { mathToPlainText } from "@/components/MathText";

// 오개념 태그 → 한국어 라벨(진도 요약용). types 의 MisconceptionTag 와 1:1.
const TAG_LABEL: Record<string, string> = {
  fraction_add_denominator: "분모끼리 더하기",
  fraction_common_denom: "통분 실수",
  sign_error: "부호 실수",
  order_of_operations: "연산 순서",
  unit_conversion: "단위 환산",
  carry_borrow: "받아올림·내림",
  equation_transpose: "이항 부호",
  decimal_place: "소수점 자리",
  ratio_proportion: "비·비례",
  geometry_formula: "도형 공식",
  misread_problem: "문제 오독",
  calculation_slip: "계산 실수",
  other: "기타",
};

function fmtDate(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export default function ProgressPage() {
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  const frequentMistakes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const h of history) {
      if (h.misconceptionTag) {
        counts.set(h.misconceptionTag, (counts.get(h.misconceptionTag) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [history]);

  return (
    <>
      <header className="app-bar">
        <Link href="/" className="chip" style={{ textDecoration: "none" }}>
          ← 홈
        </Link>
        <span className="brand" style={{ fontSize: 16 }}>
          진도 보기
        </span>
        <span style={{ width: 44 }} />
      </header>

      <main className="screen">
        {history.length === 0 ? (
          <section className="card center">
            <div style={{ fontSize: 40 }}>🌱</div>
            <h2>아직 푼 문제가 없어요</h2>
            <p className="muted">첫 문제를 올려 보세요.</p>
            <Link href="/upload" className="btn btn-primary btn-block">
              📷 문제 올리기
            </Link>
          </section>
        ) : (
          <>
            {frequentMistakes.length > 0 && (
              <section className="card" style={{ background: "var(--warn-soft)", border: "none" }}>
                <strong>📌 자주 틀리는 유형</strong>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  {frequentMistakes.map(([tag, count]) => (
                    <span key={tag} className="chip" style={{ background: "#fff", color: "#8a5a00" }}>
                      {TAG_LABEL[tag] ?? tag} · {count}회
                    </span>
                  ))}
                </div>
              </section>
            )}

            <h3 style={{ margin: "20px 0 10px", fontSize: 17 }}>최근 푼 문제</h3>
            <div style={{ display: "grid", gap: 10 }}>
              {history.map((h) => {
                const preview = mathToPlainText(h.problemText);
                return (
                <Link
                  key={h.id + h.date}
                  href={`/solution?id=${h.id}`}
                  className="card"
                  style={{ display: "block", textDecoration: "none", color: "inherit" }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                    <strong>{h.concept || "풀이"}</strong>
                    <span className="grade-badge">{GRADE_BAND_LABEL[h.gradeBand]}</span>
                  </div>
                  <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>
                    {preview.slice(0, 44)}
                    {preview.length > 44 ? "…" : ""}
                  </p>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
                    <span className="muted" style={{ fontSize: 13 }}>{fmtDate(h.date)}</span>
                    {h.misconceptionTag && (
                      <span className="chip" style={{ fontSize: 12 }}>
                        {TAG_LABEL[h.misconceptionTag] ?? h.misconceptionTag}
                      </span>
                    )}
                  </div>
                </Link>
                );
              })}
            </div>
          </>
        )}
      </main>
    </>
  );
}
