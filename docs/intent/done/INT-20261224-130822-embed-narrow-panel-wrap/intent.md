---
id: INT-20261224-130822
title: 좁은 패널 폭 대응(버튼 줄바꿈·넘침 방지)
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T13:08:22+09:00
---

# Intent: 좁은 패널 폭 대응(버튼 줄바꿈·넘침 방지)

## 문제 (Problem)
- 패널 폭이 `min(420px, calc(100vw - 24px))`로 좁아질 수 있으나 여러 버튼 행에 `flex-wrap`이 없어 가로 넘침이 발생할 수 있다(실제 렌더 확인은 미확인 — 가정).
- 영향: 좁은 뷰포트·창에서 embed 패널을 쓰는 사용자.

## 제안 결과 (Proposed outcome)
- ① 다중 버튼 행에 `flex-wrap`/`min-w-0`이 적용된다.
- ② 좁은 폭(예: 320px)에서 가로 넘침 0건.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자(CSS 비전문가 포함).
- 모듈: `@csspicker/embed` — `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/embed/styles.css`, `packages/embed/components/BatchQueue.tsx`, `packages/embed/components/QueueItemRow.tsx`, `packages/embed/components/PreviewEmulationToggle.tsx`, `packages/embed/components/EditPanel.tsx`.

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- embed는 Node 내장 모듈 import 금지(AGENTS.md §4.1).
- 가정: 기존 테스트의 라벨 문자열 단언 갱신이 필요할 수 있다.
- 가정: 넘침 발생 여부는 미확인 — spec 단계에서 브라우저 실측(예: 320px 폭)으로 확인한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "5개 영역 조사해서 intent 등록해줘"(용어·첫 사용 안내·오류 메시지·접근성·패널 크기 대응) (출처: 대화 요청) (공통 — INT-20261224-130819)
- D-01: 범위 — 5개 영역 조사(zAgent-researcher) 결과 문제 확인분을 4개 intent로 등록(용어+첫 사용 안내 통합), embed에 마운트되지 않는 PairingBanner·AgentRunStatus(`packages/embed/embed/styles.css`에서 `@source not` 제외, import 자기 파일뿐) 관련 문제는 제외, 디자인 토큰 전면 개편·레이아웃 구조 변경 제외 — 근거: 사용자 지시 2026-12-24 + zAgent-researcher 조사 / 폐기 대안: 5개 영역 각 1 intent(용어와 첫 사용 안내 문구가 같은 라벨·같은 용어집을 공유해 결합) (공통 — INT-20261224-130819)
- D-02: 진행 방식 — intent 등록만, 구현은 추후(spec/plan 선행) — 근거: 사용자 지시(intent 등록만) / 폐기 대안: 즉시 구현 (공통 — INT-20261224-130819)
- D-03: 분해 — 그룹 4/4: 좁은 패널 폭 대응 원자 단독 분리, 근거: ①독립 결과 ③영향 경계 ④의존 0 ⑤독립 검증 / 폐기 대안: 단일 intent로 묶음
- D-04: 패널 크기 조절(resize) 기능 추가는 제외 — 근거: 기능 추가이며 레이아웃 구조 변경 제외 원칙 / 폐기 대안: 사용자 resize 핸들 추가
- 참조: `packages/embed/embed/styles.css:49`·`:58` floating·right `width: min(420px, calc(100vw - 24px));`(최소 너비 없음), `:65` bottom `max-height: 60vh;`, `:41` 전체 `overflow: auto;`
- 참조: `packages/embed/embed/InspectorPanel.tsx:768` `<div className="flex items-center gap-1.5">`
- 참조: `packages/embed/components/BatchQueue.tsx:87`·`:114` `<div className="flex items-center gap-1.5">`
- 참조: `packages/embed/components/QueueItemRow.tsx:294` `flex items-center gap-2.5 border-t border-slate-100 pt-1.5`
- 참조: `packages/embed/components/PreviewEmulationToggle.tsx:57` `<div className="flex items-center gap-2.5">`
- 참조: `packages/embed/components/EditPanel.tsx:108` `flex items-center justify-end gap-2.5 border-t border-slate-200 pt-2.5`
- 참조: 양호 `packages/embed/components/QueueItemRow.tsx:96-99` `truncate`, `packages/embed/embed/InspectorPanel.tsx:972` `min-w-0 [overflow-wrap:anywhere]`, `packages/embed/components/Breadcrumb.tsx:27` `flex flex-wrap`
- 범위 밖·전제: 레이아웃 구조 변경, 패널 resize 기능(D-04)
- 환경·재현: 조사 대상 `packages/embed/{embed,components,lib}/**/*.tsx`(`*.test.tsx` 제외), `InspectorPanel.tsx` = `packages/embed/embed/InspectorPanel.tsx`, 미마운트 근거 `packages/embed/embed/styles.css:4` `@source not '../components/AgentRunStatus.tsx';`·`:6` `@source not '../components/PairingBanner.tsx';` (조사 2026-12-24) (공통 — INT-20261224-130819)
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성(Spec/Plan Gate 선행). 권장 구현 순서: INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447~INT-20261224-125449 → 본 그룹(INT-20261224-130819~INT-20261224-130822).
- 관련 intent: INT-20261224-130819, INT-20261224-130820, INT-20261224-130821, INT-20261224-124452, INT-20261224-124453, INT-20261224-124920, INT-20261224-125447, INT-20261224-125448, INT-20261224-125449

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 선행 확인과 변경 전 실측(P-1~P-4) (2026-12-25)
- [x] T-02 [P2] 좁은 폭 e2e 작성과 실패 확인 (depends: T-01) (2026-12-25)
- [x] T-03 [P2] 패널 공통 행 수정·테스트 (depends: T-02) (2026-12-25)
- [x] T-04 [P2] 큐 행과 상태 배지 수정·테스트 (depends: T-02) (2026-12-25)
- [x] T-05 [P2] 편집·시안 행 수정·테스트 (depends: T-02) (2026-12-25)
- [x] T-06 [P2] 전체 검증과 변경 후 실측 (depends: T-03, T-04, T-05) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 좁은 폭에서 버튼 단위로 줄이 바뀌고 배지·라벨이 접히지 않게 했다. 맑은 고딕 실측 144조합의 문제가 117 → 0이다(embed 단위 1,272건·e2e 91건 통과, 번들 `574,341B`, 정합성 `PASS_WITH_NOTES`).
- 목록 밖 소스 7개를 포함했고 `EditPanel`은 바꾸지 않았다. 보장 기준은 폭 320px 이상이다. `pnpm lint`는 다른 intent 문서의 기존 위반 19건 때문에 exit 1이다.
- 상세: [result.md](result.md)
