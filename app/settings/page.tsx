"use client";

// app/settings/page.tsx — Gemini API 키 설정 화면.
// 정적 사이트(GitHub Pages)는 서버 키가 없어 사용자가 자기 키를 직접 넣는다.
import Link from "next/link";
import ApiKeyForm from "@/components/ApiKeyForm";

export default function SettingsPage() {
  return (
    <>
      <header className="app-bar">
        <Link href="/" className="chip no-print" style={{ textDecoration: "none" }}>
          ← 홈
        </Link>
        <span className="brand" style={{ fontSize: 16 }}>
          설정
        </span>
        <span style={{ width: 44 }} />
      </header>

      <main className="screen">
        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: 20 }}>Gemini API 키</h2>
          <p className="muted" style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.6 }}>
            이 앱은 사진을 읽고 풀이를 만들 때 Google Gemini 를 사용해요. 내 키를
            한 번 넣어두면 이 기기에서 계속 쓸 수 있어요.
          </p>
          <ApiKeyForm />
        </section>

        <section className="card" style={{ marginTop: 14 }}>
          <h3 style={{ marginTop: 0, fontSize: 16 }}>키 발급 방법</h3>
          <ol style={{ paddingLeft: 20, margin: 0, color: "var(--muted)", lineHeight: 1.8, fontSize: 14 }}>
            <li>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--brand)", fontWeight: 700 }}
              >
                Google AI Studio
              </a>{" "}
              에 접속해 구글 계정으로 로그인해요.
            </li>
            <li>“Create API key” 를 눌러 키를 만들어요.</li>
            <li>만든 키를 복사해 위 칸에 붙여넣고 저장해요.</li>
          </ol>
        </section>
      </main>
    </>
  );
}
