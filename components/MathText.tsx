// components/MathText.tsx — KaTeX 기반 실제 수학 렌더러.
// \frac 은 분자/분모 스택으로, √·×·÷·≤·지수·첨자 등 기호도 제대로 표기한다.
// katex.renderToString 으로 순수(결정적) HTML 을 만들어 dangerouslySetInnerHTML 로 주입하므로
// 서버/클라이언트 렌더 결과가 동일 → App Router 하이드레이션 불일치 없음.
// KaTeX CSS/폰트는 app/layout.tsx 에서 import (화면·인쇄 모두 적용).
import type { ReactNode } from "react";
import katex from "katex";

// LaTeX → KaTeX HTML. 파싱 실패 시에도 앱이 죽지 않고 원문을 그대로 보여준다.
function renderMath(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false, // 깨진 LaTeX 라도 에러 노드(빨간 원문)로 렌더, 예외 없음
      strict: false,
      output: "html", // MathML 중복 출력 제외 → 인쇄 시 깔끔
      trust: false,
    });
  } catch {
    // renderToString 은 throwOnError:false 면 던지지 않지만, 만일을 대비한 최종 폴백.
    return escapeHtml(latex);
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// LaTeX → 읽기용 평문. 목록/스니펫 라벨 전용(한 줄 짧은 미리보기).
// KaTeX 스택 분수가 부적합한 곳에서만 사용한다. 본문 수식은 KaTeX 그대로 둘 것.
// 주의: 호출부는 이 함수로 변환한 뒤 slice 해야 LaTeX 명령 중간이 잘리지 않는다.
export function mathToPlainText(src: string): string {
  let s = src ?? "";
  // 수식 모드 구분자 제거: $$...$$ / $...$ / \(...\) / \[...\]
  s = s.replace(/\$\$/g, " ").replace(/\$/g, " ");
  s = s.replace(/\\\(|\\\)|\\\[|\\\]/g, " ");
  s = s.replace(/\\left|\\right/g, "");
  s = s.replace(/\\quad|\\qquad/g, "   ");
  s = s.replace(/\\,|\\;|\\!/g, " ");
  s = s.replace(/\\displaystyle/g, "");

  // \frac{a}{b} → a/b (중첩 대응: 안쪽부터 반복 치환)
  const fracRe = /\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/;
  let guard = 0;
  while (fracRe.test(s) && guard < 20) {
    s = s.replace(fracRe, (_m, a, b) => `${a}/${b}`);
    guard++;
  }

  // \sqrt{a} → √(a)
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, (_m, a) => `√(${a})`);

  // 연산·비교 기호
  s = s
    .replace(/\\times/g, " × ")
    .replace(/\\div/g, " ÷ ")
    .replace(/\\cdot/g, " · ")
    .replace(/\\pm/g, " ± ")
    .replace(/\\leq/g, " ≤ ")
    .replace(/\\geq/g, " ≥ ")
    .replace(/\\neq/g, " ≠ ")
    .replace(/\\approx/g, " ≈ ")
    .replace(/\\pi/g, "π")
    .replace(/\\angle/g, "∠")
    .replace(/\\degree|\^\\circ/g, "°");

  // 위/아래첨자 중괄호 제거
  s = s.replace(/\^\{([^{}]*)\}/g, "^$1");
  s = s.replace(/_\{([^{}]*)\}/g, "_$1");

  // 남은 \command{...} → 내용만, 남은 단독 \command → 제거
  s = s.replace(/\\[a-zA-Z]+\s*\{([^{}]*)\}/g, "$1");
  s = s.replace(/\\[a-zA-Z]+/g, "");
  // 남은 중괄호·공백 정리
  s = s.replace(/[{}]/g, "");
  s = s.replace(/\s{2,}/g, " ").trim();
  return s;
}

// 본문 텍스트 안의 수식 구간을 KaTeX 로 렌더하고 나머지는 일반 텍스트로 둔다.
// 지원 구분자: $$...$$ / \[...\] (디스플레이), $...$ / \(...\) (인라인).
// 주의: 분기에서 $$ 를 $ 보다 먼저 매칭해야 함($$ 가 빈 $$ 두 개로 쪼개지는 버그 방지).
const MATH_SPLIT_RE = /(\$\$[^]*?\$\$|\\\[[^]*?\\\]|\\\([^]*?\\\)|\$[^$]*\$)/g;

// text 안에 디스플레이 수식($$...$$ 또는 \[...\])이 이미 들어있는지 판정.
// true 면 MathText 가 그 식을 이미 렌더하므로, 별도 math_latex 블록을 생략해 중복 표시를 막는다.
// 인라인 $...$ 는 본문 설명용이 많아 중복 판단에서 제외한다.
export function hasDisplayMath(text: string): boolean {
  if (!text) return false;
  return /\$\$[^]*?\$\$|\\\[[^]*?\\\]/.test(text);
}

// 매칭된 구간에서 [LaTeX, 디스플레이여부] 추출. 수식이 아니면 null.
function parseMathSegment(part: string): { latex: string; display: boolean } | null {
  if (part.startsWith("$$") && part.endsWith("$$") && part.length >= 4) {
    return { latex: part.slice(2, -2), display: true };
  }
  if (part.startsWith("\\[") && part.endsWith("\\]")) {
    return { latex: part.slice(2, -2), display: true };
  }
  if (part.startsWith("\\(") && part.endsWith("\\)")) {
    return { latex: part.slice(2, -2), display: false };
  }
  if (part.startsWith("$") && part.endsWith("$") && part.length >= 2) {
    return { latex: part.slice(1, -1), display: false };
  }
  return null;
}

function renderInline(text: string): ReactNode {
  if (!text) return null;
  const parts = text.split(MATH_SPLIT_RE);
  return parts.map((part, i) => {
    if (!part) return null;
    const seg = parseMathSegment(part);
    if (seg) {
      return (
        <span
          key={i}
          className={seg.display ? "math-block" : "math-inline"}
          dangerouslySetInnerHTML={{ __html: renderMath(seg.latex.trim(), seg.display) }}
        />
      );
    }
    // 일반 텍스트
    return <span key={i}>{part}</span>;
  });
}

// 인라인 수식 포함 텍스트(문제 본문·설명 등)
export function MathText({ children }: { children: string }) {
  return <>{renderInline(children ?? "")}</>;
}

// 블록 수식(math_latex / step.math / answer_latex) — 분수 스택 등 디스플레이 모드.
export function MathBlock({
  latex,
  className,
}: {
  latex: string;
  className?: string;
}) {
  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: renderMath((latex ?? "").trim(), true) }}
    />
  );
}
