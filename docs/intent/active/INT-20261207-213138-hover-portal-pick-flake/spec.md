# Spec: hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명
- Intent: [INT-20261207-213138](intent.md) | Status: planned | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T21:31:38+09:00

## 1. 개요
- 원 요구: 2026-12-07 기준선 대조 후속 3건 중 ① hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명(출처: `docs/intent/done/INT-20261207-165904-e2e-flaky-tracking-token-batch-hover-portal/result.md` 잔여 리스크·`:69` 후속 후보 ①, 사용자 요청 2026-12-07).
- 문제: `e2e/tests/ui/hover-portal.spec.ts`(125행, 테스트 1개 — `:12` `test('hover 고정 clone 과 Popover Portal 이 적용되고 프리뷰가 Portal 안에 들어가지 않는다', async ({`)는 전체 스위트(`pnpm test:e2e`)에서 실행마다 다른 지점에서 실패한다. 단독 실행은 재빌드 후 2.9s 통과, `--repeat-each=3`은 2 pass / 1 fail(`:70`)이다(result.md `:38`).
- 목표: 실패 모드 `:40`·`:70`의 재현 조건을 고정하고 원인을 제품/하네스/환경으로 근거 분류한 뒤, 하네스 원인이면 e2e 범위 최소 수정, 제품 원인이면 수정 0건으로 승인 요청, 미해결이면 재개 조건을 기록한다.
- **intent 기재와 코드 사실 불일치(intent.md는 수정하지 않음, 본 spec이 정정 기준)**:
  1. intent `## 문제`의 "`:40`(2D pick …)" 표기와 달리, 현재 `hover-portal.spec.ts:40`은 2D pick이 아니라 hover 고정 토글(`:31-38` `button[aria-label="hover 고정 토글"]` DOM click) 후 `await stack.page.locator('[data-cp-force-hover="true"]').waitFor({ timeout: 10_000 });`이다. 2D pick은 `:16-20` `pickFromSidePanel(... '구독하기')`에서 이미 완료된다(`e2e/support/ui.ts:256` 편집 패널 대기 통과 후 반환).
  2. intent의 "`:73`(3D `SNAPSHOT_3D_RESULT` 21.6s)"는 수정 전 `9dacf57` worktree 버전의 라인(`e2e-head-9dacf57-worktree.log:257` `…hover-portal.spec.ts:73:20`)이다. 현재 `:73`은 주석(`// 1) 자동 캡처가 스냅샷을 적용했는지는 스테이지 DOM 으로 확인한다(App.tsx:1359-1366).`)이며 3D 블록은 `:74` 이후다. 이 실패 모드는 직전 intent에서 결정론적 노후화로 판정·수정되었으므로(result.md `:38`) 본 intent 분류 대상이 아니다.
  3. intent의 "`react-fiber-not-found`"는 참조 로그 3종(`verify-e2e-full.log`·`verify-e2e-full-run2.log`·`e2e-head-9dacf57-worktree.log`)과 `e2e/.artifacts`에서 grep 0건으로 미발견이다. 따라서 분류 대상 실패 모드를 **M1 = `:40`(force-hover 속성 미출현)**·**M2 = `:70`(hover 배경 미변경)** 두 가지로 재정의한다. 단, pick 단계 레이스 가설(`e2e/support/ui.ts:251-257`)은 M1·M2의 **선행 원인 후보**(pick이 잘못된 대상/상태로 완료되었을 가능성)로 유지한다(§9 H1).
- 인계 지시(intent 원문): 먼저 전체 스위트에서 `:40`/`:70` 실패 모드를 재현·기록하고, 원인 분류 후 수정 또는 승인 요청 순서로 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
- In-scope
  - 실패 모드 M1(`:40`)·M2(`:70`) 재현 및 재현 조건 기록(commit·dirty 상태·빌드 산출물 mtime·환경·명령·실행 순서).
  - e2e 측 계측(콘솔 수집·`page.evaluate`/`sw.evaluate` 관측·`--trace on` CLI 플래그) 기반 원인 분류(제품/하네스/환경, §9 H1~H3).
  - 하네스 원인 확정 시 `e2e/` 범위 최소 수정(우선 대상: `e2e/support/ui.ts`, `e2e/tests/ui/hover-portal.spec.ts`).
  - 제품 원인 확정 시 수정 0건 중단·승인 요청 문서화, 미해결 시 재개 조건 기록.
- Out-of-scope
  - E2E 신규 시나리오·CI 파이프라인 도입(intent `범위 밖·전제`).
  - 제품 코드(`packages/**`) 수정 — 승인 전 범위 밖. `:40`/`:70` 실패가 제품 회귀인지 여부는 미확정 전제다.
  - E2E 빌드 산출물 최신성 preflight 구현(관련 intent `INT-20261207-213139` 범위). 본 intent는 재현 조건 기록으로만 다룬다.
  - token-batch flake 재분류(관련 intent `INT-20261207-213140` 범위).
  - `:73`(구 버전) `SNAPSHOT_3D_RESULT` 실패 — 직전 intent에서 수정 완료.

## 3. 영향 시스템 · 모듈 · 데이터
- 테스트 대상(현재 작업트리 기준 ±0행 재확인 완료)
  - `e2e/tests/ui/hover-portal.spec.ts`: `:15` openSidePanel, `:16-20` pickFromSidePanel(... '구독하기'), `:22-23` 고급옵션·`select[aria-label="상태(pseudoState)"]`='hover', `:24` `stack.page.mouse.move(5, 5)`, `:25-30` backgroundBefore, `:31-38` hover 고정 토글 DOM click, `:40` force-hover waitFor(10_000), `:41-49`·`:50-58` `#__csspicker_preview__` textContent poll(10_000), `:59-70` 배경 poll(`:68` `{ timeout: 10_000 },`, `:70` `.not.toBe(backgroundBefore);`), `:73` 주석, `:74` `[data-layer3d-stage]` waitFor(20_000), `:78-87` CAPTURE_3D_SNAPSHOT subtree-focus, `:90-95` waitForSnapshot(`e2e/support/extension.ts:125` `timeoutMs = 20_000,`).
- 하네스(`e2e/support/ui.ts`, 261행)
  - `pickFromSidePanel` `:246-257`: `:251` activateFixtureTab, `:252` domClickButton 'Pick 시작', `:253` 'Pick 끄기' visible, `:254` `await waitForRelayed(stack, 'OVERLAY_PICK_MODE');`, `:255` `await target.click();`, `:256` 편집 패널 waitFor 20_000.
  - `waitForRelayed` `:85-105`(50ms polling, 기본 10_000), relay 기록 push `:70`(`target.__e2eRelay?.forwarded.push(record.type);`), sendMessage `:72-78`(`:78` `.catch(() => undefined);`), `installSidePanelRelay` `:38-83`, `RELAY_TYPES` `:10-24`(OVERLAY_PICK_MODE·SET_HOVER_PIN 포함), 주석 `:32-37`(하네스 sidepanel은 일반 탭 → relay가 content로 직접 전달, SW `handleHoverPin` 미경유 — 코드 구조상 사실, 미실측).
  - 재사용 후보 기존 자산: `activateFixtureTab` `e2e/support/ui.ts:122`, `activateTab` `e2e/support/extension.ts:93`, `pickByRealClick` `e2e/support/extension.ts:203`.
- 제품 경로(읽기 전용, 수정은 승인 후 — `packages/extension` 기준)
  - pick: `entrypoints/sidepanel/App.tsx:944-948` OVERLAY_PICK_MODE 송신 → `lib/messages/background-router.ts:52-53`(TO_CONTENT_TYPES)·`:244` → `lib/messages/install-content.ts:545-555`(`:547` `if (!parsed.ok || controller === null) {`, `:551` `controller.enable();`) → `lib/overlay/controller.ts:484` → `lib/messages/install-content.ts:201` `deps.requestPick({` → `entrypoints/content.ts:41` → `lib/bridge/isolated-bridge.ts:64-66` PICK_REQUEST.
  - MAIN world: `entrypoints/main-world.content.ts` `:16` `world: 'MAIN',`, `:17` `allFrames: true,`, `:18` `runAt: 'document_start',`, `:24` runPick, `:36` `bridge.install();`; `lib/constants.ts:9` `MAIN_READY_EVENT = '__csspicker_main_ready__'`; `lib/bridge/main-world-bridge.ts:43-50` nonce 1회 래치·래치 전 메시지 무시(`:50` `return;`), `:68` MAIN_READY dispatch; `lib/bridge/isolated-bridge.ts:57-58` handshake 재전송. MAIN 준비 상태를 SW/E2E에 알리는 메시지는 미발견.
  - fiber: `lib/fiber/resolve-react-target.ts` — 작업트리 `:43-46` `FIBER_NOT_FOUND_WARNING`(`:44` `code: 'react-fiber-not-found',`), `:205` `export const resolveReactTarget = (`, `:227` 경고 반환(HEAD `8022897` 기준은 `:39`; 무관 dirty 변경으로 +5행 드리프트). 호출처 `lib/pick/run-pick.ts:128`, `lib/main-world/install.ts:341`, `lib/main-world/snapshot-3d.ts:327`.
  - force-hover: `lib/constants.ts:15` `FORCE_HOVER_ATTR = 'data-cp-force-hover'`; `lib/hover-pin/stylesheet-clone.ts` `:121` cloneHoverRules, `:150-156` applyForceHover(`:152` set, `:155` remove), `:159-162` clearForceHovers; `entrypoints/sidepanel/App.tsx:995-1013` handleHoverPinToggle, `:106-123` sendSetHoverPin; `lib/messages/background-router.ts:229-235`, handleHoverPin `:179-214`; `lib/messages/install-content.ts:714-738`(`:716` `if (!parsed.ok || preview === null) {`, `:728` mountTokens, `:729` resolveTargetElements, `:731` clearForceHovers, `:732-734` target 존재 시 속성 부여, `:735-736` clone·setHoverPinRule, `:737` → reportHoverPinResult `:694-711`), 탭 이동 해제 `:683-687`.
- E2E 설정·픽스처
  - `e2e/playwright.config.ts`: `:16` `fullyParallel: false,`, `:17` `workers: 1,`, `:18` `timeout: 120_000,`, `:19` `expect: { timeout: 10_000 },`, retries 미설정, `:24` `trace: 'off',`, `:25` `screenshot: 'only-on-failure',`, `:69-74` ui-shadcn(fixtureName `vite-react19-shadcn-tw4`, pairingMode `'code'`, timeout 180_000), outputDir `e2e/.artifacts`.
  - headed: `e2e/fixtures/browser.ts:45-47`(`headless: false`, 1280x900), `:56-57` `--load-extension`.
  - 산출물: `e2e/support/paths.ts:12` `packages/extension/output/chrome-mv3`, `:14` env `CSSPICKER_E2E_EXTENSION_PATH`; `e2e/global-setup.ts:9-10` 존재만 검사, `:24-26` 자동 빌드 안 함(주석).
  - `e2e/fixtures/stack.ts:275-288` test 범위 fixture — 테스트마다 임시 HOME `:161`·persistent context `:168`·데몬 `:174`·dev 서버 `:197`·페이지 `:206`·hydration 대기 `:217-221`·`:285` stop.
  - spec 18개(core 9, ui 9: daemon-429-notices, force-release, hover-portal, layer-3d-planes, layer-cycling, pairing, preview-release, security, token-batch).
- 데이터: 영속 데이터·스키마 영향 없음. 산출물은 재현 기록(텍스트)과 e2e 하네스 diff.

## 4. 기능 요구사항 (FR-n)
- **FR-1 재현 조건 기록**: 각 측정 실행마다 ① commit SHA(`git rev-parse --short HEAD`) ② dirty 상태(`git status --short` 요약, 특히 `packages/extension/**`) ③ `packages/extension/output/chrome-mv3/background.js` mtime(`stat`) 및 소스 최신 mtime 대비 선후 ④ OS·headed Chromium·Playwright 버전(현재 1.65.2) ⑤ 실행 명령 ⑥ hover-portal 직전 실행 spec(전체 스위트 순서) ⑦ 결과(pass/fail·실패 라인·소요 시간)를 기록한다.
- **FR-2 실패 모드 분포 측정**: 전체 스위트 `pnpm test:e2e`와 단독 `--repeat-each` 실행으로 M1(`:40`)·M2(`:70`)·기타 실패의 발생 횟수를 측정한다. 측정 전 빌드 산출물 기준을 하나로 고정한다(§9 H3: clean HEAD worktree 또는 현재 트리 + `pnpm --filter @csspicker/extension build` 재빌드 중 택1, 선택을 FR-1에 기록).
- **FR-3 계측 기반 원인 분류**: §9 가설 H1~H3별 판별 관측값을 e2e 측에서 수집해 각 실패 모드를 `하네스`·`제품`·`환경`·`미확정` 중 하나로 분류하고 근거(로그 라인·trace 경로)를 남긴다. 계측은 e2e 범위(`page.on('console')`·`page.evaluate`·`stack.sw.evaluate`·CLI `--trace on`)에 한정하며, 임시 계측 코드는 커밋 전 제거한다.
- **FR-4 하네스 원인 시 최소 수정**: 하네스 원인 확정 시 `e2e/` 범위만 최소 수정한다(예: pick 클릭 전 content 수신·MAIN ready 상태를 관측 가능한 조건으로 대기, hover 토글 후 SET_HOVER_PIN 수신 확인). 기존 자산 `pickByRealClick`(`e2e/support/extension.ts:203`)·`activateTab`(`e2e/support/extension.ts:93`)·`activateFixtureTab`(`e2e/support/ui.ts:122`) 재사용을 우선 검토한다.
- **FR-5 제품 원인 시 중단·승인 요청**: 제품 원인 확정(또는 제품 측 계측이 필요) 시 `packages/**` 수정 0건으로 중단하고, 근거·영향 경로(`경로:라인`)·제안 수정 범위를 정리해 사용자 승인을 요청한다(D-01).
- **FR-6 미해결 시 재개 조건 기록**: 분류가 `미확정`이거나 수정 후에도 AC를 충족하지 못하면 재개 조건(필요 관측·전제 intent, 예: `INT-20261207-213139` preflight 완료)을 기록한다. quarantine(`test.fixme` 등) 채택은 D-01 범위 내 선택지이나 재개 조건 기록과 사용자 확인 없이 적용하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 은폐 금지**: flaky 은폐 목적의 retry·전역 타임아웃 상향 금지(intent 제약, D-01 폐기 대안 "retry 횟수 상향"). `e2e/playwright.config.ts`의 `:18` `timeout: 120_000,`·`:19` `expect: { timeout: 10_000 },`·retries 미설정 상태와 `:69-74` ui-shadcn `timeout: 180_000`을 유지하고, hover-portal.spec.ts의 개별 timeout 상향도 금지한다.
- **NFR-2 재현성**: 측정 기록만으로 다른 세션이 동일 조건을 재구성할 수 있어야 한다. 로그 보존 경로가 임시 디렉터리(`/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/`, result.md `:71` "영구 보존 아님")이므로 핵심 라인은 결과 문서에 원문 인용한다.
- **NFR-3 비간섭**: 작업트리의 무관 dirty 변경(`packages/daemon/src/sourcemap/sourcemap-resolver.ts`, `packages/extension/lib/fiber/*` 등 — active intent `INT-20261206-190005` 소관)을 수정·되돌리지 않는다.
- **NFR-4 규약**: 수정 파일은 UTF-8(No BOM)·LF·2-space, `import type`·named export·`.ts` 규약(AGENTS.md §2·§4)을 따른다.
- **NFR-5 비용**: 전체 스위트 1회는 수 분 단위(ui 프로젝트 timeout 180_000)이므로 측정 횟수는 AC 근거 범위로 제한한다.

## 6. 인터페이스 · 데이터 스키마
- 확정: 공유 계약(`@csspicker/shared`)·메시지 타입·제품 인터페이스 변경 없음.
- 확정: 하네스 공개 헬퍼 시그니처(`pickFromSidePanel(stack, sidePanel, target)` `e2e/support/ui.ts:246-250`)는 유지한다(다른 ui spec 호출처 보호).
- 초안: 하네스 수정이 필요할 경우 신규 대기 조건은 `e2e/support/` 내부 비공개 함수 또는 기존 헬퍼 내부 확장으로 추가한다(신규 export는 재사용처가 2곳 이상일 때만).
- 초안(재현 기록 서식, 1행/실행): `| # | 명령 | commit(+dirty) | background.js mtime | 직전 spec | 결과(라인·소요) | 관측 메모 |`.
- 용어: M1 = `:40` force-hover 미출현, M2 = `:70` hover 배경 미변경, H1~H3 = §9 가설.

## 7. 예외 · 엣지 케이스
- E-1 M1·M2 외 신규 실패 지점(예: `:16-20` pick 단계 `:256` 편집 패널 20_000 timeout, `:74` 이후 3D 블록) 발생 시 신규 모드로 기록하고 분류 대상에 추가한다.
- E-2 측정 중 재현 0건(전체 스위트 연속 pass): 측정 횟수·조건을 기록하고 FR-6 재개 조건(재발 시 관측 항목)으로 종료 가능 — "수정 없이 통과"를 원인 해결로 기록하지 않는다.
- E-3 빌드 산출물이 소스보다 오래됨(현재 `background.js` 20:51:47 < dirty 소스 `lib/fiber/*.ts`·`lib/main-world/source-key.ts` 21:42:02): stale 산출물 결과는 H3 증거로만 사용하고 분류 확정 근거로 쓰지 않는다.
- E-4 계측이 `packages/**` 수정을 요구하는 경우: FR-5 승인 요청 경로로 전환(임시 계측이라도 승인 전 금지).
- E-5 하네스 수정이 다른 ui spec(`pickFromSidePanel` 공용 호출처)을 깨뜨리는 경우: 전체 스위트 결과로 확인하고 회귀 시 롤백(`git checkout -- <수정 파일>`).
- E-6 `react-fiber-not-found` 경고가 계측에서 관측되면 H1(pick 대상 불일치) 증거로 기록한다(현재 로그에서는 미발견).
- E-7 quarantine 선택 시: 재개 조건·사용자 확인 없이 적용 금지(FR-6).

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1)** 모든 측정 실행에 FR-1 필드 ①~⑦이 기록되어 있다(누락 0건).
- **AC-2 (FR-2·FR-3)** M1·M2 각각에 분류(`하네스`/`제품`/`환경`/`미확정`)와 근거(로그 원문 라인 또는 trace 경로) 1건 이상이 기록되어 있다.
- **AC-3 (FR-4, 하네스 수정 경로)** 수정 후 전체 스위트 `pnpm test:e2e`에서 hover-portal이 **3회 연속** pass. 근거: 직전 측정에서 전체 스위트 3회 모두 hover-portal 실패(3/3)였으므로 동일 표본 크기에서의 반전 관찰을 최소 기준으로 한다.
- **AC-4 (FR-4, 하네스 수정 경로)** 단독 `pnpm exec playwright test --config=e2e/playwright.config.ts e2e/tests/ui/hover-portal.spec.ts --repeat-each=10`이 10/10 pass. 근거: 직전 `--repeat-each=3` 실패율 1/3 기준이면 10회 연속 pass 확률 ≈ (2/3)^10 ≈ 1.7%로 우연 통과를 배제할 수 있다.
- **AC-5 (NFR-1)** `git diff -- e2e/playwright.config.ts e2e/playwright.core.config.ts` 출력 0줄, hover-portal.spec.ts의 timeout 값 상향 0건, `retries` 신규 지정 0건.
- **AC-6 (FR-5·NFR-3)** 승인 전 본 intent 기인 `packages/` diff 0건 — 작업 시작 시점 `git diff --stat -- packages/` 스냅샷과 종료 시점 결과가 동일.
- **AC-7 (FR-3)** 임시 계측 코드 잔류 0건(최종 diff에 관측 전용 로그·console 수집 코드 없음, 또는 e2e 범위 내 유지 사유 1줄 기록).
- **AC-8 (FR-5·FR-6)** 제품 원인·미해결 경로로 종료하는 경우 승인 요청 또는 재개 조건이 기록되어 있다.
- **AC-9 (NFR-4)** `e2e/` 수정 시 `pnpm lint`·`pnpm typecheck` exit 0.

## 9. 가정과 리스크
- 결정(intent): D-01 원인 규명 결과에 따라 테스트 전용 수정 또는 quarantine 결정, 제품 코드 필요 시 즉시 중단·승인 요청 — 근거: flaky 은폐 방지 / 폐기 대안: retry 횟수 상향. D-02 분해(그룹 1/3) — 폐기 대안: token-batch와 묶은 단일 "UI flake" intent.
- 환경·재현(intent 원문): macOS(darwin), headed Chromium, `pnpm test:e2e`; 2026-12-07 측정에서 수정 후 전체 스위트 1차 31 passed/5 failed·2차 34 passed/2 failed, baseline `d46f39f` 30 passed/5 failed·HEAD `9dacf57` 34 passed/2 failed(+기대 실패 1).
- 기존 실패 증거(로그 원문, ±0행 재확인 완료)
  - `verify-e2e-full.log` `:37` (11.6s), `:50` `TimeoutError: locator.waitFor: Timeout 10000ms exceeded.`, `:62` `hover-portal.spec.ts:40:60` → M1.
  - `verify-e2e-full-run2.log` `:52` `Expected: not "oklch(0.588 0.158 241.966)"`, `:64` `hover-portal.spec.ts:70:10` → M2.
  - `e2e-head-9dacf57-worktree.log` `:206` (21.6s), `:245` `Error: timed out waiting for a matching SNAPSHOT_3D_RESULT`, `:257` `…:73:20` → 구 버전, 분류 대상 아님.
  - 직전 result.md: `:16-17`·`:33-34` 전체 1차 31/5(`:40`)·2차 34/2(`:70`); `:38` 재빌드 후 단독 2.9s pass·재빌드 전 단독 `:40` 실패·`--repeat-each=3` 2/1(`:70`); `:69` 후속 후보; `:70` 원인 미확정·롤백 `git checkout -- e2e/tests/core/domirror-gaps.spec.ts e2e/tests/ui/hover-portal.spec.ts`.
- 현재 상태: HEAD `8022897`, 무관 dirty 변경 존재, `background.js` mtime `Dec  7 20:51:47 2026`(dirty 소스 21:42:02보다 이전).
- **가설(검증 대상, 확정 아님)**
  - **H1 하네스 레이스**: `waitForRelayed`(`e2e/support/ui.ts:85-105`)는 SW `__e2eRelay.forwarded` 기록만 확인한다. 기록은 sendMessage 직전에 push(`:70`)되고 전송 실패는 `.catch(() => undefined)`(`:78`)로 무시되므로 content 수신·MAIN world nonce 래치를 보장하지 않는다. 래치 전 PICK_REQUEST는 `lib/bridge/main-world-bridge.ts:43-50`에서 무시된다. 판별 관측: pick 직전 MAIN ready 여부(`MAIN_READY_EVENT` 수신·핸드셰이크), overlay 활성 상태, picked 요소 일치 여부, `react-fiber-not-found` 경고 유무. M1·M2의 선행 원인 후보.
  - **H2 content 측 조용한 종료**: SET_HOVER_PIN 처리에서 `lib/messages/install-content.ts:716`(`preview === null`이면 return)·`:732`(target 미발견 시 속성 미부여)는 오류 없이 종료되어 M1로 나타날 수 있다. 판별 관측: SET_HOVER_PIN 수신 여부(하네스 relay는 SW `handleHoverPin` 미경유 — `e2e/support/ui.ts:32-37`, 미실측), `mountTokens`(`:728`) 값, `resolveTargetElements` 결과 수(`:729`). 원인이 제품 분기 자체면 FR-5.
  - **H3 환경/빌드 산출물 stale**: `e2e/global-setup.ts`는 존재만 검사(`:9-10`)하고 자동 빌드하지 않으며(`:24-26`), 직전 result `:38`에 stale 빌드로 `:40` 실패가 기록되어 있다. 최신성 preflight는 `INT-20261207-213139` 범위이므로 본 intent는 FR-1 ③ 기록과 FR-2 기준 고정으로만 다룬다.
- 리스크: R-1 재현율이 낮아 측정 비용 증가(NFR-5) / R-2 임시 디렉터리 로그 유실(NFR-2) / R-3 하네스 대기 추가가 실제 제품 레이스를 가릴 위험 — 대기 조건은 "사용자도 거치는 준비 상태"만 대상으로 하고 분류 근거를 남긴다 / R-4 무관 dirty 변경이 측정 결과를 오염(NFR-3, FR-2 기준 고정).

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록(라인 불일치 3건 §1 정정) |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 기록(`resolve-react-target.ts:39`→작업트리 `:44` 드리프트 정정) |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안` | §6·§7 | §5 | 기록(M1/M2·H1~H3 용어 정의) |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 기록 |

- 재실존(±0행): 인용 `경로:라인` 전수 작업트리에서 재확인 — 드리프트 1건(`packages/extension/lib/fiber/resolve-react-target.ts:39` → 작업트리 `:44`, HEAD `8022897`은 `:39`) 실제 값으로 기재. 통과.
- 원문 보존: 수치(10_000·20_000·120_000·180_000·11.6s·21.6s·2.9s·31/5·34/2·30/5)·명령·로그 문자열·버전(Playwright 1.65.2)·SHA(`8022897`·`9dacf57`·`d46f39f`) 원문 유지. 통과.
- 모의 독해: 새 세션이 spec/plan만으로 측정 기준 고정 → M1/M2 재현·기록 → H1~H3 판별 → 수정/승인 요청/재개 조건 분기를 실행할 수 있음. 통과.

## 10. 미해결 질문 (Open questions)
- 없음
