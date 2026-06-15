// components/print/PracticeWorksheet.tsx — 문서 B 연습문제지. 04 §3.
// 문제 면(아이가 푸는 면) + 정답·해설 별지(includeAnswers=true 일 때만, 새 페이지).
import { MathText, MathBlock, hasDisplayMath } from "@/components/MathText";
import { PrintHeader, PrintFooter, NameLine } from "@/components/print/PrintCommon";
import type { GradeBand, SimilarSet } from "@/lib/types";

// band별 기본 풀이 공간 줄 수(04 §1.5) + S5 옵션(좁게/보통/넓게) ±1.
const BASE_LINES: Record<GradeBand, number> = {
  elem_high: 5,
  mid_basic: 4,
  mid_adv: 3,
};
const SPACE_DELTA: Record<SpaceSize, number> = {
  narrow: -1,
  normal: 0,
  wide: 1,
};
export type SpaceSize = "narrow" | "normal" | "wide";

function WriteLines({ count }: { count: number }) {
  return (
    <div style={{ marginTop: 6 }}>
      {Array.from({ length: Math.max(1, count) }).map((_, i) => (
        <div className="write-line" key={i} />
      ))}
    </div>
  );
}

export default function PracticeWorksheet({
  similarSet,
  gradeBand,
  includeAnswers,
  spaceSize = "normal",
  date,
}: {
  similarSet: SimilarSet;
  gradeBand: GradeBand;
  includeAnswers: boolean;
  spaceSize?: SpaceSize;
  date: string;
}) {
  const lines = Math.max(2, BASE_LINES[gradeBand] + SPACE_DELTA[spaceSize]);

  // 비수학 분기(P7): items=[] → 안내 카드 1장
  if (similarSet.items.length === 0) {
    return (
      <div className="page">
        <PrintHeader band={gradeBand} concept={similarSet.concept} date={date} />
        <NameLine />
        <div className="problem-box" style={{ marginTop: 40, textAlign: "center" }}>
          {similarSet.similar_unavailable_reason ??
            "이 과목은 연습 문제 대신 풀이만 제공해요."}
        </div>
        <PrintFooter docType="연습문제지" page={1} total={1} />
      </div>
    );
  }

  const totalPages = includeAnswers ? 2 : 1;

  return (
    <>
      {/* 문제 면 */}
      <div className="page">
        <PrintHeader band={gradeBand} concept={similarSet.concept} date={date} />
        <NameLine />
        <div style={{ marginTop: 12 }}>
          {similarSet.items.map((item, i) => (
            <div className="problem-card" key={item.id}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
                <span className="print-q-num">{i + 1}</span>
                <span style={{ flex: 1, whiteSpace: "pre-wrap" }}>
                  <MathText>{item.text}</MathText>
                </span>
                {item.targets_misconception && (
                  <span className="target-label">다시 점검</span>
                )}
              </div>
              {item.math_latex && !hasDisplayMath(item.text) && (
                <span className="print-math-block">
                  <MathBlock latex={item.math_latex} />
                </span>
              )}
              <WriteLines count={lines} />
            </div>
          ))}
        </div>
        <PrintFooter docType="연습문제지" page={1} total={totalPages} />
      </div>

      {/* 정답·해설 별지 — includeAnswers=true 일 때만 (새 페이지) */}
      {includeAnswers && (
        <div className="page answer-sheet">
          <PrintHeader
            band={gradeBand}
            concept={similarSet.concept}
            date={date}
            title="정답 및 해설"
          />
          <div style={{ marginTop: 12 }}>
            {similarSet.items.map((item, i) => (
              <div className="problem-card" key={item.id}>
                <div className="print-answer">
                  ({i + 1}) 정답:{" "}
                  {item.answer_latex ? (
                    <MathBlock latex={item.answer_latex} />
                  ) : (
                    item.answer
                  )}
                </div>
                {item.solution_steps.length > 0 && (
                  <div style={{ paddingLeft: 6 }}>
                    {item.solution_steps.map((s) => (
                      <div key={s.n} style={{ margin: "2px 0" }}>
                        <b>{s.n}.</b> <MathText>{s.explain}</MathText>
                        {s.math && (
                          <span className="print-math-block">
                            <MathBlock latex={s.math} />
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <PrintFooter docType="연습문제지 · 정답" page={2} total={totalPages} />
        </div>
      )}
    </>
  );
}
