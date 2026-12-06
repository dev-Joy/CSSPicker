# Spec: 오버레이 hover pointermove 핸들러 requestAnimationFrame 단위 throttle
- Intent: [INT-20261206-185958](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- **원 요구**: "[IDEA-20261206-130618] pointermove 핸들러 throttle 없음(`packages/extension/lib/overlay/controller.ts:111`, `:70-79` elementFromPoint·getBoundingClientRect) — requestAnimationFrame 단위 처리 — 출처: 성능·보안·최적화 점검 P9(2026-12-06) / 심각도 낮음 / 일부 처리: INT-20261206-011009(레이어 순환 후보 계산의 rAF 단위 처리, ## 제약·후보 캐시) — 일반 hover pointermove 처리는 미포함" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-130618, 승격 2026-12-06)
- **문제·영향**: `packages/extension/lib/overlay/controller.ts:111`에 등록된 `pointermove` 핸들러에 throttle이 없어 이벤트마다 `:70-79`의 `elementFromPoint`·`getBoundingClientRect`가 실행되며, Pick 모드 hover 중인 페이지 렌더링 성능에 영향을 준다(심각도 낮음, 성능·보안·최적화 점검 P9).
- **목표**: 일반 hover `pointermove` 처리를 `requestAnimationFrame` 단위로 합쳐 프레임당 `elementFromPoint`·`getBoundingClientRect` 호출을 최대 1회로 제한하고, 후속 `INT-20261206-011009` T-02 후보 계산 rAF가 중복 루프 없이 통합될 수 있는 단일 rAF 루프 기반을 제공한다(D-02).
- **확정 결정(intent 인계)**:
  - `D-01`: INBOX 승격 시 IDEA 1건 = 1 intent 원칙 적용.
  - `D-02`: 착수 순서 확정 — 본 intent(일반 hover rAF)를 `INT-20261206-011009`보다 먼저 구현하고, `INT-20261206-011009` T-02 후보 계산 rAF는 본 intent의 rAF 루프 위에 통합(중복 rAF 루프 금지), `event.isTrusted` 확인 유지(실측 갭은 §10 Q1 참조).
- **인계 지시**: 본 intent를 `INT-20261206-011009`보다 먼저 착수(D-02) — `spec.md`·`plan.md` 산출 → `controller.ts:111`·`:70-79` 라인 재확인 → 일반 hover `pointermove` rAF 단위 처리 구현.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/extension/lib/overlay/controller.ts`의 일반 hover `pointermove` 핸들러(`:66-80`, `:111`)에 `requestAnimationFrame` 단위 코얼레싱(프레임당 최대 1회 계산) 적용.
- `disable()`(`:130-137`)·`destroy()`(`:139-143`)·`onClick`(`:97`)·`onKeyDown`(`:106`) 전환 시 예약된 rAF 취소 및 보류 상태 정리.
- `requestAnimationFrame` 미지원 환경 폴백(`defaultView` 체크 + `setTimeout(..., 0)` 패턴, `install-content.ts:172,237-244` 정합).
- `packages/extension/lib/overlay/controller.test.ts` 단위 테스트 보강 및 기존 테스트 정합.
- §10 Q1 확정 결과에 따른 `onPointerMove` `event.isTrusted` 처리 정합.

### Out-of-scope
- 레이어 순환 후보 계산의 rAF 단위 처리 및 후보·`rect` 캐시 (`INT-20261206-011009` `## 제약`·후보 캐시 소관).
- `packages/shared` 스키마·계약 변경 및 데몬/MCP 서버 수정.
- `click`·`keydown`·`wheel`·`contextmenu` 핸들러의 신규 기능 추가 및 E2E hover throttle 시나리오 신규 구축(`e2e/`에 해당 스펙 0건).

## 3. 영향 시스템 · 모듈 · 데이터
- **영향 사용자**: Extension Pick(hover) 사용자.
- **공통 자산 인덱스**: `docs/code-asset-index/COMPONENTS.md`(`2026-12-04 23:34:41`, 202건)에 `packages/extension/lib/overlay` 미포함(공통 자산 미등록).
- **실측 영향 파일(`경로:라인`, ±0행 재확인)**:

| 경로 | 라인 | 실측 사실 및 역할 | 변경 여부 |
| :--- | :--- | :--- | :--- |
| `packages/extension/lib/overlay/controller.ts` | `:9-12` | `PickPoint` 인터페이스 | 유지 |
| `packages/extension/lib/overlay/controller.ts` | `:14-25` | `PickControllerDeps` 인터페이스(선택적 콜백 `elementAt?`, `isExcluded?`, `labelOf?` 테스트 주입 패턴) | 선택 필드 추가 가능(하위 호환) |
| `packages/extension/lib/overlay/controller.ts` | `:27-32`, `:46` | `PickController` 인터페이스, `createPickController` | 유지 |
| `packages/extension/lib/overlay/controller.ts` | `:47-55`, `:61-64` | 기본 `elementAt`(`:51` `deps.doc.elementFromPoint(x, y)`), `targetAt` | 유지(rAF 콜백에서 호출) |
| `packages/extension/lib/overlay/controller.ts` | `:59`, `:66-80` | `active` 상태, `onPointerMove` (`:70` `targetAt`, `:71-74` `null` 시 `hide`, `:75` `getBoundingClientRect`, `:76-79` `deps.highlight.show`, 현재 `isTrusted` 미검사·rAF 미사용) | **수정** (rAF 코얼레싱·flush 분리) |
| `packages/extension/lib/overlay/controller.ts` | `:82-99`, `:101-108` | `onClick`(`:97` `disable()`), `onKeyDown`(`:106` `disable()`), `isTrusted` 미검사 | 유지(`disable()` 경유 rAF 취소) |
| `packages/extension/lib/overlay/controller.ts` | `:110-120` | `attach`(`:111` `pointermove`, `:112` `click`, `:113` `keydown`, 모두 `capture: true`), `detach`(`:117-119`) | 유지 |
| `packages/extension/lib/overlay/controller.ts` | `:123-143` | `enable()`(`:123-129`), `disable()`(`:130-137`), `isActive()`(`:138`), `destroy()`(`:139-143`) | **수정** (`disable()` 내 예약 rAF 취소·보류 좌표 초기화) |
| `packages/extension/lib/overlay/controller.test.ts` | `:26,66,91,115`, `:35-37,40-46,76-78,100-106,128-129` | `createPickController` 호출 및 `new MouseEvent`/`new KeyboardEvent` 합성 이벤트(`happy-dom`에서 `isTrusted === false`) 테스트 | **수정** (rAF 코얼레싱·취소·폴백 테스트 추가 및 기존 테스트 정합) |
| `packages/extension/lib/messages/install-content.ts` | `:148-162`, `:172`, `:237-244` | `createPickController` 호출처(`:148-162`), 기존 rAF 패턴(`const view = deps.doc.defaultView;`, `view !== null && typeof view.requestAnimationFrame === 'function'` + `timers.setTimeout(..., 0)` 폴백) | 참조 전용(수정 없음) |
| `packages/extension/vitest.config.ts` | `:14` | `environment: 'happy-dom'` (`happy-dom@^21.0.4`, `vitest@^5.1.2`) | 참조 전용 |
| `packages/extension/package.json` | `:2` | 패키지명 `@csspicker/extension`, 스크립트 `test`(`vitest run`), `typecheck`(`wxt prepare && tsc --noEmit`), `build`(`wxt build && node scripts/verify-manifest.mjs`) | 참조 전용 |
| `docs/intent/planned/INT-20261206-011009-pick-layer-cycling/` | `intent.md:51,53,54,67`, `spec.md:16,23,28,36-42,90,99,160,177,182,195,201`, `plan.md:20,50,63-64` | 후속 레이어 순환 intent(`T-02` 후보 계산 rAF를 `185958` 단일 rAF 루프 위에 통합, 중복 rAF 루프 금지, D-05) | 참조 전용 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (rAF 단위 pointermove 코얼레싱)**:
  - Pick 활성(`active === true`) 중 `onPointerMove`(`controller.ts:66-80`)가 호출되면 이벤트 좌표(`{ x: event.clientX, y: event.clientY }`)를 보류 상태(`pendingPoint`)에 덮어쓰고, 예약된 프레임 핸들이 없을 때만 1건의 `requestAnimationFrame` 콜백을 예약한다.
  - 예약된 콜백 실행 시 보류된 최신 좌표 1건에 대해서만 `targetAt(x, y)`(`elementFromPoint`) → `null`이면 `deps.highlight.hide()`, 요소가 있으면 `getBoundingClientRect()` → `deps.highlight.show({ x: rect.left, y: rect.top, width: rect.width, height: rect.height }, labelOf(element))`를 실행하고 보류·예약 상태를 초기화한다.
- **FR-2 (rAF 미지원 환경 폴백)**:
  - `deps.doc.defaultView`가 존재하고 `typeof view.requestAnimationFrame === 'function'`이면 `view.requestAnimationFrame`·`view.cancelAnimationFrame`을 사용한다(`install-content.ts:172,237-244` 패턴 정합).
  - `defaultView` 부재 또는 `requestAnimationFrame` 미지원 환경에서는 `setTimeout(cb, 0)`·`clearTimeout(id)` 폴백으로 동작하며 예외를 발생시키지 않는다.
- **FR-3 (비활성화·종료 시 예약 취소 및 레이스 가드)**:
  - `disable()`(`controller.ts:130-137`, `onClick` `:97`·`onKeyDown` `:106`·`destroy()` `:140` 경유 포함) 실행 시 예약된 rAF(또는 폴백 타이머)가 존재하면 즉시 취소하고 `pendingPoint`를 `null`로 초기화한다.
  - rAF 콜백 진입 시 `if (!active || pendingPoint === null) return;` 가드로 비활성화 이후 지연 실행에 의한 `highlight.show()` 호출을 차단한다.
- **FR-4 (`INT-20261206-011009` T-02 단일 rAF 루프 통합 대비 — D-02)**:
  - `controller.ts` 내 `pointermove` 경로의 rAF 스케줄러는 1개만 유지한다(중복 rAF 루프 금지).
  - 좌표 수집(`onPointerMove`)과 프레임 단위 계산·렌더(`flushHover` 내부 헬퍼)를 분리해, 후속 `INT-20261206-011009` T-02가 동일 rAF 콜백 위에 후보·`rect` 계산을 통합할 수 있는 구조를 유지한다.
- **FR-5 (`event.isTrusted` 처리 정합 — D-02 · §10 Q1 조건부)**:
  - `intent.md` 제약·D-02의 "`event.isTrusted` 확인 유지"와 실측 사실(`controller.ts` 현재 0건, `controller.test.ts` 합성 이벤트 `isTrusted === false`) 사이의 갭을 §10 Q1 확정안에 따라 처리한다:
    - Q1=(a) 확정 시: 본 intent에서는 `onPointerMove`의 기존 이벤트 수용 동작을 유지하고, `isTrusted` 일괄 검증은 `INT-20261206-011009` FR-7(보안 S4)에 위임한다.
    - Q1=(b) 확정 시: `onPointerMove` 진입 시 `if (!event.isTrusted) return;`으로 합성 이벤트를 무시하고 `controller.test.ts`의 `pointermove` 테스트를 신뢰 이벤트 조건에 맞게 갱신한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (성능 · 프레임당 호출 상한)**: 동일 애니메이션 프레임 내 `N`회(`N ≥ 2`) 연속 `pointermove` 발생 시 `elementFromPoint`(`targetAt`) 및 `getBoundingClientRect` 호출은 최대 1회로 제한된다.
- **NFR-2 (리소스 누수 방지)**: `disable()`/`destroy()` 이후 미취소 rAF 핸들 0건, 리스너 잔존 0건(`detach`, `controller.ts:116-120`).
- **NFR-3 (최소 변경 · 의존 경계)**: `AGENTS.md §3` Surgical Changes 준수, `AGENTS.md §4.1` `packages/extension` 내 Node 내장 모듈 import 금지, `packages/shared` 변경 0건, `createPickController` 호출처(`install-content.ts:148-162`) 수정 불필요(하위 호환 100%).
- **NFR-4 (코드 컨벤션 · 인코딩)**: `AGENTS.md §2` UTF-8 No BOM·순수 LF·2-space 들여쓰기, `AGENTS.md §4.3~4.5` `as const`·`import type`·named export·`kebab-case.ts`.
- **NFR-5 (테스트 환경 · 검증 명령)**: `packages/extension/vitest.config.ts:14` `environment: 'happy-dom'`에서 결정적으로 통과(`pnpm --filter @csspicker/extension test`), 정적 검사(`pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check`) Exit 0. (환경·재현: 출처 점검 P9(2026-12-06), 실측 수치 없음.)

## 6. 인터페이스 · 데이터 스키마
- **확정 (기존 공개 계약 유지 — 변경 없음)**:
  - `PickPoint` (`packages/extension/lib/overlay/controller.ts:9-12`): `{ readonly x: number; readonly y: number }`
  - `PickController` (`controller.ts:27-32`): `enable()`, `disable()`, `isActive()`, `destroy()`
  - `createPickController(deps: PickControllerDeps): PickController` (`controller.ts:46`)
- **초안 (선택적 의존성 주입 — `zAgent-code-planner` 확정)**:
  - `PickControllerDeps` (`controller.ts:14-25`): 기존 선택적 테스트 주입 패턴(`elementAt?`, `isExcluded?`, `labelOf?`)과 동일하게 아래 선택 필드 추가를 허용한다(미전달 시 `defaultView.requestAnimationFrame`/`cancelAnimationFrame` → `setTimeout(..., 0)`/`clearTimeout` 폴백 사용):
    - `requestFrame?: (callback: () => void) => number`
    - `cancelFrame?: (id: number) => void`
  - 내부 상태 초안(`createPickController` 클로저 내부):
    - `pendingPoint: PickPoint | null = null`
    - `pendingFrameId: number | null = null`
    - `cancelPendingFrame(): void` — 예약 취소 + `pendingFrameId = null` + `pendingPoint = null`
    - `flushHover(): void` — `pendingFrameId = null`, `!active || pendingPoint === null` 가드, 최신 좌표 소비 후 `targetAt` → `getBoundingClientRect` → `highlight.show`/`hide` 실행
- **공유 계약(`packages/shared`)**: 해당 없음(변경 0건).

## 7. 예외 · 엣지 케이스
- **E-1 (동일 프레임 다중 `pointermove`)**: `(x1, y1)` → `(x2, y2)` → `(x3, y3)` 연속 발생 시 rAF는 1회만 예약되고 콜백 실행 시 마지막 좌표 `(x3, y3)`만 계산·표시한다.
- **E-2 (rAF 실행 전 상태 종료)**: `pointermove` 후 콜백 실행 전 `disable()`, `destroy()`, `onClick`(`:97`), `onKeyDown(Escape)`(`:106`)이 발생하면 예약된 rAF를 즉시 취소하고 `pendingPoint`를 비운다. 취소 후 콜백이 강제 호출되더라도 `active === false` 가드로 `highlight.show()`를 호출하지 않는다.
- **E-3 (`targetAt`이 `null` 반환)**: 보류 좌표의 대상이 없거나 `isExcluded` 대상이면 기존 `:71-74`와 동일하게 `deps.highlight.hide()`를 호출한다.
- **E-4 (`disable()` 후 `enable()` 재활성화)**: 이전 세션의 `pendingPoint`·`pendingFrameId`가 잔존해 재활성화 직후 잘못된 하이라이트가 표시되지 않아야 한다.
- **E-5 (`defaultView` 부재 또는 `requestAnimationFrame` 미지원)**: `deps.doc.defaultView === null` 또는 `typeof view.requestAnimationFrame !== 'function'`인 경우 `setTimeout(..., 0)` / `clearTimeout` 폴백으로 예외 없이 동작한다.
- **E-6 (합성 이벤트 `event.isTrusted === false`)**: §10 Q1 확정 결과에 따름 — (a) 확정 시 기존 동작 유지(`011009` FR-7에서 일괄 처리), (b) 확정 시 rAF 미예약·하이라이트 미갱신.
- **E-7 (중복 rAF 루프 기각 — D-02)**: 기각 대안(`011009` 선행 또는 각자 rAF 루프 운영) 금지 — `controller.ts` 내 `pointermove` 경로에 2개 이상의 독립 rAF 루프를 두지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1 (프레임당 최대 1회 코얼레싱 — FR-1 · NFR-1)**: Pick 활성 상태에서 동일 프레임 내 `pointermove`를 서로 다른 좌표로 3회 이상 연속 발사할 때, rAF 실행 전 `elementAt`·`getBoundingClientRect`·`highlight.show` 호출은 0회이고, rAF 1회 실행 후 `elementAt`과 `highlight.show`는 마지막 좌표로 정확히 1회만 호출된다(단위 테스트).
- **AC-2 (연속 프레임 정상 갱신 — FR-1)**: 1번째 rAF 실행 완료 후 다음 프레임에서 새 `pointermove`를 발사하면 새 rAF가 예약·실행되어 하이라이트가 새 좌표의 요소로 갱신된다(단위 테스트).
- **AC-3 (종료·비활성화 시 예약 취소 — FR-3 · NFR-2)**: `pointermove` 직후 rAF 실행 전에 `disable()`·`destroy()`·`click`·`Escape` 중 하나가 발생하면 예약된 프레임이 취소(`cancelFrame`/`cancelAnimationFrame` 호출)되고, 이후 잔여 콜백이 호출되더라도 `highlight.show`는 호출되지 않는다(단위 테스트).
- **AC-4 (`null` 대상 및 rAF 미지원 폴백 — FR-2 · E-3 · E-5)**: rAF 실행 시 `targetAt`이 `null`이면 `highlight.hide()`가 호출되고, `requestAnimationFrame`이 없는 환경에서도 폴백 타이머로 예외 없이 동일 동작한다(단위 테스트).
- **AC-5 (회귀 및 정적 검증 — NFR-3 · NFR-4 · NFR-5)**: 기존 `controller.test.ts` 시나리오가 모두 통과하고, `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check`가 모두 Exit 0이다.
- **AC-6 (`event.isTrusted` 검증 — FR-5 · §10 Q1 조건부)**: §10 Q1에서 (b) 확정 시 `isTrusted === false`인 `pointermove`가 rAF를 예약하지 않고 하이라이트를 갱신하지 않음을 단위 테스트로 검증한다((a) 확정 시 본 AC는 `011009` FR-7 이관으로 비적용).

## 9. 가정과 리스크
### 가정
- **A-1**: `createPickController` 호출처는 `packages/extension/lib/messages/install-content.ts:148-162`와 `packages/extension/lib/overlay/controller.test.ts:26,66,91,115`뿐이며, `PickControllerDeps`의 기존 필수 필드 변경 없이 하위 호환을 유지한다.
- **A-2**: 본 intent는 `INT-20261206-011009`보다 먼저 구현되며(D-02), `011009` T-02가 본 rAF 루프(`flushHover`) 위에 후보·`rect` 계산을 통합한다.
- **A-3**: `happy-dom` 환경(`packages/extension/vitest.config.ts:14`)에서 `requestFrame`/`cancelFrame` 주입 또는 `vi.stubGlobal` / `vi.useFakeTimers()`로 프레임 실행을 결정적으로 제어할 수 있다.

### 리스크
- **R-1 (기존 `controller.test.ts` 동기 단언 깨짐)**: 기존 테스트가 `pointermove` 직후 동기적으로 `highlight.show` 호출을 검증하는 경우 rAF 비동기화로 실패할 수 있음 → 테스트에서 프레임 flush 또는 주입 스케줄러로 명시적 제어.
- **R-2 (`event.isTrusted` 문서-코드 갭)**: `intent.md` 제약·D-02는 "`event.isTrusted` 확인 유지"를 기재했으나 실측 결과 `controller.ts`에 `isTrusted` 검사가 0건이고 `controller.test.ts`는 `happy-dom`에서 `isTrusted === false`인 합성 이벤트를 사용함 → §10 Q1 HITL로 처리 시점·범위 확정.
- **R-3 (`disable()`/`destroy()` 후 지연 콜백 레이스)**: 취소 실패 또는 폴백 타이머 레이스로 비활성 상태에 하이라이트가 다시 표시될 위험 → FR-3 이중 가드(`cancelPendingFrame` + `if (!active) return;`) + AC-3 검증.
- **R-4 (`011009` 통합 시 중복 rAF 루프 위험)**: D-02 폐기 대안(`011009` 선행 또는 각자 rAF 루프 운영) 방지 → FR-4 단일 rAF 루프 구조 유지 및 `011009` plan §2 Step 4 선행 확인 게이트 연계.

### 인계 충실성 대조표 (11범주)
| # | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261206-130618`, P9, `2026-12-06`) | §1 원 요구 | §1·§2 | 통과 |
| 2 | ② 문제·영향 | `## 문제` (`controller.ts:111`, `:70-79`, Pick hover 성능, 심각도 낮음, P9) | §1·§2 | §5 | 통과 |
| 3 | ③ 제안 결과 | `## 제안 결과` (rAF 단위 합침, 프레임당 최대 1회) | §4 FR-1·§8 AC-1~AC-2 | §3 | 통과 |
| 4 | ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` 3줄 | §3 표(±0행 재확인 인용) | §2 | 통과 |
| 5 | ⑤ 제약·금지·불변 계약 | `## 제약` (Surgical Changes, Node 내장 import 금지, `011009` 정합·D-02, `pnpm --filter <pkg> test`, UTF-8 No BOM·LF) | §4 FR-4~FR-5·§5 NFR-1~NFR-5·§7 | §1·§4·§5 | 통과 |
| 6 | ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`, `- D-02:` | §1 확정 결정·§4 FR-4~FR-5·§7 E-7·§9 | §1·§5·§6 | 통과 |
| 7 | ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`INT-20261206-011009` 레이어 순환 후보 계산 rAF 소관) | §2 Out-of-scope | §5 | 통과 |
| 8 | ⑧ 용어·표기·선호·기각 접근 | `- D-02:` 폐기 대안(`011009` 선행 또는 각자 rAF 루프 운영) + AGENTS.md §4 컨벤션 | §5 NFR-4·§6·§7 E-7 | §5 | 통과 |
| 9 | ⑨ 환경·재현 | `- 환경·재현:` `(해당 사항 없음) — 출처 점검 P9(2026-12-06), 실측 수치 없음` + `happy-dom` | §5 NFR-5·§9 A-3 | §2·§4 | 통과 |
| 10 | ⑩ 미확정·가정 | `## 미해결 질문` (`- 없음`) + `## 제약` `event.isTrusted` 실측 갭 | §9 A-1~A-3·R-2·§10 Q1 | §1·§5 | 통과 |
| 11 | ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`INT-20261206-011009` 선행 착수, 라인 재확인, 구현) | §1 인계 지시·§9 모의 독해 | §1·§3·§6 | 통과 |

- **원문 보존**: 수치(`1회`·`P9`·`0건`·`2026-12-06`)·명령(`pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck`·`pnpm --filter @csspicker/extension build`·`pnpm lint`·`pnpm format:check`)·`경로:라인`(`packages/extension/lib/overlay/controller.ts:111`, `:70-79` 등 ±0행 실측 전체)·ID(`IDEA-20261206-130618`·`INT-20261206-185958`·`INT-20261206-011009`)·버전(`happy-dom@^21.0.4`, `vitest@^5.1.2`) 원문 유지.
- **모의 독해**: 새 세션이 `spec.md`·`plan.md`만으로 `controller.ts` rAF 코얼레싱과 단위 테스트를 Step 1~3 순서대로 구현·검증할 수 있으나, §10 Q1(`event.isTrusted` 도입 시점) 1건의 HITL 확정 후 구현 착수 필요 → **통과(Q1 HITL 확정 대기)**.

## 10. 미해결 질문 (Open questions)
- [x] Q1. `onPointerMove`의 `event.isTrusted` 필터 도입 시점 — `intent.md` 제약·D-02는 "`event.isTrusted` 확인 유지"를 명시했으나, 실측 결과 현재 `packages/extension/lib/overlay/controller.ts`에는 `isTrusted` 검사가 0건이며 `controller.test.ts`는 `happy-dom`에서 `isTrusted === false`인 합성 이벤트를 사용함. (a) 본 intent에서는 기존 이벤트 수용 동작 유지(`controller.test.ts` 하위 호환) 후 `INT-20261206-011009` FR-7(보안 S4)에서 `pointermove`·`click`·`keydown`·`wheel`·`contextmenu` 일괄 도입(권장) / (b) 본 intent에서 `onPointerMove`에 `event.isTrusted` 필터를 선행 도입하고 `controller.test.ts`를 호환 갱신. → 답변: (a) 기존 동작 유지 후 INT-20261206-011009 FR-7에서 일괄 도입 (2026-12-06)
