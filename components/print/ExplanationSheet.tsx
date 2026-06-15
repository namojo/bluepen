// components/print/ExplanationSheet.tsx — 문서 A 해설지. 04 §2.
// 입력: SolveResult.solution + 원문제 텍스트. 단일 문제 1건.
import { MathText, MathBlock, hasDisplayMath } from "@/components/MathText";
import { PrintHeader, PrintFooter } from "@/components/print/PrintCommon";
import type { Solution } from "@/lib/types";

export interface OriginalProblem {
  text: string;
  math_latex: string | null;
  figure_description?: string | null;
  has_figure?: boolean;
}

export default function ExplanationSheet({
  solution,
  problem,
  date,
}: {
  solution: Solution;
  problem: OriginalProblem;
  date: string;
}) {
  return (
    <div className="page">
      <PrintHeader band={solution.grade_band} concept={solution.concept} date={date} />

      {/* ① 문제 */}
      <div className="print-section-title">① 문제</div>
      <div className="problem-box">
        <span style={{ whiteSpace: "pre-wrap" }}>
          <MathText>{problem.text}</MathText>
        </span>
        {problem.math_latex && !hasDisplayMath(problem.text) && (
          <span className="print-math-block">
            <MathBlock latex={problem.math_latex} />
          </span>
        )}
        {problem.has_figure && problem.figure_description && (
          <div style={{ fontSize: "10pt", color: "#666", marginTop: 6 }}>
            그림: {problem.figure_description}
          </div>
        )}
      </div>
      <div className="print-answer">
        ▸ 정답:{" "}
        {solution.answer_latex ? (
          <MathBlock latex={solution.answer_latex} />
        ) : (
          solution.answer
        )}
      </div>

      {/* ② 단계별 풀이 */}
      <div className="print-section-title">② 단계별 풀이</div>
      {solution.steps.map((s) => (
        <div className="solution-step" key={s.n}>
          <span className="print-step-num">{s.n}</span>
          <div style={{ flex: 1 }}>
            <span style={{ whiteSpace: "pre-wrap" }}>
              <MathText>{s.explain}</MathText>
            </span>
            {s.math && (
              <span className="print-math-block">
                <MathBlock latex={s.math} />
              </span>
            )}
          </div>
        </div>
      ))}

      {/* 핵심 개념 박스(음영) */}
      <div className="keypoint-box">
        <div className="label">핵심 개념</div>
        <span>
          <MathText>{solution.key_point}</MathText>
        </span>
      </div>

      {/* 오개념 박스 — null 이면 생략 */}
      {solution.misconception && (
        <div className="misconception-box">
          <div className="label">오개념 짚어보기</div>
          <div className="row">
            <b>무엇을</b>
            <MathText>{solution.misconception.what}</MathText>
          </div>
          <div className="row">
            <b>왜</b>
            <MathText>{solution.misconception.why}</MathText>
          </div>
          <div className="row">
            <b>어떻게</b>
            <MathText>{solution.misconception.how}</MathText>
          </div>
        </div>
      )}

      <PrintFooter docType="해설지" page={1} total={1} />
    </div>
  );
}
