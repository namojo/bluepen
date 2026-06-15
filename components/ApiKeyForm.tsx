"use client";

// components/ApiKeyForm.tsx — Gemini API 키 입력/수정/삭제 UI.
// 정적 사이트엔 서버가 없어 사용자가 자기 키를 직접 넣는다. 키는 이 브라우저
// localStorage 에만 저장되고 어디로도 전송되지 않는다(안심 문구 명시).
// 설정 페이지와 풀이 중 키 유도 모달에서 공용으로 쓴다.
import { useEffect, useState } from "react";
import {
  getApiKey,
  setApiKey,
  clearApiKey,
  maskApiKey,
} from "@/lib/client/apiKey";

const STUDIO_URL = "https://aistudio.google.com/app/apikey";

export default function ApiKeyForm({
  onSaved,
  autoFocus,
}: {
  onSaved?: () => void;
  autoFocus?: boolean;
}) {
  const [saved, setSaved] = useState("");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [show, setShow] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    const k = getApiKey();
    setSaved(k);
    setEditing(!k); // 키 없으면 바로 입력 모드
  }, []);

  function save() {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setApiKey(trimmed);
    setSaved(trimmed);
    setDraft("");
    setEditing(false);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2000);
    onSaved?.();
  }

  function remove() {
    clearApiKey();
    setSaved("");
    setDraft("");
    setEditing(true);
  }

  return (
    <div>
      {saved && !editing ? (
        <div>
          <div
            className="problem-box"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              background: "#fafbff",
            }}
          >
            <span style={{ fontFamily: "monospace", fontSize: 15 }}>
              {maskApiKey(saved)}
            </span>
            <span className="chip" style={{ background: "#e6f7ee", color: "#0a7d40" }}>
              저장됨 ✓
            </span>
          </div>
          <div className="btn-row" style={{ marginTop: 12 }}>
            <button className="btn btn-ghost" onClick={() => setEditing(true)}>
              키 바꾸기
            </button>
            <button
              className="btn btn-ghost"
              style={{ color: "var(--danger, #c0392b)" }}
              onClick={remove}
            >
              키 삭제
            </button>
          </div>
        </div>
      ) : (
        <div>
          <label
            style={{ display: "block", fontSize: 14, fontWeight: 700, marginBottom: 8 }}
          >
            Gemini API 키
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type={show ? "text" : "password"}
              value={draft}
              autoFocus={autoFocus}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
              }}
              placeholder="AIza... 로 시작하는 키를 붙여넣기"
              spellCheck={false}
              autoComplete="off"
              style={{
                flex: 1,
                padding: "12px 14px",
                fontSize: 15,
                border: "1px solid var(--line)",
                borderRadius: 12,
                fontFamily: "monospace",
              }}
            />
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: "0 12px" }}
              onClick={() => setShow((v) => !v)}
              title={show ? "숨기기" : "보기"}
            >
              {show ? "🙈" : "👁️"}
            </button>
          </div>

          <div className="btn-row" style={{ marginTop: 12 }}>
            {saved && (
              <button className="btn btn-ghost" onClick={() => setEditing(false)}>
                취소
              </button>
            )}
            <button
              className="btn btn-primary"
              disabled={!draft.trim()}
              onClick={save}
            >
              키 저장하기
            </button>
          </div>
        </div>
      )}

      {justSaved && (
        <div className="notice notice-info" style={{ marginTop: 12 }}>
          키를 저장했어요. 이제 문제를 풀 수 있어요!
        </div>
      )}

      <div
        className="notice notice-info"
        style={{ marginTop: 14, fontSize: 13, lineHeight: 1.6 }}
      >
        🔒 키는 <strong>이 기기(브라우저)에만</strong> 저장돼요. 우리 서버로
        보내지 않아요. 다른 기기에서 쓰려면 그 기기에서 다시 입력하면 돼요.
      </div>

      <p className="muted" style={{ fontSize: 13, marginTop: 10 }}>
        키가 없나요?{" "}
        <a
          href={STUDIO_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "var(--brand)", fontWeight: 700 }}
        >
          Google AI Studio 에서 무료로 발급받기 →
        </a>
      </p>
    </div>
  );
}
