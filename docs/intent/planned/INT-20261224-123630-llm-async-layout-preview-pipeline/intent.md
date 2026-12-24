---
id: INT-20261224-123630
title: 경량 LLM 기반 2단계 비동기 복합·레이아웃 CSS 미리보기
status: planned
priority: P2
created: 2026-12-24
updated: 2026-12-24
updated_at: 2026-12-24T12:36:30+09:00
---

# Intent: 경량 LLM 기반 2단계 비동기 복합·레이아웃 CSS 미리보기

## 문제 (Problem)
- `"버튼 왼쪽으로 3*3 배열로 해줘"` 같은 복합·레이아웃 자연어는 로컬 규칙 파서의 `17종` 인라인 속성(`packages/embed/lib/style-request/dictionary.ts:4-28`)과 문서당 단일 요소 스냅샷(`packages/embed/lib/preview/inline-style.ts:42-183`) 구조로는 해석·미리보기할 수 없어, 복잡한 요청 입력 시 미리보기가 전면 실패한다.

## 제안 결과 (Proposed outcome)
- 1단계 로컬 규칙 파서에서 `failures`(미해석·레이아웃·복합 표현)가 남을 때만 입력 멈춤 `600~800ms` 디바운스로 비동기 LLM 미리보기를 자동 호출하고(재입력 시 이전 요청 `Abort`), 진행 중 취소 및 API 키 미설정 시 로컬 파서 결과만으로 우아한 폴백을 제공한다.
- `packages/daemon`에 경량 API 모델(Flash-Lite / Haiku / mini 등, 사용자 API 키 설정)을 직접 호출하는 미리보기 엔드포인트를 추가하고, 선택 요소의 최소 DOM·Computed Style 컨텍스트를 전달해 `0.5~1.5초` 내 JSON 스키마 기반 안전한 CSS 패치만 수신한다.
- DOM 미리보기 적용 범위를 `self` + 직계 `parent` / `children`의 CSS 선언까지 확장(DOM 노드 추가·삭제 금지)하고, 모든 선언을 `validateSafePreviewDeclaration`으로 검증한 뒤 취소/해제 시 `100%` 원복을 보장한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- CSSPicker 인스펙터에서 복합·레이아웃 자연어 스타일 요청의 즉각적인 시각 미리보기를 원하는 사용자
- `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 (공유 계약 선행 갱신 대상, `AGENTS.md` §4.2)
- `packages/shared/src/schemas/preview.ts:13-69` (프리뷰 요청/응답·타깃 스키마)
- `packages/shared/src/css-safety.ts:5-130` (`validateSafePreviewCss`, `validateSafePreviewDeclaration`)
- `packages/daemon/src/http/router.ts:5-26`, `packages/daemon/src/http/router.ts:63-84`, `packages/daemon/src/server.ts:357-377`, `packages/daemon/src/server.ts:413-435` (라우트 등록·인증)
- `packages/daemon/src/routes/previews.ts:47-193`, `packages/daemon/src/preview-store.ts:35-249` (프리뷰 라우트·스토어)
- `packages/daemon/src/runner/agent-config-store.ts:18-103` (설정 영속 저장 패턴 `0600` + ACL)
- `packages/embed/lib/style-request/use-style-request-preview.ts:55-242` (디바운스 비동기 호출·`Abort`·상태 전이)
- `packages/embed/lib/preview/inline-style.ts:42-183`, `packages/embed/lib/messages/install-content.ts:518-570` (다중 요소 `self`/`parent`/`children` 스냅샷 적용 및 원복)

## 제약 (Constraints)
- 패키지 의존 방향(`packages/shared` ← `daemon`·`mcp-server`·`embed`, `shared`는 `zod` 외 런타임 의존성 금지, `embed`는 Node 내장 모듈 import 금지, `AGENTS.md` §4.1) 준수.
- 공유 계약 스키마 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선행 갱신 후 `packages/shared` 반영(`AGENTS.md` §4.2).
- 보안 불변 규칙(`AGENTS.md` §4.6): 데몬 `127.0.0.1` 바인딩 한정, API 키 저장 파일 권한 `0600` + Windows ACL(`writePrivateFileAtomic` + `applyOwnerOnlyAcl`), API 키·토큰의 로그·stdout·커밋 노출 절대 금지.
- DOM 구조(노드 추가/삭제) 변경 금지, 모든 LLM 반환 CSS 선언은 `validateSafePreviewDeclaration`(`packages/shared/src/css-safety.ts:121-130`) 검증 필수.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 미리보기에서 "글자 빨갛게", "모서리 각지게", "글자 하얗고 버튼 파랗고 모서리 각지게"(`color:white; background-color:blue; border-radius:0;`), "버튼 왼쪽으로 3*3 배열로 해줘" 같은 한국어 스타일·레이아웃 요청을 CSS 미리보기로 잘 변환할 수 있도록 2단계 하이브리드 미리보기 체계로 고도화한다. (출처: 대화 요청) (공통 — INT-20261224-123629)
- D-01: 한국어 → CSS 미리보기 변환 아키텍처는 2단계 하이브리드(1단계: 로컬 규칙 파서 0ms 즉시 적용 + 2단계: 미해석 복합·레이아웃 자연어는 데몬 경유 경량 API LLM으로 비동기 CSS 미리보기 생성)로 확정한다 — 근거: 단순 스타일의 0ms 즉각 반응과 복합 자연어의 범용성을 동시에 확보하며 규칙 폭발을 방지 / 폐기 대안: 로컬 규칙 파서 단독 확장(자유 자연어 미지원), 미리보기 전체 LLM 통합(단순 색상 변경에도 지연·의존성 발생). (공통 — INT-20261224-123629)
- D-02: 2단계 비동기 LLM 미리보기는 `packages/daemon`에서 경량 API 모델(Flash-Lite·Haiku·mini 등 사용자 API 키 설정)을 직접 호출하며, 키 미설정 시 로컬 규칙 파서만으로 폴백한다 — 근거: `0.5~1.5초` 빠른 응답과 JSON 스키마 강제 가능, 키 미설정 환경도 무중단 폴백 / 폐기 대안: 기존 코딩 에이전트 CLI 재사용(3~10초 부팅 지연), 로컬 LLM(Ollama) 전용(사용자 PC 설치·사양 부담).
- D-03: LLM 미리보기 DOM 적용 범위는 선택 요소(`self`) + 직계 부모(`parent`)/자식(`children`)의 CSS 선언까지만 허용하고 DOM 추가·삭제는 금지하며 취소 시 원복을 보장한다 — 근거: `"버튼 왼쪽으로 3*3 배열로 해줘"`처럼 부모 컨테이너에 `display: grid`를 걸어야 하는 요청을 안전하게 미리보기 가능 / 폐기 대안: 단일 선택 요소만 허용(버튼 클릭 시 `3*3 배열` 불가), 페이지 전체 CSS 룰 주입(타 요소 오염 위험).
- D-04: LLM 미리보기 호출은 1단계 로컬 파서 미해석 시 입력 멈춤 `600~800ms` 디바운스 자동 호출 + 재입력 시 이전 요청 `Abort`(취소)로 동작한다 — 근거: 단순 스타일은 로컬에서 `0ms` 완료되어 API 비용 `0`, 복합 입력은 추가 클릭 없이 자연스럽게 미리보기 / 폐기 대안: 수동 "AI 미리보기" 버튼 클릭 전용(흐름 단절), Enter 키 트리거(기존 제출 UX 충돌).
- D-05: 분해 — 그룹 2/2: 경량 LLM 기반 2단계 비동기 복합·레이아웃 CSS 미리보기 분리, 근거: ① 독립 결과·② 단독 완료 가능(기존 `parseStyleRequest` `failures` 계약에 연결)·③ 영향 경계 분리(`shared`·`daemon`·`embed` 비동기/DOM 패치)·④ 선후 의존 없음·⑤ AC 독립 검증 / 폐기 대안: 로컬 규칙 파서 고도화와 1개 대형 intent 통합(변경 범위·보안/API 검증 주기 혼재).
- 참조: `packages/embed/lib/style-request/dictionary.ts:4-28` 로컬 규칙 파서 17종 인라인 속성 정의
- 참조: `packages/shared/src/schemas/preview.ts:13-69` 프리뷰 요청/응답·타깃 스키마
- 참조: `packages/shared/src/css-safety.ts:5-130` `validateSafePreviewCss`, `validateSafePreviewDeclaration`(`121-130`) 안전 CSS 검증
- 참조: `packages/daemon/src/http/router.ts:5-26`, `packages/daemon/src/http/router.ts:63-84`, `packages/daemon/src/server.ts:357-377`, `packages/daemon/src/server.ts:413-435` 데몬 라우트 등록 및 인증 경계
- 참조: `packages/daemon/src/routes/previews.ts:47-193`, `packages/daemon/src/preview-store.ts:35-249` 기존 프리뷰 라우트 및 스토어 구현
- 참조: `packages/daemon/src/runner/agent-config-store.ts:18-103` 설정 영속 저장 패턴(`0600` + Windows ACL `writePrivateFileAtomic`·`applyOwnerOnlyAcl`)
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:55-242` 스타일 요청 프리뷰 훅(디바운스·비동기 상태 전이 지점)
- 참조: `packages/embed/lib/preview/inline-style.ts:42-183`, `packages/embed/lib/messages/install-content.ts:518-570` 현행 단일 요소 스냅샷 적용·원복 구조
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 공유 계약 SSOT 선행 갱신 대상
- 범위 밖·전제: 로컬 한국어 규칙 파서 어간·어미 정규화·정성 프리셋(그룹 1/2 소관), DOM 노드 추가/삭제·HTML 구조 변경, 실제 소스 코드 파일 반영(기존 에이전트 실행 파이프라인 소관).
- 환경·재현: 기존 소스(`packages/embed/lib/style-request/dictionary.ts:153-270`)에는 `빨갛게`·`각지게`가 반영돼 있으나 번들(`packages/embed/dist/inspector.iife.js`, `packages/cli/dist/inspector.iife.js`)이 구버전 상태였고, 최신 소스에서도 연결어미(`-고`)·요소명 단독(`버튼`)·정성 프리셋(`둥글게`)·복합 레이아웃(`"버튼 왼쪽으로 3*3 배열로 해줘"`)이 미리보기에 적용되지 않음. (공통 — INT-20261224-123629)
- 인계 지시: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성 시 `shared` 스키마 계약(`spec.md` §6 선행 갱신 포함), 데몬 API 키 보관(`0600`)·프로바이더 어댑터 인터페이스, 다중 요소(`self`/`parent`/`children`) 스냅샷 원복 시퀀스를 명시하라.
- 관련 intent: INT-20261224-123629

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)
