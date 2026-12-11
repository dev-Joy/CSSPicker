---
id: INT-20261211-140648
title: 비React 단일 HTML 지원
status: done
priority: P2
created: 2026-12-11
updated: 2026-12-11
updated_at: 2026-12-11T15:36:22+09:00
---

# Intent: 비React 단일 HTML 지원

## 문제 (Problem)
- CSSPicker는 `PendingChange.reactTarget`을 필수로 요구해 React Fiber로 대상을 확인할 수 없는 비React 단일 HTML에서 소스 좌표가 unresolved가 되고 `z_skill_csspicker`가 건너뛴다.
- 영향을 받는 사용자는 `index.html`과 Tailwind CDN 및 `<style>` 블록으로 구성된 단일 HTML을 편집하려는 CSSPicker 사용자와 해당 선택·변경 흐름을 유지보수하는 개발자다.

## 제안 결과 (Proposed outcome)
- 비React 단일 HTML에서 문서 좌표를 사용하고 `<style>`/class 폴백으로 대상을 찾는 흐름을 지원한다.
- 공유 계약과 확장 동작이 지원 범위에 맞게 정의되어, React target 부재만으로 유효한 단일 HTML 편집 요청이 skip되지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 단일 HTML 기반 페이지를 CSSPicker로 선택·편집하는 사용자.
- 시스템: `PendingChange` 공유 계약, extension pick 결과·React target 해석, `z_skill_csspicker`의 대상 선택·좌표 처리.

## 제약 (Constraints)
- 비React 프레임워크 지원은 현재 범위 밖이다(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §2 Out-of-scope "제품 범위 밖"). 이번 요구는 비React 단일 HTML로 한정한다.
- `packages/shared` 계약을 변경할 경우 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 검토·갱신한다.
- 원 요청이 제시한 입력 형태와 폴백 요구는 유지하되, 좌표 표현·폴백 선택 우선순위는 명세 단계에서 결정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: - [IDEA-20261208-211425] 비React 단일 HTML(index.html·Tailwind CDN·<style> 블록) 지원 — 현재 PendingChange.reactTarget 필수(packages/shared/src/schemas/pending-change.ts:31)라 소스 좌표 unresolved→z_skill_csspicker skip, 문서 좌표·<style>/class 폴백 위해 shared 계약(spec §6 선행)·확장 변경 필요 — 출처: z_skill_csspicker 개편 grill(2026-12-08)
- D-01: 이번 intent는 비React 단일 HTML 지원에 한정한다. 근거: 사용자 요구의 명시 범위이며 현재 정책은 비React 프레임워크 전반을 제외한다. 폐기 대안: 임의의 비React 프레임워크까지 지원 범위를 확대한다.
- 참조: `packages/shared/src/schemas/pending-change.ts:31` — `PendingChange.reactTarget`이 필수다.
- 참조: `packages/extension/lib/pick/run-pick.ts:28-40,78-83` — pick 결과에 ReactTarget이 필수다.
- 참조: `packages/extension/lib/fiber/resolve-react-target.ts:184-196` — Fiber 부재 시 target이 unresolved가 된다.
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §2 Out-of-scope "제품 범위 밖" — Non-React 프레임워크는 범위 밖으로 기록되어 있다.
- 범위 밖·전제: 비React 프레임워크 전반 지원, 구현 코드 변경, 계약 변경을 core-contract `spec.md` §6보다 먼저 반영하는 것. 구현 intent이며, 착수 전 Spec/Plan Gate를 통과해야 한다.
- 환경·재현: 저장소는 pnpm 모노레포다. 원 요구의 재현 입력은 `index.html`·Tailwind CDN·`<style>` 블록이며, 추가 OS·브라우저·명령·실측 정보는 제공되지 않았다.
- 인계 지시: `z_skill_intent_to_specplan`에서 문서 좌표의 표현, `<style>`/class 폴백의 탐색 범위·우선순위, `PendingChange` 계약 변경을 구체화한다. 구현 전 core-contract spec §6을 선행 검토하고, 비React 단일 HTML에 한정되는지 확인한다.

## 미해결 질문 (Open questions)
- [x] 문서 좌표의 구체 형식과 `<style>`/class 폴백의 탐색·우선순위를 어떤 계약으로 정의할 것인가? → 답변: 선택자 우선 (권장) — CSS selector를 기준 좌표로 하고, 불가할 때 class를 보조로 탐색한 뒤 <style> 선언을 폴백으로 찾습니다. (2026-12-11)

## 작업 (Tasks)
- [x] T-01 [P2] Spec/Plan Gate를 통과하고 단일 HTML 지원 범위·계약·폴백 기준을 명세한다. (2026-12-11)

## 결과
- 완료일: 2026-12-11 — 비React 단일 HTML 문서 좌표(`documentTarget`, optional·브레이킹 0) 계약·extension 수집·mcp 문구·E2E `single-html`·`z_skill_csspicker` 반영, 정합성 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES(차단 0).
- 상세: [result.md](result.md)
