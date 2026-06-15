# Gemini Vision Solver — 구현 참조

backend-engineer가 풀이 엔진을 Next.js API로 구현할 때 읽는다.

## 모델 id 확인 (먼저 할 것)
사용자는 "Gemini 3.5 flash"를 지정했다. SDK에서 쓰는 정확한 모델 식별자는 출시 시점에 따라 다를 수 있으므로(`gemini-3.5-flash` 등), **코드에 박지 말고 환경변수 `GEMINI_MODEL`로 분리**하고 기본값만 둔다. 구현 전 Google AI 공식 문서로 현재 식별자와 멀티모달 입력 형식을 확인하라(`document-specialist`/웹 문서 참조).

```
GEMINI_API_KEY=...        # 절대 코드에 하드코딩 금지
GEMINI_MODEL=gemini-3.5-flash   # 실제 식별자로 교체
```

## SDK 호출 패턴 (@google/generative-ai)
```ts
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const model = genAI.getGenerativeModel({
  model: process.env.GEMINI_MODEL!,
  generationConfig: { responseMimeType: "application/json" }, // JSON 강제
});

// 이미지 + 프롬프트 (멀티모달)
const result = await model.generateContent([
  { inlineData: { mimeType: "image/jpeg", data: base64Image } },
  { text: recognitionPrompt },
]);
const json = JSON.parse(result.response.text());
```

`responseMimeType: "application/json"`로 구조화 출력을 강제하면 파싱 안정성이 크게 오른다. 가능하면 `responseSchema`로 스키마까지 지정하라(SDK 버전 지원 시).

## 이미지 처리
- 업로드는 `multipart/form-data` 또는 base64 JSON. 용량 제한(예: 10MB)·형식 검증(jpeg/png/webp; heic는 변환).
- Gemini inline data는 base64. 큰 이미지는 전송 전 리사이즈(긴 변 ~1500px)로 비용·지연 절감, 단 글씨가 뭉개지지 않을 정도로.

## API 라우트 구성 (권장)
- `POST /api/recognize` — 이미지 → 단계1 인식 결과(저확신이면 여기서 사용자 확인)
- `POST /api/solve` — 확인된 문제 → 단계2 풀이 + 단계3 유사문제 (또는 분리)
- 지연이 문제면 `recognize`+`solve`를 한 호출로 합치는 옵션도 둔다.

## 실패 처리 (필수)
- **업스트림 에러를 뭉개지 말 것.** Gemini 실패를 전부 일반 에러로 덮으면 개발자가 원인을 못 보고(실제 발생: 429 쿼터 초과가 "잠시 후 다시" 로 덮여 진단 불가) 사용자도 모호한 안내를 받는다. 반드시 업스트림 status/code를 분류한다:
  - **429 (quota/rate limit)** → `QUOTA_EXCEEDED`, HTTP 429, "지금 이용량이 많아요" 류 안내. **429에는 재시도 금지**(쿼터만 더 소모).
  - **타임아웃/Abort** → `TIMEOUT`, HTTP 504.
  - **그 외 5xx/네트워크/파싱 실패** → `RECOGNITION_FAILED`/`SOLVE_FAILED`, HTTP 502. 타임아웃·5xx만 1회 재시도.
- **원본 에러를 서버 로그에 남길 것**(`console.error`로 status+message). 라우트가 사용자에게는 쉬운 말로, 로그에는 진짜 원인을 기록한다.
- 인식 저확신 → 에러가 아니라 `needs_user_confirmation: true`로 정상 반환.
- 참고: 무료 등급(`generate_content_free_tier_requests`)은 한도가 매우 낮다(모델별 ~20 req). 실서비스는 API 프로젝트에 billing(종량제) 활성화 필요 — 소비자용 Gemini Advanced 구독은 API 쿼터와 무관.

## 프롬프트 작성 메모
- 각 단계 프롬프트에 **출력 JSON 스키마를 그대로 넣어** 형식을 고정한다.
- 학년대(`grade_band`)를 풀이 프롬프트 변수로 주입하고, 어휘/단계 기준은 `grade-level-pedagogy`에서 가져온다.
- 한국 학습지(빨간펜·구몬) 문제는 한국어다. 프롬프트·출력 모두 한국어로 지정한다.
