# bluepen — 아동 학습지 풀이 도우미

아이가 학습지(빨간펜·구몬 등) 문제 사진을 올리면, 수준에 맞게 풀이·설명하고 유사 문제를 인쇄까지 제공하는 Next.js 웹서비스.

## 하네스: 학습지 풀이 도우미 빌드

**목표:** 사진 업로드 → Gemini 3.5 flash 인식·수준별 풀이 → 유사문제 인쇄까지 동작하는 웹서비스를 에이전트 팀으로 구축·진화시킨다.

**트리거:** 이 서비스의 기능 추가·화면/풀이/인쇄 구현·버그 수정·풀이 품질 개선 등 빌드 관련 작업 요청 시 `kids-tutor-build` 스킬을 사용하라. 단순 질문은 직접 응답 가능.

**핵심 기술 결정 (고정):** Next.js (App Router, TypeScript) + Google **Gemini 3.5 flash** 멀티모달(Claude API 아님). 대상 학년: 초등 고학년~중등.

**배포 아키텍처:** 서버 없는 **정적 사이트**(`output:'export'`, `basePath:/bluepen`) → **GitHub Pages**(`namojo/bluepen`, gh-pages 브랜치)에 배포. 라이브: https://namojo.github.io/bluepen/ . Gemini 호출은 **사용자가 입력한 본인 API 키로 브라우저에서 직접**(localStorage `bluepen.gemini_key`, 서버 env·API 라우트 없음). 재배포: `npm run build` → `out/`를 gh-pages 브랜치로 푸시.

**변경 이력:**
| 날짜 | 변경 내용 | 대상 | 사유 |
|------|----------|------|------|
| 2026-06-15 | 초기 구성 (에이전트 6 + 스킬 5) | 전체 | - |
| 2026-06-15 | 수식 KaTeX 렌더링 규칙 추가 | skills/printable-worksheet | 분수가 텍스트로 납작해지는 버그(`(x-1)/3`→`x-1/3`) 재발 방지 |
| 2026-06-15 | Gemini 에러 분류(429/타임아웃) 규칙 추가 | skills/gemini-vision-solver | 429 쿼터 초과가 일반 에러로 덮여 진단 불가했던 문제 재발 방지 |
| 2026-06-15 | 정적 사이트 전환 + GitHub Pages 배포 | 전체(서버 라우트→브라우저 호출, 키 입력 UI, static export) | Pages 배포 위해 서버 제거, 사용자 키 브라우저 입력 |
