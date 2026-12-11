---
id: INT-20261210-222227
title: 사이드패널 미리보기 Light/Dark 배경·Desktop/Mobile 390 뷰포트 토글
status: done
priority: P2
created: 2026-12-10
updated: 2026-12-11
updated_at: 2026-12-10T22:24:43+09:00
---

# Intent: 사이드패널 미리보기 Light/Dark 배경·Desktop/Mobile 390 뷰포트 토글

## 문제 (Problem)
- 현재 Playground·Edit 모두 Light/Dark·뷰포트 전환이 없다(`PlaygroundPanel.tsx`·`lib/playground/*.ts`에서 dark|Light|theme 검색 0건; 3D 뷰 "라이트 배경"은 스테이지 색상일 뿐).
- 사용자가 다크/모바일에서 결과를 확인할 수단이 없다.

## 제안 결과 (Proposed outcome)
- (C) 이미지 상단처럼 사이드패널에서 배경 Light/Dark, 뷰포트 Desktop/Mobile 390 토글을 눌러 검사 대상 페이지 미리보기를 전환해 확인한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 사이드패널로 스타일을 조정하는 사용자(비개발자 포함).
- `packages/extension` 사이드패널(`App.tsx` 모드 버튼 `:1186-1205` 인근), 프리뷰 엔진 `lib/preview/engine.ts`·`rule.ts`, 메시지 `lib/messages/types.ts:24-30`, `lib/messages/content-router.ts`.

## 제약 (Constraints)
- extension은 Node 내장 모듈 import 금지.
- 새 권한(예: debugger) 추가 시 manifest 변경·스토어 심사 영향.
- 전환 방식(권한 추가 여부)은 미확정 — `## 미해결 질문` 참조.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "익스텐션.png 참고해서 저렇게 구성되어야지.. border-radius 이런거 알겠냐고 모를거아니야 일반인들 사용할때" (참고 이미지: /Users/dev-juhee/Desktop/익스텐션.png — 좌측 "카드/필드/버튼·링크" 묶음 + 한글 라벨 슬라이더(폭 430px·패딩 38px·모서리 20px, 필드 간격 25px·입력 높이 40px·입력 모서리 15px, 버튼 모서리 14px·강조색 Hue 266·링크 상단 여백 22px)·그림자 드롭다운(강함)·테두리 표시 체크박스·프리셋 5종, 상단 배경 Light/Dark·뷰포트 Desktop/Mobile 390 토글, 하단 생성된 프롬프트 + Copy Prompt) (출처: 대화 요청) (공통 — INT-20261210-222226)
- D-01 (공통): 사용자 선택 — 이번 범위는 Edit 모드 쉬운말화 + 미리보기 Light/Dark·Desktop/Mobile 390 토글 포함, 원시 CSS 속성명 행은 완전 제거. 근거: 일반 사용자는 border-radius 같은 CSS 속성명을 모름. 폐기 대안: Playground를 기본 모드로 승격(기존 "클립보드 복사만" 결정 INT-20261209-152451 번복 필요), 속성명을 고급 접힘에 유지, 한글 라벨 옆 속성명 병기. (공통 — INT-20261210-222226)
- D-04: 분해 — 그룹 2/2: C 단독, 근거: ① 독립 결과·③ 영향 경계 분리(프리뷰/에뮬레이션 계층)·⑤ 독립 검증 / 폐기 대안: intent 1과 병합.
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:1186-1205` 모드 버튼 영역(토글 배치 후보).
- 참조: `packages/extension/lib/messages/types.ts:24-30` 메시지 타입 정의(전환 메시지 추가 후보).
- 범위 밖·전제: 쉬운말 컨트롤(관련 intent INT-20261210-222226).
- 환경·재현: pnpm 모노레포 `packages/extension`(WXT·React 사이드패널). 사이드패널 모드 `PANEL_MODES = ['edit','playground']` (`packages/extension/entrypoints/sidepanel/App.tsx:61`), 기본 `'edit'` (`App.tsx:304`). 검증: `pnpm --filter @csspicker/extension test` (packages/shared 수정 시 `pnpm test`·`pnpm typecheck`). (공통 — INT-20261210-222226)
- 인계 지시: 미해결 질문 확정 후 z_skill_intent_to_specplan.
- 관련 intent: INT-20261210-222226

## 미해결 질문 (Open questions)
- [x] Light/Dark 전환 방식: 페이지의 `prefers-color-scheme` 에뮬레이션(chrome.debugger Emulation.setEmulatedMedia, 권한 추가) vs 페이지 배경색만 덮어쓰기 vs 사이드패널 내 별도 미리보기 → 답변: 다크모드 에뮬레이션 — chrome.debugger Emulation.setEmulatedMedia(prefers-color-scheme), debugger 권한 추가·디버깅 배너 감수 (2026-12-10)
- [x] Mobile 390 전환 방식: chrome.debugger Emulation.setDeviceMetricsOverride(권한 추가) vs 브라우저 창 크기 조절(chrome.windows.update) vs 사이드패널 내 축소 미리보기 → 답변: 기기 에뮬레이션 — chrome.debugger Emulation.setDeviceMetricsOverride(폭 390px), Light/Dark와 같은 debugger 권한 공유 (2026-12-10)

## 작업 (Tasks)
- [x] T-01 [P2] (착수 시 분해 예정) (2026-12-11)
  - [x] T-01a [P2] 전제 확인 — 원 요구·intent 답변 재확인, `debugger` 선언(`wxt.config.ts:13`)·`Emulation.` 0건·`git status` clean·INT-20261210-222226 진행 상태 점검 (plan Step 1) (2026-12-11)
  - [x] T-01b [P2] 탭별 debugger attach 관리자 신설 — 클라이언트 집합 acquire/release, 첫 attach·마지막 detach, `onDetach` 단일 수신 분배 (plan Step 2) (depends: T-01a) (2026-12-11)
  - [x] T-01c [P2] hover-pin 관리자 경유 전환 — `createForceHoverSession`·`releaseOne` 무조건 detach 제거, 외부 detach 폴백 보존 (plan Step 3) (depends: T-01b) (2026-12-11)
  - [x] T-01d [P2] 에뮬레이션 서비스 — 탭별 `colorScheme`·`viewport` 상태, `Emulation.setEmulatedMedia`·`setDeviceMetricsOverride(390)`·clear, 전부 해제 시 release (plan Step 4) (depends: T-01c) (2026-12-11)
  - [x] T-01e [P2] 메시지 타입·파서 — `SET_PREVIEW_EMULATION`·`PREVIEW_EMULATION_RESULT` 타입과 `parseSetPreviewEmulation`·`parsePreviewEmulationResult` (plan Step 5) (depends: T-01a) (2026-12-11)
  - [x] T-01f [P2] SW 라우팅·수명주기 — 발신자·탭 검증 후 서비스 호출, 결과 브로드캐스트, 탭 제거·네비게이션 유지·외부 detach 정리 (plan Step 6) (depends: T-01d, T-01e) (2026-12-11)
  - [x] T-01g [P2] 사이드패널 토글 UI — `PreviewEmulationToggle` Light/Dark·Desktop/Mobile 390 2그룹, 낙관적 표시·실패 원복·한글 오류 1줄 (plan Step 7) (depends: T-01f) (2026-12-11)
  - [x] T-01h [P2] 전체 검증·수동 브라우저 확인 — extension test·typecheck·build(verify-manifest), `pnpm lint`, shared/manifest diff 0건, AC-11 수동 (plan Step 8) (depends: T-01g) (2026-12-11) — AC-11 제외 충족: 수동 브라우저 확인 미수행(사유: spec §9 R-05 Playwright CDP 점유 충돌로 자동화 불가, plan §4 "미수행 시 사유 기록" 허용, 사용자 승인), 그 외 항목 exit 0

## 결과
- 탭별 debugger attach 관리자·에뮬레이션 서비스·사이드패널 Light/Dark·Desktop/Mobile 390 토글 구현 완료(커밋 `d668142`, AC-01~10 Pass·AC-11 수동 미수행, 게이트 `조건부-실행` 1-pass PASS_WITH_NOTES). 완료일: 2026-12-11
- 상세: [result.md](result.md)
