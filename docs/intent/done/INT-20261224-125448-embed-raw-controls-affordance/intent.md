---
id: INT-20261224-125448
title: 공통 프리미티브 밖 raw 버튼·입력 컨트롤 어포던스 개선
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T12:54:48+09:00
---

# Intent: 공통 프리미티브 밖 raw 버튼·입력 컨트롤 어포던스 개선

## 문제 (Problem)
- 공통 `Button`/`Input`을 우회한 raw 컨트롤은 INT-20261224-124452·INT-20261224-124920 개선이 자동 반영되지 않아 hover·focus·크기 피드백이 없다.
- Breadcrumb의 현재 노드 표시가 1px 링뿐이라 잘 보이지 않는다.
- 영향: embed 패널 사용자 전체(키보드 사용자 포함).

## 제안 결과 (Proposed outcome)
- ① InspectorPanel raw 버튼 3개(dock·접기·FAB)에 hover·focus-visible·cursor 피드백이 생긴다(또는 공통 `Button` 재사용).
- ② raw checkbox 4개·radio 1개·range 1개의 크기·accent·focus 표시가 일관된다.
- ③ Breadcrumb 현재 노드 표시가 강화되어 한눈에 식별된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자(마우스·키보드).
- 모듈: `@csspicker/embed` — `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/embed/styles.css`, `packages/embed/components/QueueItemRow.tsx`, `packages/embed/components/EditPanel.tsx`, `packages/embed/components/PlainControlsSection.tsx`, `packages/embed/components/InstanceImpactBadge.tsx`, `packages/embed/components/ScopeSelector.tsx`, `packages/embed/components/RangeInput.tsx`, `packages/embed/components/ValueSlider.tsx`, `packages/embed/components/Breadcrumb.tsx`.

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- embed는 Node 내장 모듈 import 금지(AGENTS.md §4.1).
- 신규 외부 라이브러리 도입 시 루트 `THIRD_PARTY_NOTICES.md`에 라이선스 고지.
- 가정: raw 버튼의 공통 `Button` 재사용 여부·checkbox/radio/range 크기·accent 색·Breadcrumb 강조 방식 등 세부 시각 사양은 spec 단계에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "미점검 화면도 조사해서 추가 intent 등록해줘" (출처: 대화 요청) (공통 — INT-20261224-125447)
- D-01: 범위 — 기존 3 intent(INT-20261224-124452 공통 버튼, INT-20261224-124453 Pick 강조, INT-20261224-124920 패널 위계·입력 경계)가 다루지 않는 공통 프리미티브 밖 화면을 조사해 3개 intent로 추가, 디자인 토큰 전면 개편·레이아웃 구조 변경 제외 — 근거: 사용자 지시 2026-12-24 + zAgent-researcher 조사 / 폐기 대안: 기존 INT-20261224-124920에 병합(범위 과대·검증 결합) (공통 — INT-20261224-125447)
- D-02: 진행 방식 — intent 등록만, 구현은 추후(spec/plan 선행) — 근거: 사용자 지시(intent 등록만) / 폐기 대안: 즉시 구현 (공통 — INT-20261224-125447)
- D-03: 분해 — 그룹 2/3: 공통 프리미티브 밖 raw 버튼·입력 컨트롤 어포던스 원자 단독 분리, 근거: ①독립 결과 ③영향 경계(raw 컨트롤 사용처 vs `lib/overlay`·상태 문구) ④의존 0 ⑤독립 검증 / 폐기 대안: 단일 intent로 묶음
- 참조: `packages/embed/embed/InspectorPanel.tsx:771-779` — dock `<button>` 비활성 `'border-slate-200 bg-white text-slate-600'` + `text-[11px]`, hover·focus 없음
- 참조: `packages/embed/embed/InspectorPanel.tsx:787-791` — 접기 버튼 `"rounded border border-slate-200 bg-white min-h-[32px] px-2 py-1 text-[11px] text-slate-600"`(동일 패턴, hover·focus 없음)
- 참조: `packages/embed/embed/InspectorPanel.tsx:1040-1042` `className="cp-embed-fab"` + `packages/embed/embed/styles.css:24-36` — `.cp-embed-fab`에 `:hover`·`:focus-visible`·`cursor` 없음
- 참조: raw checkbox — `packages/embed/components/QueueItemRow.tsx:255-261`(className 없음), `packages/embed/components/EditPanel.tsx:257`, `packages/embed/components/PlainControlsSection.tsx:106`, `packages/embed/components/InstanceImpactBadge.tsx:31`
- 참조: raw radio — `packages/embed/components/ScopeSelector.tsx:81`
- 참조: raw range — `packages/embed/components/RangeInput.tsx:37`(`className={className}` 전달, `:46`), 사용처 `packages/embed/components/ValueSlider.tsx:65` `className="w-full accent-slate-700 disabled:opacity-40"`
- 참조: `packages/embed/components/Breadcrumb.tsx:51-52` — 현재 노드 `'ring-1 ring-sky-500'`(1px)
- 범위 밖·전제: 공통 `Button`/`ToggleButton` 자체(INT-20261224-124452), 공통 `Input`/`Select`/`Textarea`(INT-20261224-124920), 페이지 오버레이(INT-20261224-125447)
- 환경·재현: grep 집계(test·components/ui 제외) raw `<button>` 3개(InspectorPanel.tsx 771·787·1040), raw `<input>` 6개, `focus:`/`focus-visible:` 사용 0건, `text-slate-400`·`text-[11px]`·`text-[10px]` 사용 26건(라인 기준) — 대상 `packages/embed/{embed,components,lib}/**/*.tsx`, `InspectorPanel.tsx` = `packages/embed/embed/InspectorPanel.tsx` (공통 — INT-20261224-125447)
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성(Spec/Plan Gate 선행). 권장 구현 순서: INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → 본 그룹(INT-20261224-125447·INT-20261224-125448·INT-20261224-125449, 공통 프리미티브 선행).
- 관련 intent: INT-20261224-125447, INT-20261224-125449, INT-20261224-124452, INT-20261224-124453, INT-20261224-124920

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 선행 확인과 변경 전 기록 (2026-12-25)
- [x] T-02 [P2] 공통 CSS — `styles.css` 포커스 분리·입력 3종·현재 노드·FAB (depends: T-01) (2026-12-25)
- [x] T-03 [P2] 컴포넌트 교체 — `InspectorPanel.tsx`·`Breadcrumb.tsx`·`PlaygroundNumberField.tsx` (depends: T-02) (2026-12-25)
- [x] T-04 [P2] 단위 테스트 — `Breadcrumb.test.tsx`·`embed-app.test.tsx` (depends: T-03) (2026-12-25)
- [x] T-05 [P2] 브라우저 실측과 전체 검증 (depends: T-04) (2026-12-25)

## 결과
- 완료일: 2026-12-25. dock·접기·FAB에 hover·포커스·pointer 반응을 넣고, checkbox·radio·range의 크기·색·포커스를 통일하고, Breadcrumb 현재 노드를 테두리와 굵은 글자로 강조했다(단위 1,217건·e2e 77건 통과, 번들 `565,686B`, 정합성 `PASS_WITH_NOTES`).
- `pnpm lint`는 다른 intent 문서의 기존 위반 4건 때문에 exit 1이라 AC-7의 lint 항목은 문자 그대로는 미충족이다(외부 원인으로 수용).
- 상세: [result.md](result.md)
