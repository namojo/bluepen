---
name: nextjs-kids-tutor-architecture
description: 아동 학습지 풀이 도우미 Next.js 웹앱의 프로젝트 구조·API 라우트·컴포넌트·환경변수 컨벤션. Next.js 앱 초기 구성, 파일/폴더 구조 결정, API 라우트 추가, 프론트-백엔드 연동 구조, 환경변수 관리 작업 시 반드시 이 스킬을 사용할 것. backend-engineer와 frontend-engineer가 일관된 구조로 코드를 작성하도록 공유한다.
---

# Next.js Kids-Tutor Architecture — 프로젝트 구조 표준

backend·frontend 엔지니어가 **같은 구조 규약**으로 코드를 쓰게 해 경계면 버그를 줄인다. 한 명이 정한 폴더에 다른 한 명이 못 찾는 일을 막는다.

## 스택
- Next.js (App Router) + TypeScript
- AI: **Gemini 3.5 flash** via `@google/generative-ai` (Claude API 아님)
- 스타일: 프로젝트 시작 시 정함(Tailwind 권장). 인쇄는 `@media print`.

## 폴더 구조 (규약)
```
app/
  page.tsx                  # 홈: 사진 업로드 진입
  upload/                   # 업로드·인식 확인 화면
  solution/[id]/            # 수준별 풀이·해설 보기
  print/[id]/               # 인쇄 전용 뷰 (해설지/연습문제지)
  api/
    recognize/route.ts      # 이미지 → 문제 인식
    solve/route.ts          # 문제 → 풀이 + 유사문제
components/
  upload/                   # 업로더, 카메라
  solution/                 # 단계별 풀이 렌더러
  print/                    # 인쇄용 컴포넌트(printable-worksheet 표준)
lib/
  gemini.ts                 # Gemini 클라이언트·호출 (gemini-vision-solver 구현)
  types.ts                  # 공유 타입 = solver JSON 스키마의 TS 표현 ★계약★
```

## 계약은 타입으로 고정한다 (경계면 버그 방지)
solver 엔진의 JSON 출력 스키마를 `lib/types.ts`에 **단일 TS 타입**으로 정의하고, backend(응답)와 frontend(소비)가 **둘 다 이 타입을 import**한다. 필드명을 양쪽에서 따로 적지 않는다. 스키마가 바뀌면 이 파일만 고치면 양쪽이 컴파일 에러로 불일치를 잡는다.

```ts
// lib/types.ts — solver JSON 스키마와 1:1
export type GradeBand = "elem_high" | "mid_basic" | "mid_adv";
export interface SolveResponse {
  recognition: { problems: RecognizedProblem[]; needs_user_confirmation: boolean };
  solutions: Solution[];
  similar_problems: SimilarGroup[];
}
// ...RecognizedProblem, Solution, SimilarGroup 등 스키마대로
```

## 환경변수
- `.env.local`에 `GEMINI_API_KEY`, `GEMINI_MODEL`. `.gitignore`에 `.env*` 포함. 키를 코드/저장소에 넣지 않는다.
- 클라이언트에 노출하면 안 되는 키이므로 Gemini 호출은 **서버(API 라우트)에서만**. 브라우저에서 직접 Gemini를 부르지 않는다.

## 초기 구성
- `create-next-app`으로 시작(TypeScript, App Router). `spring-boot-init`이 아니라 Next.js다.
- 의존성: `@google/generative-ai`. 이미지 처리 필요 시 `sharp`(리사이즈).

## 자가 검증
- backend 응답 타입과 frontend 소비 타입이 같은 `lib/types.ts`를 쓰는가?
- Gemini 키가 서버에서만 쓰이는가(클라이언트 번들에 안 들어가는가)?
- 인쇄 뷰가 별도 라우트/스타일로 분리됐는가?
