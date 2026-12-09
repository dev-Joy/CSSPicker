---
id: INT-20261208-232345
title: SidePanel 인라인 슬라이더·세그먼트 조작 컨트롤 (playground UX 접목)
status: done
priority: P2
created: 2026-12-08
updated: 2026-12-09
updated_at: 2026-12-08T23:23:45+09:00
---

# Intent: SidePanel 인라인 슬라이더·세그먼트 조작 컨트롤 (playground UX 접목)

## 문제 (Problem)
- 현재 EditPanel 선언 편집은 텍스트 입력 + UnitSelect뿐이라 수치를 키보드로 반복 입력해야 하고 값 탐색(시행착오)이 느리다.
- 영향: SidePanel로 스타일을 조정하는 사용자.

## 제안 결과 (Proposed outcome)
- 숫자 값 선언(padding, margin, gap, border-radius, font-size, width 등)은 슬라이더, 키워드 값 선언(display, flex-direction, align-items, justify-content, text-align 등)은 세그먼트 컨트롤이 DeclarationRow 같은 행에 인라인으로 추가되고, 텍스트 입력·UnitSelect와 값이 양방향 동기화된다.
- 드래그 중엔 페이지 미리보기만 실시간 반영되고, pending 큐엔 기존처럼 사용자가 "Pending 일괄 전송" 시 최종값 1건만 기록된다 — 드래그 중 데몬 호출 증가 0건.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Chrome SidePanel에서 선언 값을 조정하는 사용자.
- 시스템: `packages/extension` — `components/DeclarationRow.tsx`·`components/UnitSelect.tsx`·`components/EditPanel.tsx`(AdvancedOptions), 미리보기 경로(`lib/edit-store/effects.ts` PREVIEW_SET → `lib/preview/controller.ts`·`lib/preview/engine.ts`·`lib/messages/install-content.ts`). pending 전송 경로(`lib/edit-store/batch.ts`·`lib/edit-store/daemon-adapter.ts`)는 동작 불변.

## 제약 (Constraints)
- AGENTS.md §4: extension은 Node 내장 모듈 import 금지, React 컴포넌트 PascalCase.tsx, 테스트는 대상 옆 *.test.tsx, `as const` 유니언·`import type` 사용.
- 검증: `pnpm --filter @csspicker/extension test`(단일 패키지).
- 신규 외부 라이브러리 도입 시 `THIRD_PARTY_NOTICES.md` 고지.
- `packages/shared` 계약·데몬 변경 없음 전제(드래그 중 데몬 호출 증가 0건).
- 가정(spec에서 결정): 미리보기 경로에 throttle·debounce가 0건이라 슬라이더 드래그 시 PREVIEW_SET 메시지 빈도가 키 입력보다 크게 늘어남 — 빈도 제어 방식(rAF 등)은 spec에서 결정.
- 가정(spec에서 확정): 슬라이더 범위(min/max/step)·키워드 선언별 선택지 목록.
- 인코딩 UTF-8 No BOM·순수 LF·EOF 개행·2-space.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: claude-plugins-official의 playground 플러그인(https://github.com/anthropics/claude-plugins-official/tree/main/plugins/playground)을 보고 CSSPicker 접목 요청 — playground = 별도 HTML에서 슬라이더·세그먼트·프리셋 조작 시 바뀐 값만 자연어 프롬프트로 생성. CSSPicker 강점(실제 앱 대상·소스 역매핑)은 유지. (출처: 대화 요청, z_skill_grill_me 일반 모드 4건 확정 2026-12-08)
- D-01: 접목 핵심 = SidePanel 컨트롤 편집 — 근거: 실제 앱 대상·소스 역매핑 강점 유지하며 값 탐색 속도 개선 / 폐기 대안: 변경→자연어 의도 요약, 에이전트용 playground HTML 생성, 컴포넌트 상태 전환 프리뷰
- D-02: 배치 = DeclarationRow 인라인 — 근거: 텍스트 입력·UnitSelect와 같은 행에서 양방향 동기화 / 폐기 대안: 별도 '컨트롤' 탭, 둘 다
- D-03: 프리셋 버튼 이번 범위 제외 → INBOX 아이디어로 분리 — 근거: 범위 축소 / 폐기 대안: 내장 프리셋만, 사용자 프리셋 저장
- D-04: 반영 시점 = 미리보기만 실시간, pending은 "Pending 일괄 전송" 시 최종값 1건 — 근거: 드래그 중 데몬 호출 증가 0건 / 폐기 대안: 드래그 종료 시 pending 자동 기록
- D-05: 분해 — 그룹 1/1: 원자 A(DeclarationRow 인라인 슬라이더·세그먼트 컨트롤, 텍스트 입력·UnitSelect 양방향 동기화)·원자 B(드래그 중 미리보기만 실시간·pending은 전송 시 최종값 1건) 묶음, 근거: ④ 의존(B는 A 없이 성립 불가) / 폐기 대안: 2개 intent 분리
- 참조: `packages/extension/components/DeclarationRow.tsx:7-18` props(property, before, beforeComputed, after, unit: CssValueUnit, numeric, modified, matchedToken?, onChange(value), onUnitChange(unit))
- 참조: `packages/extension/components/DeclarationRow.tsx:53-60` 제어형 text input, 키 입력마다 onChange; `:61` numeric일 때만 UnitSelect
- 참조: `packages/extension/components/UnitSelect.tsx:5` UNIT_OPTIONS = ['px','rem','%','auto']
- 참조: `packages/extension/components/EditPanel.tsx:114, 164-192` AdvancedOptions(기본 접힘) 안에서 item.baseline.entries() 순회 렌더; `:178-183` onChange({ edits, units? }); `:184-189` 단위 변경; `:211-216` onPreviewToggle; `:219-226` "Pending 일괄 전송" onSend
- 참조: `packages/extension/lib/edit-store/effects.ts:110-116` draft/update·item/update → sendPreviewSet; `:39-69` PREVIEW_SET 전송; `:222-228` sendPending
- 참조: `packages/extension/lib/edit-store/provider.tsx:80-92` sendFeature(runtime.sendMessage, await 안 함)
- 참조: `packages/extension/lib/preview/controller.ts:51`, `lib/preview/engine.ts:52`, `lib/messages/install-content.ts:599`
- 참조: 데몬 전송 `App.tsx:1025` store.sendPending → `lib/edit-store/batch.ts:76` → `lib/edit-store/daemon-adapter.ts:61` postChanges (버튼 클릭 시에만)
- 참조: `packages/daemon/src/http/in-flight-limiter.ts:3` MAX_GLOBAL_INFLIGHT_REQUESTS = 16 (초과 시 /changes 429); 미리보기 경로는 데몬 미경유
- 참조: 테스트 `components/DeclarationRow.test.tsx`, `EditPanel.test.tsx`, `UnitSelect.test.tsx`; vitest + happy-dom, testing-library 미사용(자체 `lib/testing/render.tsx`)
- 범위 밖·전제: 프리셋(내장/사용자 저장), 별도 컨트롤 탭, 에이전트용 playground HTML 생성, 컴포넌트 상태(에러/로딩) 전환 프리뷰. shared 계약·데몬 변경 없음 전제.
- 환경·재현: Chrome 114+ SidePanel, 로컬 데몬 + React 개발 서버, EditPanel의 AdvancedOptions 펼침 후 선언 편집.
- 인계 지시: 다음 단계 `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출(빈도 제어 방식·슬라이더 min/max/step·키워드 선택지 목록 확정 포함). 관련 intent 없음.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] Step 0 착수 전 확인 — spec §10 Q1~Q5 `[x]`(확정) 및 `docs/code-asset-index/COMPONENTS.md` 재사용 자산 확인 (FR-7·FR-9 / AC-10 전제) (2026-12-09)
- [x] T-02 [P2] Step 1 키워드 상수·범위 헬퍼 — `lib/diff/keyword-options.ts`·`lib/diff/slider-range.ts` + `*.test.ts` (FR-5·FR-9 / AC-6·AC-7) (2026-12-09)
- [x] T-03 [P2] Step 2 ValueSlider 컴포넌트 — `components/ValueSlider.tsx` + 테스트, rAF 1프레임 1회 합치기(Q1=A) (FR-1~FR-4·FR-7·FR-9 / AC-1~AC-6·AC-10) (2026-12-09)
- [x] T-04 [P2] Step 3 KeywordSegment 컴포넌트 — `components/KeywordSegment.tsx` + 테스트(`role="group"`·`aria-pressed`) (FR-5·FR-8 / AC-7) (2026-12-09)
- [x] T-05 [P2] Step 4 DeclarationRow 통합 — `components/DeclarationRow.tsx:53-61` 행에 슬라이더·세그먼트 삽입(props 시그니처 불변) + 통합 테스트 (FR-1~FR-5·FR-8·FR-9 / AC-1~AC-8·AC-12) (2026-12-09)
- [x] T-06 [P2] Step 5 EditPanel·store 경로 확인 — Q4=A로 EditPanel 무변경, `lib/edit-store/effects.test.ts`에 AC-9(드래그 10회 postChanges 0건 → sendPending 1회 최종값 1건) 추가 (FR-6 / AC-9) (2026-12-09)
- [x] T-07 [P2] Step 6 전체 검증·수동 확인 — extension test·typecheck·lint·format:check, AC-11 diff 0행, SidePanel 실측 (NFR-7 / AC-11·AC-12) (2026-12-09)

## 결과
- 완료: 인라인 슬라이더(`ValueSlider`)·키워드 세그먼트(`KeywordSegment`) — 14파일(신규 9·수정 5), extension test 104 files/719 tests passed, typecheck·lint·build exit 0, 게이트 `조건부-실행` 재판정 PASS_WITH_NOTES(커밋 `1e12aa9`).
- 미종결: NFR-6 브라우저 실측 미수행·`install-content.ts` 사전 포맷 결함은 result.md 잔여 항목으로 인계.
- 상세: [result.md](result.md)
