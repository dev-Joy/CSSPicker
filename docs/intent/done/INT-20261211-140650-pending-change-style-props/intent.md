---
id: INT-20261211-140650
title: 변경 내역에 스타일 결정 props 전달
status: done
priority: P2
created: 2026-12-11
updated: 2026-12-12
updated_at: 2026-12-11T15:38:29+09:00
---

# Intent: 변경 내역에 스타일 결정 props 전달

## 문제 (Problem)
- 변경 내역의 현재 payload에는 variant·size·sx 등 스타일 결정 props가 포함되지 않아, 이를 필요로 하는 변경 처리 단계에서 해당 정보를 사용할 수 없다.
- 변경 내용을 생성·검토·적용하는 CSSPicker 사용자와 공유 계약 및 edit message 흐름을 유지보수하는 개발자가 영향을 받는다.

## 제안 결과 (Proposed outcome)
- 변경 내역(pending change)에 스타일 결정 props를 전달해 후속 변경 처리에서 사용할 수 있도록 계약과 메시지 흐름을 명세한다.
- 현재 자연어인 `styleRequest`와 props 데이터의 역할을 구분한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 컴포넌트의 스타일 결정 정보를 포함해 변경 내역을 검토·처리하는 사용자.
- 시스템: `PendingChange` 공유 schema, extension `EditContext` 메시지 타입 및 관련 생성·전달 흐름.

## 제약 (Constraints)
- 이번 요구는 별도 아이디어로 분리된 독립 범위이며 3D 기능 삭제 범위에 포함되지 않는다.
- `styleRequest`는 자연어 입력이며 props 데이터와 같은 것으로 간주하지 않는다.
- 필드 형식·직렬화 허용 범위·민감 정보 제외 기준은 정해지지 않았으므로 추측해 확정하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: - [IDEA-20261210-235826] 변경 내역(pending change)에 스타일 결정 props(variant·size·sx 등)를 실어 보내기 — INT-20261210-235655(3D 레이어 뷰 전면 삭제) D-04에서 범위 밖으로 분리(2026-12-10)
- D-01: props 전달은 3D 삭제와 독립된 intent로 관리한다. 근거: `INT-20261210-235655` D-04에서 명시적으로 범위 밖으로 분리됐다. 폐기 대안: 3D 삭제 intent에 병합한다.
- 참조: `packages/shared/src/schemas/pending-change.ts:31-39` — 현재 `PendingChange` fields가 정의되어 있으며 props payload는 포함되지 않았다.
- 참조: `packages/extension/lib/messages/types.ts:78-95` — 현재 `EditContext` 타입에는 스타일 결정 props가 없다.
- 참조: `docs/intent/done/INT-20261210-235655-remove-layer-3d-view/intent.md` D-04 — 스타일 결정 props 전달은 D-04에서 범위 밖으로 분리됐다.
- 범위 밖·전제: 3D 기능의 삭제·복원, `styleRequest`를 props로 대체하는 것, 특정 프레임워크의 props 전체를 무제한 전달하는 것. 구현 intent이며, 착수 전 Spec/Plan Gate를 통과해야 한다.
- 환경·재현: 저장소는 pnpm 모노레포다. 원 요구는 props 예시로 `variant·size·sx`를 제시했으며, 실행 명령·OS·브라우저 버전·실측값은 제공되지 않았다.
- 인계 지시: `z_skill_intent_to_specplan`에서 props payload의 타입·허용 값·직렬화·생성 및 전달 지점을 결정한다. 임의 props 전체 노출 여부와 React 외 컴포넌트 적용 여부는 근거 없이 가정하지 말고 질문으로 확정한다.

## 미해결 질문 (Open questions)
- [x] `variant·size·sx` 중 어떤 값과 타입을 허용할지, 임의 props 전체를 전달할지 명세 단계에서 결정해야 한다. → 답변: 명시적 allowlist (권장) — variant·size·sx만 우선 허용하고 구체 타입은 각 fixture/컴포넌트 선언에 근거해 정의, 임의 props는 전송하지 않음. (2026-12-11)

## 작업 (Tasks)
- [x] T-01 [P2] Spec/Plan Gate를 통과하고 스타일 결정 props의 payload·허용 범위·전달 흐름을 명세한다. (2026-12-11)
- [x] T-02 [P2] 계약 SSOT §6.1.6 갱신 + shared 스키마 — plan.md §2 Step 1~2 (2026-12-12)
- [x] T-03 [P2] extension 수집·메시지·Draft 전달 — plan.md §2 Step 3~6 (depends: T-02) (2026-12-12)
- [x] T-04 [P2] daemon·mcp-server 통과 테스트·description — plan.md §2 Step 7~8 (depends: T-02) (2026-12-12)
- [x] T-05 [P2] 전체 검증·e2e — plan.md §2 Step 9 (depends: T-03, T-04) (2026-12-12)

## 결과
- `PendingChange.styleProps`(allowlist `variant`·`size`·`sx` + `componentName`)를 계약 SSOT·shared 스키마에 추가하고, extension MAIN world 수집→메시지→Draft→`POST /changes` 전달 흐름을 연결했다(데몬 무해석 통과·MCP 자동 노출). 커밋 `09c7e05`, VERSION `0.1.167`.
- 검증: `pnpm test` 4패키지 실패 0·`typecheck`/`format:check` exit 0·E2E core 33 passed·정합성 `필수(하드)` 2-pass + 재판정 PASS. 완료일: 2026-12-12
- 상세: [result.md](result.md)
