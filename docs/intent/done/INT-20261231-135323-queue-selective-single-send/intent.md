---
id: INT-20261231-135323
title: 변경 대기열 초안 단건 전송 및 체크박스 기반 선택 전송
status: done
priority: P2
created: 2026-12-31
updated: 2026-12-31
updated_at: 2026-12-31T13:53:23+09:00
---

# Intent: 변경 대기열 초안 단건 전송 및 체크박스 기반 선택 전송

## 문제 (Problem)
- 현재 변경 대기열(`BatchQueue.tsx`)과 편집 패널(`EditPanel.tsx`)은 `selectSendable()`로 활성 탭의 전송 가능한 `draft` 전부를 일괄 전송(`초안 모두 전송`)만 지원한다.
- `QueueItemRow.tsx`에 미리보기 On/Off 토글은 있으나 항목별 단건 전송 버튼과 체크박스 선택 전송이 없어, 미리보기에서 마음에 들지 않는 초안을 제외하고 보내려면 해당 초안을 삭제(Undo)해야 하는 불편이 있다.

## 제안 결과 (Proposed outcome)
- `QueueItemRow.tsx`에 `draft` 항목별 체크박스와 `이 항목만 전송` 단건 전송 버튼을 추가한다.
- `BatchQueue.tsx` 헤더에 전체 선택/해제 토글과 `선택한 N건 전송`(Headless 모드 확장 시 `선택한 N건 적용`) 버튼을 제공한다.
- `EditPanel.tsx` 하단 전송 버튼을 `이 항목만 전송`으로 역할 분리한다(현재 편집 중인 요소의 `draft` 및 해당 요소에서 파생된 글자·`:hover`/`:focus`/`:active` 상태 초안 포함).
- 새 `draft`는 기본 체크 상태이며, 기존 미리보기 On/Off 토글과는 완전 독립으로 동작한다.
- 전송 불가 상태인 `draft`(변경 없음, 다중 인스턴스 미확인, 미확정 글자 변경 등)는 체크박스와 단건 전송 버튼을 비활성화하고 사유를 표시한다.
- 같은 부모 요소(`domMove.parentSelector`)에 연속 `dom_move` 초안이 여러 개 있을 때, 앞선 `dom_move`가 미선택이면 후속 `dom_move`의 선택·전송을 차단해 인덱스 순서 꼬임을 방지한다.
- 부분/단건 전송 후 보내지 않은 초안은 대기열에 `draft` 상태와 페이지 미리보기를 그대로 유지하며, 전송 직후 결과 알림만 표시하고 편집 패널은 닫는다.
- 체크박스는 `draft` 항목에만 제공한다(Headless 모드 연동 시 선택 전송된 항목 ID만 에이전트 실행).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 브라우저 패널에서 여러 디자인 변경을 실험·미리보기 후 선별 전송하는 사용자.
- 시스템/모듈: `packages/embed` 중심 수정(`packages/shared`·`packages/daemon`·`packages/mcp-server` 공개 계약·엔드포인트 변경 없음).

## 제약 (Constraints)
- `packages/shared`, `packages/daemon`, `packages/mcp-server`의 공개 계약(`POST /changes`, `POST /runs`)은 이미 임의 항목 배열을 지원하므로 수정하지 않는다(단일 패키지 `packages/embed` 범위 유지).
- `packages/embed`는 Node 내장 모듈을 import하지 않으며, 번들 크기 상한 및 기존 `edit-store` 불변식(전송 중 `dom_move` 잠금 `selectMoveEditLocked`, `keepMoveIds` 보존)을 유지한다.
- `AGENTS.md` 규칙: UTF-8 No BOM, LF, named export, `import type`, `erasableSyntaxOnly`, `pnpm --filter @csspicker/embed test` 및 `typecheck` 검증.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 브라우저에서 여러 디자인 수정 초안을 미리보기로 비교한 뒤, 하나씩 바로 전송하거나 마음에 드는 항목만 체크해서 여러 개 선택 전송할 수 있게 개선 (출처: 대화 요청 + `/grill-me` 4라운드 합의로 확정)
- D-01: 대기열 각 `draft` 행에 체크박스 + `이 항목만 전송` 버튼 제공 — 근거: 비교 중인 초안 중 즉시 단건 전송과 다건 선택 전송을 모두 지원하고 미리보기 토글과 의도를 분리 / 폐기 대안: 체크박스만 제공, 미리보기 On/Off 토글을 전송 대상과 연동
- D-02: 역할 분리 — `EditPanel` 하단 버튼은 `이 항목만 전송`, `BatchQueue` 헤더 버튼은 `선택한 N건 전송` — 근거: 편집 패널은 현재 편집 요소 단위 전송, 대기열 헤더는 다건 일괄·선택 전송으로 책임을 명확히 구분 / 폐기 대안: 양쪽 모두 체크된 N건 전송으로 통일
- D-03: 미선택 초안은 부분 전송 후 대기열에 `draft` 상태와 페이지 미리보기를 그대로 유지 — 근거: 사용자가 남은 후보 초안을 계속 비교·수정할 수 있도록 작업 맥락 보존 / 폐기 대안: 전송 직후 미선택 항목의 미리보기 자동 Off
- D-04: 새 `draft`는 기본 체크 상태이며, 미리보기 On/Off 토글과 완전 독립(헤더에 전체 선택/해제 제공) — 근거: 기존 일괄 전송 흐름을 해치지 않으면서 미리보기 비교와 전송 선택을 독립 제어 / 폐기 대안: 미리보기 Off 시 체크 자동 해제, 기본 미체크
- D-05: 전송 불가 `draft`(변경 없음·다중 인스턴스 미확인·미확정 글자 변경 등)는 체크박스·단건 전송 버튼 비활성화 및 사유 표시 — 근거: 전송 실패를 사전에 차단하고 왜 보낼 수 없는지 즉시 안내 / 폐기 대안: 체크 허용 후 전송 시 전체 차단, 자동 제외 후 전송
- D-06: 체크박스는 `draft` 항목에만 제공(Headless 모드 연동 시 선택 전송된 항목만 에이전트 실행) — 근거: 전송 완료된 `pending` 항목과의 상태 혼동을 방지하고 전송 대상 선택에 집중 / 폐기 대안: Headless 모드에서 `pending` 항목에도 체크박스 제공
- D-07: `EditPanel`의 `이 항목만 전송`은 해당 요소에서 파생된 초안(`isDerivedDraftOf`: 글자 변경·`:hover`/`:focus`/`:active` 상태 변경)을 함께 전송하고, `BatchQueue` 행별 `이 항목만 전송`은 해당 1행만 전송 — 근거: 편집 패널에서는 요소 단위 편집 결과를 한 번에 보내고, 대기열 행에서는 세밀한 개별 제어 제공 / 폐기 대안: 양쪽 모두 파생 무관 정확히 1행만 전송
- D-08: 같은 부모 요소(`domMove.parentSelector`)의 이전 `dom_move`가 미선택이면 나중 `dom_move`의 선택·전송을 차단해 순서 꼬임 방지 — 근거: 선행 DOM 이동 없이 후속 인덱스를 전송할 때 발생하는 순서 불일치 예방 / 폐기 대안: 순서 제한 없이 자유 선택 전송
- D-09: 부분·단건 전송 완료 후 기존처럼 결과 알림만 표시하고 편집 패널은 닫기 — 근거: 기존 전송 완료 UX와 일관성 유지 및 대기열 확인 흐름 단순화 / 폐기 대안: 미전송 초안이 남아 있으면 다음 초안을 편집 패널에 자동 열기
- 참조: `packages/embed/components/QueueItemRow.tsx:16-43`, `packages/embed/components/QueueItemRow.tsx:148-156`, `packages/embed/components/QueueItemRow.tsx:303-315`, `packages/embed/components/QueueItemRow.tsx:344-398` 대기열 항목 행 props, 미리보기 토글 및 액션 영역
- 참조: `packages/embed/components/BatchQueue.tsx:19-52`, `packages/embed/components/BatchQueue.tsx:82-92`, `packages/embed/components/BatchQueue.tsx:97-138`, `packages/embed/components/BatchQueue.tsx:157-184` 대기열 헤더, 일괄 전송 버튼 및 `draft` 목록 렌더링
- 참조: `packages/embed/components/EditPanel.tsx:50-85`, `packages/embed/components/EditPanel.tsx:126-132`, `packages/embed/components/EditPanel.tsx:134-174`, `packages/embed/components/EditPanel.tsx:337-360` 편집 패널 props, 전송 가능 판정 및 하단 전송 버튼
- 참조: `packages/embed/lib/edit-store/selectors.ts:36-77` `selectSendable()` 및 전송 가능/불가 판정 셀렉터
- 참조: `packages/embed/lib/edit-store/batch.ts:71-112` 배치 전송 요청 조립 및 대상 필터링
- 참조: `packages/embed/lib/edit-store/effects.ts:36`, `packages/embed/lib/edit-store/effects.ts:107-149`, `packages/embed/lib/edit-store/effects.ts:302-322` `collectKeepMoveIds`, `sendRekeys`, 전송 이펙트 처리
- 참조: `packages/embed/lib/edit-store/provider.tsx:331-332`, `packages/embed/lib/edit-store/store-context.ts:27` `sendPending` 컨텍스트 노출 및 액션 연결
- 참조: `packages/embed/lib/edit-store/state-items.ts:35-84`, `packages/embed/lib/edit-store/state-items.ts:110-143` 파생 상태 초안(`:hover`/`:focus`/`:active`, 글자 변경) 연관 관계
- 참조: `packages/embed/lib/edit-store/dom-move.ts:31-67`, `packages/embed/lib/edit-store/types.ts:46-119`, `packages/embed/lib/edit-store/types.ts:148-157` `dom_move` 이력·잠금(`selectMoveEditLocked`) 및 스토어 타입 정의
- 참조: `packages/shared/src/schemas/dom-move.ts:20-52` `domMove.parentSelector` 등 DOM 이동 스키마(수정 없음, 참조 전용)
- 참조: `packages/embed/embed/inspector-panel/use-panel-actions.ts:334-374`, `packages/embed/embed/InspectorPanel.tsx:644-646`, `packages/embed/embed/InspectorPanel.tsx:691-696` `revertTextPreview`·`verification.prepare/rememberSent` 및 패널 전송 액션 연동
- 참조: `packages/embed/lib/agent-run/use-agent-run.ts:35`, `packages/daemon/src/routes/runs.ts:26-61` Headless 에이전트 실행 시 대상 항목 ID 전달 경로(데몬 계약 수정 없음)
- 범위 밖·전제: 범위 밖 — `packages/shared` 스키마 변경, 데몬/MCP API 변경, `agy` Headless CLI 어댑터 추가, `pending` 항목 체크박스 선택, 다중 탭/페이지 간 교차 초안 묶음 전송, 그룹 단위 공통 지시문 추가. 전제 — 데몬 `POST /changes`와 `POST /runs`는 이미 임의 부분 배열을 수용한다.
- 환경·재현: - (해당 사항 없음 — 신규 UX 기능)
- 인계 지시: `z-intent-specplan` 작성 시 `effects.ts:107-149`의 `collectKeepMoveIds`·`sendRekeys`와 `use-panel-actions.ts:334-374`의 `revertTextPreview`·`verification.prepare/rememberSent`가 부분 전송 대상 ID 집합(`targetIds`)에 대해서만 정확히 동작하도록 명세화할 것.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `edit-store`에 `draft` 선택 상태·기본 체크·전체 선택/해제·`dom_move` 선행 순서 차단(`domMove.parentSelector`)·파생 초안(`isDerivedDraftOf`) 수집 셀렉터 및 부분 전송(`targetIds`) 지원 구현 (2026-12-31)
- [x] T-02 [P2] `effects.ts`(`collectKeepMoveIds`·`sendRekeys`) 및 `use-panel-actions.ts`(`revertTextPreview`·`verification.prepare/rememberSent`)를 `targetIds` 부분 전송 기준으로 정합화하고 미선택 초안 `draft`·미리보기 유지 보장 (depends: T-01) (2026-12-31)
- [x] T-03 [P2] `QueueItemRow.tsx`·`BatchQueue.tsx`·`EditPanel.tsx`·`InspectorPanel.tsx` UI(체크박스, 전체 선택/해제, `선택한 N건 전송`, `이 항목만 전송`, 비활성화 사유 표시, 전송 후 패널 닫기) 연동 (depends: T-02) (2026-12-31)
- [x] T-04 [P2] `packages/embed` 단위 테스트(`edit-store`, `QueueItemRow`, `BatchQueue`, `EditPanel`, `dom_move` 순서 차단, 파생 초안 단건 전송) 및 `pnpm --filter @csspicker/embed test`·`typecheck`·번들 크기 검증 (depends: T-03) (2026-12-31)

## 결과 (Result)
- 완료일: 2026-12-31
- `packages/embed`에 `draft` 선택 상태(`unselectedDraftIds`), 같은 부모 연속 `dom_move` 선행 순서 차단, 행 단건(`이 항목만 전송`)·편집 패널 요소+파생 초안 전송·대기열 헤더 선택 전송(`선택한 N건 전송`) 및 부분 전송 후 미선택 초안/미리보기 유지·패널 닫기를 구현했다(`packages/shared`·`daemon`·`mcp-server` 무수정).
- 대상 테스트 8파일 394/394·`typecheck`·번들 빌드(682.87 KiB < 768 KiB)·`typecheck:e2e`·`pnpm lint`·변경 파일 포맷 체크 통과, 1-pass 정합성 판정 `PASS_WITH_NOTES`.
- 상세: [result.md](result.md)
