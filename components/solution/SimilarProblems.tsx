"use client";

// components/solution/SimilarProblems.tsx — S4 유사문제. 화면에서 풀고 "정답 확인".
// 비수학(items=[])이면 similar_unavailable_reason 안내. targets_misconception 라벨.
import { useState } from "react";
import { MathText, MathBlock, hasDisplayMath } from "@/components/MathText";
import StepList from "@/components/solution/StepList";
import type { SimilarSet } from "@/lib/types";

const DIFFICULTY_LABEL: Record<string, string> = {
  easier: "쉬움",
  same: "비슷함",
  harder: "도전",
};

export default function SimilarProblems({ set }: { set: SimilarSet }) {
  // 비수학/생성 불가
  if (set.items.length === 0) {
    return (
      <div className="notice notice-info">
        {set.similar_unavailable_reason ??
          "이 과목은 연습 문제 대신 풀이만 제공해요."}
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {set.items.map((item, i) => (
        <SimilarItem key={item.id} index={i + 1} item={item} />
      ))}
    </div>
  );
}

function SimilarItem({
  index,
  item,
}: {
  index: number;
  item: SimilarSet["items"][number];
}) {
  const [answer, setAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);

  // 단순 정규화 비교(공백 제거). 수식 표기 차이는 해설로 보완.
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const isCorrect = revealed && norm(answer) === norm(item.answer);

  return (
    <div className="card">
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 8 }}>
        <span className="step-num-screen">{index}</span>
        <span className="chip">{DIFFICULTY_LABEL[item.difficulty] ?? item.difficulty}</span>
        {item.targets_misconception && (
          <span className="chip" style={{ background: "var(--warn-soft)", color: "#8a5a00" }}>
            이 유형 다시 점검
          </span>
        )}
      </div>

      <p style={{ margin: "0 0 6px", whiteSpace: "pre-wrap", fontSize: 16 }}>
        <MathText>{item.text}</MathText>
      </p>
      {item.math_latex && !hasDisplayMath(item.text) && (
        <span className="math-block">
          <MathBlock latex={item.math_latex} />
        </span>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <input
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="여기에 답을 써요"
          style={{
            flex: "1 1 160px",
            padding: "12px 14px",
            fontSize: 16,
            border: "2px solid var(--line)",
            borderRadius: 12,
            fontFamily: "inherit",
          }}
        />
        <button
          className="btn btn-secondary"
          style={{ flex: "0 0 auto" }}
          onClick={() => setRevealed(true)}
        >
          정답 확인
        </button>
      </div>

      {revealed && (
        <div style={{ marginTop: 12 }}>
          <div
            className={`notice ${isCorrect ? "notice-info" : "notice-warn"}`}
            style={{ marginBottom: 10 }}
          >
            {isCorrect ? "🎉 정답이에요!" : "🤔 다시 한번 볼까요?"} 정답:{" "}
            <strong>
              {item.answer_latex ? <MathBlock latex={item.answer_latex} /> : item.answer}
            </strong>
          </div>
          {item.solution_steps.length > 0 && (
            <details>
              <summary className="muted" style={{ cursor: "pointer" }}>
                풀이 보기
              </summary>
              <div style={{ marginTop: 10 }}>
                <StepList steps={item.solution_steps} />
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
