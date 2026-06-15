# bluepen — 아이 학습지 풀이 도우미

아이가 학습지(빨간펜·구몬 등) 문제 중 모르거나 틀린 문제를 **사진으로 올리면**, 수준(초등 고학년~중등)에 맞게 **단계별로 쉽게 풀이·설명**하고, 틀린 문제의 **오개념을 짚어 유사 연습 문제를 만들어 인쇄**까지 해 주는 웹앱입니다.

**▶ 사용하기: https://namojo.github.io/bluepen/**

## 특징
- 📷 사진 한 장 → 문제 인식(확인 단계 포함) → 수준별 풀이 → 유사문제 → 인쇄
- 🧑‍🏫 학년대(초등 고학년 / 중등 기초 / 중등 심화)별 어휘·단계 조절, `[더 쉽게]/[더 자세히]` 재생성
- 🖨️ A4 해설지 + 연습문제지(정답 별지 분리) 인쇄
- 🧮 분수·수식은 KaTeX로 제대로 렌더링

## Gemini API 키 (직접 입력)
이 앱은 **서버가 없는 정적 웹앱**입니다. 풀이는 **사용자가 입력한 본인의 Gemini API 키로 브라우저에서 직접** 호출합니다.

1. [Google AI Studio](https://aistudio.google.com/apikey)에서 무료 API 키 발급
2. 앱의 **⚙️ 설정**에서 키 입력 (키는 **이 브라우저(localStorage)에만 저장**되며 서버로 전송되지 않습니다)

> 무료 등급은 요청 한도가 낮습니다(모델별 ~20회). 많이 쓰려면 해당 Google AI 프로젝트에 결제(종량제)를 활성화하세요. 소비자용 Gemini Advanced 구독은 API 쿼터와 무관합니다.

## 기술 스택
- Next.js 15 (App Router, TypeScript) — `output: 'export'` 정적 빌드
- Google Gemini (멀티모달, 브라우저 직접 호출), KaTeX
- GitHub Pages 배포 (`basePath: /bluepen`)

## 로컬 개발
```bash
npm install
npm run dev      # http://localhost:3000/bluepen
npm run build    # 정적 산출물 out/ 생성
```
