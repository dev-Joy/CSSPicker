---
id: INT-20261224-125447
title: 페이지 오버레이 하이라이트·레이어 메뉴 식별성 개선
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T12:54:47+09:00
---

# Intent: 페이지 오버레이 하이라이트·레이어 메뉴 식별성 개선

## 문제 (Problem)
- 페이지 위 오버레이 하이라이트가 배경색에 따라 잘 보이지 않고, hover 중인 요소와 선택(확정)된 요소가 시각적으로 구분되지 않는다.
- 하이라이트의 긴 선택자 라벨이 잘려 전체를 확인할 수 없고, 레이어 메뉴는 키보드로 이동할 때 현재 항목이 표시되지 않는다.
- 영향: 페이지에서 요소를 고르는 embed 사용자 전체(키보드 사용자 포함).

## 제안 결과 (Proposed outcome)
- ① 하이라이트 테두리에 대비 외곽선(흰/어두운 이중선 또는 box-shadow)을 더해 어떤 배경에서도 식별된다.
- ② hover 박스와 선택 확정 박스가 시각적으로 구분된다.
- ③ 라벨 가독성 개선 — 크기 조정 및 잘림 시 전체 선택자를 확인할 수단 제공.
- ④ layer-menu 항목에 키보드 focus 표시가 보인다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed로 페이지 요소를 고르는 사용자(마우스·키보드).
- 모듈: `@csspicker/embed` — `packages/embed/lib/overlay/highlight.ts`, `packages/embed/lib/overlay/layer-menu.ts`, `packages/embed/lib/messages/install-content.ts`(하이라이트 인스턴스 생성).

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- embed는 Node 내장 모듈 import 금지(AGENTS.md §4.1).
- 신규 외부 라이브러리 도입 시 루트 `THIRD_PARTY_NOTICES.md`에 라이선스 고지.
- Shadow DOM inline style 기반 구현을 유지하고 호스트 페이지 스타일에 간섭하지 않는다.
- 가정: 대비 외곽선 방식(이중선/box-shadow)·hover와 선택 구분 색·라벨 전체 확인 수단 등 세부 시각 사양은 spec 단계에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "미점검 화면도 조사해서 추가 intent 등록해줘" (출처: 대화 요청)
- D-01: 범위 — 기존 3 intent(INT-20261224-124452 공통 버튼, INT-20261224-124453 Pick 강조, INT-20261224-124920 패널 위계·입력 경계)가 다루지 않는 공통 프리미티브 밖 화면을 조사해 3개 intent로 추가, 디자인 토큰 전면 개편·레이아웃 구조 변경 제외 — 근거: 사용자 지시 2026-12-24 + zAgent-researcher 조사 / 폐기 대안: 기존 INT-20261224-124920에 병합(범위 과대·검증 결합)
- D-02: 진행 방식 — intent 등록만, 구현은 추후(spec/plan 선행) — 근거: 사용자 지시(intent 등록만) / 폐기 대안: 즉시 구현
- D-03: 분해 — 그룹 1/3: 페이지 오버레이 하이라이트·레이어 메뉴 식별성 원자 단독 분리, 근거: ①독립 결과 ③영향 경계(`lib/overlay` vs 패널 컴포넌트) ④의존 0 ⑤독립 검증 / 폐기 대안: 단일 intent로 묶음
- 참조: `packages/embed/lib/overlay/highlight.ts:20` `'border: 2px solid #2563eb',`
- 참조: `packages/embed/lib/overlay/highlight.ts:21` `'background: rgba(37, 99, 235, 0.08)',` — 대비 외곽선 없음
- 참조: `packages/embed/lib/messages/install-content.ts:192` `const activeHighlight = createHighlight(deps.doc, host.shadow);` — 하이라이트 인스턴스 1개(hover·선택 구분 없음)
- 참조: `packages/embed/lib/overlay/highlight.ts:33` `'font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',` + `:29` `'max-width: 280px',` + `:31` `'text-overflow: ellipsis',` — 라벨 작고 잘림
- 참조: `packages/embed/lib/overlay/layer-menu.ts:138` / `:142` — `pointerenter`(`:134`)·`pointerleave`(`:141`)에서만 배경 변경, `ITEM_STYLE`(`:55`) `'border: 0'`(`:59`), focus 스타일 없음
- 참조: `packages/embed/lib/overlay/drop-indicator.ts:27-29` `'background: #2563eb'` + `'box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.85)'` — 대비 외곽선 패턴(양호, 재사용 후보)
- 범위 밖·전제: 패널 내부 컴포넌트(형제 INT-20261224-125448·INT-20261224-125449), drop-indicator 변경
- 환경·재현: grep 집계(test·components/ui 제외) raw `<button>` 3개(InspectorPanel.tsx 771·787·1040), raw `<input>` 6개, `focus:`/`focus-visible:` 사용 0건, `text-slate-400`·`text-[11px]`·`text-[10px]` 사용 26건(라인 기준) — 대상 `packages/embed/{embed,components,lib}/**/*.tsx`, `InspectorPanel.tsx` = `packages/embed/embed/InspectorPanel.tsx`
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성(Spec/Plan Gate 선행). 권장 구현 순서: INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → 본 그룹(INT-20261224-125447·INT-20261224-125448·INT-20261224-125449, 공통 프리미티브 선행).
- 관련 intent: INT-20261224-125448, INT-20261224-125449, INT-20261224-124452, INT-20261224-124453, INT-20261224-124920

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 하이라이트 모양과 라벨 — `highlight.ts`에 hover·선택 구분, 대비 외곽선, 라벨 줄바꿈·화면 안 배치 (plan Step 1) (2026-12-25)
- [x] T-02 [P2] 층 메뉴 focus 표시 — `layer-menu.ts` focus·blur 외곽선 (plan Step 2) (2026-12-25)
- [x] T-03 [P2] 선택 박스 추적 모듈 — `selection-highlight.ts` 신규, `controller.ts` `defaultLabelOf` export (plan Step 3) (depends: T-01) (2026-12-25)
- [x] T-04 [P2] 연결 — `install-content.ts`·`InspectorPanel.tsx`에서 표시·해제 (plan Step 4) (depends: T-03) (2026-12-25)
- [x] T-05 [P2] e2e 수정과 추가 — `layer-cycling.spec.ts`·`pick-panel-passthrough.spec.ts` (plan Step 5) (depends: T-04) (2026-12-25)
- [x] T-06 [P2] 브라우저 실측과 전체 검증 — plan §4 명령·실측, 코드 변경 파일 13개 범위 확인 (plan Step 6) (depends: T-02, T-05) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 하이라이트가 배경과 무관하게 보이도록 외곽선을 더하고 hover·선택 구분, 선택 박스 추적, 라벨 전체 표시, 층 메뉴 focus 표시를 구현했다(단위 1,216건·e2e 77건 통과, 번들 `567,325B`, 정합성 `PASS_WITH_NOTES`).
- 상세: [result.md](result.md)
