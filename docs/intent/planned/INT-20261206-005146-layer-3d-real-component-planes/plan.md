# Plan: 3D 레이어 뷰 실제 컴포넌트 렌더 층(react-anatomy 스타일)
- Intent: [INT-20261206-005146](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 3 (Strict)**
- **산정 근거**:
  1. **보안·격리 경계 신규 도입**: 비신뢰 MAIN world 복제 DOM을 `chrome.*` 권한 확장 페이지/오버레이에 렌더하기 위해 allowlist 정제(`srcset`·`<picture><source>`·`<link>`·SVG `<image href>`/`xlink:href` 포함), 민감정보 마스킹, 단일 `sandbox=""` iframe Stage + 동적 `<meta CSP>`(`img-src <targetOrigin> data:`) 격리 아키텍처를 신규 구현하고 `INT-20261206-145500` 정적 가드·퍼징 대상과 정합한다.
  2. **다중 모듈·이원 렌더러 구조 변경**: `packages/extension`의 `lib/main-world/`, `lib/layer-3d/`, `components/layer-3d/`, `lib/overlay/`, `entrypoints/sidepanel/`, `entrypoints/content.ts` 전역에 걸친 변경이며, `INT-20261206-011009`(비좌표 `snapshot-node` 선택 계약·LRU 축출 폴백) 및 `INT-20261204-014558`(Fixture E2E)와 연동한다.
  3. **F-E 시각·성능 예산 검증 필수**: 200ms/1MB(상한 2MB)/55fps 예산 및 5~10단 중첩 실제 브라우저 E2E 검증이 필요하다.
  4. **설계 단계**: 착수 시 `zAgent-code-planner`가 본 계획을 교차 검증하고 세부 모듈 시그니처를 확정한다.

## 2. 실행 순서 (Steps)
> 환경·재현 기준: macOS(zsh), `/Users/dev-juhee/dev-Joy/CSSPicker`, Chrome MV3(WXT `^0.21.5`), Node `>=22.12`, `pnpm@10.26.1`, `typescript ^6.0.3`, `react ^19.3.1`, `vitest ^5.1.2`, `@playwright/test 1.65.2`, `oxlint ^1.96.0`, `oxfmt ^0.81.0`.

- **Step 1 — 배경 스크린샷 층 회전 동기화 (T-01, D-07)**
  - **대상 파일**: `packages/extension/components/layer-3d/Scene3DStage.tsx:145-165`, `packages/extension/lib/overlay/overlay-stage.ts:158-185`.
  - **작업**: `data-scene-backdrop`과 `data-overlay-backdrop`을 `scene-root` 내부 `z=0` 평면으로 이동하고, `overlay-stage.ts:176-185`의 `data-overlay-scene`에 `zoom`·`pan`·`extraRotation` 변환을 연결한다.
  - **검증**: `pnpm --filter @csspicker/extension test` (회전·변환 단위 테스트) 및 SidePanel/Overlay 회전 동기화 확인.
  - **롤백**: 해당 2개 파일 `git checkout --`.

- **Step 2 — MAIN world 자기 박스 전용 computed-style DOM 복제 스냅샷 수집기 및 React 버전 폴백 (T-02, D-03, D-04, D-11, D-12)**
  - **대상 파일**: `packages/extension/lib/main-world/dom-clone-snapshot.ts`(신규), `packages/extension/lib/main-world/snapshot-3d.ts:55-119, 390-444`, `packages/extension/lib/main-world/install.ts:88-107`, `packages/extension/lib/layer-3d/snapshot.ts:16-19, 324-375`.
  - **작업**: `react-anatomy`(커밋 `6738e2c`) 로직을 차용·개조해 **각 층 평면의 자기 박스(자기 페인트)만 복제하고 자식 층 하위 트리 중복 복제를 금지(`O(n×depth)` 폭증 방지, D-12)**하며, 태그별 기본값 diff 직렬화, 스타일 문자열 테이블 중복 제거, 투명 래퍼 생략, `maxNodes 250`·`maxDepth 40`·`2MB` 하드 컷, React `18.2` 미만(`16.8~18.1`)·비-React 기존 Fiber 경로(`fiber-tree.ts:156-170`, `find-fiber.ts:35`) 폴백을 구현한다.
  - **검증**: `pnpm --filter @csspicker/extension test` (자기 박스 전용 복제·스타일 diff·중복 제거·2MB 강등·16.8~18.1 폴백 단위 테스트).
  - **롤백**: 신규 파일 삭제 및 `snapshot-3d.ts`·`install.ts`·`snapshot.ts` 원복.

- **Step 3 — allowlist 정제기·민감정보 마스킹·비신뢰 입력 파서·단일 `sandbox=""` iframe `srcdoc` 빌더 및 정적 가드 정합 (T-02, D-10, D-12)**
  - **대상 파일**: `packages/extension/lib/layer-3d/dom-clone-types.ts`(신규), `packages/extension/lib/layer-3d/dom-sanitizer.ts`(신규), `packages/extension/lib/layer-3d/stage-srcdoc.ts`(신규).
  - **작업**: 비신뢰 입력 파서(타입·길이·개수 상한), allowlist 정제(`<script>`/`on*`/`iframe`/`javascript:`/`<base>`/`<meta http-equiv=refresh>`/`<form action>`/SVG `<foreignObject>`·`<animate href>`·`<image href>`/`xlink:href`/`<link>`/`<picture><source>`/`srcset`/중첩 `srcdoc`/CSS `@import`·`url()` 차단), 허용 `<targetOrigin>` 이미지의 `referrerpolicy="no-referrer"`·`crossorigin` 처리, 민감정보 마스킹(`password`/`input`/`textarea`/`contenteditable`/`<select>`/`data-*` 제거), 단일 `sandbox=""` iframe `srcdoc` + 동적 `<meta CSP>`(`default-src 'none'; style-src 'unsafe-inline'; img-src <targetOrigin> data:; font-src 'none'`) + 타이트 `rect`·`contain: paint` 조립기를 구현한다. `srcdoc` 직렬화는 단일 정제·직렬화 함수(`stage-srcdoc.ts`·`dom-sanitizer.ts`)로만 수행하고 `INT-20261206-145500` `innerHTML` 정적 가드 예외 경로 및 퍼징 대상에 등록한다.
  - **검증**: `pnpm --filter @csspicker/extension test` (XSS/SSRF/와일드카드/`srcset`/`<picture><source>`/`<link>`/SVG `<image href>` 차단·쿠키/리퍼러 속성·마스킹·파서 상한 단위 테스트 100% 통과).
  - **롤백**: 신규 3개 파일 삭제.

- **Step 4 — 확장↔콘텐츠 스크립트 직접 통신 경로 및 캡처 quota 정책 반영 (T-02, D-06, D-11)**
  - **대상 파일**: `packages/extension/lib/layer-3d/direct-transport.ts`(신규), `packages/extension/entrypoints/content.ts:49-50`, `packages/extension/lib/messages/install-content.ts:338-379, 591-605`, `packages/extension/lib/layer-3d/capture-sequence.ts:26-27, 69`, `packages/extension/entrypoints/sidepanel/App.tsx:401-421, 723-730`.
  - **작업**: SidePanel/별도 창에서 `browser.tabs.sendMessage(tabId, msg, { frameId: 0 })`(1MB 초과 실측 시 `browser.tabs.connect` Port 확장) 직접 통신으로 SW 3중 직렬화·메모리 피크를 우회한다. 복제 성공 시 `captureVisibleTab`(`background.ts:28-31`, `lib/background/message-router.ts:137-148`) 미호출, 실패·비-React 시에만 폴백 호출하며 메모리 전용 보관(`storage` 미저장)을 보장한다.
  - **검증**: `pnpm --filter @csspicker/extension test` (직접 통신·폴백 분기·quota 미호출 테스트).
  - **롤백**: `direct-transport.ts` 삭제 및 기존 SW 중계 경로(`background-router.ts:59, 74`) 복원.

- **Step 5 — SidePanel·Overlay 단일 `sandbox=""` iframe Stage 렌더, LOD, 카메라 단축키 적용 (T-02, D-05, D-08, D-10)**
  - **대상 파일**: `packages/extension/components/layer-3d/Scene3DStage.tsx:140-286`, `packages/extension/components/layer-3d/CameraControls.tsx:62-90`, `packages/extension/lib/overlay/overlay-stage.ts:67, 158-340`, `packages/extension/entrypoints/sidepanel/App.tsx:1209-1294` (`:1265-1273`), `packages/extension/lib/layer-3d/scene-math.ts:11-24`, `packages/extension/lib/layer-3d/view-state.ts:9-18`.
  - **작업**: SidePanel과 Overlay 양쪽에 단일 `sandbox=""` iframe(`pointer-events: none`) + 부모 투명 히트박스 층을 배치하고, 드래그 중 LOD(복제 숨김·경량 박스 표시), 화면 밖/접힌 래퍼 GPU 레이어 제외, `F`/더블클릭/`0`/`Front`(기존 `top-down-2d`({0, 0}) + 회전/팬 리셋 매핑 확정 — `packages/shared` 무변경) 단축키(입력 필드 포커스 비활성), Overlay CSP(`frame-src`) 차단 감지 폴백을 구현한다.
  - **검증**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`.
  - **롤백**: 수정 파일 일괄 `git checkout --`.

- **Step 6 — 3D 층 선택→편집 대상 비좌표 전달 및 LRU 축출 폴백 통합 (T-03, D-09, D-12, `INT-20261206-011009` T-01 선행)**
  - **대상 파일**: `packages/extension/lib/main-world/snapshot-3d.ts:55-67`, `packages/extension/lib/main-world/layer-target.ts`, `packages/extension/entrypoints/sidepanel/App.tsx:502-528, 960-1007`, `packages/extension/lib/messages/install-content.ts:633-679`.
  - **작업**: `INT-20261206-011009` T-01 완료 후 `LayerSelection`에 `'snapshot-node'`를 추가하고, `handle3DEdit`(`App.tsx:960-1007`)의 `node.rect` 중심 좌표 재 hit-test(`:987-990`)를 제거해 `snapshot-node` 바인딩으로 2D 하이라이트와 `EDIT_CONTEXT_REQUEST` 편집 대상을 정확히 전달한다. `INT-20261206-011009` pick LRU(20건) 축출 또는 unmount로 바인딩이 소실된 경우 `SNAPSHOT_NODE_EVICTED`/`SNAPSHOT_NODE_UNMOUNTED` 오류를 반환하고 좌표 폴백 없이 스냅샷 재수집 폴백을 실행한다(D-12).
  - **검증**: `pnpm --filter @csspicker/extension test` (겹친·뷰포트 밖 층 선택→편집 대상 일치 및 pick LRU 20건 축출 재수집 폴백 단위/통합 테스트).
  - **롤백**: `snapshot-node` 분기 제거 및 기존 `handle3DEdit` 복원.

- **Step 7 — `THIRD_PARTY_NOTICES.md` 고지 및 전체 E2E·성능·보안 검증 (D-04)**
  - **대상 파일**: `THIRD_PARTY_NOTICES.md`, `e2e/`(Fixture 3D 레이어 테스트 추가).
  - **작업**: `THIRD_PARTY_NOTICES.md`에 `react-anatomy`(MIT, 커밋 `6738e2c`) 원본 copyright 고지를 추가하고, `INT-20261204-014558` Fixture 페이지(`examples/vite-react18-mui-v5`, `examples/vite-react19-shadcn-tw4`, `examples/next16-react19-antd5`, `examples/monorepo-pnpm-app`)에서 AC-01~AC-08 및 200ms/1~2MB/55fps 예산을 실측 검증한다.
  - **검증**: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e:core`, `pnpm test:e2e`.
  - **롤백**: `THIRD_PARTY_NOTICES.md`·`e2e/` 테스트 파일 원복.

## 3. Intent 태스크 매핑
| Intent Task | 우선순위 | 대응 Step | 의존 관계 | 비고 |
| :--- | :---: | :--- | :--- | :--- |
| `T-01` 선행: 배경 스크린샷 층을 `scene-root` 안 `z=0`으로 이동해 회전 동기화 | P2 | Step 1 | 없음 | 독립 완료·즉시 체감 개선(D-07) |
| `T-02` 복제 DOM 실제 컴포넌트 층·카메라 단축키 | P2 | Step 2, Step 3, Step 4, Step 5, Step 7 | `T-01` | 착수 시 세부 분해(본 Plan Step 2~5, 7) |
| `T-03` 3D 층 선택→편집 대상 정확 전달(`snapshot-node` 바인딩 재사용) | P2 | Step 6 | `INT-20261206-011009` T-01, `T-02` | 중심 좌표 재 hit-test 제거·LRU 축출 재수집 폴백(D-09, D-12) |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**:
  `게이트: 필수(하드) / 근거: ① Tier 3, ④ 보안·인증·자격증명(복제 DOM 격리·allowlist 정제·CSP·비신뢰 입력 검증) / 방식: 2-pass`
- **정적 분석·포맷·타입·빌드 (Exit Code 0 필수)**:
  - `pnpm lint` (`oxlint`, `scripts/verify-invariants.mjs` 정적 가드 포함)
  - `pnpm format:check` (`oxfmt`)
  - `pnpm typecheck` (`pnpm -r typecheck`; 단일 패키지 중간 점검 시 `pnpm --filter @csspicker/extension typecheck`)
  - `pnpm build` (`pnpm -r build` 및 `packages/extension/scripts/verify-manifest.mjs` 통과)
  - `pnpm typecheck:e2e`
- **단위·통합 테스트 (`vitest ^5.1.2`, `happy-dom ^21.0.4`)**:
  - `pnpm --filter @csspicker/extension test` (중간 단계) 및 최종 `pnpm test` (`pnpm -r test`).
  - 필수 테스트 케이스: 배경 `z=0` 회전 동기화, 층별 자기 박스 전용 복제(하위 트리 중복 복제 0건), computed-style diff·스타일 테이블 중복 제거, 투명 래퍼 생략, 2MB 상한 강등, React `16.8~18.1` 폴백, allowlist 정제(XSS/SSRF/와일드카드/`srcset`/`<picture><source>`/`<link>`/SVG `<image href>`/`xlink:href` 차단 및 `referrerpolicy=no-referrer`·`crossorigin` 처리), 민감정보 마스킹(`password`/`input`/`textarea`/`contenteditable`/`<select>`/`data-*`), 비신뢰 입력 파서 상한, `F`/더블클릭/`0`/`Front` 단축키 및 입력 포커스 가드, Overlay CSP 차단 폴백, 복제 성공 시 `captureVisibleTab` 미호출, `snapshot-node` 비좌표 편집 전달 및 `INT-20261206-011009` pick LRU(20건) 축출 재수집 폴백.
- **브라우저·E2E 검증 (`ego-browser` → `Aside MCP` → `Playwright 1.65.2`)**:
  - `pnpm test:e2e:core`, `pnpm test:e2e` (`examples/vite-react18-mui-v5`, `examples/vite-react19-shadcn-tw4`, `examples/next16-react19-antd5`, `examples/monorepo-pnpm-app`).
  - 검증 항목: 콘솔 에러 0건, AC-01~AC-08 충족, 5~10단 중첩 식별·선택, 스냅샷 생성 ≤ 200ms·페이로드 ≤ 1MB(상한 2MB)·카메라 조작 ≥ 55fps 실측.
- **인코딩·보안·라이선스 체크**:
  - 수정/신규 파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행 확인.
  - `THIRD_PARTY_NOTICES.md`에 `react-anatomy`(MIT, `6738e2c`) 원본 copyright 보존 확인, 번들 폰트·서드파티 에셋 0건 확인.
  - 메모리 전용 보관(`storage` 저장 0건, 데몬/MCP 큐 페이로드 제외), `packages/extension/wxt.config.ts:11-12` 권한 무증가, `INT-20261206-145500` `innerHTML` 정적 가드 예외 경로·퍼징 대상 정합 확인.

## 5. 리스크 · 파급
- **외부 의존 차단 (`INT-20261206-011009` T-01)**: Step 6(T-03)은 `INT-20261206-011009` T-01 완료 전 통합 불가 → Step 1~5(T-01, T-02)를 선행 완료·검증하여 일정 지연을 격리한다.
- **공유 계약 파급 (`packages/shared`)**: `packages/extension` 내부 확장 타입+파서 및 `Front`→`top-down-2d` 매핑 확정(§10 답변)으로 `packages/shared` 무변경을 유지한다. 만약 구현 중 공유 계약 변경이 불가피해지면 `AGENTS.md §4-2`에 따라 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.1.7` 선갱신 후 `packages/shared/src/schemas/layer-3d.ts:1-68` 반영 및 전체 `pnpm test`·`pnpm typecheck`를 수행한다.
- **정적 가드·퍼징 정합 (`INT-20261206-145500`)**: `srcdoc` HTML 직렬화는 단일 정제·직렬화 함수(`stage-srcdoc.ts`·`dom-sanitizer.ts`)로만 제한하고 `INT-20261206-145500` `spec.md §4 FR-4`·`§6.2` 예외 경로 및 `§4 FR-2` 퍼징 대상에 등록해 `pnpm lint` 충돌과 정제 우회를 동시에 방지한다(D-12).
- **별도 창(`INT-20261206-005147`) 정합성**: Step 4의 `direct-transport.ts`가 `tabId` 기반 직접 통신을 사용하므로 향후 별도 popup 창 컨테이너에서도 동일 경로로 재사용 가능하다.
- **Overlay CSP 차단 및 렌더 한계**: 대상 페이지 `frame-src` 차단 시 기존 색 박스/SidePanel 안내로 폴백하고, pseudo-elements·video·cross-origin fonts·canvas 차이는 알려진 제약으로 문서화한다.
- **성능 회귀 위험**: 층별 자기 박스 전용 복제(D-12)로 `O(n×depth)` 폭증을 차단하되, 250노드 페이지에서 200ms/2MB/55fps 미달 시 스타일 테이블 압축 강화·하위 DOM 깊이 상한 축소·Port 청킹 전환으로 대응한다.

## 6. 실행 흐름
```mermaid
flowchart TD
    S0["Spec/Plan Gate 개방 (사용자 구현 지시 대기)"] --> S1["Step 1 (T-01): 배경 z=0 회전 동기화"]
    S1 --> S2["Step 2 (T-02): MAIN world 자기 박스 DOM 복제 수집 + 16.8~18.1 폴백"]
    S2 --> S3["Step 3 (T-02): allowlist 정제·마스킹·단일 sandbox iframe srcdoc + 145500 가드 정합"]
    S3 --> S4["Step 4 (T-02): 확장↔콘텐츠 직접 통신 + quota 폴백 정책"]
    S4 --> S5["Step 5 (T-02): SidePanel·Overlay 렌더·LOD·카메라 단축키"]
    S5 --> C1{"INT-20261206-011009 T-01 완료?"}
    C1 -- "예" --> S6["Step 6 (T-03): snapshot-node 비좌표 선택→편집 연동 + LRU 축출 폴백"]
    C1 -- "대기" --> W1["T-01·T-02 검증 선행 완료 후 T-03 대기"]
    S6 --> S7["Step 7: THIRD_PARTY_NOTICES + 전체 검증·Fixture E2E"]
    S7 --> G1["zAgent-conformance-reviewer 2-pass (필수 하드)"]
```
