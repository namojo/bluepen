// components/solution/StepList.tsx — 단계별 풀이 렌더(번호 구분 + 수식 줄 분리).
import { MathText, MathBlock } from "@/components/MathText";
import type { SolutionStep } from "@/lib/types";

export default function StepList({ steps }: { steps: SolutionStep[] }) {
  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 14 }}>
      {steps.map((s) => (
        <li key={s.n} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
          <span className="step-num-screen">{s.n}</span>
          <div style={{ flex: 1, paddingTop: 2 }}>
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>
              <MathText>{s.explain}</MathText>
            </p>
            {s.math && (
              <span className="math-block">
                <MathBlock latex={s.math} />
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
