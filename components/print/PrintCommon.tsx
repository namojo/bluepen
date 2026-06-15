// components/print/PrintCommon.tsx — 인쇄 공통 골격(머리글/바닥글/배지). 04 §1.4.
import { GRADE_BAND_LABEL } from "@/lib/labels";
import type { GradeBand } from "@/lib/types";

export function GradeBadge({ band }: { band: GradeBand }) {
  return <span className="badge">{GRADE_BAND_LABEL[band]}</span>;
}

export function PrintHeader({
  band,
  concept,
  date,
  title = "학습지 풀이 도우미",
}: {
  band: GradeBand;
  concept: string;
  date: string;
  title?: string;
}) {
  return (
    <div className="print-header">
      <span className="svc">{title}</span>
      <span className="meta">
        <GradeBadge band={band} />
        <span>{concept}</span>
        <span>· {date}</span>
      </span>
    </div>
  );
}

export function NameLine() {
  return (
    <div className="name-line">
      이름 <span /> 날짜 <span />
    </div>
  );
}

export function PrintFooter({
  docType,
  page,
  total,
}: {
  docType: string;
  page: number;
  total: number;
}) {
  return (
    <div className="print-footer">
      <span>{docType}</span>
      <span>
        {page} / {total}
      </span>
    </div>
  );
}
