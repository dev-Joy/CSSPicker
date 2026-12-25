---
id: INT-20261225-003524
title: embed 미도달 레거시 코드 정리
status: done
priority: P1
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T00:42:12+09:00
---

# Intent: embed 미도달 레거시 코드 정리

## 문제 (Problem)
- Chrome Extension 제거 뒤에도 `packages/embed`에 `embed/main.ts`에서 도달하지 않는 소스 20파일, 2,060줄이 남아 있다.
- 이 파일들을 import하는 테스트가 18파일, 2,882줄 있어 쓰이지 않는 코드의 유지·검증 비용이 계속 든다.
- 영향: embed를 수정하는 개발자와 에이전트(사용자 화면 영향은 없음).

## 제안 결과 (Proposed outcome)
- 정리 대상으로 확정된 미도달 파일과 그 전용 테스트가 저장소에서 사라진다.
- 살아 있는 코드를 함께 검사하던 테스트는 해당 검사를 유지한다.
- 패널 동작은 이전과 같다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 개발자·에이전트.
- 모듈: `@csspicker/embed` — `packages/embed/components/`, `packages/embed/lib/`(agent-run, background, bridge, chrome, debugger, diff, messages, pairing), `packages/embed/embed/styles.css`.

## 제약 (Constraints)
- 미도달 파일은 번들에 들어가지 않으므로 지워도 번들은 거의 줄지 않는다. 목적은 유지보수이며 번들 감소를 완료 기준으로 삼지 않는다.
- `packages/embed/lib/messages/schemas.ts`(1,071줄)는 레거시가 아니다. InspectorPanel, `main-world/install.ts`, `use-style-request-preview.ts`가 쓴다.
- 테스트 18파일은 살아 있는 코드도 함께 검사할 수 있어 삭제 전에 하나씩 확인한다.
- planned/INT-20261224-125449가 미도달 파일인 AgentRunStatus와 ValueSlider를 수정 대상에 넣었으므로, 정리 대상인 ValueSlider를 삭제하면 그 intent의 범위를 고쳐야 한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [P1] packages/embed IIFE 번들 99.8% 포화(562,057/563,200B) 해소 및 미도달 Chrome Extension 레거시 코드 20파일(2,060줄) 정리·번들 경량화 — packages/embed/scripts/build-embed.mjs, lib/messages/schemas.ts (2026-12-24 종합 진단) (출처: IDEA-20261224-114758)
- D-01: 번들 포화 해소는 제외한다 — 근거: INT-20261224-223231(커밋 ab96c68)로 완료. 문구의 562,057/563,200B는 이전 수치이고, 현재 dist는 565,211B / 상한 583,680B(여유 18,469B, 96.8%)
- D-02: 헤드리스 실행 UI 3파일(AgentRunStatus.tsx·use-agent-run.ts·agent-run-state.ts, 506줄)과 그 테스트는 이번 정리에서 제외하고 그대로 둔다. 정리 대상은 나머지 17파일, 1,554줄이다 — 근거: 사용자 결정, 기능을 살릴지는 별도 결정 / 폐기 대안: 함께 삭제, 패널에 다시 연결
- 참조: `packages/embed/scripts/build-embed.mjs` `SIZE_LIMIT_BYTES` 상한 `570 * 1024`
- 참조: `packages/embed/components/` — AgentRunStatus.tsx(124), DeclarationRow.tsx(88), PairingBanner.tsx(58), UnitSelect.tsx(33), ValueSlider.tsx(68)
- 참조: `packages/embed/lib/agent-run/` — agent-run-state.ts(173), use-agent-run.ts(209)
- 참조: `packages/embed/lib/background/` — feature-router.ts(36), message-router.ts(169), pairing-storage-init.ts(33)
- 참조: `packages/embed/lib/bridge/` — isolated-bridge.ts(68), main-world-bridge.ts(73) / `packages/embed/lib/chrome/` — pairing-auto.ts(72), sidepanel-action.ts(15), tabs-activity.ts(13)
- 참조: `packages/embed/lib/debugger/preview-emulation.ts`(202) / `packages/embed/lib/diff/` — keyword-options.ts(22), slider-range.ts(47)
- 참조: `packages/embed/lib/messages/background-router.ts`(498) / `packages/embed/lib/pairing/read-pair-token.ts`(59)
- 참조: `packages/embed/embed/styles.css` `@source not` 컴포넌트 5줄도 함께 정리할 대상
- 참조: `packages/embed/lib/messages/schemas.ts`에서 파일 밖 사용처가 없는 export는 `parseTabNavigated`, `parsePreviewEmulationResult` 2개
- 참조: done/INT-20261216-174850(c8595e9)이 `packages/extension`을 삭제했지만 embed로 옮겨진 이 파일들은 남음. 130819·130820·130821은 AgentRunStatus와 PairingBanner를 미마운트로 제외함
- 범위 밖·전제: 번들 상한 변경, 의존성 교체, UI 변경. 미도달 파일이 모두 Extension 전용은 아니다 — AgentRunStatus와 use-agent-run은 헤드리스 실행 기능의 UI(INT-20261215-140846)다.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. 수치는 `embed/main.ts` 기준 정적 import 추적 결과(테스트, `testing/`, `env.d.ts` 제외)이며 빌드·테스트는 실행하지 않음. 검증 `pnpm --filter @csspicker/embed build` · `pnpm --filter @csspicker/embed test` · `pnpm --filter @csspicker/embed typecheck`
- 인계 지시: D-02의 제외 파일을 빼고 진행한다. 착수 시 import 추적을 다시 돌려 목록을 확인한다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-003526, INT-20261225-003528, INT-20261224-125449

## 미해결 질문 (Open questions)
- [x] 헤드리스 실행 UI(`AgentRunStatus.tsx`·`use-agent-run.ts`·`agent-run-state.ts`)를 어떻게 할까요? 선택지: ① 이번 정리에서 제외하고 그대로 둔다(권장 — 기능을 살릴지는 별도 결정) ② 함께 삭제한다(INT-20261224-125449 범위 수정 필요) ③ 패널에 다시 연결한다(별도 기능 작업으로 커짐) → 답변: ① 이번 정리에서 제외하고 그대로 둔다 (2026-12-25)

## 작업 (Tasks)
- [x] T-01 [P1] 착수 전 `embed/main.ts` 정적 import 추적 재확인 (2026-12-25)
- [x] T-02 [P1] 미도달 프로덕션 17파일(1,554줄) 삭제, D-02 3파일 유지 (depends: T-01) (2026-12-25)
- [x] T-03 [P1] 전용 테스트 15파일(2,284줄) 삭제, D-02 테스트 3파일 유지 (depends: T-02) (2026-12-25)
- [x] T-04 [P1] `packages/embed/embed/styles.css` 삭제 컴포넌트용 `@source not` 4줄 제거, `AgentRunStatus.tsx` 줄 유지 (depends: T-02) (2026-12-25)
- [x] T-05 [P1] `schemas.ts` 미사용 export 2개·보조 심볼 3건과 `schemas.test.ts` 정리 (depends: T-02) (2026-12-25)
- [x] T-06 [P1] `@csspicker/embed` typecheck·test·build와 최종 도달성 검증 (depends: T-03, T-04, T-05) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 미도달 프로덕션 17파일과 전용 테스트 15파일, 이번 삭제로 고아가 된 `lib/testing/raf.ts`까지 33파일을 지웠고 번들 크기는 그대로다(embed 단위 1,152건 통과, 정합성 1-pass `PASS_WITH_NOTES`).
- 헤드리스 실행 UI 3파일과 그 테스트는 D-02대로 유지했다.
- 상세: [result.md](result.md)
