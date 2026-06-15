// components/solution/MisconceptionCard.tsx — 오개념 카드(무엇을/왜/어떻게 3구조).
// solution.misconception 이 non-null 일 때만 렌더(03 §2 동작 메모). 탓하지 않는 톤.
import { MathText } from "@/components/MathText";
import type { Misconception } from "@/lib/types";

export default function MisconceptionCard({ m }: { m: Misconception }) {
  const rows: [string, string][] = [
    ["무엇을", m.what],
    ["왜", m.why],
    ["어떻게", m.how],
  ];
  return (
    <div
      className="card"
      style={{ borderLeft: "5px solid var(--warn)", background: "var(--warn-soft)" }}
    >
      <strong style={{ display: "block", marginBottom: 8 }}>🧩 오개념 짚어보기</strong>
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map(([label, text]) => (
          <div key={label} style={{ display: "flex", gap: 10 }}>
            <span
              className="chip"
              style={{ background: "#fff", color: "#8a5a00", flex: "0 0 auto" }}
            >
              {label}
            </span>
            <p style={{ margin: 0 }}>
              <MathText>{text}</MathText>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
