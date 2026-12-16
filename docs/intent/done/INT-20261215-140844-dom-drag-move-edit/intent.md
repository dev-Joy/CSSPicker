---
id: INT-20261215-140844
title: 드래그 기반 DOM 이동(순서 변경·컨테이너 이동) 편집 및 계약 확장
status: done
priority: P2
created: 2026-12-15
updated: 2026-12-16
updated_at: 2026-12-15T14:19:25+09:00
---

# Intent: 드래그 기반 DOM 이동(순서 변경·컨테이너 이동) 편집 및 계약 확장

## 문제 (Problem)
- 현재 CSSPicker는 `PendingChangeBaseSchema`(`packages/shared/src/schemas/pending-change.ts:37-40`)와 `EditPanel`(`packages/extension/components/EditPanel.tsx:19-26`), `StyleRequestInput`(`packages/extension/components/StyleRequestInput.tsx:4-31`)가 스타일 변경·자연어 스타일 요청에만 한정되어 있어, 브라우저 화면에서 요소를 드래그해 순서를 바꾸거나 다른 컨테이너로 이동한 변경 내역을 코딩 에이전트에 구조화해 전달할 수 없다.

## 제안 결과 (Proposed outcome)
- Pointer Events(`pointerdown`, `pointermove`, `pointerup`) + 위치 계산 기반 Drop Indicator(삽입선)로 브라우저에서 DOM 이동 미리보기·Undo/Redo를 제공한다.
- 공유 계약(`@csspicker/shared`)과 MCP 페이로드에 `dom_move`(이동 대상 소스 좌표 `movedElementSource`, 기준 요소 좌표 `referenceElementSource`, `newPosition`, `action`)를 구조화해 에이전트가 기존 컴포넌트·props·`map` 구조를 보존하며 마크업 순서를 반영할 수 있게 한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- `@csspicker/shared`, `@csspicker/extension`(오버레이·편집 UI·스토어), `@csspicker/daemon`(큐/파이프라인 통과), `@csspicker/mcp-server`(도구 응답 노출), `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 공유 계약 SSOT.

## 제약 (Constraints)
- 공유 계약 변경은 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 선행 갱신한 뒤 `packages/shared`에 반영해야 하며, 최종 HTML 전체를 넘기지 않고 소스 좌표 + 변경 전/후 Diff(mutation)만 전달해 컴포넌트 구조 훼손을 방지한다.
- HTML5 기본 Drag & Drop API 대신 Pointer Events + Drop Indicator를 사용한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고, `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 제안 중 CSSPicker 미구현 항목 전체를 분해해 intent로 등록한다. 현행 확장 로드·데몬 수동 실행·페어링·수동 MCP 호출 등 다단계 절차가 사용성을 크게 떨어뜨리므로("사용성이 너무 불편해.. 사용하기 쉽게"), 설치·설정·적용 과정을 최소화해 누구나 즉시 쓸 수 있는 단순한 사용성(Zero-Config)을 최우선 목표로 한다. (출처: 대화 요청)
- D-01: 기존 CSSPicker 구현(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)은 이미 완료된 기반이므로 재구현하지 않고 미구현 4개 영역만 신규 intent로 분해한다 — 근거: 완료된 기반 기능 중복 구현 방지 및 미구현 영역 집중 / 폐기 대안: 기존 기능 포함 단일 초대형 intent 작성 또는 `<script src>` 단일 항목만 우선 등록.
- D-02: 분해 — 그룹 1/4: 드래그 기반 DOM 이동 편집 및 계약 확장 분리, 근거: ① 독립 결과·② 단독 완료 가능·③ 영향 경계 분리·④ 선후 의존 없음·⑤ AC 독립 검증 가능 / 폐기 대안: Vite data-source·Headless CLI·npx 배포와 단일 intent로 묶음.
- 참조: `packages/shared/src/schemas/pending-change.ts:37-40` 현행 스타일 전용 스키마
- 참조: `packages/extension/components/EditPanel.tsx:19-26` 현행 스타일 편집 UI
- 참조: `packages/extension/components/StyleRequestInput.tsx:4-31` 스타일 변경 한정 입력
- 참조: `packages/extension/lib/overlay/host.ts:4-27` Shadow DOM 오버레이 호스트
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` 공유 계약 §6 SSOT
- 범위 밖·전제: 빌드 타임 `data-source` 플러그인, Headless CLI 실행, `<script src>`/`npx` 배포는 형제 intent 범위이며, 기존 React Fiber + Source Map 좌표 해석을 기반으로 단독 동작한다.
- 환경·재현: CSSPicker pnpm 모노레포(`packages/shared`, `packages/daemon`, `packages/mcp-server`, `packages/extension`), NodeNext ESM, `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존, 데몬 `127.0.0.1` 고정 바인딩.
- 인계 지시: specplan 작성 시 `014556` §6 계약 하위 호환성(기존 스타일 전용 change 무파괴)과 Undo/Redo 히스토리 스택 설계를 명시할 것.
- 관련 intent: INT-20261215-140845, INT-20261215-140846, INT-20261215-140847

## 미해결 질문 (Open questions)
- [x] DOM 이동 1차 지원 범위를 같은 부모 컨테이너 내 형제 순서 변경(`reorder`)으로 한정할지, 다른 부모 컨테이너로의 이동(`reparent`)까지 포함할지? → 답변: 같은 부모 내 순서 변경(reorder)만 1차 지원 (2026-12-15)
- [x] 공유 계약 확장을 기존 `PendingChangeBaseSchema`에 선택적 `domMoves`/`mutations` 필드를 추가하는 방식으로 할지, 별도 mutation 유니언 스키마로 분리할지? → 답변: 별도 mutation 유니언 스키마로 분리 (2026-12-15)

## 작업 (Tasks)
- [x] T-01 [P2] 공유 계약 SSOT 선행 갱신 (014556 §6)
- [x] T-02 [P2] @csspicker/shared 별도 mutation 유니언 스키마 및 하위 호환 테스트
- [x] T-03 [P2] @csspicker/daemon 복수 좌표 역매핑 및 워크스페이스 격리 확장
- [x] T-04 [P2] @csspicker/mcp-server dom_move 응답 매핑 및 테스트
- [x] T-05 [P2] @csspicker/extension Pointer Events 드래그 이동·Drop Indicator·Undo/Redo·UI 연동
- [x] T-06 [P2] 전체 빌드·불변식·단위·E2E/브라우저 통합 검증

## 결과
- 완료일: 2026-12-16 — 공유 계약 `DomMoveMutationSchema`(014556 §6.1.13) 선행 갱신·`@csspicker/shared` 반영, `@csspicker/daemon` 복수 좌표 역매핑·워크스페이스 격리, `@csspicker/mcp-server` `dom_move` 뷰를 구현했다.
- `@csspicker/extension` Pointer Events 드래그 이동·Shadow DOM Drop Indicator·Undo/Redo(50 FIFO) 및 FR-09 상호작용 규칙(Reset LIFO 원복·전송 잠금·탭별 카운트·UUID v4 `clientChangeId`)을 구현했다.
- Tier 3 전수 검증(`pnpm test` 1659/0·`test:e2e:core` 39/39·`ui-shadcn` 14/14 등 exit 0) 및 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES(신규 차단 결함 0).
- 상세: [result.md](result.md)
