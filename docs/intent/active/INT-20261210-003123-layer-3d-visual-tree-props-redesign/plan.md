# Plan: 3D 레이어 뷰 시각·정보 패널 재설계 — 라이트 배경·층 대비·컴포넌트 트리/props
- Intent: [INT-20261210-003123](intent.md) | Tier: 3 | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T14:42:11+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거 4가지:
  - **다중 모듈 확산**: `components/layer-3d/`(Scene3DStage·CameraControls·LayerInspectorPanel + 신규 3종), `lib/layer-3d/`(view-state·scene-math·snapshot·controller·node-props), `entrypoints/layer-3d-window/`, `lib/main-world/`(온디맨드 props 핸들러)까지 4개 영역에 걸친다.
  - **신규 컴포넌트 3종+**: `components/layer-3d/`에 현재 BillboardLabel·CameraControls·LayerInspectorPanel·Scene3DStage 4종만 존재하므로 트리 패널·props 패널·오버레이 드로어가 신규다.
  - **스타일 전면 재조정**: 스테이지 컨테이너 배경(`Scene3DStage.tsx:272`)·배경 판·층 판·라벨·배지·컨트롤 배치(`DetachedLayer3DApp.tsx:579-583` 오버레이 → 하단 바)·3영역 브레이크포인트까지 시각 계층 전반을 손댄다.
  - **신규 메시지 프로토콜·브라우저 검증(E2E) 필요**: `node-props-request`/`node-props-result` 온디맨드 왕복을 신규 정의하고, 판정은 실제 3D 창 렌더(라이트 대비·3영역 붕괴·선택 동기화) 브라우저/E2E 검증이 필수다. `packages/shared` 계약은 불변(§10 답변 1)이다.
- 착수 전제: `INT-20261209-165953` 완료·커밋(`5f56bda`, `docs/intent/done/` result.md 포함) 및 실측 HEAD `32e365e` clean 확인 완료. 새 세션 기본값은 `DEFAULT_3D_VIEW_STATE`(`view-state.ts:9-18`)와 `spotlightOpacityOf`(`scene-math.ts:148`)가 기준이다.

## 2. 실행 순서 (Steps)
### Step 1 — 착수 전제·확정값 대조
- 확인: `git log --oneline -1`(=`32e365e`), `docs/intent/done/INT-20261209-165953-*` 존재, spec §10 5건 `[x]`·§6.2 확정값(`#f8fafc`·`explodeGap 40`·`0.55`·240/288·1180/900/720) 재확인.
- 결정: `packages/shared` 불변·온디맨드 조회(후보 B) 전제를 코드 착수 전에 고정하고, 스냅샷 포함 방식으로의 선회는 금지한다.
- 검증: `rg -n "Layer3DNodeSchema|propsPreview" packages/shared/src/schemas/layer-3d.ts` → props 필드 0건 확인 / 종료 코드 0.
- 롤백: 문서 확인 단계로 코드 변경 없음(필요 시 `git checkout -- .`).

### Step 2 — 시각 파라미터·기본값 재조정
- 대상: `packages/extension/lib/layer-3d/view-state.ts:9-18`, `packages/extension/lib/layer-3d/scene-math.ts:148`, (필요 시) `:22 EXPLODE_GAP_RANGE`.
- 내용: `explodeGap 24 → 40`(`EXPLODE_GAP_RANGE [0, 60]` 유지), 비선택 spotlight 불투명도 `0.2 → 0.55`, `depthRange [0, 40]` 유지, 상수는 named export 유지(`as const` 유니언 규칙 준수).
- 검증: `pnpm --filter @csspicker/extension test -- view-state scene-math` (또는 `pnpm --filter @csspicker/extension test`), `pnpm --filter @csspicker/extension typecheck`.
- 롤백: `git checkout -- packages/extension/lib/layer-3d/view-state.ts packages/extension/lib/layer-3d/scene-math.ts`.

### Step 3 — Scene3DStage 라이트 배경·층 표현
- 대상: `packages/extension/components/layer-3d/Scene3DStage.tsx:265-276`(컨테이너), `:63-66`(GRID_PATTERN), `:84-90`/`:141-144`/`:323-326`(배경 판), `:56-61`(KIND_STYLE), `:370-392`(판 body), `:410-424`(이름 라벨), `:425-458`(배지), `:462-485`(BillboardLabel).
- 내용: `background: '#0f172a'` → `#f8fafc`, 층 판 `#ffffff` + `1px solid #e2e8f0` + `box-shadow 0 8px 24px rgba(15,23,42,0.10)`(바닥 그림자 미사용), 선택 층 `0 0 0 2px #22d3ee` 유지, 라이트 배경에서 라벨/배지 대비 확보(스크린샷 배경 판 위 포함).
- 검증: `pnpm --filter @csspicker/extension test -- Scene3DStage` + `pnpm --filter @csspicker/extension typecheck`.
- 롤백: `git checkout -- packages/extension/components/layer-3d/Scene3DStage.tsx`.

### Step 4 — 하단 컨트롤 바 (CameraControls 개편)
- 대상: `packages/extension/components/layer-3d/CameraControls.tsx:23-38`(props), `:145-172`(프리셋), `:188-202`(Explode Gap), `:204-235`(Depth Range), `:237-285`(토글), `:69-98`(F/0 단축키).
- 내용: 하단 바 레이아웃(Separation·Layer depth·Labels 토글·줌 %·`Drag to rotate · Scroll to zoom · Double-click to focus` 힌트)으로 재배치, 기존 props 계약(`onChangeView`·`onToggleSpotlight` 등) 유지, F/0 단축키 보존.
- 검증: `pnpm --filter @csspicker/extension test -- CameraControls` / 종료 코드 0.
- 롤백: `git checkout -- packages/extension/components/layer-3d/CameraControls.tsx`.

### Step 5 — DetachedLayer3DApp 3영역 레이아웃
- 대상: `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:488-667`(특히 `:494` header 토글 `:498-515`, `:534` body, `:535` stage-area, `:579-583` 컨트롤 오버레이, `:632-644` 인스펙터 dock), 상태 `:124-139`.
- 내용: 트리 240px / 스테이지 flex-1 / 인스펙터 288px 3영역, 컨트롤을 하단 고정 바로 이동(오버레이 `absolute left-2 top-2` 제거), 헤더 [트리] 토글 추가(기존 `:498-515` [컨트롤]/[인스펙터] 패턴), 단계적 접힘 — ≥1180px 동시 / 900~1179px 인스펙터 자동 접힘(토글) / <900px 트리·인스펙터 중 1개만 / <720px 둘 다 접힘·오버레이 드로어.
- 검증: `pnpm --filter @csspicker/extension test -- DetachedLayer3DApp` + `pnpm --filter @csspicker/extension typecheck`.
- 롤백: `git checkout -- packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx`.

### Step 6 — 좌측 컴포넌트 트리 패널 신규
- 대상: 신규 `packages/extension/components/layer-3d/ComponentTreePanel.tsx`(+ `ComponentTreePanel.test.tsx`), 연결은 Step 5 레이아웃.
- 내용: `snapshot.nodes`의 `parentId`/`childIds`/`depth`/`componentName`으로 계층 트리 구성, 검색 필터, 250 노드 대응 지연 렌더, `aria-selected`/`aria-expanded`, portal·wrapper 클러스터 그룹 표현.
- 검증: `pnpm --filter @csspicker/extension test -- ComponentTreePanel` / 종료 코드 0.
- 롤백: 신규 파일 삭제 + `git checkout -- .../DetachedLayer3DApp.tsx`.

### Step 7 — MAIN world `node-props-request`/`node-props-result` 핸들러 + 선택 시 조회 훅
- 대상: 신규 `packages/extension/lib/layer-3d/node-props.ts`(+ `node-props.test.ts`, 요청/응답 zod 파싱·상한 상수), MAIN world 핸들러(`packages/extension/lib/main-world/` — 기존 3D 스냅샷 요청 경로와 동일 채널 사용, `snapshot-3d.ts:57-63`의 `elementsByNodeId`/`fiberKey` 재사용), 선택 시 1회 조회 훅(예: `useNodeProps(selectedNodeId, snapshotId)`).
- 내용: 후보 B 확정 — `packages/shared`·`Layer3DNodeSchema`·스냅샷 스키마 **불변**, 선택 노드 1건 온디맨드 요청/응답. 상한 `PROPS_MAX_ENTRIES 64`·`PROPS_NAME_MAX 128`·`PROPS_VALUE_PREVIEW_MAX 512`·`PROPS_SERIALIZE_MAX_BYTES 64 * 1024`·`COMPUTED_STYLE_MAX_PROPS 64`, 허용 타입 string/number/boolean/null/undefined + 배열·객체 1-depth 요약, 함수 `ƒ name`, DOM `<tag>`, 순환 `[Circular]`, 마스킹 키 `password`/`token`/`secret`/`auth`/`cookie`/`key` 계열 + `value`·`placeholder` → `••••`, computed style은 `VISUAL_STYLE_PROPS`(`dom-clone-snapshot.ts:155`) ~60개 전체. `snapshotId` 불일치 응답은 폐기하고 재요청 1회로 제한.
- 검증: `pnpm --filter @csspicker/extension test -- node-props dom-sanitizer` + `pnpm -r typecheck`.
- 롤백: 신규 파일 삭제(`git checkout -- packages/extension/lib/layer-3d packages/extension/lib/main-world`).

### Step 8 — props/computed style 패널 확장
- 대상: `packages/extension/components/layer-3d/LayerInspectorPanel.tsx:8-14`(props 확장), `:33-132`(섹션 추가) + 신규 props 표시 컴포넌트(예: `NodePropsPanel.tsx`)·테스트.
- 내용: props 목록(이름·값·축약 표시)과 computed style 섹션(레이아웃·박스·색상·타이포·보더 그룹 접이식) 추가, 기존 이름·kind·depth·rect·`2D 하이라이트`·`이 층 편집` 유지, 수집 실패·`truncated`·로딩 안내 유지·확장.
- 검증: `pnpm --filter @csspicker/extension test -- LayerInspectorPanel NodePropsPanel`.
- 롤백: 신규 파일 삭제 + `git checkout -- .../LayerInspectorPanel.tsx`.

### Step 9 — diff 강조
- 대상: props/computed style 표시 컴포넌트, `DetachedLayer3DApp.tsx:448-475 editNode`·dirty 배너 `:649-666` 연계.
- 내용: 직전 값 스냅샷 보관 후 변경 항목만 이전/이후 표시, diff 없는 항목은 무표시, 재캡처·편집 반영 시 1회 갱신.
- 검증: `pnpm --filter @csspicker/extension test -- NodePropsPanel DetachedLayer3DApp`.
- 롤백: 해당 diff 로직 revert 1줄.

### Step 10 — 선택 동기화 (트리 ↔ 스테이지 ↔ 인스펙터)
- 대상: `packages/extension/lib/layer-3d/controller.ts:39`·`:239-242`(단일 소유 유지), `DetachedLayer3DApp.tsx:419-446`(selectNode/focusNode), 트리 패널(Step 6).
- 내용: 트리 선택 → `controller.selectNode` 경유 갱신, 3D 층 클릭 → 트리 선택·스크롤, `suppressStageClickRef` 재진입 차단 확인, 필터로 숨겨진 선택 노드 노출 규칙 적용.
- 검증: `pnpm --filter @csspicker/extension test -- controller DetachedLayer3DApp ComponentTreePanel`.
- 롤백: `git checkout -- packages/extension/lib/layer-3d/controller.ts .../DetachedLayer3DApp.tsx`.

### Step 11 — 테스트 보강
- 대상: `components/layer-3d/{Scene3DStage,CameraControls,LayerInspectorPanel,ComponentTreePanel,NodePropsPanel}.test.tsx`, `entrypoints/layer-3d-window/DetachedLayer3DApp.test.tsx`, `lib/layer-3d/{node-props,view-state,scene-math,controller}.test.ts`, `e2e/tests/ui/layer-3d-*.spec.ts`·`e2e/support/layer-3d.ts`.
- 내용: AC-01~AC-12 대응 테스트(라이트 배경·기본값·3영역 붕괴·선택 동기화·마스킹·250 노드 성능), E2E는 기존 `layer-3d-capture-focus`·`layer-3d-planes` 회귀 + 3영역/하단 바 시나리오 추가.
- 검증: `pnpm --filter @csspicker/extension test` / 종료 코드 0.
- 롤백: `git checkout -- e2e/ packages/extension/**/*.test.tsx`.

### Step 12 — 전체 검증
- 명령: `pnpm lint`(루트 `package.json:11`) → `pnpm typecheck`(`:16`) → `pnpm test`(`:17`) → `pnpm typecheck:e2e`(`:23`) → `pnpm test:e2e:core`(`:21`) → (필요 시) `pnpm test:e2e`(`:22`).
- 브라우저: 별도 3D 창을 `ego-browser → Aside MCP → 프로젝트 E2E(Playwright)` 순으로 열어 라이트 배경·3영역·선택 동기화·최소 창 480×360을 확인(콘솔 에러 0건).
- 롤백: `git checkout -- .` 또는 Step 단위 `git checkout -- <path>` 후 재검증.

## 3. Intent 태스크 매핑
- `intent.md` `## 작업 (Tasks)` T-01~T-12와 본 계획 Step은 **1:1 대응**한다(번호·범위 동일).

| Intent 태스크 | plan Step | 범위 |
| :--- | :--- | :--- |
| T-01 `[P2]` | §2 Step 1 | 착수 전제·확정값 대조(`32e365e`·165953 done·shared 불변·온디맨드 조회 고정) |
| T-02 `[P2]` | §2 Step 2 | 시각 파라미터·기본값 재조정(`explodeGap 40`·spotlight `0.55`) |
| T-03 `[P2]` | §2 Step 3 | Scene3DStage 라이트 배경·층 표현(`#f8fafc`·경계·그림자·라벨/배지 대비) |
| T-04 `[P2]` | §2 Step 4 | 하단 컨트롤 바(CameraControls 개편·F/0 단축키 보존) |
| T-05 `[P2]` | §2 Step 5 | DetachedLayer3DApp 3영역 레이아웃(240/flex-1/288·1180/900/720 접힘) |
| T-06 `[P2]` | §2 Step 6 | 좌측 컴포넌트 트리 패널 신규(`ComponentTreePanel`) |
| T-07 `[P2]` | §2 Step 7 | MAIN world `node-props-request`/`node-props-result` 핸들러·조회 훅 |
| T-08 `[P2]` | §2 Step 8 | props/computed style 패널 확장(`LayerInspectorPanel`+`NodePropsPanel`) |
| T-09 `[P2]` | §2 Step 9 | diff 강조(직전 값 대비 변경 항목 전후 표시) |
| T-10 `[P2]` | §2 Step 10 | 선택 동기화(트리 ↔ 스테이지 ↔ 인스펙터·단일 소유) |
| T-11 `[P2]` | §2 Step 11 | 테스트 보강(AC-01~AC-12 단위·E2E 회귀+3영역/하단 바 시나리오) |
| T-12 `[P2]` | §2 Step 12 | 전체 검증(`pnpm lint`·`typecheck`·`test`·`typecheck:e2e`·`test:e2e:core`·브라우저 480×360) |

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3 / 방식: 2-pass
- **Tier 3 DoD**: 전체 빌드·정적 분석(`pnpm lint`·`pnpm typecheck`·`pnpm typecheck:e2e`)·테스트(`pnpm test`·`pnpm test:e2e:core`) 통과 + F-E 브라우저 검증(콘솔 에러 0건, `#f8fafc` 배경·3영역 렌더 정상, ≥1180/900~1179/<900/<720 접힘 동작, 480×360 스테이지 비붕괴).
- **AC 대조**: spec §8 AC-01~AC-12 각 항목의 증거(테스트명 또는 브라우저 확인 항목)를 `result.md` 검증 표에 기재.
- **정합성**: `zAgent-code-tester` Pass 후 `zAgent-conformance-reviewer` 2-pass(1차 순방향 → 2차 반증 전용) `PASS`/`PASS_WITH_NOTES` 필수. 미통과 시 완료 보고·`done` 전이 보류.
- **온디맨드 조회 검증**: `Layer3DNodeSchema` 필드 증가 0건(`packages/shared` 불변), 응답 1건이 `PROPS_SERIALIZE_MAX_BYTES 64 * 1024` 이내, `snapshotId` 불일치 응답 폐기·재요청 1회 제한을 테스트로 고정한다.
- **인코딩**: 신규·수정 파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행 확인(`file`·`rg -U "\r"` 0건).

## 5. 리스크 · 파급
- **R-01 온디맨드 조회 실패·지연**(spec §9 R-08~R-10): 선택마다 MAIN world 왕복이 발생해 응답 지연·순서 역전·스냅샷 만료 실패가 가능 — `snapshotId`+`nodeId` 매칭으로 최신 응답만 반영, stale 폐기 후 재요청 1회, 실패 시 패널 폴백 문구로 제한한다. `packages/shared` 계약은 불변이므로 확장 리스크는 없다.
- **R-02 응답 크기**(spec §9 R-02): `PROPS_SERIALIZE_MAX_BYTES 64 * 1024`·`PROPS_MAX_ENTRIES 64`·`COMPUTED_STYLE_MAX_PROPS 64` 초과분은 `truncated`로 절단 — Step 7에서 상한 상수 강제.
- **R-03 레이아웃 회귀**: `INT-20261209-165953` FR-07/FR-08 계약(`DetachedLayer3DApp.tsx:534-583` 오버레이·dock)을 깨면 `layer-3d-capture-focus`·`layer-3d-planes` E2E 실패 — Step 5에서 회귀 우선 확인.
- **R-04 라이트 대비 역전**: 어두운 스크린샷 배경 판·라벨 텍스트 대비 저하 — Step 3에서 라벨/배지 배경·테두리 동시 조정.
- **R-05 선택 동기화 재진입**: 단일 소유(`controller.ts:39`) 외 경로로 `selectedNodeId`를 갱신하지 않고 `suppressStageClickRef` 상호작용을 테스트로 고정.
- **R-06 성능**: 250 노드 트리 + 검색 + diff가 재캡처를 유발하지 않도록 지연 렌더·메모이제이션, E2E 시간 증가는 `test:e2e:core` 우선 실행으로 완화.
- **파급**: `INT-20261209-165954`(다중 모니터 위치 복원)는 창 크기·배치를 다루므로 3영역 최소 크기 규칙(480×360)을 공유 전제로 남긴다(코드 변경 없음).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 전제·확정값 대조] --> B[Step 2 시각 파라미터·기본값]
  B --> C[Step 3 Scene3DStage 라이트·층 표현]
  C --> D[Step 4 하단 컨트롤 바]
  D --> E[Step 5 Detached 3영역 레이아웃]
  E --> F[Step 6 트리 패널 신규]
  E --> G[Step 7 props 온디맨드 핸들러·훅]
  F --> H[Step 8 props·style 패널]
  G --> H
  H --> I[Step 9 diff 강조]
  F --> J[Step 10 선택 동기화]
  I --> J
  J --> K[Step 11 테스트 보강]
  K --> L[Step 12 전체 검증·브라우저]
  L --> M{게이트 PASS?}
  M -- 예 --> N[result.md·done 전이 준비]
  M -- 아니오 --> C
```
