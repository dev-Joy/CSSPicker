---
id: INT-20261224-130821
title: 패널 키보드·스크린리더 접근성 보강
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T13:08:21+09:00
---

# Intent: 패널 키보드·스크린리더 접근성 보강

## 문제 (Problem)
- `role="dialog"` 패널이 Escape로 닫히지 않고 focus 관리가 없으며, 단축키가 화면에 안내되지 않고, 오류도 `role="status"`로만 알려져 스크린리더에서 낮은 우선순위로 전달된다.
- 영향: 키보드·스크린리더 사용자 및 단축키를 모르는 일반 사용자.

## 제안 결과 (Proposed outcome)
- ① `role="dialog"` 패널이 Escape로 닫히고, 열릴 때 focus가 패널로 이동한다.
- ② 단축키(Ctrl/Cmd+Z·Y, ArrowUp/Down)가 화면에 안내된다.
- ③ 오류 알림은 `role="alert"`/`aria-live="assertive"`로, 일반 notice는 `role="status"`로 구분된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자(CSS 비전문가 포함).
- 모듈: `@csspicker/embed` — `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/lib/overlay/controller.ts`, `packages/embed/lib/overlay/dom-move-controller.ts`, `packages/embed/lib/edit-store/dom-move.ts`, `packages/embed/components/QueueItemRow.tsx`, `packages/embed/components/PickToolbar.tsx`, `packages/embed/components/RawCssInput.tsx`, `packages/embed/components/AgentPreviewPanel.tsx`, `packages/embed/components/StyleRequestInput.tsx`.

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- embed는 Node 내장 모듈 import 금지(AGENTS.md §4.1).
- 가정: 기존 테스트의 라벨 문자열 단언 갱신이 필요할 수 있다.
- 가정: Escape 닫기가 overlay Pick 취소(`controller.ts:461`)와 충돌하지 않도록 키 처리 우선순위는 spec 단계에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "5개 영역 조사해서 intent 등록해줘"(용어·첫 사용 안내·오류 메시지·접근성·패널 크기 대응) (출처: 대화 요청) (공통 — INT-20261224-130819)
- D-01: 범위 — 5개 영역 조사(zAgent-researcher) 결과 문제 확인분을 4개 intent로 등록(용어+첫 사용 안내 통합), embed에 마운트되지 않는 PairingBanner·AgentRunStatus(`packages/embed/embed/styles.css`에서 `@source not` 제외, import 자기 파일뿐) 관련 문제는 제외, 디자인 토큰 전면 개편·레이아웃 구조 변경 제외 — 근거: 사용자 지시 2026-12-24 + zAgent-researcher 조사 / 폐기 대안: 5개 영역 각 1 intent(용어와 첫 사용 안내 문구가 같은 라벨·같은 용어집을 공유해 결합) (공통 — INT-20261224-130819)
- D-02: 진행 방식 — intent 등록만, 구현은 추후(spec/plan 선행) — 근거: 사용자 지시(intent 등록만) / 폐기 대안: 즉시 구현 (공통 — INT-20261224-130819)
- D-03: 분해 — 그룹 3/4: 패널 키보드·스크린리더 접근성 원자 단독 분리, 근거: ①독립 결과 ③영향 경계 ④의존 0 ⑤독립 검증 / 폐기 대안: 단일 intent로 묶음
- 참조: `packages/embed/embed/InspectorPanel.tsx:761` `role="dialog"` — 파일 내 Escape·focus·onKeyDown 처리 코드 없음(grep 0건)
- 참조: Escape 처리 `packages/embed/lib/overlay/controller.ts:461` `if (event.key === 'Escape') {`, `packages/embed/lib/overlay/dom-move-controller.ts:451` `if (keyEvent.key !== 'Escape') {`
- 참조: 안내 존재 `packages/embed/components/PickToolbar.tsx:32` `'페이지에서 요소를 클릭하세요 (Escape 취소)'`
- 참조: 미안내 단축키 `packages/embed/lib/edit-store/dom-move.ts:84-87` Ctrl/Cmd+Z(Undo)·Shift+Z/Ctrl+Y(Redo), `packages/embed/lib/overlay/controller.ts:474` `ArrowUp`·`:479` `ArrowDown`
- 참조: 오류·notice `role="status"`: `packages/embed/embed/InspectorPanel.tsx:954` `text-rose-700`·`:1033` Banner, `packages/embed/components/QueueItemRow.tsx:130`·`:136`·`:170` `text-rose-700`
- 참조: `role="alert"` 2곳(마운트 기준): `packages/embed/components/RawCssInput.tsx:33`, `packages/embed/components/AgentPreviewPanel.tsx:64` (미마운트 `packages/embed/components/AgentRunStatus.tsx:104` 제외)
- 참조: 집계(test 제외): `aria-label` 40·`role=` 27·`aria-live` 1(`packages/embed/components/StyleRequestInput.tsx:134` `aria-live="polite"`)·`htmlFor`/`<label` 9줄, 입력 18곳 모두 label 연결(양호), 아이콘 전용 버튼 없음
- 범위 밖·전제: focus-visible 시각 스타일(INT-20261224-124452·INT-20261224-124920·INT-20261224-125448), layer-menu focus(INT-20261224-125447)
- 환경·재현: 조사 대상 `packages/embed/{embed,components,lib}/**/*.tsx`(`*.test.tsx` 제외), `InspectorPanel.tsx` = `packages/embed/embed/InspectorPanel.tsx`, 미마운트 근거 `packages/embed/embed/styles.css:4` `@source not '../components/AgentRunStatus.tsx';`·`:6` `@source not '../components/PairingBanner.tsx';` (조사 2026-12-24) (공통 — INT-20261224-130819)
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성(Spec/Plan Gate 선행). 권장 구현 순서: INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447~INT-20261224-125449 → 본 그룹(INT-20261224-130819~INT-20261224-130822).
- 관련 intent: INT-20261224-130819, INT-20261224-130820, INT-20261224-130822, INT-20261224-124452, INT-20261224-124453, INT-20261224-124920, INT-20261224-125447, INT-20261224-125448, INT-20261224-125449

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 선행 확인, 기준 기록, 전제 실측(P-1·P-2·P-6) (2026-12-25)
- [x] T-02 [P2] 두 컨트롤러의 IME 가드·테스트 (depends: T-01) (2026-12-25)
- [x] T-03 [P2] 패널 포커스·Escape·단축키 재연결과 조건부 포커스 복원·테스트 (depends: T-02) (2026-12-25)
- [x] T-04 [P2] 알림 `alert`/`status` 구분·테스트 (depends: T-03) (2026-12-25)
- [x] T-05 [P2] 단축키 안내·테스트 (depends: T-03) (2026-12-25)
- [x] T-06 [P2] e2e 추가와 P-3 확인 (depends: T-04, T-05) (2026-12-25)
- [x] T-07 [P2] 전체 검증과 P-4·P-5 기록 (depends: T-06) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 패널의 Escape 닫기·포커스 이동, 순서 바꾸기 단축키 재연결과 안내, `alert`/`status` 구분을 넣었다(단위 1,268건·e2e 87건 통과, 번들 `573,791B`, 정합성 `PASS_WITH_NOTES`).
- 단축키는 패널 포커스 안에서만 동작하고 일부 오류는 `status`로 유지했다. 실제 한글 IME·Safari는 수동 확인이 필요하다. `pnpm lint`는 다른 intent 문서의 기존 위반 4건 때문에 exit 1이다.
- 상세: [result.md](result.md)
