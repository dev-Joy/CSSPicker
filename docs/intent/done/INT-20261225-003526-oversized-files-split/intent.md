---
id: INT-20261225-003526
title: 1,000줄 초과 파일 5개 책임별 모듈 분리
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-30
updated_at: 2026-12-29T22:48:27+09:00
---

# Intent: 1,000줄 초과 파일 5개 책임별 모듈 분리

## 문제 (Problem)
- 소스 파일 5개가 1,000줄을 넘고 여러 책임을 함께 담아, 변경 위치를 찾기 어렵고 서로 다른 작업이 같은 파일에서 충돌하기 쉽다.
- 영향: cli·embed·daemon을 수정하는 개발자와 에이전트.

## 제안 결과 (Proposed outcome)
- 5개 파일이 책임별 모듈로 나뉘고, 각 모듈의 역할을 파일 이름으로 알 수 있다.
- 현황(2026-12-29): 5개 중 2개(cli·daemon)는 나눴고, 2개(`schemas.ts`·`InspectorPanel.tsx`)가 남았다. `parse-style-request.ts`는 INT-20261229-215442에서 1,000줄 아래로 줄어 대상에서 뺐다(D-02).
- 외부에서 보이는 동작과 기존 테스트 결과는 바뀌지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 개발자·에이전트(최종 사용자 동작 변화 없음).
- 모듈: `packages/cli/src/mcp-config.ts`, `packages/embed/lib/style-request/parse-style-request.ts`(2026-12-29 제외, D-02), `packages/daemon/src/anchor/code-anchor-verifier.ts`, `packages/embed/lib/messages/schemas.ts`, `packages/embed/embed/InspectorPanel.tsx`.

## 제약 (Constraints)
- 동작 변경 없는 구조 분리만 한다.
- embed 파일 분리는 번들 크기에 영향을 줄 수 있다. 상한은 768KiB(786,432B)다(2026-12-29 사용자 지시로 720KiB에서 올림). 현재 크기는 Phase 2 착수 때 다시 잰다.
- embed 파일을 고치는 intent가 남아 있다. 순서는 INT-20261229-215442 → INT-20261225-011042 → INT-20261225-011038 → 이 intent다. 먼저 분리하면 근거 위치가 밀리고 충돌한다. 다른 선행 7건(INT-20261225-011031·011032·011033·011034·011039·011040·011041)은 모두 `done`이다(2026-12-29 확인). 처음 적었던 INT-20261224-125448·125449·130819~130822는 모두 끝났다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [P2] 1,000줄 초과 초대형 God 파일 5개(mcp-config.ts, parse-style-request.ts, code-anchor-verifier.ts, InspectorPanel.tsx, schemas.ts) 책임별 모듈 분리 — packages/cli, embed, daemon (2026-12-24 종합 진단) (출처: IDEA-20261224-114800)
- D-01: embed 3파일은 planned embed intent들이 끝난 뒤 분리한다 — 근거: 인용 라인이 밀리는 것을 막기 위함 / 폐기 대안: 5개 동시 분리
- D-02 (2026-12-29): Phase 2 대상에서 `parse-style-request.ts`를 뺀다. 남은 대상은 `schemas.ts`와 `InspectorPanel.tsx` 2개다 — 근거: INT-20261229-215442가 자연어 규칙 파서를 지워 2,030줄에서 259줄로 줄었다(미커밋 작업 트리 실측) / 폐기 대안: 계획대로 3개 모두 분리
- 참조: `packages/cli/src/mcp-config.ts` 1,515줄 — JSON(C) 파서·편집기(1-665), TOML 파서·편집기(666-1515). 주석으로 이미 나뉨
- 참조: `packages/embed/lib/style-request/parse-style-request.ts` 1,343줄 — 타입·상태, 위험 구문·조사 정리, 토큰화·경계·상태 수식어, 속성별 값 파서(789-1100), 구절 평가·진입점
- 참조: `packages/daemon/src/anchor/code-anchor-verifier.ts` 1,096줄 — 코드·JSX·정규식 마스킹, 태그·속성·텍스트 추출, 매칭, `verifyAnchor` 판정(892-), 팩토리·위치 동기화
- 참조: `packages/embed/lib/messages/schemas.ts` 1,071줄 — 메시지별 수기 파서: pick·편집 컨텍스트, 프리뷰, 인라인·LLM, 에이전트 프리뷰, hover·에뮬레이션, 레이어, DOM 이동
- 참조: `packages/embed/embed/InspectorPanel.tsx` 1,069줄 — 보조 함수 외에는 `InspectorPanel` 컴포넌트 하나(120-1069)가 상태·연결·핸들러·렌더링을 모두 담당
- 범위 밖·전제: 기능 추가, 버그 수정, 공개 계약 변경. 원래 대상이 아니던 `lib/preview/inline-style.ts`(1,520줄)와 `lib/style-request/use-style-request-preview.ts`(1,237줄)도 나누지 않는다. 필요하면 별도 아이디어로 다룬다(줄 수는 2026-12-29 실측). "5개"는 테스트와 lock 파일을 뺀 소스 기준이다.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. 줄 수는 2026-12-25 실측. 검증은 패키지별 `pnpm --filter @csspicker/daemon test` · `pnpm --filter @csspicker/embed test` · `pnpm --filter @csspicker/embed build`와 cli 패키지 테스트
- 인계 지시: cli(`mcp-config.ts`)와 daemon(`code-anchor-verifier.ts`)부터 분리하고, embed의 남은 2파일은 위 선행 intent 3건 뒤에 한다(2026-12-29 변경, D-02). `schemas.ts`의 미사용 export 정리는 INT-20261225-003524와 겹치므로 순서를 확인한다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-003524, INT-20261229-215442

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] Phase 1: cli `mcp-config.ts`, daemon `code-anchor-verifier.ts` 분리 (2026-12-27)
- [x] T-02 [P2] Phase 2 착수 확인: INT-20261229-215442 → INT-20261225-011042 → INT-20261225-011038 완료, 줄 수·export·사용처 재집계 (2026-12-30)
- [-] T-03 [P2] `parse-style-request.ts` 분리 — INT-20261229-215442에서 259줄로 줄어 나눌 이유가 없음 (2026-12-29, D-02)
- [x] T-04 [P2] `schemas.ts` 분리 (2026-12-30)
- [x] T-05 [P2] `InspectorPanel.tsx` 분리 (2026-12-30)
- [x] T-06 [P2] 통합 검증(전체 테스트·번들·브라우저·정합성 2-pass) (2026-12-30)

## 결과
- 완료일: 2026-12-30. Phase 1(`mcp-config.ts`·`code-anchor-verifier.ts`)과 Phase 2(`schemas.ts` 1,246줄 → 57줄 + 7파일, `InspectorPanel.tsx` 1,430줄 → 808줄 + 3파일; `parse-style-request.ts` 264줄은 D-02 제외) 분리를 완료해 진입점 public export 63개 보존·외부 import 변경 0건·26파일 전수 ≤ 1,000줄을 달성했다.
- `pnpm lint`·`oxlint import/no-cycle`(신규 순환 0건)·`oxfmt --check` 12/12·`typecheck` 6/6·`build` 6/6(`inspector.iife.js` 675,070 bytes < 786,432 bytes), 대상 테스트 및 Playwright `ui-shadcn` 36/36 + 재빌드 `text-change.spec.ts` 3/3 통과, `zAgent-conformance-reviewer` 2-pass `PASS_WITH_NOTES` + `PASS_WITH_NOTES`(코드 결함 0건).
- 상세: [result.md](result.md)
