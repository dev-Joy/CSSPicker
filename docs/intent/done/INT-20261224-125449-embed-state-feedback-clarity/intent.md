---
id: INT-20261224-125449
title: 빈·로딩·비활성·선택 상태 피드백 명확화
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T12:54:49+09:00
---

# Intent: 빈·로딩·비활성·선택 상태 피드백 명확화

## 문제 (Problem)
- 빈 상태·로딩·비활성 사유·선택 상태가 연한 작은 글씨뿐이거나 아예 표시되지 않아 사용자가 현재 상태를 알기 어렵다.
- 영향: embed 패널 사용자 전체(CSS 비전문가 포함).

## 제안 결과 (Proposed outcome)
- ① 큐 행에서 현재 편집 중(선택)인 항목이 표시된다.
- ② 로딩 중임이 표시된다(스피너/`aria-busy`) — 큐 후보 경로 탐색, AgentRunStatus 탐지 중.
- ③ 비활성 사유가 hover 툴팁 외에 화면 텍스트로 노출된다(ScopeSelector, RangeInput/ValueSlider auto).
- ④ 빈 상태·상태 텍스트의 대비·크기가 상향된다(`text-slate-400`·`text-[11px]`·`text-[10px]` 사용처).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자(CSS 비전문가 포함).
- 모듈: `@csspicker/embed` — `packages/embed/components/QueueItemRow.tsx`, `packages/embed/components/BatchQueue.tsx`, `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/components/ScopeSelector.tsx`, `packages/embed/components/RangeInput.tsx`, `packages/embed/components/ValueSlider.tsx`, `packages/embed/components/HoverPinToggle.tsx`, `packages/embed/components/PreviewEmulationToggle.tsx`, `packages/embed/components/ConnectionStatus.tsx`, `packages/embed/components/Breadcrumb.tsx`, `packages/embed/components/AgentRunStatus.tsx`.

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- embed는 Node 내장 모듈 import 금지(AGENTS.md §4.1).
- 신규 외부 라이브러리 도입 시 루트 `THIRD_PARTY_NOTICES.md`에 라이선스 고지.
- 가정: 선택 표시 방식·로딩 표시 형태·비활성 사유 문구 위치·상향할 색/크기 값 등 세부 시각 사양은 spec 단계에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "미점검 화면도 조사해서 추가 intent 등록해줘" (출처: 대화 요청) (공통 — INT-20261224-125447)
- D-01: 범위 — 기존 3 intent(INT-20261224-124452 공통 버튼, INT-20261224-124453 Pick 강조, INT-20261224-124920 패널 위계·입력 경계)가 다루지 않는 공통 프리미티브 밖 화면을 조사해 3개 intent로 추가, 디자인 토큰 전면 개편·레이아웃 구조 변경 제외 — 근거: 사용자 지시 2026-12-24 + zAgent-researcher 조사 / 폐기 대안: 기존 INT-20261224-124920에 병합(범위 과대·검증 결합) (공통 — INT-20261224-125447)
- D-02: 진행 방식 — intent 등록만, 구현은 추후(spec/plan 선행) — 근거: 사용자 지시(intent 등록만) / 폐기 대안: 즉시 구현 (공통 — INT-20261224-125447)
- D-03: 분해 — 그룹 3/3: 빈·로딩·비활성·선택 상태 피드백 원자 단독 분리, 근거: ①독립 결과 ③영향 경계(상태 표시·문구 vs raw 컨트롤 스타일·`lib/overlay`) ④의존 0 ⑤독립 검증 / 폐기 대안: 단일 intent로 묶음
- 참조: `packages/embed/components/QueueItemRow.tsx:93` `<Panel as="li" className="space-y-1.5 text-[13px]" data-change-id={item.changeId}>` — 클릭 핸들러·선택 표시 없음
- 참조: `packages/embed/components/QueueItemRow.tsx:166` — `후보 경로를 찾는 중…` 텍스트만(`text-slate-500`, 스피너·`aria-busy` 없음)
- 참조: `packages/embed/components/BatchQueue.tsx:131` `<p className="text-xs text-slate-400">대기열 항목이 없습니다.</p>`
- 참조: `packages/embed/embed/InspectorPanel.tsx:850`, `:878`, `:959` — 빈 상태 문구 `text-slate-400`(예: `:878` `편집할 초안을 선택하세요.`, `:959` `고정된 프로젝트 루트가 없습니다.`)
- 참조: `packages/embed/components/ScopeSelector.tsx:77` — 비활성 사유 `'cursor-not-allowed opacity-50'` + `title`(`:79`)만
- 참조: `packages/embed/components/RangeInput.tsx:37`·`packages/embed/components/ValueSlider.tsx:65` — auto 비활성 이유 미표시(`disabled:opacity-40`만)
- 참조: `packages/embed/components/HoverPinToggle.tsx:92` `text-[11px] text-slate-400` — `{active ? '고정 중' : '꺼짐'}`(`:93`)
- 참조: `packages/embed/components/HoverPinToggle.tsx:127`·`packages/embed/components/PreviewEmulationToggle.tsx:108` — 안내 `text-[11px] text-slate-400`
- 참조: `packages/embed/components/ConnectionStatus.tsx:61` `<span className="text-slate-400">{view.hint}</span>`
- 참조: `packages/embed/components/Breadcrumb.tsx:22` — `컴포넌트 체인을 찾지 못했습니다.` `text-slate-400`
- 참조: `packages/embed/components/AgentRunStatus.tsx:83` `{state.loaded && available.length === 0 && !state.mcpQueueMode ? (` — `state.loaded` false 동안 표시 없음
- 참조: `packages/embed/components/AgentRunStatus.tsx:115` — 실행 로그 `text-[10px]`
- 범위 밖·전제: PickToolbar hint(`packages/embed/components/PickToolbar.tsx:85`, INT-20261224-124920 ④ 담당), raw 컨트롤 스타일(INT-20261224-125448)
- 환경·재현: grep 집계(test·components/ui 제외) raw `<button>` 3개(InspectorPanel.tsx 771·787·1040), raw `<input>` 6개, `focus:`/`focus-visible:` 사용 0건, `text-slate-400`·`text-[11px]`·`text-[10px]` 사용 26건(라인 기준) — 대상 `packages/embed/{embed,components,lib}/**/*.tsx`, `InspectorPanel.tsx` = `packages/embed/embed/InspectorPanel.tsx` (공통 — INT-20261224-125447)
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성(Spec/Plan Gate 선행). 권장 구현 순서: INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → 본 그룹(INT-20261224-125447·INT-20261224-125448·INT-20261224-125449, 공통 프리미티브 선행).
- 관련 intent: INT-20261224-125447, INT-20261224-125448, INT-20261224-124452, INT-20261224-124453, INT-20261224-124920

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 선행 확인과 기준 기록 (2026-12-25)
- [x] T-02 [P2] 편집 중 행과 로딩 표시 (2026-12-25)
- [x] T-03 [P2] 비활성 사유 (2026-12-25)
- [x] T-04 [P2] 문구 색·크기 (2026-12-25)
- [x] T-05 [P2] 전체 검증과 브라우저 실측 (2026-12-25)

## 결과
- 완료일: 2026-12-25. 편집 중인 큐 행과 후보 경로 로딩을 표시하고, 비활성 사유를 흐림 없이 보이게 해 입력과 연결하고, 옅고 작은 문구를 12px·4.5:1 이상으로 올렸다(단위 1,224건·e2e 77건 통과, 번들 `566,170B`, 정합성 `PASS_WITH_NOTES`).
- `pnpm lint`는 다른 intent 문서의 기존 위반 4건 때문에 exit 1이다(이번 변경의 새 위반 0건).
- 상세: [result.md](result.md)
