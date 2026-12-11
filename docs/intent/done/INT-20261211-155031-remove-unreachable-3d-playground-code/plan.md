# Plan: 3D·Playground 삭제 후 도달 불가 코드 정리
- Intent: [INT-20261211-155031](intent.md) | Tier: 2 | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:50:31+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 다중 파일 삭제·수정이나 런타임 동작 변경 0(NFR-1), 코드 변경은 단일 패키지 `packages/extension` + `scripts/` 주석·테스트명 2줄. 공유 계약(`@csspicker/shared`)·DB·외부 API 변경 없음.
- Tier 3 미해당 근거: 전역 아키텍처·공유 계약·브레이킹 체인지 없음(확장 내부 계약의 죽은 필드만 제거).
- **zAgent-code-planner 교차검증 대상**: 착수 시 planner가 ① 라인 재확인 ② D-08 reactTarget 조건 동작 불변 ③ D-05 F-02 등가 경로 ④ `getTab` 캡처 전용 여부(spec E-3)를 확인하고, 범위 초과 시 Tier 상향 재산정한다.
- 하드 게이트 후보: `scripts/` 변경 포함 → §4 참조(§A 3호②).

## 2. 실행 순서 (Steps)
경로는 별도 표기 없으면 `packages/extension/` 기준. 각 Step 공통 검증: `pnpm --filter ./packages/extension typecheck && pnpm --filter ./packages/extension test`(Step I는 `pnpm lint:invariants`). 공통 롤백: `git checkout -- <해당 Step 파일>`.

| Step | 단위(출처) | 대상 파일 | 작업 | Step 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A** | snapshotNode (원 요구, FR-1, D-04) | `lib/messages/types.ts`, `lib/messages/schemas.ts`, `lib/messages/install-content.ts`, `lib/main-world/install.ts`, `lib/main-world/install.test.ts`, `lib/messages/install-content.test.ts` | SnapshotNodeRef·snapshotNode 필드·isSnapshotNodeRef(schemas.ts:62-63)·schemas.ts:133 조건 축소·install-content.ts:201-208 분기·install.ts snapshotBindings(:48-49,135-138)·:190-210 분기 제거, EDIT_CONTEXT_ERROR_CODES를 'PICK_EXPIRED' 단일로. 테스트 install.test.ts:373-422·:424-512, install-content.test.ts:702-755 삭제 및 고아 import 정리 | 공통 + `rg -n -e "snapshotNode" -e "snapshotBindings" -e "SNAPSHOT_NODE_" packages/extension -g '!node_modules'` 0건 | `git checkout -- <위 6파일>` |
| **B** | 'snapshot-node' 선택 (원 요구, FR-2, D-04) | `lib/pick/layer-selection.ts`, `lib/pick/layer-selection.test.ts` | SnapshotNodeSelection·resolveSnapshotNode·:88-93 분기·:1 isNonEmptyString import 제거, 테스트 :30-41·:177-212 삭제 | 공통 + `rg -n -e "snapshot-node" -e "resolveSnapshotNode" packages/extension -g '!node_modules'` 0건 | `git checkout -- <위 2파일>` |
| **C** | FR-15 point/includeTarget (D-01, FR-3·FR-4, D-05, D-08) | `lib/messages/types.ts`, `lib/messages/schemas.ts`, `lib/messages/schemas.test.ts`, `lib/messages/install-content.ts`, `lib/messages/install-content.test.ts`, `lib/main-world/install.ts`, `lib/main-world/install.test.ts` | EditContextRequestPayload.point·파싱(schemas.ts:101-102,112) 제거, includeTarget(types.ts:63-64, schemas.ts:140,156, install-content.ts:221,227, install.ts:186) 제거, install-content.ts:211 → `cached?.point`, install.ts:211-225 else-if 제거, :282 → `layerIndex === undefined ? {} : { reactTarget }`. 테스트: install.test.ts:98-120 삭제, :122-163 F-01 includeTarget 부분만 수정, :165-203 F-02 잔존 경로로 재작성, install-content.test.ts:149-158·schemas.test.ts:98-100 삭제 | 공통 + `rg -n "includeTarget" packages/extension -g '!node_modules'` 0건 + AC-4(reactTarget 포함 조합 불변)·AC-5(F-01/F-02 통과) | `git checkout -- <위 7파일>` |
| **D** | SNAPSHOT_DIRTY·StatusBadge (원 요구, FR-5, D-02, D-06) | `lib/messages/types.ts`, `lib/messages/schemas.ts`, `lib/messages/background-router.ts`, `lib/messages/background-router.test.ts`, `components/StatusBadge.tsx`, `components/StatusBadge.test.tsx` | types.ts:33·:225-230, schemas.ts:36 import·:510 parseSnapshotDirty, background-router.ts:93·:102 원소 제거·:306 주석 수정, StatusBadge :11,37,71-72 제거. 테스트: background-router.test.ts:96-112 삭제, :630-642 잔존 content 결과 타입으로 교체, StatusBadge.test.tsx:39-40 삭제(it :30-41 유지) | 공통 + `rg -n -e "SNAPSHOT_DIRTY" -e "SnapshotDirty" -e "snapshotDirty" -e "snapshot-dirty" packages/extension -g '!node_modules'` 0건 + AC-6 | `git checkout -- <위 6파일>` |
| **E** | CAPTURE_VISIBLE_TAB (원 요구, FR-6, D-03) | `lib/constants.ts`, `lib/background/message-router.ts`, `lib/background/message-router.test.ts`, `lib/messages/background-router.ts`, `lib/messages/background-router.test.ts`, `entrypoints/background.ts` | 착수 전 `rg -n "getTab" packages/extension` 재확인(E-3). constants.ts:20, message-router.ts:6 주석·:41·:45-51·:55-58·:60·:62-64·:66-74·:164-204·:206·:208-221·:236-237, background-router.ts:67, background.ts:22 주석·:35-38·:43-44 제거. 테스트: message-router.test.ts it 7건(:46-155)·import :9·createDeps :16 삭제, background-router.test.ts:134 원소 삭제 | 공통 + `rg -n -e "CAPTURE_" -e "captureVisibleTab" -e "CaptureErrorCode" -e "CaptureResult" -e "isActiveTabPermissionError" -e "summarizeCaptureError" -e "handleCapture" packages/extension -g '!node_modules'` 0건 | `git checkout -- <위 6파일>` |
| **F** | Highlight (원 요구, FR-7, D-04) | `lib/overlay/highlight.ts`, `lib/overlay/controller.test.ts` | :13-15 선언, :89-93 restore, :94 isVisible, :59/:85 last, :60/:63/:69 visible 제거, controller.test.ts:10-11 mock 삭제 | 공통 + `rg -n -e "restore\(" -e "isVisible" packages/extension/lib/overlay` 0건 | `git checkout -- <위 2파일>` |
| **G** | Playground (원 요구, FR-8, D-07) | `lib/playground/types.ts`, `lib/playground/catalog.ts`, `lib/playground/catalog.test.ts` | types.ts:109 PlaygroundSelection·:1 import 삭제, catalog.ts:106 `export` 키워드만 제거, catalog.test.ts:5,73,81 공개 API 기준 수정. PlaygroundValues·DEFAULT_VALUES 무변경 | 공통 + AC-7 | `git checkout -- <위 3파일>` |
| **H** | 3D 잔존 주석 (원 요구, FR-9, D-09) | `lib/messages/types.ts`, `lib/messages/content-router.ts`, `lib/background/feature-router.ts`, `entrypoints/sidepanel/provider-bridges.ts`, `entrypoints/sidepanel/provider-bridges.test.tsx`, `lib/selector/slot-selector.ts`, `lib/pick/layer-selection.ts`, `lib/main-world/install.ts`, `lib/main-world/install.test.ts`, `lib/messages/install-content.ts` | A~C에서 함께 지워지지 않은 3D 주석 정리(types.ts:106, content-router.ts:3, feature-router.ts:19, provider-bridges.ts:12,24-25, provider-bridges.test.tsx:102, slot-selector.ts:3, install.test.ts:122 it 이름·:144) — 로직 무변경 | 공통 + `rg -n "3D" packages/extension -g '!node_modules' -g '!.output' -g '!dist' -g '!.wxt'` 0건 | `git checkout -- <변경 파일>` |
| **I** | scripts (원 요구, FR-10, D-10) | `scripts/verify-invariants.test.mjs`, `scripts/verify-invariants.mjs` | :170 테스트명을 일반 경로 innerHTML 차단 검증 서술로, :62 "(D-04 예외 1파일)"을 빈 allowlist와 일치하게 수정. :74-75·본문 무변경 | `pnpm lint:invariants` Exit 0 + AC-8 | `git checkout -- scripts/verify-invariants.test.mjs scripts/verify-invariants.mjs` |

- 순서 근거: A→C는 같은 파일(types.ts·schemas.ts·install-content.ts·install.ts)을 순차 축소하므로 A·B·C 순 고정. D~I는 상호 독립(D·E는 background-router(.test).ts 공유 → D 후 E).
- 환경·재현: rg 판정은 node_modules·dist·.output·docs 제외. 최종 검증은 §4.

## 3. Intent 태스크 매핑
| Intent 태스크 | plan Step | spec FR / AC |
| :--- | :--- | :--- |
| T-01 [P2] (착수 시 분해 예정) | A snapshotNode | FR-1, FR-11 / AC-1, AC-3 |
|  | B snapshot-node 선택 | FR-2 / AC-1 |
|  | C FR-15 point·includeTarget | FR-3, FR-4, FR-11 / AC-1, AC-4, AC-5 |
|  | D SNAPSHOT_DIRTY·StatusBadge | FR-5, FR-11 / AC-1, AC-6 |
|  | E CAPTURE_VISIBLE_TAB | FR-6 / AC-1, AC-2 |
|  | F Highlight | FR-7 / AC-2 |
|  | G Playground | FR-8, FR-11 / AC-1, AC-7 |
|  | H 3D 주석 | FR-9 / AC-1 |
|  | I scripts | FR-10 / AC-8 |
|  | 최종 검증 | 전체 / AC-9, AC-10 |
- 인계 지시(intent `- 인계 지시:`) 반영: 경로별 제거 단위·동반 테스트 범위는 spec §3·§4, §A 게이트는 §4에서 확정.

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ② [배포·계약 자산 경로] scripts/ 하위 스크립트(주석·테스트명) 변경 / 방식: 2-pass
- 최종 검증 명령(루트 실행, 원문):
  - `pnpm --filter ./packages/extension typecheck && pnpm --filter ./packages/extension test && pnpm lint`
  - `pnpm lint:invariants` (scripts — `pnpm lint`에 포함되나 Step I 단독 확인용)
  - 제거 심볼 잔존 0건(node_modules·dist·.output·docs·CHANGELOG 제외 — 검색 범위 `packages/extension`): spec AC-1 rg 명령 원문, AC-2 rg 명령
  - 범위 밖 무변경: spec AC-10 `git diff --stat -- ...` 0줄
- zAgent-code-tester: Tier 2 표준 확인(위 명령 Exit 0, F-E 브라우저 검증은 동작 변경 0으로 생략 — 필요 시 tester 판단).
- zAgent-conformance-reviewer: tester Pass 이후 단독 실행, 상시 2-pass(1차 순방향 FR/AC 대조 → 2차 반증 전용). `PASS`/근거 있는 `PASS_WITH_NOTES`만 완료 인정.
- 완료 조건: AC-1~AC-10 전부 충족 + 게이트 PASS. D-05 E-4(F-02 삭제)·E-3(getTab 유지) 발생 시 result.md에 근거 기록.

## 5. 리스크 · 파급
- **규칙 4 사전 승인**: 미해당 — 확장 내부 계약의 생산자 0건 필드 제거로 동작 불변, 공용 모듈(`@csspicker/shared`) 계약·DB 스키마 변경 없음, 요청·명세 범위 내.
- 문제·영향(intent `## 문제`): 죽은 경로의 계약 오인·죽은 테스트 유지 비용 → 제거로 해소. 최종 사용자 영향 없음.
- 제약(intent `## 제약`): AGENTS.md §4 컨벤션, 동작 변경 금지, SNAPSHOT_DIRTY는 확장 내부 계약(공유 spec §6 선행 갱신 불필요), PlaygroundValues 유지(D-07).
- 결정·폐기 대안: D-01(별도 분리 기각), D-02(유지 기각 — INT-20261210-235655 AC-05/E-01 번복), D-03~D-10(spec §9).
- 범위 밖·전제: packages/shared·daemon·mcp-server, `wxt.config.ts` 'activeTab', `e2e/support/chrome-globals.d.ts`, `CHANGELOG.md:468`, docs 문서 잔존(INT-20261211-140651).
- 리스크: R-1 커버리지 유실(D-05·D-06 재작성으로 완화), R-2 reactTarget 조건 미세 변화(AC-4), R-3 scripts 변경 하드 게이트(2-pass), R-4 고아 import(typecheck·oxlint). 가정: 착수 시 라인 드리프트는 planner 재확인.
- 파급: background-router(.test).ts를 D·E가 공유 — 같은 세션 순차 적용. 롤백은 Step 단위 `git checkout -- <files>`.

## 6. 실행 흐름
```mermaid
flowchart TD
  P[zAgent-code-planner 교차검증<br/>라인 재확인·D-08·D-05·getTab] --> A[Step A snapshotNode]
  A --> B[Step B snapshot-node 선택]
  B --> C[Step C point·includeTarget<br/>F-01 수정·F-02 재작성]
  C --> D[Step D SNAPSHOT_DIRTY·StatusBadge]
  D --> E[Step E CAPTURE_VISIBLE_TAB]
  E --> F[Step F Highlight]
  F --> G[Step G Playground]
  G --> H[Step H 3D 주석]
  H --> I[Step I scripts]
  I --> T{typecheck·test·lint·rg 0건·범위 밖 diff 0}
  T -- Fail --> R[해당 Step 롤백 후 수정<br/>합산 3회 상한]
  R --> T
  T -- Pass --> CR[conformance 2-pass 필수 하드]
  CR -- PASS --> DONE[result.md 작성·done 전이 대기]
  CR -- FAIL --> R
```
- 다음 단계(인계): 구현 착수는 사용자 명시 지시 후 `z_skill_intent_run INT-20261211-155031`.
