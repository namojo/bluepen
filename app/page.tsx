"use client";

// app/page.tsx — S1 홈/시작. 큰 "사진 올리기" 진입 + 사용법 3컷 + 최근 이력.
import Link from "next/link";
import { useEffect, useState } from "react";
import { GRADE_BAND_LABEL } from "@/lib/labels";
import { loadHistory, type HistoryEntry } from "@/lib/client/session";
import { mathToPlainText } from "@/components/MathText";

const STEPS = [
  { icon: "📷", title: "사진 찍기", desc: "모르는 문제를 또렷하게 한 개만 찍어요." },
  { icon: "🧑‍🏫", title: "풀이 보기", desc: "내 수준에 맞춰 단계별로 설명해 줘요." },
  { icon: "🖨️", title: "연습·인쇄", desc: "비슷한 문제를 풀고 종이로 뽑아요." },
];

export default function Home() {
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  return (
    <>
      <header className="app-bar">
        <span className="brand">🖊️ 학습지 풀이 도우미</span>
        <span style={{ display: "flex", gap: 8 }}>
          <Link href="/progress" className="chip no-print" style={{ textDecoration: "none" }}>
            진도 보기
          </Link>
          <Link href="/settings" className="chip no-print" style={{ textDecoration: "none" }} title="API 키 설정">
            ⚙️ 설정
          </Link>
        </span>
      </header>

      <main className="screen">
        <section className="card center" style={{ paddingTop: 28, paddingBottom: 28 }}>
          <div style={{ fontSize: 46 }}>📚</div>
          <h2 style={{ margin: "8px 0 6px", fontSize: 24 }}>모르는 문제, 사진으로 물어봐요</h2>
          <p className="muted" style={{ margin: "0 0 22px" }}>
            사진 한 장이면 내 수준에 맞는 풀이와 연습 문제를 만들어 줘요.
          </p>
          <Link href="/upload" className="btn btn-primary btn-lg btn-block">
            📷 문제 사진 올리기
          </Link>
        </section>

        {history.length > 0 && (
          <section style={{ marginTop: 22 }}>
            <h3 style={{ fontSize: 17, margin: "0 0 10px" }}>이어서 보기</h3>
            {history.slice(0, 2).map((h) => {
              const preview = mathToPlainText(h.problemText);
              return (
                <Link
                  key={h.id}
                  href={`/solution?id=${h.id}`}
                  className="card"
                  style={{
                    display: "block",
                    textDecoration: "none",
                    color: "inherit",
                    marginBottom: 10,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                    <strong>{h.concept || "풀이"}</strong>
                    <span className="grade-badge">{GRADE_BAND_LABEL[h.gradeBand]}</span>
                  </div>
                  <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>
                    {preview.slice(0, 40)}
                    {preview.length > 40 ? "…" : ""}
                  </p>
                </Link>
              );
            })}
          </section>
        )}

        <section style={{ marginTop: 26 }}>
          <h3 style={{ fontSize: 17, margin: "0 0 12px" }}>이렇게 써요</h3>
          <div style={{ display: "grid", gap: 10 }}>
            {STEPS.map((s, i) => (
              <div key={i} className="card" style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <div style={{ fontSize: 30 }}>{s.icon}</div>
                <div>
                  <strong>
                    {i + 1}. {s.title}
                  </strong>
                  <p className="muted" style={{ margin: "2px 0 0", fontSize: 14 }}>
                    {s.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
