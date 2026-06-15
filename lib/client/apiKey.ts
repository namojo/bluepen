// lib/client/apiKey.ts — 사용자 Gemini API 키를 브라우저 localStorage 에 보관.
// 정적 사이트(GitHub Pages)엔 서버가 없으므로 키는 오직 이 브라우저에만 저장된다.
// 저장소를 떠나지 않으며(서버 전송 없음), 사용자가 직접 입력/삭제한다.

const KEY_STORAGE = "bluepen.gemini_key";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

// 저장된 키(공백 trim). 없으면 빈 문자열.
export function getApiKey(): string {
  if (!isBrowser()) return "";
  try {
    return (localStorage.getItem(KEY_STORAGE) ?? "").trim();
  } catch {
    return "";
  }
}

export function hasApiKey(): boolean {
  return getApiKey().length > 0;
}

export function setApiKey(key: string): void {
  if (!isBrowser()) return;
  const trimmed = key.trim();
  try {
    if (trimmed) localStorage.setItem(KEY_STORAGE, trimmed);
    else localStorage.removeItem(KEY_STORAGE);
  } catch {
    /* 저장 실패(시크릿 모드 등) — 흐름은 그대로 진행, 다음 호출에서 NO_API_KEY */
  }
}

export function clearApiKey(): void {
  if (!isBrowser()) return;
  try {
    localStorage.removeItem(KEY_STORAGE);
  } catch {
    /* 무시 */
  }
}

// 키 일부만 보여주는 마스킹 표시(예: "AIza••••••••wXyZ"). 화면 노출용.
export function maskApiKey(key: string): string {
  const k = key.trim();
  if (!k) return "";
  if (k.length <= 8) return "•".repeat(k.length);
  return `${k.slice(0, 4)}${"•".repeat(8)}${k.slice(-4)}`;
}
