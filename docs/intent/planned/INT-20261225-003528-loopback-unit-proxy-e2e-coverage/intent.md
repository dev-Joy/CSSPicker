---
id: INT-20261225-003528
title: loopback 단위 테스트와 CLI 프록시 경유 E2E 보강
status: planned
priority: P3
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T00:35:28+09:00
---

# Intent: loopback 단위 테스트와 CLI 프록시 경유 E2E 보강

## 문제 (Problem)
- 보안 판정에 쓰이는 `packages/shared/src/normalize/loopback.ts`에 직접 단위 테스트가 없다(간접 검사만 있음).
- `csspicker dev` 프록시를 거치는 E2E는 LLM 스타일 미리보기 1건뿐이라, 강제 해제·Host 차단의 프록시 경유 회귀를 잡지 못한다.
- 영향: shared·cli·daemon 개발자, 간접적으로 `csspicker dev` 사용자.

## 제안 결과 (Proposed outcome)
- `loopback.ts` 옆에 단위 테스트가 있고 허용·거부 경계 사례를 검사한다.
- 프록시 경유 강제 해제와 Host 차단이 E2E로 검증된다.
- 에이전트 설정은 프록시 경유 HTTP 수준에서 검증된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 개발자·에이전트.
- 모듈: `packages/shared/src/normalize/`, `e2e/tests/ui`.

## 제약 (Constraints)
- 강제 해제와 Host 차단의 프록시 E2E는 INT-20261225-003523 수정 전에는 실패할 것으로 보인다(예상, 미실행). INT-20261225-003523 완료에 의존한다.
- loopback 단위 테스트는 독립적이라 먼저 할 수 있다.
- 에이전트 설정은 UI가 embed에서 미도달이라 패널 E2E를 만들 수 없다. HTTP 수준 검사로 한정한다.
- 단위 테스트는 대상 옆 `*.test.ts`, E2E는 루트 `e2e/`에 둔다(AGENTS.md §4-5). shared 수정 시 전체 `pnpm test`·`pnpm typecheck`를 실행한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [P3] 보안 핵심 유틸(packages/shared/src/normalize/loopback.ts) 단위 테스트 및 csspicker dev 프록시 경유 핵심 흐름(강제 해제·에이전트 설정·Host 차단) E2E 테스트 보강 — packages/shared, e2e/tests/ui (2026-12-24 종합 진단) (출처: IDEA-20261224-114802)
- D-01: 독립적인 단위 테스트와 INT-20261225-003523에 의존하는 프록시 E2E를 태스크로 구분한다 — 근거: 의존성이 다름
- 참조: `packages/shared/src/normalize/`에 `loopback.test.ts` 없음. 간접 검사는 `packages/daemon/src/security.test.ts:192-208`(두 함수 직접 단언), `packages/cli/src/proxy.test.ts:307`, `packages/shared/src/normalize/origin-key.test.ts:37-43`(`isLoopbackHost`)
- 참조: `e2e/tests/ui/style-preview-llm.spec.ts:344` 프록시 경유 E2E의 유일한 사례(generic 래퍼)
- 참조: `e2e/tests/ui/force-release.spec.ts:14` 강제 해제는 데몬 직접 연결만 검사
- 참조: `e2e/tests/ui/security.spec.ts` Host 차단은 데몬 직접 연결만 검사(`evil.example` → 403)
- 참조: e2e에서 `/agents`·`/runs`는 0건. 시안 결정은 `e2e/tests/core/agent-preview.spec.ts`가 데몬 직접 연결로만 검사
- 범위 밖·전제: 제품 코드 수정은 INT-20261225-003523에서 한다. Vite 래퍼 경유 E2E도 없지만(INT-20261224-123630 `result.md`가 미검증 환경으로 명시) 원 요구에 없어 포함하지 않는다.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. 테스트는 실행하지 않고 파일로 확인함. 검증 `pnpm test` · `pnpm typecheck` · `pnpm build` 후 `pnpm test:e2e`
- 인계 지시: loopback 단위 테스트부터 작성하고, 프록시 E2E는 INT-20261225-003523 완료 후 추가한다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-003523, INT-20261225-003524

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P3] (착수 시 분해 예정)
