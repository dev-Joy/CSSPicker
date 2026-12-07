# Plan: Pick 중 페이지 위 층 순환 선택(Alt+휠·↑↓·층 목록)
- Intent: [INT-20261206-011009](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

> 경로 접두: `E/` = `packages/extension/`, `S/` = `packages/shared/`.

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: ① `packages/extension` 단일 패키지 내 다중 파일(overlay·messages·main-world·pick·sidepanel) 수정, ② `packages/shared` 스키마 변경 0 확정(D-04, spec §10 Q2 답변 (b) extension 내부 파서·§9 A-2·A-3, shared는 `LayerRectSchema` import만), ③ 구조 개편·브레이킹 아님(신규 필드는 선택 필드, 미포함 시 기존 동작 — spec NFR-11). E2E 검증용 `e2e/` 추가는 검증 자산.
- **상향 조건(유지)**: Q2 확정 범위(extension 내부 파서·내부 메시지)로 처리 불가 판명 — 즉 `LAYER_STACK_*`의 `CORE_BRIDGE_MESSAGE_TYPES`(`S/src/schemas/bridge.ts:14-18`) 등록 또는 shared 스키마 추가가 불가피한 경우 shared 공개 계약 변경 → **Tier 3** 상향 + AGENTS.md §4-2 순서(core-contract spec §6 선행) + 전체 `pnpm test`·`pnpm typecheck`.
- 인계 지시 반영: 최종 Tier 교차 검증은 `zAgent-code-planner`(intent 인계 지시).
- 착수 전제: spec §10 Q1~Q3 HITL 확정 완료(2026-12-06, 미해결 0건). T-02(Step 4) 착수 전 `INT-20261206-185958`(일반 hover `pointermove` rAF) 선행 구현 완료를 확인한다(D-05). 게이트 개방 ≠ 구현 착수, 구현은 사용자 명시 지시 후.

## 2. 실행 순서 (Steps)
| Step | 태스크 | 내용 | 대상 파일 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | T-01 | `LayerSelection` 판별 유니언(`as const`, `'chain'` = 확정 좌표 기준 요소 + `parentElement` 조상 깊이 오프셋(D-06), `'stack'` = 팝업 후보 인덱스, 추후 `'snapshot-node'` 등 비좌표 식별자 확장 가능 구조) + `PickRequestPayload.layerSelection?` + `isPickRequestPayload` 범위 검사(0 ≤ index < 64, 정수, source 유니언) + 신규 필드 파서 상한 | `E/lib/pick/run-pick.ts:14-20`·`:34-48`, `E/lib/messages/types.ts:48-54`, `E/lib/messages/schemas.ts:84-89` 인근 | `run-pick.test.ts`·`schemas.test.ts`: 경계값(-1, 0, 63, 64, 1.5, 문자열) | 파일 단위 `git checkout` |
| 2 | T-01 | MAIN: 요소 참조·data 속성 마킹 없이 재현 가능한 좌표 비의존 분기 식별자 → 요소 해석 함수 분리(FR-1·FR-12·spec §6.1·D-06, `'chain'` 조상 깊이 오프셋으로 `pointer-events:none`·`overflow` 조상 재현, 005146 비좌표 확장 대비, 자기 요소 제외 `isOwnCollectorElement` 적용), `runPick`이 `layerSelection` 시 해석 요소 사용(`run-pick.ts:78-95`), `pickId → {fiber, element}` LRU 20(`install.ts:77`), EDIT_CONTEXT `resolveElement`(`install.ts:118`) 대신 바인딩 요소 사용, 미보유 pickId 거부 | `E/lib/pick/run-pick.ts`, `E/lib/main-world/install.ts:43-73`·`:77`·`:115-150` | `install.test.ts`·`run-pick.test.ts`: 식별자 층 보존(두 경로 + `pointer-events:none`·`overflow` 조상 케이스, AC-3), 21건 LRU 축출, 축출/이전 pickId 거부, 식별자 없음 하위 호환 | 동일 |
| 3 | T-01 | ISOLATED: controller `onPick(point, selection?)`(`controller.ts:18`) → `install-content.ts:143-162` PICK_REQUEST에 `layerSelection` 동반 + `picks` Map(`install-content.ts:130`) LRU 20건 상한 적용(FR-4·NFR-4, Detached DOM 누수 방지) | `E/lib/overlay/controller.ts`, `E/lib/messages/install-content.ts` | `controller.test.ts`·`install-content.test.ts`: 전달 payload 확인 + `picks` Map 21건 저장 시 크기 20 유지·최고령 축출(AC-9) | 동일 |
| 4 | T-02 | **선행 확인(`INT-20261206-185958` 구현 완료, D-05)** 후 순환 입력 구현: `Alt+휠`(누적 `deltaY` 임계 40~60px당 1층 + 짧은 쿨다운)·`↑↓` 부모/자식 clamp, `isTrusted` 검사(hover·click·pointermove 포함), `wheel {passive:false}` Pick 중 부착·종료 해제, 후보 캐시(포인터 임계 4px 초안·페이지 `scroll`/`resize` 시 무효화)·`185958` 단일 rAF 루프 위 후보·`rect` 캐싱 통합(중복 rAF 루프 금지, 레이아웃 스래싱 방지), 하이라이트·라벨(`textContent`, `tag#id.cls`+크기 + 캐시된 컴포넌트명 병기 — spec §6.5, Q3 확정, 순환 중 MAIN 조회 0) 갱신 | `E/lib/overlay/controller.ts:47-80`·`:101-120`, `E/lib/overlay/highlight.ts`, `E/lib/overlay/pick-guard.ts`(재사용) | `controller.test.ts`: 인덱스 ±1·clamp, 누적 `deltaY` 임계·쿨다운, `scroll`/`resize` 캐시 무효화, 중복 rAF 루프 0건(D-05), 합성 이벤트 무시(AC-6), 종료 후 리스너 해제(AC-9), Alt 없는 휠 미가로채기, 라벨 문자열(캐시 이름 유무)·MAIN 조회 0(AC-1) | 동일 |
| 5 | T-03 | 우클릭 층 목록 팝업: host Shadow DOM 내부(`overlay-stage.ts:335-349` 패턴), `LAYER_STACK_REQUEST/RESULT` 1회 이름 조회(extension 내부 메시지 한정, shared 등록 안 함 — Q2 확정), extension 내부 수신 파서 타입·길이·개수 상한(64항목·128자, Q2 확정), `textContent` 삽입, hover 미리보기·클릭 확정(Step 3 `source: 'stack'` 경로)·Escape/바깥 클릭 닫기, 조회 이름을 Step 4 라벨 캐시에 저장(spec §6.5, Q3 확정) | `E/lib/overlay/`(팝업 신규 `kebab-case.ts`), `E/lib/messages/{types,schemas,install-content}.ts`, `E/lib/main-world/install.ts` | 팝업 단위 테스트: HTML 주입 문자열 무해화(AC-8), 상한 절단, 페이지 DOM 추가 0(host 외), `isTrusted` | 신규 파일 삭제 + 수정 파일 `git checkout` |
| 6 | T-04 | Breadcrumb 클릭 → 2D 하이라이트(Q1 확정): MAIN `install.ts:135` 층 요소 rect를 `EditContextResult.rect?`(`types.ts:76-90`)로 반환 → `parseEditContextResult`(`schemas.ts:155-212`, shared `LayerRectSchema` 재사용) → `App.tsx:890-907` handleChainSelect에서 `sendHighlight2D`(`App.tsx:502-521`) 호출(뷰포트 밖·0크기 `width===0 \|\| height===0` 시 생략) → `install-content.ts:698-710` `highlight.show` | `E/lib/main-world/install.ts`, `E/lib/messages/{types,schemas}.ts`, `E/entrypoints/sidepanel/App.tsx`, `E/components/Breadcrumb.tsx`(필요 시) | `schemas.test.ts`(유효 rect 수용·형식 위반 rect 거부), `Breadcrumb.test.tsx`·App 경로 테스트(하이라이트 요청 발생, rect 부재·뷰포트 밖·0크기 시 미발생 — AC-4) | 동일 |
| 7 | 공통 | E2E·실측: INT-20261204-014558 fixture에 5~10단 중첩 페이지 확인(없으면 추가), AC-1~AC-5 시나리오 `e2e/tests/ui/` 신규 spec, 순환 1회 `performance.now()` 실측 기록(NFR-1 확정) | `e2e/tests/ui/*.spec.ts`(신규), fixture(필요 시) | `pnpm test:e2e` + 실측 수치 | 신규 파일 삭제 |

- 순서 근거: intent 인계 지시 "T-01(식별자 메커니즘)부터" + T-02·T-03 `depends: T-01` + D-05(`INT-20261206-185958` 선행 구현 후 Step 4 통합). T-04는 독립이나 Step 2의 바인딩 요소 해석을 활용하므로 마지막.
- 각 Step 종료 시 `pnpm --filter @csspicker/extension test` 통과 후 다음 Step 진행.

## 3. Intent 태스크 매핑
| 태스크 | Step | FR / NFR | AC |
| :--- | :--- | :--- | :--- |
| T-01 [P1] 확정 전달 층 식별자 메커니즘(좌표 재 hit-test 대체) | 1·2·3 | FR-1·FR-2·FR-3·FR-4·FR-12 / NFR-4·NFR-8·NFR-9·NFR-10·NFR-11 | AC-3·AC-7·AC-9(LRU) |
| T-02 [P1] Alt+휠·↑↓ 층 순환 + 라벨 (depends: T-01) | 4 | FR-5·FR-6·FR-7·FR-8 / NFR-1·NFR-2·NFR-3·NFR-5·NFR-7 | AC-1·AC-6·AC-9(리스너)·AC-10 |
| T-03 [P1] 우클릭 층 목록 팝업 (depends: T-01) | 5 | FR-9·FR-10·FR-7 / NFR-5·NFR-6·NFR-9 | AC-2·AC-8 |
| T-04 [P1] Breadcrumb 클릭 시 2D 하이라이트 이동 | 6 | FR-11 | AC-4 |
| (공통 검증) | 7 | NFR-1 | AC-5·AC-10·AC-11 |

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ④ 보안(합성 이벤트 isTrusted 검증·MAIN 비신뢰 입력 검증·층 식별자 pickId 바인딩) / 방식: 2-pass
- 단위: `pnpm --filter @csspicker/extension test` (E/package.json `"test": "vitest run"`) — 대상 테스트 `E/lib/overlay/{controller,pick-guard,highlight,overlay-stage}.test.ts`, `E/components/Breadcrumb.test.tsx`, `E/lib/main-world/{install,layer-target}.test.ts`, `E/lib/messages/{install-content,schemas}.test.ts`, `E/lib/pick/run-pick.test.ts` + 신규 팝업 테스트(`host.ts`는 기존 테스트 없음).
- 정적: `pnpm lint`(`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`), `pnpm typecheck`(`pnpm -r typecheck`, extension은 `wxt prepare && tsc --noEmit`).
- 빌드: `pnpm --filter @csspicker/extension build`(`wxt build && node scripts/verify-manifest.mjs`).
- 브라우저: INT-20261204-014558 fixture + `pnpm test:e2e`(`playwright test --config=e2e/playwright.config.ts`) — AC-1~AC-5. fixture 미구축·5~10단 중첩 페이지 부재로 수행 불가 시 미수행 사유를 result에 기록.
- 성능: NFR-1 실측값(순환 1회 ms) 기록 및 16ms 예산 확정.
- Tier 3 상향 시: 전체 `pnpm test`·`pnpm typecheck`(AGENTS.md §4-7).
- 완료 조건: 위 명령 Exit 0 + conformance 2-pass `PASS`/근거 있는 `PASS_WITH_NOTES`.

## 5. 리스크 · 파급
- **Tier 상향 트리거(유지)**: Q2 확정(extension 내부 파서·`LAYER_STACK_*` extension 내부 메시지 한정, shared 등록 안 함)으로 처리 불가 판명 시 — shared zod 스키마 추가 또는 신규 메시지의 shared `CORE_BRIDGE_MESSAGE_TYPES` 등록 필요 → Tier 3, AGENTS.md §4-2(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선행 갱신 후 `packages/shared` 반영).
- **선행 착수 · 파급 (D-02 · D-05)**:
  - D-05: `INT-20261206-185958`(일반 hover `pointermove` rAF)이 Step 4(T-02) 전에 선행 구현되어야 하며, Step 4는 `controller.ts`의 `185958` 단일 rAF 루프 위에 후보·`rect` 계산을 통합한다(중복 rAF 루프 금지, `event.isTrusted` 확인 유지).
  - D-02: `INT-20261206-005146` `handle3DEdit`(`App.tsx:960-1007`)이 Step 2 해석 함수를 재사용(적용은 005146 소관). `INT-20261206-005147`(별도 창)과 파일 겹침 없음 예상.
- **D-06 층 식별 리스크(R-2)**: `parentElement` 순환 층과 `elementsFromPoint` 인덱스 불일치(`pointer-events:none`·`overflow`) → `source: 'chain'`(확정 좌표 기준 요소 + 조상 깊이 오프셋)으로 MAIN 재현(요소 참조·`data-*` 마킹 금지) + FR-3 거부 + Step 2 단위·Step 7 E2E 검증.
- **R-1 휠 리스너 잔존** → Step 4 해제 테스트. **R-3 16ms 초과** → 캐시 임계·단일 rAF 튜닝 후 예산 재확정. **R-4 macOS Option+휠** → Step 7 실측.
- **범위 밖**: 3D 렌더(005146)·별도 창(005147)·일반 hover rAF 선행 도입(185958)·open Shadow DOM / Web Component 경계 관통(light DOM 한정).
- **보안 경계**: 오버레이 `attachShadow({mode:'open'})`(`host.ts:21-36`) — 페이지 스크립트가 Shadow DOM 접근 가능하므로 `isTrusted`·MAIN 입력 검증·pickId 바인딩은 생략 불가.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Spec §10 Q1~Q3 확정 2026-12-06 · 사용자 구현 지시"] --> S1["Step 1 T-01 타입·가드·범위검사 D-06"]
  S1 --> S2["Step 2 T-01 MAIN 해석 함수 chain/stack·pickId 바인딩·LRU 20"]
  S2 --> S3["Step 3 T-01 ISOLATED onPick 식별자 전달"]
  P185["선행 확인: INT-20261206-185958 rAF 완료 D-05"] --> S4
  S3 --> S4["Step 4 T-02 Alt+휠·↑↓ 순환·isTrusted·passive:false·단일 rAF 통합"]
  S3 --> S5["Step 5 T-03 우클릭 층 목록 팝업·LAYER_STACK 1회 조회"]
  S2 --> S6["Step 6 T-04 Breadcrumb→2D 하이라이트"]
  S4 --> S7["Step 7 E2E fixture·16ms 실측"]
  S5 --> S7
  S6 --> S7
  S7 --> D{"DoD 통과?"}
  D -- 예 --> R["conformance 2-pass 필수 하드"]
  D -- 아니오 --> F["결함 수정 루프 최대 3회"]
  F --> S7
  Q{"shared 변경 불가피?"} -. 예 .-> T3["Tier 3 상향·core-contract spec §6 선행"]
  S2 -.-> Q
  S5 -.-> Q
```
