---
id: INT-20261206-005537
title: 사이드패널 긴 소스 경로 줄바꿈 미적용으로 가로 넘침
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-06
updated_at: 2026-12-06T01:00:17+09:00
---

# Intent: 사이드패널 긴 소스 경로 줄바꿈 미적용으로 가로 넘침

## 문제 (Problem)
- 정의 위치·선택 요소 경로처럼 공백 없는 긴 문자열이 줄바꿈되지 않아 사이드패널 width 밖으로 뻗어나간다.
- 영향: 익스텐션 사이드패널 사용자의 가독성 저하·가로 스크롤 발생.

## 제안 결과 (Proposed outcome)
- 긴 경로가 패널 폭 안에서 줄바꿈(또는 말줄임+툴팁)되어 가로 넘침 0.
- 경로 전체 텍스트는 화면에서 확인 가능하게 유지한다(D-02).
- AC: 긴 경로(공백 없는 200자 이상 예시)를 넣은 컴포넌트 테스트(QueueItemRow.test.tsx·EditPanel.test.tsx) 또는 E2E로 사이드패널 가로 넘침 0(scrollWidth <= clientWidth) 검증.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 익스텐션 사이드패널로 요소를 선택·편집하는 프론트엔드 개발자.
- `packages/extension`(`@csspicker/extension`): `components/QueueItemRow.tsx`, `components/EditPanel.tsx`, `components/ScopeSelector.tsx`(추정 넘침 후보), `entrypoints/sidepanel/style.css`.
- `packages/shared`: 변경 없음(`formatSourceLocation` 출력 형식 불변).

## 제약 (Constraints)
- 순수 extension 스타일 변경(shared 계약 불변).
- AGENTS.md §4 코드 컨벤션 준수.
- 검증: `pnpm --filter @csspicker/extension test`(패키지명 `packages/extension/package.json` 확인값 `@csspicker/extension`).
- 인코딩 UTF-8 No BOM·LF.
- 확인 대상(추정 단계): `packages/extension/components/ScopeSelector.tsx:69` `<fieldset>`(기본 min-inline-size:min-content)이 긴 slotSelector(:63)로 폭 확장되는지 — 착수 시 재현 확인 후 필요 시 `min-w-0` 적용.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "컴포넌트위치가 너무 길면 익스텐션에서 보일때 word-break? 이거 적용안된거 같아 너무 길에 width로 뻗어져나가고 메모에서 자연어로 배경색 토마토로 하고 싶어 이러면 전달되서 pending 버튼활성화 되어야 하는데 안되는거같은데" (출처: 대화 요청, 2026-12-06)
- D-01: 분해 — 그룹 1/2: 원자 A(긴 소스 경로 줄바꿈) 단독 분리, 근거: ① 독립 결과·③ 영향 경계 분리(QueueItemRow/EditPanel 클래스 vs draft.ts·shared 스키마)·④ 의존 0 / 폐기 대안: 단일 intent 묶음
- D-02: 줄바꿈 방식은 `break-all`/`[overflow-wrap:anywhere]`(경로 전체 노출)를 권장안으로 한다 — 근거: 소스 경로는 전체 노출이 필요 / 폐기 대안: truncate(정보 손실)
- 참조: `packages/extension/components/QueueItemRow.tsx:71-78` "scope: … · 정의 위치: <code>{item.definitionLocationText}</code>" `<p className="text-[11px] text-slate-500">`, break/truncate/min-w-0 없음
- 참조: `packages/extension/components/EditPanel.tsx:73-78` "선택: … <span className="ml-1 text-slate-400">{formatSourceLocation(...)}</span>" 줄바꿈 처리 없음
- 참조: `packages/extension/components/QueueItemRow.tsx:54-60` 큐 행 상단 경로는 이미 `min-w-0` + `truncate` 적용(비교 기준)
- 참조: `packages/extension/entrypoints/sidepanel/style.css:1` `@import 'tailwindcss';`만 존재, 전역 word-break 없음
- 참조: `packages/extension/components/ScopeSelector.tsx:69` `<fieldset>`(기본 min-inline-size:min-content), `:63` slotSelector 문구 — 추정 넘침 후보
- 참조: `packages/shared/src/normalize/source-location-format.ts:13` formatSourceLocation(`file:line:col`)
- 참조: 테스트 `QueueItemRow.test.tsx`, `EditPanel.test.tsx`, `ScopeSelector.test.tsx`
- 범위 밖·전제: shared 계약·`formatSourceLocation` 출력 형식 변경 없음, 메모 단독 전송은 관련 intent(INT-20261206-005538) 소관.
- 환경·재현: 대상 앱 teraplan(http://localhost:5173), 선택 요소 `http://localhost:5173/src/components/ZBCButton.tsx:125:25`, 정의 위치 `/Users/dev-juhee/dev-Joy/teraplan/src/components/ZBCButton.tsx:160:8`, scope: component, 영향 인스턴스: 2개, 큐 행 상태 "반영 중"(claimed) 화면에서 관찰.
- 인계 지시: 착수 시 `ScopeSelector.tsx:69` `<fieldset>` 폭 확장 여부를 긴 slotSelector로 먼저 재현 확인(확인 시 `min-w-0` 적용).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 구현, Tier 산정은 `zAgent-code-planner`(순수 스타일 국소 수정 예상).
- 관련 intent: INT-20261206-005538

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 재현 조건 및 대상 라인(`QueueItemRow.tsx:71-78`·`EditPanel.tsx:73-78`·`ScopeSelector.tsx:69`) 현 상태 확인 (Step 0) (2026-12-06)
- [x] T-02 [P2] `QueueItemRow.tsx` 정의 위치 줄바꿈 클래스 적용(상위 flex `min-w-0` 확인 포함) 및 `QueueItemRow.test.tsx` 200자 이상 경로 테스트 추가 (Step 1, FR-1) (depends: T-01) (2026-12-06)
- [x] T-03 [P2] `EditPanel.tsx` 선택 요약 소스 위치 줄바꿈 클래스 적용 및 `EditPanel.test.tsx` 200자 이상 경로 테스트 추가 (Step 2, FR-2) (depends: T-01) (2026-12-06)
- [x] T-04 [P2] `ScopeSelector.tsx:69` `<fieldset>` 긴 slotSelector 폭 확장 재현 확인 — 재현 시 `min-w-0`·설명 줄바꿈·`ScopeSelector.test.tsx` 테스트 추가, 미재현 시 무변경·보고 1줄 (Step 3, FR-3) (depends: T-01) (2026-12-06)
- [x] T-05 [P2] `pnpm --filter @csspicker/extension test`·`typecheck`, `pnpm lint`, `pnpm format:check` 통과 및 `packages/shared` diff 0건 확인 (Step 4, AC-1·AC-3) (depends: T-02, T-03, T-04) (2026-12-06)
- [x] T-06 [P2] 실브라우저 200자 이상 경로 표시 시 가로 넘침 0(`scrollWidth <= clientWidth`) 확인 (Step 5, AC-2) (depends: T-05) (2026-12-06)

## 결과 (Outcome)
- `packages/extension/components/{QueueItemRow,EditPanel,ScopeSelector}.tsx`에 `[overflow-wrap:anywhere]`와 `min-w-0`을 적용하고, 각 `*.test.tsx`에 공백 없는 200자+ 경로 회귀 테스트 3건을 추가해 T-01~T-06을 완료했다(완료일: 2026-12-06).
- `pnpm --filter @csspicker/extension test`(87 files / 542 tests)·`typecheck`·`oxlint`·`verify-invariants`·`format:check` 통과, `packages/shared` diff 0건, `ego-browser` 360px 실브라우저 검증 통과(`scrollWidth <= clientWidth`, 콘솔 에러 0건), 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`.
- 상세: [result.md](result.md)
