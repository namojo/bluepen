"use client";

// components/ApiKeyModal.tsx — NO_API_KEY 흐름에서 키 입력으로 유도하는 모달.
// 풀이/인식 시도 중 키가 없으면 화면 위에 띄운다. 저장하면 onSaved 로 재시도.
import ApiKeyForm from "@/components/ApiKeyForm";

export default function ApiKeyModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="no-print"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20,24,40,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        zIndex: 1000,
      }}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 440, margin: 0 }}
      >
        <div style={{ textAlign: "center", marginBottom: 8 }}>
          <div style={{ fontSize: 38 }}>🔑</div>
          <h2 style={{ margin: "6px 0 4px", fontSize: 20 }}>
            먼저 Gemini 키가 필요해요
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            키를 넣으면 바로 풀이를 만들어 드려요.
          </p>
        </div>
        <ApiKeyForm autoFocus onSaved={onSaved} />
        <button
          className="btn btn-ghost btn-block"
          style={{ marginTop: 12 }}
          onClick={onClose}
        >
          나중에
        </button>
      </div>
    </div>
  );
}
