# Spec: SidePanel 슬라이더·세그먼트 브라우저 실측 E2E 검증
- Intent: [INT-20261209-162739](intent.md) | Status: active | 작성일: 2026-12-10
- Intent updated_at: 2026-12-09T16:27:39+09:00

## 1. 개요
- **문제**: `INT-20261208-232345`(SidePanel 인라인 슬라이더·키워드 세그먼트)는 AC-1~AC-12를 단위 테스트(vitest + happy-dom)로만 검증했고, NFR-6 Chrome 114+ SidePanel 브라우저 실측은 미수행이다(`docs/intent/done/INT-20261208-232345-sidepanel-inline-slider-segment-controls/result.md` §잔여 리스크 및 후속 — "이월: 신규 intent INT-20261209-162739로 분리", `plan.md` §4 — "브라우저 검증: Tier 2라 선택").
- **목표**: 실제 Chromium + 로드된 MV3 확장 + 실 데몬 스택에서 아래 6가지를 Playwright E2E로 자동 검증한다.
  1. fixture 요소 pick → `[aria-label="편집 패널"]` 표시
  2. `AdvancedOptions` 펼침(`data-advanced-toggle="true"` → `data-advanced-content="true"` 노출)
  3. authored 수치 선언 행의 슬라이더를 연속 조작(3회 이상 `input`)
  4. 조작 중 대상 요소의 computed style이 단계별로 즉시 변화(미리보기 실시간 반영)
  5. 조작 중 `BatchQueue` 행 수 불변 + 데몬 `POST /changes` 0건(드래그 중 큐 미기록)
  6. `Pending 일괄 전송` 1회 클릭 후 최종값 **1건**만 기록(rAF 1프레임 1회 합치기 결과)
- **방식**: `e2e/tests/ui/` 신규 spec 1파일(2 시나리오 이내). 제품 코드(`packages/**`) 변경 0건, 기존 픽스처·헬퍼 재사용.
- **성공 신호**: 신규 spec이 `ui-shadcn` project에서 retries 0으로 통과하고, 조작 구간 데몬 쓰기 0건·전송 후 기록 1건·최종값 일치가 실측으로 확인된다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
| 항목 | 내용 |
| :--- | :--- |
| 신규 spec | `e2e/tests/ui/*.spec.ts` 1파일(파일명은 `ui` 하위 `*.spec.ts` 규칙만 준수 — 착수 시 확정) |
| 헬퍼 | 기존 `e2e/support/ui.ts` export 재사용 우선. 슬라이더 입력에 기존 `setTextValue`(`e2e/support/ui.ts:173-200`)로 부족할 때만 `e2e/support/ui.ts`에 헬퍼 1개 추가 |
| 관측 | ① SW `fetch` 래핑 카운터(선례 `e2e/tests/ui/daemon-429-notices.spec.ts:94-115`) ② MCP `list_pending_changes`(`e2e/tests/core/read-only.spec.ts:16-23`) 2수단 한정 |
| 검증 | `pnpm test:e2e --project=ui-shadcn` + `pnpm typecheck:e2e` (+ 회귀 시 `pnpm test:e2e`) |
### Out-of-scope
- `packages/**` 제품 코드·계약(`@csspicker/shared`)·DB/데몬 스키마 변경 0건.
- 프리셋 버튼(D-03, `IDEA-20261208-232447`로 분리됨) 및 세그먼트 선택지 전체 매트릭스(6종×전 속성) 검증.
- `e2e/playwright.config.ts`·`playwright.core.config.ts`·fixture 레지스트리 수정(신규 project 추가·timeout/retries 조정 포함).
- 수동 확인 대체안(D-01에서 폐기), `CSSPICKER_E2E_EXTENSION_PATH` 우회 사용.

## 3. 영향 시스템 · 모듈 · 데이터
| 경로:라인 | 확인한 사실 | 본 spec에서의 의미 |
| :--- | :--- | :--- |
| `e2e/playwright.config.ts:15-27` | `testDir './tests'`, `fullyParallel: false`, `workers: 1`, `timeout: 120_000`, `expect.timeout: 10_000`, `outputDir e2e/.artifacts`, `globalSetup './global-setup.ts'`, trace off, screenshot only-on-failure | 신규 spec은 `e2e/tests/**` 하위여야 수집됨. webServer 설정 없음(픽스처 서버는 `e2e/fixtures/stack.ts`가 spawn) |
| `e2e/playwright.config.ts:69-74` | `ui-shadcn` — `fixtureName: 'vite-react19-shadcn-tw4'`, `pairingMode: 'code'`, `testMatch: ['**/ui/**/*.spec.ts']`, `timeout: 180_000` | 신규 spec의 실행 project는 `ui-shadcn` 단일(파일을 `e2e/tests/ui/`에 두면 자동 매칭) |
| `e2e/playwright.core.config.ts:4-10` | `CORE_PROJECTS = {shadcn, next-turbopack, next-webpack, isolation, path-normalization}` — **`ui-shadcn` 미포함** | `pnpm test:e2e:core`는 신규 spec을 **실행하지 않는다**(거짓 통과 위험 — §9 R-1) |
| `package.json:20-24` | `test:e2e:core`=`playwright test --config=e2e/playwright.core.config.ts`, `test:e2e`=`playwright test --config=e2e/playwright.config.ts`, `typecheck:e2e`=`tsc -p e2e/tsconfig.json --noEmit` | 검증 명령은 `pnpm test:e2e --project=ui-shadcn`·`pnpm typecheck:e2e` |
| `e2e/global-setup.ts:7-13`, `:67-98` | 필수 산출물 5종(shared/daemon/mcp-server dist, extension `manifest.json`·`background.js`) 접근성 검사 + mtime 최신성 preflight. 자동 빌드 없음. `CSSPICKER_E2E_EXTENSION_PATH` 지정 시 extension 최신성만 skip(경고 1줄) | 실행 전 `pnpm build` exit 0 필요. stale이면 즉시 실패(테스트 무효 — §7 E-9) |
| `e2e/support/build-freshness.ts:82` | `findStaleArtifacts(targets: FreshnessTarget[]): Promise<StaleEntry[]>` | preflight 실패는 spec 작성 오류가 아닌 환경 문제로 분류 |
| `e2e/support/ui.ts:106-118` | `openSidePanel(stack, { waitConnected? }): Promise<Page>` — sidepanel.html을 일반 탭으로 열고 `main` visible 후 `[data-connection="connected"]` 대기(기본 30s) | 시나리오 시작점. 재사용(수정 금지) |
| `e2e/support/ui.ts:280-292` | `pickFromSidePanel(stack, sidePanel, target)` — fixture 탭 활성화 → `Pick 시작` → `OVERLAY_PICK_MODE` 중계 대기 → hover → `target.click()` → `[aria-label="편집 패널"]` 20s 대기 | pick 단계 재사용. `hoverPickTarget`은 **export 아님**(`:250-278`) — 직접 호출 불가 |
| `e2e/support/ui.ts:229-243` | `openAdvancedOptions(sidePanel)` — `[data-advanced-toggle="true"]` DOM click, `aria-expanded === 'true'`면 no-op | 멱등이므로 재호출 안전(선례 `e2e/tests/ui/token-batch.spec.ts:25`,`:33`) |
| `e2e/support/ui.ts:173-200` | `setTextValue(page, selector, value)` — native setter + `input` 이벤트, `:187-191` `HTMLInputElement` 분기 | `type="range"`에도 사용 가능. **슬라이더 전용 헬퍼는 부재, 사용 선례 0건** |
| `e2e/support/ui.ts:323-325` | `sendPending(sidePanel)` — `domClickButton(sidePanel, 'Pending 일괄 전송', '[aria-label="배치 큐"]')` | 전송 단계 재사용(EditPanel 내 동일 텍스트 버튼과 충돌 방지용 scope 포함) |
| `packages/extension/components/ValueSlider.tsx:15-67` | `disabled = unit === 'auto' \|\| value === null`(`:17`), `pendingRef`+`requestAnimationFrame` 1프레임 1회 합치기(`:42-53`), `:58` `ariaLabel={`${property} 슬라이더`}` 전달 | 슬라이더 셀렉터 `input[aria-label$=" 슬라이더"]`. rAF 합치기 → 전송 1건 근거 |
| `packages/extension/components/RangeInput.tsx:36-48` | `<input type="range" aria-label={ariaLabel} min max step value disabled onChange>` (`:37-47`) | 셀렉터 계약: `input[type="range"]` + `aria-label` 접미 ` 슬라이더` |
| `packages/extension/components/KeywordSegment.tsx:10-35` | `<div role="group" aria-label={`${property} 선택지`}>`(`:14-17`), `<button type="button" aria-pressed={option === selected}>`(`:20-32`) | 세그먼트 셀렉터 계약(`aria-label$=" 선택지"` 그룹 + `button[aria-pressed]`) |
| `packages/extension/components/AdvancedOptions.tsx:18-45` | 토글 `data-advanced-toggle="true"`·`aria-expanded`(`:21-27`), 본문 `data-advanced-content="true"`·`hidden={!open}`(`:41`) | 펼침 검증은 `[data-advanced-content="true"]` visible |
| `packages/extension/components/DeclarationRow.tsx:42`,`:60-67`,`:69-73`,`:74-83` | 행 루트 `[data-property="{property}"]`(`:42`), 값 입력 `aria-label={`${property} 값`}`(`:62`), numeric이면 `ValueSlider`(`:69-73`), 키워드면 `KeywordSegment`(`:74-83`) | 행 단위 스코프 `[data-property]` 필수. 특정 property 하드코딩 금지 |
| `packages/extension/components/EditPanel.tsx:85-89`,`:163-193`,`:196`,`:213`,`:219-226` | 섹션 `aria-label="편집 패널"`(`:86-89`), 행 렌더 루프 `item.baseline`(`:163-193`), `</AdvancedOptions>`(`:196`), 프리뷰 체크박스 `aria-label="프리뷰"`(`:211-216`), 전송 버튼 텍스트 `Pending 일괄 전송`(`:219-226`, **AdvancedOptions 밖**) | 행 목록은 pick 결과에 따라 동적. 프리뷰 체크 상태를 명시적으로 확인·보정 |
| `packages/extension/components/BatchQueue.tsx:43`,`:92-93` | 섹션 `aria-label="배치 큐"`(`:43`), 빈 상태 문구 `대기열 항목이 없습니다.`(`:93`) | 행 카운트 기준: `[aria-label="배치 큐"] [data-change-id]` |
| `packages/extension/components/QueueItemRow.tsx:66-69` | `<li … data-change-id={item.changeId}>` | 위 카운트 셀렉터의 실제 근거 |
| `packages/extension/lib/preview/rule.ts:8`,`:37-49` | `PREVIEW_ATTR = 'data-cp-preview'`, 프리뷰 셀렉터 `[data-cp-preview~="{changeId}"]` | 대상 요소에 `data-cp-preview`가 부여되어 computed style 실측 가능 |
| `packages/extension/lib/preview/engine.ts:3` | 탭당 단일 Unlayered `<style id="__csspicker_preview__">` | 프리뷰 CSS 원문 관측 지점(`#__csspicker_preview__`.textContent) |
| `packages/extension/lib/diff/baseline.ts:22-46` | authored 우선 / computed 폴백 병합 | 행 목록 = pick 요소의 authored 선언 기반 → **동적** |
| `packages/extension/entrypoints/sidepanel/App.tsx:219` | 실 앱은 `createBaseline(context.authored, [])` — computed 배열 비어 있음 | 행은 authored 선언만으로 구성. 수치 authored 선언이 없으면 슬라이더 0개(§7 E-1) |
| `packages/extension/lib/main-world/edit-context.ts:63-71` | `CATALOG_COMPUTED_PROPERTIES` = width/height/padding-top/margin-bottom/border-top-width/border-top-left-radius/box-shadow | 위 카탈로그는 초기값 도출용이며 baseline 행 구성과 별개(오해 방지) |
| `e2e/fixtures/stack.ts:37-51` | `Stack` = `context`·`page`·`sw`·`mcp`·`ws`·`workspaceRoot` 등 | SW 래핑은 `stack.sw.evaluate`, MCP는 `stack.mcp.callTool` |
| `e2e/fixtures/daemon.ts:15-21` | `TestDaemon` = `port`·`token`·`process`·`health()`·`stop()` — **요청 로그 필드 없음** | 데몬 쓰기 관측은 SW fetch 래핑 또는 MCP 목록 2수단 한정 |
| `docs/intent/done/INT-20261208-232345-…/spec.md` §8 | AC-1~AC-12(AC-9: 동일 changeId `draft/update` 10회 → postChanges 0건·PREVIEW_SET ≥ 1, sendPending 1회 → postChanges 1회·최종값 1건) | 본 회차 AC의 단위 테스트 대응물 — 브라우저 실측으로 재확인 |
| `docs/intent/done/INT-20261208-232345-…/result.md` §잔여 리스크 및 후속 | "후속 검증: NFR-6 브라우저 실측 미수행 … **이월**: INT-20261209-162739" | 본 spec의 존재 이유(이월 항목) |
| `docs/intent/done/INT-20261208-232345-…/plan.md` §4 | "브라우저 검증: Tier 2라 선택(가능 시 ego-browser → Aside MCP → Playwright 순)" | 본 회차는 Playwright 경로로 확정(D-01) |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (신규 spec 배치)**: 신규 spec 1파일을 `e2e/tests/ui/` 하위 `*.spec.ts`로 추가해 `ui-shadcn` project에만 매칭시킨다(다른 project `testMatch`·fixture 레지스트리 수정 0건).
- **FR-2 (pick·패널 진입)**: `openSidePanel` → `pickFromSidePanel`로 fixture 요소를 pick하고 `[aria-label="편집 패널"]` 표시를 확인한다(`e2e/support/ui.ts:106-118`,`:280-292`).
- **FR-3 (AdvancedOptions 펼침)**: `openAdvancedOptions`로 펼친 뒤 `[data-advanced-content="true"]`가 visible임을 확인한다(`packages/extension/components/AdvancedOptions.tsx:41`).
- **FR-4 (슬라이더 특정)**: 펼친 본문에서 수치 authored 선언 행(`[data-property]` 내 `input[type="range"][aria-label$=" 슬라이더"]`)을 **1개 이상** 찾고, 그 중 enabled(비 disabled) 슬라이더 1개를 대상으로 고정한다. property 이름은 하드코딩하지 않는다(§7 E-1).
- **FR-5 (연속 조작)**: 대상 슬라이더에 서로 다른 유효 값을 **3회 이상** 순차 주입한다(각 회차 단독 JS 태스크, native setter + `input` 이벤트, `e2e/support/ui.ts:173-200` 방식). 이어서 **별도 동기 burst**로 동일 JS 태스크에서 5회 연속 `input`을 던져 rAF 합치기 경로도 함께 통과시킨다(최종 상태만 단언, 타이밍 단언 금지).
- **FR-6 (미리보기 실시간 반영)**: 각 조작 회차 직후 pick 대상 요소의 computed style이 해당 값으로 변화함을 `expect.poll`로 확인하고, 최종 회차 값이 `#__csspicker_preview__` textContent에 포함됨을 확인한다(`packages/extension/lib/preview/engine.ts:3`, 선례 `e2e/tests/ui/token-batch.spec.ts:49-57`).
- **FR-7 (드래그 중 큐 미기록)**: 조작 전후 `[aria-label="배치 큐"] [data-change-id]` 행 수가 **불변**임을 확인한다(선례 `e2e/tests/ui/token-batch.spec.ts:13-14`).
- **FR-8 (데몬 쓰기 0건)**: 조작 구간 동안 SW `fetch`를 래핑해 `method === 'POST' && new URL(url).pathname.endsWith('/changes')` 호출 횟수가 **0**임을 단언하고, `finally`에서 원복한다(선례 `e2e/tests/ui/daemon-429-notices.spec.ts:94-115`,`:124-130`의 래핑·원복 패턴, 429 치환 대신 카운트).
- **FR-9 (전송 후 최종값 1건)**: `sendPending` 1회 → 본문에 `N건을 전송했습니다.` 표시(선례 `e2e/tests/ui/token-batch.spec.ts:78-83`) → MCP `list_pending_changes`(claim)로 해당 `changeId` **1건**만 존재하고 `after`가 최종 조작 값임을 확인한다(선례 `e2e/tests/ui/token-batch.spec.ts:85-94`).
- **FR-10 (세그먼트 조건부 실측)**: 펼친 본문에 `[role="group"][aria-label$=" 선택지"]` 그룹이 1개 이상 존재하면, 선택지 버튼 1개 클릭 → `aria-pressed="true"`로 전환되고 pick 대상 computed style이 해당 값으로 변화함을 확인한다. 그룹이 0개면 `test.info().annotations`에 `세그먼트 대상 부재(pick 요소에 authored 키워드 선언 없음)`을 기록하고 AC-9를 `(해당 없음 — 기록)` 처리한다(§9 R-3).
- **FR-11 (정적 검증)**: `pnpm typecheck:e2e`·`pnpm lint` exit 0, 신규 파일 UTF-8 No BOM·순수 LF·EOF 개행·2-space.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (하네스 재사용)**: 기존 픽스처(`vite-react19-shadcn-tw4`)와 기존 헬퍼 export를 재사용한다. 신규 외부 의존성·fixture·project 추가 0건.
- **NFR-2 (결정성·은폐 금지)**: `--retries`·`timeout`·`expect.timeout`/`expect.poll` timeout 상향 금지, `test.skip`/`test.fixme`로 실패 은폐 금지(`e2e/README.md:70-92`,`:117-121`).
- **NFR-3 (관측 수단 한정)**: `page.route`·`waitForRequest`는 e2e 전체 선례 0건이고 `e2e/fixtures/daemon.ts:15-21`에 요청 로그 필드가 없으므로, 관측은 FR-7·FR-8·FR-9의 3수단으로 한정한다.
- **NFR-4 (격리·오염 방지)**: SW fetch 래핑은 `try/finally`로 반드시 원복한다. 테스트 종료 시 적재분을 applied로 종결해 활성 큐를 비운다(선례 `e2e/tests/ui/daemon-429-notices.spec.ts:132-134`).
- **NFR-5 (보안)**: 페어링 토큰을 로그·stdout·아티팩트에 남기지 않는다. trace off·screenshot only-on-failure 설정을 변경하지 않는다(`AGENTS.md` §4-6).
- **NFR-6 (실측 대상 환경)**: Chrome 114+ SidePanel을 headed Chromium + MV3 확장 로드로 실측한다(이월 항목의 핵심). harness는 sidepanel.html을 일반 탭으로 여는 제약을 유지한다(`e2e/README.md:25-31`).
- **NFR-7 (실행 비용)**: 신규 spec은 1파일 2 시나리오 이내, `ui-shadcn` project timeout 180_000 내에서 완료한다(개별 `test.setTimeout` 상향 금지).
- **NFR-8 (문서·인코딩)**: UTF-8 No BOM·순수 LF(CR 0건)·EOF 개행·2-space. 신규 spec·헬퍼 모두 `packages/**`를 건드리지 않는다.

## 6. 인터페이스 · 데이터 스키마
### 확정 셀렉터 · 관측 계약 (코드 실존 근거)
| 대상 | 셀렉터/호출 | 근거 |
| :--- | :--- | :--- |
| SidePanel 진입 | `openSidePanel(stack)` → `[data-connection="connected"]` | `e2e/support/ui.ts:106-118` |
| Pick | `pickFromSidePanel(stack, sidePanel, target)` | `e2e/support/ui.ts:280-292` |
| 편집 패널 | `[aria-label="편집 패널"]` | `packages/extension/components/EditPanel.tsx:86-89` |
| 고급 옵션 토글/본문 | `[data-advanced-toggle="true"]` / `[data-advanced-content="true"]` | `packages/extension/components/AdvancedOptions.tsx:25`,`:41` |
| 선언 행 | `[data-property]` (행 루트) | `packages/extension/components/DeclarationRow.tsx:42` |
| 값 입력 | `input[aria-label$=" 값"]` | `DeclarationRow.tsx:62` |
| 슬라이더 | `input[type="range"][aria-label$=" 슬라이더"]` | `ValueSlider.tsx:58` → `RangeInput.tsx:37-47` |
| 세그먼트 그룹/버튼 | `[role="group"][aria-label$=" 선택지"]` / `button[aria-pressed]` | `KeywordSegment.tsx:14-17`,`:20-32` |
| 프리뷰 체크박스 | `[aria-label="프리뷰"]` | `EditPanel.tsx:211-216` |
| 전송 버튼 | `sendPending()` = `Pending 일괄 전송`(배치 큐 스코프) | `e2e/support/ui.ts:323-325` |
| 배치 큐 행 | `[aria-label="배치 큐"] [data-change-id]` | `BatchQueue.tsx:43` + `QueueItemRow.tsx:66-69` |
| 프리뷰 스타일 컨테이너 | `#__csspicker_preview__`.textContent | `packages/extension/lib/preview/engine.ts:3` |
| 프리뷰 부착 표식 | `[data-cp-preview~="{changeId}"]` | `packages/extension/lib/preview/rule.ts:8`,`:37-49` |
### 데이터 스키마
- 신규 스키마·타입·계약 변경 **없음**(초안·확정 모두): `@csspicker/shared` 미수정, 신규 zod 스키마 0건.
- 신규 로컬 상수만 허용: 시나리오 내 `const previewText = (page) => page.evaluate(...)` 형태의 관측 헬퍼(선례 `e2e/tests/ui/preview-release.spec.ts:12-21`).
- SW 래핑 시 사용하는 전역 키는 기존 선례와 동일한 `__csspickerOrigFetch` 형태를 쓰고, `finally` 원복 후 `delete`한다.
- 선택적 신규 헬퍼(초안, 필요 시에만): `e2e/support/ui.ts`에 `setRangeValue(page, selector, value)` — 시그니처는 `setTextValue`와 동일하게 유지하고 내부 구현은 `HTMLInputElement` native setter + `input` 이벤트로 제한(슬라이더 전용 API 추가 금지). **초안이며, `setTextValue` 재사용으로 AC 통과 시 추가하지 않는다.**

## 7. 예외 · 엣지 케이스
- **E-1 (슬라이더 부재)**: 행 목록은 pick 요소의 authored 선언에서 파생되므로(`baseline.ts:22-46`, `App.tsx:219`) 수치 authored 선언이 없으면 슬라이더가 0개다. → 실패로 처리하되, 원인 분류를 위해 pick 요소 요약(`[data-selection-summary]`)과 발견된 `[data-property]` 목록 개수를 어시에 남긴다. 대상 요소를 바꿔 재시도하는 우회는 금지.
- **E-2 (`auto` 단위·null 값)**: `unit === 'auto' || value === null`이면 슬라이더가 disabled다(`ValueSlider.tsx:17`). → FR-4에서 enabled 슬라이더를 고르고, enabled 후보가 0개면 pick 요소를 하나 더 시도하지 않고 실패시킨다(측정 대상 고정).
- **E-3 (기존 draft 행)**: pick 직후 draft 1건이 큐에 적재될 수 있다(선례 `token-batch.spec.ts:48`). → FR-7은 "0건"이 아니라 **조작 전 카운트 불변**으로 단언한다.
- **E-4 (rAF 지연)**: 값 반영은 rAF 1프레임 뒤 1회다(`ValueSlider.tsx:42-53`). → 단언은 `expect.poll` 기본 timeout(10s) 내 폴링으로 하고, 동기 단언·고정 sleep을 쓰지 않는다.
- **E-5 (프리뷰 OFF)**: 프리뷰 체크박스가 꺼져 있으면 computed style이 변하지 않는다. → 조작 전 `[aria-label="프리뷰"]`가 checked인지 확인하고, 꺼져 있으면 `domClickSelector`로 켠 뒤 진행한다(판정 기준은 checked 상태).
- **E-6 (AdvancedOptions 재접힘)**: changeId가 바뀌면 접힘 상태가 초기화된다. → pick 직후 펼치고, pick을 다시 하지 않는 시나리오 구조로 회피한다.
- **E-7 (포커스 탈취)**: Playwright `locator.click`은 사이드패널 탭을 앞으로 가져와 활성 탭 가정을 깨뜨린다(`e2e/support/ui.ts:127-130` 주석). → 사이드패널 내 클릭은 기존 `domClickButton`/`domClickSelector`/`openAdvancedOptions` 경로만 사용한다.
- **E-8 (전송 문구 변형)**: 전송 완료 문구(`N건을 전송했습니다.`)는 건수에 따라 달라진다. → 정확 문자열 하드코딩 대신 정규식(`/\d+건을 전송했습니다\./`)으로 판정한다.
- **E-9 (stale 빌드)**: preflight 실패 시 테스트는 실행조차 되지 않는다(`global-setup.ts:93-98`). → `pnpm build` exit 0 확인 후 재실행하며, 회차를 `무효(stale)`로 기록한다(`e2e/README.md:59-68`).
- **E-10 (extension 최신성 skip)**: `CSSPICKER_E2E_EXTENSION_PATH` 지정 시 extension 최신성 검사만 건너뛴다(`global-setup.ts:89-92`). → 실측 회차에서는 사용하지 않는다.
- **E-11 (다중 요소 매칭)**: 동일 property 행이 여러 개일 수 있으므로 `[data-property="…"]` 단일 지정 대신 "enabled 슬라이더 포함 행" 스코프로 탐색한다(`first()` 의존 최소화).
- **E-12 (세그먼트 대상 부재)**: authored 키워드 선언이 없으면 `[aria-label$=" 선택지"]` 그룹이 0개다. → FR-10의 조건부 경로로 기록하고 AC-9를 `(해당 없음 — 기록)` 처리한다.

## 8. 수용 기준 (AC-n)
| # | 기준 (검증 명령/관측) | 대응 |
| :--- | :--- | :--- |
| **AC-1** | 신규 spec이 `e2e/tests/ui/*.spec.ts`에 존재하고 `pnpm test:e2e --project=ui-shadcn --list` 출력에 포함된다(파일 추가만으로 `**/ui/**/*.spec.ts` 매칭). `e2e/playwright*.config.ts`·fixture 레지스트리 diff 0행 | FR-1 |
| **AC-2** | 시나리오 실행 시 `[aria-label="편집 패널"]` 표시 + `openAdvancedOptions` 후 `[data-advanced-content="true"]` visible | FR-2·FR-3 |
| **AC-3** | `input[type="range"][aria-label$=" 슬라이더"]` 중 enabled 후보 ≥ 1, 대상의 `min`·`max`·`step` 속성이 비어 있지 않다 | FR-4 |
| **AC-4** | 3회 이상 순차 주입 각각에서 pick 대상 computed style 값이 주입 값에 대응해 변화한다(`expect.poll`, 하드코딩 sleep 0건) | FR-5·FR-6 |
| **AC-5** | 동일 JS 태스크에서 `input` 5회 연속 주입 후 최종값만 반영되고(중간값 잔존 없음), `#__csspicker_preview__`.textContent에 최종값이 포함된다 | FR-5·FR-6 |
| **AC-6** | 조작 구간 전후 `[aria-label="배치 큐"] [data-change-id]` 행 수가 동일하다(증가 0) | FR-7 |
| **AC-7** | 조작 구간 `POST … /changes` SW fetch 호출 수 = **0** (카운터는 카운트만 하고 응답을 변경하지 않음), `finally` 원복 후 `__csspickerOrigFetch` 잔존 0 | FR-8 |
| **AC-8** | `sendPending` 1회 후 본문에 `/\d+건을 전송했습니다\./` 매칭, MCP `list_pending_changes`(claim) 결과에 대상 `changeId` **1건**만 존재하고 `after` === 최종 주입값 | FR-9 |
| **AC-9** | (조건부) `[role="group"][aria-label$=" 선택지"]` 존재 시: 클릭한 버튼의 `aria-pressed === 'true'` + pick 대상 computed style 변화. 부재 시: `test.info().annotations`에 `세그먼트 대상 부재` 기록이 남고 실패가 아니다(회차 보고에 기록) | FR-10 |
| **AC-10** | `pnpm test:e2e --project=ui-shadcn` 실행에서 신규 spec 2 시나리오 이내가 retries 0으로 통과(결과 요약 `N passed`·failed 0) | FR-1·FR-9 |
| **AC-11** | `pnpm typecheck:e2e` exit 0, `pnpm lint` exit 0 | FR-11 |
| **AC-12** | `git diff --stat -- packages/` 출력 0행(제품 코드 무변경), 신규/수정 파일이 `e2e/` 하위로 한정 | NFR-1·NFR-8 |
| **AC-13** | 신규 파일 UTF-8 No BOM, CR 0건(`grep -c $'\r'` 0), EOF 개행 존재, 2-space 들여쓰기 | NFR-8 |

## 9. 가정과 리스크
### 가정
- **A-1**: `ui-shadcn` 픽스처(`vite-react19-shadcn-tw4`)의 pick 대상(예: `구독하기` 버튼 — 선례 `e2e/tests/ui/preview-release.spec.ts:15-21`)은 authored 수치 선언을 1개 이상 가진다(테일윈드 유틸리티 클래스가 매칭 규칙으로 수집된다는 전제). **착수 시 S-01에서 실측 확인**하며, 0개면 다른 fixture 요소로 대상을 바꾸지 않고 `(대기)`로 보고한다(E-1).
- **A-2**: 슬라이더·세그먼트 조작은 기존 `setTextValue` 방식(native setter + `input`)으로 React controlled range input에 전달된다(`e2e/support/ui.ts:173-200`의 `HTMLInputElement` 분기). 전용 헬퍼는 필요 시에만 추가한다.
- **A-3**: 프리뷰 체크박스 기본값은 ON이며, 꺼져 있으면 테스트가 켠다(E-5). 기본값 자체는 판정 근거로 쓰지 않는다.
- **A-4**: 데몬 쓰기 관측은 SW `fetch` 래핑 + MCP 목록 2수단으로 충분하다(`e2e/fixtures/daemon.ts:15-21`에 요청 로그 없음).
- **A-5**: 전송 완료 문구는 건수 접미 형태(`N건을 전송했습니다.`)로 유지된다(E-8 정규식 판정).
- **A-6**: `pnpm build` 산출물이 최신이면 preflight를 통과한다(실행 전 exit 0 확인).
### 리스크
- **R-1 (핵심 — 검증 명령 오지정)**: intent §제약의 "`pnpm test:e2e:core`(또는 신규 spec 포함 전체) 통과"는 그대로 쓸 수 없다. `e2e/playwright.core.config.ts:4-10`의 `CORE_PROJECTS`에 `ui-shadcn`이 없어 **core 실행은 신규 spec을 아예 돌리지 않는다**(거짓 통과). ⇒ 본 spec의 검증 명령은 `pnpm test:e2e --project=ui-shadcn`으로 정정하고, 전체 회귀가 필요할 때만 `pnpm test:e2e`(`package.json:20-22`)를 쓴다.
- **R-2 (동적 행 목록)**: property 이름을 하드코딩하면 fixture 클래스 변경 시 즉시 깨진다. ⇒ `input[aria-label$=" 슬라이더"]`/`[data-property]` 패턴 탐색으로 고정(§6, E-11).
- **R-3 (세그먼트 조건부)**: authored 키워드 선언이 없으면 AC-9가 `(해당 없음 — 기록)`이 되어 세그먼트 실측이 비게 된다. ⇒ 회차 보고에 기록을 남기고, 실제 공백이면 후속 intent 후보로 남긴다(§10 없음과 별개).
- **R-4 (flaky)**: UI 시나리오는 타이밍 민감하다(`e2e/README.md:117-121`의 token-batch 선례). ⇒ retries/timeout 상향 금지, `expect.poll` 기본값 사용, 실패 시 아티팩트(`e2e/.artifacts`) 보존 후 원인 분류.
- **R-5 (SW 래핑 잔존)**: 래핑 원복 누락 시 이후 테스트가 오염된다. ⇒ `try/finally` + 원복 후 `delete` 단언(AC-7).
- **R-6 (환경 의존)**: MV3 확장은 headed Chromium에서만 로드된다(`e2e/README.md:112`). ⇒ CI/헤드리스 환경에서는 실행 불가 사유를 보고하고 `미수행(사유: ...)`으로 남긴다.
- **R-7 (범위 표류)**: E2E 작성 중 제품 코드 결함이 발견될 수 있다. ⇒ `packages/**` 수정은 본 intent 범위 밖이므로 후속 intent로 분리하고, 테스트는 결함을 은폐하지 않는 형태(실패 또는 명시적 기록)로 남긴다.
### 11범주 인계 대조표 (intent → spec/plan)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (2026-12-09 잔여 2번 이월, 대화 요청) | §1 | §2 S-01 | 반영 |
| ② 문제·영향 | `## 문제` (NFR-6 미수행, 실측 공백) | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` ①~⑥ | §1·§4·§8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3·§6 | §2 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (packages 0건, retry/timeout 금지, 신규 의존성 0, 인코딩) | §5·§7 | §5 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`(Playwright E2E 채택 / 폐기: 수동 확인) | §9 | §1·§5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`(프리셋 `IDEA-20261208-232447`, 제품 코드) | §2 | §5 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01 … 폐기 대안: 사용자 수동 확인`, 이월 표기(NFR-6) | §6·§7 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:`(macOS/zsh·pnpm, `pnpm test:e2e:core`) | §5·§9(R-1 정정) | §2·§4 | 반영(명령 정정) |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음) + `## 제약` | §9(A-1~A-6)·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`(specplan 후 착수, T-01을 ①~⑥으로 분해) | §1·§9 | §3·§6 | 반영 |

### 인계 재독 대조 (재독 후 기재)
- **`경로:라인` 재실존**: 위 §3 표의 인용 29행 전부를 작성 시점에 재열람해 ±0행 일치를 확인했다(추가 확인: `RangeInput.tsx:36-48`, `EditPanel.tsx:163-193`, `App.tsx:219`, `edit-context.ts:63-71`).
- **원문 보존**: 수치·명령·경로·버전 토큰(`120_000`·`10_000`·`180_000`·`workers: 1`·`pnpm test:e2e --project=ui-shadcn`·`pnpm typecheck:e2e`·`pnpm build`·`Chrome 114+`·`INT-20261208-232345`)을 원문 그대로 유지했다.
- **모의 독해**: 새 세션이 본 spec §3·§6·§8만으로 pick→펼침→슬라이더 조작→미리보기/큐/POST 0건→전송 1건 시나리오를 재구성할 수 있고, 실행 명령·판정 기준·정정 사유(R-1)가 모두 문서 안에 있어 추가 질의 없이 착수 가능하다(판정: **가능**).

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
