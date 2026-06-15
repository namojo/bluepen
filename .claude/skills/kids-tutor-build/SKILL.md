---
name: kids-tutor-build
description: 아이가 학습지(빨간펜·구몬) 문제 사진을 올리면 수준에 맞게 풀이·설명하고 유사 문제를 인쇄까지 해주는 웹서비스를 에이전트 팀으로 구축·개선하는 오케스트레이터. 이 학습지 풀이 도우미 서비스의 기능 추가·화면/풀이/인쇄 구현·버그 수정·풀이 품질 개선 작업 시 반드시 이 스킬을 사용할 것. "학습지 도우미 만들어줘/이어서 해줘/다시 실행/재실행/업데이트/수정/보완/개선", "사진 풀이 기능", "유사문제 인쇄", "풀이가 너무 어렵다/쉽다", "인식이 안 된다", "초등/중등 풀이", "{이 서비스의 일부}만 다시" 같은 요청에 트리거한다. 단순 질문은 직접 답해도 된다.
---

# Kids-Tutor Build — 오케스트레이터

학습지 문제 사진 → 수준별 풀이 → 유사문제 인쇄 웹서비스를 **에이전트 팀**으로 만들고 진화시킨다.

**실행 모드:** 에이전트 팀(기본). 기획·설계는 순차, 구현(backend/frontend/print)은 병렬, QA는 모듈 완성마다 점진적으로 끼어든다.

**모델 규칙:** 모든 Agent/팀원 호출에 `model: "opus"`를 명시한다.

## Phase 0 — 컨텍스트 확인 (항상 먼저)
`_workspace/` 존재 여부와 요청 성격으로 실행 모드를 정한다:
- `_workspace/` 없음 → **초기 실행** (Phase 1부터 전체)
- `_workspace/` 있음 + 부분 수정 요청("인쇄만 고쳐", "풀이가 어렵다") → **부분 재실행** (해당 에이전트만 재호출, 그 산출물만 갱신)
- `_workspace/` 있음 + 새 입력/새 기능 → **새 실행** (기존 `_workspace/`를 `_workspace_prev/`로 옮기고 진행)

부분 재실행 매핑: 풀이 품질→solver-architect, 화면→frontend-engineer, API/Gemini→backend-engineer, 인쇄→print-designer, 기획/범위→product-planner, 통합 버그→qa-verifier.

## Phase 1 — 기획 (순차)
1. `TeamCreate`로 `kids-tutor-team` 구성: product-planner, solver-architect, backend-engineer, frontend-engineer, print-designer, qa-verifier.
2. product-planner에게 기획 위임 → `_workspace/01_planner_spec.md` (화면 명세 + 학년별 난이도 정책 + 사용자 여정).
3. 산출물을 리더가 검토하고 팀에 공유.

## Phase 2 — 풀이 엔진 설계 (순차)
solver-architect에게 위임 → `_workspace/02_solver_engine.md` (인식/풀이/유사문제 프롬프트 + **JSON 출력 스키마**).
- 이 JSON 스키마가 backend·frontend·print의 **계약**이다. 확정 후 세 에이전트에 공유한다.

## Phase 3 — 구현 (병렬)
세 에이전트가 동시에 작업. `TaskCreate`로 작업·의존성 등록, 팀원은 `SendMessage`로 경계면을 직접 맞춘다.
- **backend-engineer:** API 라우트 + Gemini 연동 → 코드 + `_workspace/03_backend_contract.md`.
- **print-designer:** 인쇄 레이아웃 스펙 → `_workspace/04_print_layout.md` + 인쇄 컴포넌트.
- **frontend-engineer:** 업로드·풀이·인쇄 뷰 UI. backend 계약과 print 레이아웃을 소비.
- 공유 타입 `lib/types.ts`(= solver JSON 스키마)를 backend·frontend가 함께 import해 경계면을 컴파일러로 고정.

## Phase 4 — 점진적 QA
qa-verifier가 **각 모듈 완성 직후** 검증(전체 후 1회 아님). API 응답 shape ↔ 프론트 소비 shape 교차 비교, 전체 사용자 여정 동작 확인, 풀이 수준 적합성·유사문제 정답 포함 표본 확인 → `_workspace/05_qa_report.md`.
- 버그는 담당 에이전트에 SendMessage로 위치·기대값과 함께 반환 → 수정 → 재검증(통과까지).

## Phase 5 — 종합 및 보고
리더가 결과를 종합하고, 실행 방법(`.env.local` 설정, `npm run dev`)과 남은 한계를 사용자에게 보고한다. 팀 정리.

## 데이터 전달 프로토콜
- **태스크 기반**(`TaskCreate`/`TaskUpdate`): 진행·의존성 추적.
- **파일 기반**(`_workspace/{phase}_{agent}_{artifact}.md`): 명세·계약·리포트 등 산출물. 중간 파일 보존(감사용).
- **메시지 기반**(`SendMessage`): 경계면 실시간 조율, 버그 반환.
- 코드는 프로젝트 트리에 직접, 설계 문서는 `_workspace/`에.

## 에러 핸들링
- 에이전트 1회 재시도 후 재실패 → 그 산출물 없이 진행하되 최종 보고에 누락 명시.
- 상충 데이터/요구는 삭제하지 않고 출처 병기 후 리더 결정.
- Gemini 연동 실패는 코드의 fallback(재시도→명확한 에러 응답)으로 처리. 빌드 불가 등 검증 차단은 qa-verifier가 즉시 에스컬레이션.
- 계약(JSON 스키마) 변경은 backend·frontend·print 전원에 통지 의무.

## 테스트 시나리오
**정상 흐름:** 초등 고학년 분수 문제 사진 1장 업로드 → 인식 확인 → `elem_high` 풀이(단계별·쉬운 말) + 유사문제 3개(정답·해설 포함) → 인쇄 미리보기에서 연습문제지(답 숨김)·해설지·정답 별지가 깨끗이 출력. qa-verifier가 API↔프론트 shape 일치와 전 여정 동작을 증거로 확인.

**에러 흐름:** 흐린 사진 업로드 → 인식 저확신 → `needs_user_confirmation: true` → 프론트가 "다시 찍어 주세요" 안내 → 사용자 재업로드. Gemini 타임아웃 시 1회 재시도 후 명확한 에러 메시지(빈 화면/콘솔 에러 아님). qa-verifier가 두 엣지 경로를 점검.

## 팀 크기
6명(대규모). 팀원당 작업 4~5개. Phase 3 구현이 가장 무거우므로 의존성(계약 확정 → 병렬 구현)을 명확히 해 조율 오버헤드를 줄인다.
