---
name: gemini-vision-solver
description: 사진 속 학습지 문제를 Gemini 3.5 flash 멀티모달로 인식·풀이하고 유사 문제를 생성하는 엔진을 구현·설계할 때 사용. 사진 업로드 문제풀이, Gemini 비전 연동, 문제 인식(OCR), 단계별 풀이 생성, 틀린문제 오개념 분석, 유사문제 생성, 풀이 JSON 출력 스키마 작업 시 반드시 이 스킬을 사용할 것. solver-architect가 엔진을 설계하거나 backend-engineer가 API에 구현할 때, 그리고 풀이 품질·프롬프트·스키마를 개선·재작업할 때도 사용한다.
---

# Gemini Vision Solver — 사진 문제 풀이 엔진

학습지 문제 사진 한 장을 **인식 → 수준별 풀이 → 유사문제 생성**으로 처리하는 엔진을 만든다. 모델은 **Gemini 3.5 flash**(멀티모달)를 쓴다. Claude API가 아니다.

## 왜 3단계로 나누는가
한 번의 호출로 인식·풀이·생성을 모두 시키면 인식 오류가 풀이로 전파되고 디버깅이 어렵다. 단계를 나누면 각 단계의 출력을 검증·재시도할 수 있고, 인식 결과를 사용자에게 확인받은 뒤 풀이로 넘어갈 수 있다. 단, 지연이 중요하면 인식+풀이를 한 호출로 합치고 유사문제만 분리해도 된다 — 트레이드오프를 의식적으로 선택하라.

## 단계 1 — 문제 인식 (이미지 → 구조화된 문제)
사진을 Gemini에 보내 문제를 텍스트·구조로 추출한다. 동시에 아이 답안(손글씨)이 있으면 함께 읽는다.

프롬프트가 반드시 다루어야 할 것:
- 여러 문제가 한 사진에 있을 수 있음 → 문제별로 분리
- 흐림/기울어짐 → 읽은 확신도를 함께 반환
- 수식·도형·표 → LaTeX 또는 명확한 텍스트 표기로
- 아이가 쓴 답 → `student_answer`로 별도 추출

저확신(`recognition_confidence`가 낮음)이면 풀이로 넘어가지 말고 `needs_user_confirmation: true`로 사용자에게 되묻게 한다. **틀린 인식 위에 쌓은 풀이는 아이에게 잘못된 것을 가르친다.**

## 단계 2 — 수준별 풀이 (문제 → 단계별 해설)
인식된 문제를 받아 **아이 수준에 맞는** 단계별 풀이를 생성한다. 난이도 기준은 `grade-level-pedagogy` 스킬을 따른다.

프롬프트 핵심:
- 정답만 주지 말 것. **왜 그렇게 푸는지**를 단계로 설명.
- 학년대(`grade_band`)를 입력으로 받아 어휘·단계 수·예시를 조절.
- 아이 답안이 있으면 **어디서 왜 틀렸는지(오개념)**를 짚는다.
- 핵심 개념(`concept`)을 명시 — 유사문제 생성과 학부모 안내에 쓰인다.

## 단계 3 — 유사 문제 생성 (오개념 → 연습 문제 + 해설)
틀린 문제의 핵심 개념·오개념을 겨냥한 유사 문제를 N개(기본 3개) 만든다. **각 문제에 정답과 해설을 함께 생성**한다 — 인쇄 학습지에 채점용으로 들어가야 하기 때문이다. 난이도는 원문제와 같거나 한 단계 쉬운 것부터 점증(scaffolding)하도록 한다.

## 출력 JSON 스키마 (계약)
이 스키마가 backend·frontend·print의 **계약**이다. 필드명을 임의로 바꾸면 경계면 버그가 난다. 변경 시 solver-architect가 backend·print에 통지한다.

```json
{
  "recognition": {
    "problems": [
      { "id": "p1", "text": "문제 텍스트(수식 LaTeX 가능)",
        "student_answer": "아이가 쓴 답 또는 null",
        "recognition_confidence": 0.0 }
    ],
    "needs_user_confirmation": false
  },
  "solutions": [
    { "problem_id": "p1", "grade_band": "elem_high|mid_basic|mid_adv",
      "concept": "핵심 개념(예: 분수의 나눗셈)",
      "answer": "정답",
      "steps": [ { "n": 1, "explain": "쉬운 말 설명", "math": "선택적 수식" } ],
      "mistake_analysis": "아이 답안 기준 오개념 설명 또는 null" }
  ],
  "similar_problems": [
    { "problem_id": "p1", "items": [
      { "id": "s1", "text": "유사 문제", "answer": "정답",
        "solution_steps": [ { "n": 1, "explain": "..." } ] }
    ] }
  ]
}
```

자세한 구현(SDK 호출, 이미지 인코딩, 재시도, 모델 id 확인)은 `references/implementation.md`를 읽어라.

## 품질 체크 (자가 검증)
- 인식 결과를 사람이 읽고 사진과 일치하는가?
- 풀이가 정답만이 아니라 **이유를 단계로** 설명하는가?
- 풀이 어휘가 지정한 학년대에 맞는가? (`grade-level-pedagogy` 기준)
- 유사문제 각각에 정답·해설이 들어 있는가?
- 저확신 사진에서 `needs_user_confirmation`이 동작하는가?
