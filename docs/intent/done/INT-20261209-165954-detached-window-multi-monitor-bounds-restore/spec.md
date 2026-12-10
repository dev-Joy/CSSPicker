# Spec: 3D 레이어 별도 창 다중 모니터 위치 복원
- Intent: [INT-20261209-165954](intent.md) | Status: done | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T17:38:08+09:00

## 1. 개요
- 문제: 별도 3D 창을 다른 모니터로 옮긴 뒤 닫고 다시 열면, 저장된 위치가 SidePanel 이 전달한 `screen.avail*` workArea 기준으로 클램핑되어 원래 모니터로 돌아오지 않는다. 원인 지점은 `packages/extension/lib/layer-3d/window-bounds.ts:62-91` `clampWindowBounds` 로, 저장 좌표가 유효해도 `:86-87` 에서 항상 `workArea` 경계 안으로 당긴다.
- 제안 결과: 다른 모니터에 두었던 창 위치·크기가 재오픈 시 그대로 복원되고, 모니터 분리 등으로 실제로 화면 밖이 된 경우에만 보정된다.
- 확정 정책(D-01, 2026-12-09 사용자 확정): **(B)** 저장 좌표를 `windows.create` 에 그대로 넘기고, 생성 후 `windows.get` 으로 실제 배치를 확인해 화면 밖으로 밀렸을 때만 보정한다. 신규 권한(`system.display`) 없이 해결한다.
- 원 요구 출처: 선행 intent INT-20261206-005147 정합성 리뷰 D3(FR-07/AC-06·E-06)에서 분리된 그룹 3/3(`intent.md:15`·`:40`).
- 인계: 본 문서는 3단계 구현 파이프라인(`zAgent-code-planner` → `zAgent-code-implementer` → `zAgent-code-tester`)의 입력이며, 착수 전 Spec/Plan Gate 를 통과해야 한다.

## 2. 범위 (In-scope / Out-of-scope)
**In-scope**
- `packages/extension/lib/layer-3d/window-bounds.ts` 에 "저장값이 유효하면 그대로 사용, 아니면 기존 클램핑 위임" 순수 헬퍼 추가.
- `packages/extension/lib/background/detached-window.ts` `createWindow`(`:199-254`) 복원 경로를 새 헬퍼 기반으로 교체하고, 생성 후 `windows.get` 결과와 요청 bounds 를 대조하는 후처리 추가.
- `packages/extension/entrypoints/background.ts` deps(`:106-137`)에 `get: (id) => browser.windows.get(id)` 배선.
- `packages/extension/lib/layer-3d/window-bounds.test.ts`(헬퍼 단위 테스트) 및 `packages/extension/lib/background/detached-window.test.ts`(`:364` 동작 변경 반영 + `:31-66` `createDeps` 확장) 갱신.

**Out-of-scope**
- SidePanel 3D 뷰 제거·별도 창 전용화(INT-20261209-165952), 3D 재설계·캡처 안정화(INT-20261209-165953).
- `packages/shared` 계약 변경(bounds·workArea 타입은 extension 로컬 타입 — `packages/extension/lib/layer-3d/window-bounds.ts:15-22`).
- `windows.update` 로 창을 SidePanel workArea 안으로 다시 끌어오는 동작(이번에 제거 대상인 버그 그 자체).
- 저장 스키마 확장·신규 storage 키·마이그레이션·권한 추가.
- 메시지 페이로드/스키마 변경(`packages/extension/lib/messages/types.ts:275-288`, `packages/extension/lib/messages/schemas.ts:632-652` 는 무변경).

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로:라인 | 현재 동작(확인 사실) | 변경 |
| :--- | :--- | :--- | :--- |
| 순수 로직 | `packages/extension/lib/layer-3d/window-bounds.ts:62-91` | `clampWindowBounds` 가 크기 fit(`:70-79`) 후 좌표를 항상 workArea 안으로 클램핑(`:86-87`) | export·동작 유지, 신규 헬퍼 `restoreWindowBounds` 추가 |
| 순수 로직 | `packages/extension/lib/layer-3d/window-bounds.ts:30-39`·`:49` | `parseWindowBounds`/`parseWorkArea` 로 4필드 유효성 검사(정수·`MAX_ABS_COORDINATE 100_000`·양수 크기) | 변경 없음(신규 헬퍼가 재사용) |
| 순수 로직 | `packages/extension/lib/layer-3d/window-bounds.ts:93-98`·`:101-110` | `loadWindowBounds` 조회, `saveWindowBounds` 단일 `storage.set`(`:109`) | 변경 없음(단일 쓰기 경로 유지) |
| SW 수명주기 | `packages/extension/lib/background/detached-window.ts:199-254` | `createWindow`: load(`:206-211`) → workArea(`:212`) → `clampWindowBounds`(`:213`) → `windows.create`(`:220-226`) → 에러코드(`:227-233`) → registry(`:235-241`) → broadcast(`:242`) | 복원 계산 교체 + 생성 후 대조 |
| SW 수명주기 | `packages/extension/lib/background/detached-window.ts:41-57` | `DetachedWindowDeps.windows` 는 `create`(`:43-51`)·`update`(`:52`)·`remove`(`:53`)·`getLastFocused?`(`:54`)만 노출, `get` 없음 | `get?` 선택 메서드 추가 |
| SW 수명주기 | `packages/extension/lib/background/detached-window.ts:171-183`·`:193` | `resolveWorkArea` 가 SidePanel 값 우선(`:175-177`), 없으면 `getLastFocused`(`:179`), 실패 시 null → 폴백 `{0,0,0,0}`(`:193`) | 변경 없음 |
| SW 조립 | `packages/extension/entrypoints/background.ts:106-137` | deps 주입: `:108` create, `:109` update, `:110` remove, `:111` getLastFocused, `:127-136` registry recover(`:132-135` `windows.getAll`) | `get` 배선 1줄 추가 |
| SW 이벤트 | `packages/extension/entrypoints/background.ts:149-163` | `windows.onBoundsChanged` 등록(`:161-162`) → `onPopupBoundsChanged`(`detached-window.ts:475-508`, 300ms 디바운스 `:501-507`, 저장 `:505`) | 변경 없음 |
| 송신 | `packages/extension/entrypoints/sidepanel/App.tsx:133-157` | `screenWorkArea()` 가 `availWidth/Height`(`:142-143`)·`availLeft/Top`(`:154-155`) 수집 | 변경 없음 |
| 송신 | `packages/extension/entrypoints/sidepanel/App.tsx:1114-1139` | `requestOpenWindow` 가 workArea(`:1117`)를 payload 에 포함(`:1120-1127`) | 변경 없음 |
| 메시지 타입 | `packages/extension/lib/messages/types.ts:275-281`·`:283-288` | `DetachedWindowWorkArea`, `OpenDetached3DWindowPayload` | 변경 없음(참조만) |
| 메시지 검증 | `packages/extension/lib/messages/schemas.ts:632-652` | `parseOpenDetached3DWindow`, workArea 보조 정보(`:638-639`) | 변경 없음 |
| 테스트 | `packages/extension/lib/layer-3d/window-bounds.test.ts:16-180` | clamp 테스트(`:17`·`:26` 5000→1020·`:32`·`:55`·`:75`), storage 테스트(`:136`·`:137`·`:149`·`:167`) | 헬퍼 테스트 추가, 기존 유지 |
| 테스트 | `packages/extension/lib/background/detached-window.test.ts:31-66`·`:338-373` | `createDeps` windows mock(`:35-46`, `getLastFocused` `:43`), 저장 디바운스(`:346`), `:364` "clamped to the work area" | `get` mock 추가 + `:364` 기대값 갱신 + 신규 케이스 |
| 테스트 | `packages/extension/entrypoints/sidepanel/App.test.tsx:838-863` | 3D 는 버튼 전용 AC | 변경 없음(회귀 확인만) |
| 권한 계약 | `packages/extension/scripts/verify-manifest.mjs:7`·`:76-86` | `REQUIRED_PERMISSIONS` 정확히 4개 검사 | 변경 없음(4개 유지 확인) |
| 권한 설정 | `packages/extension/wxt.config.ts:13` | `permissions: ['sidePanel','activeTab','debugger','storage']` | 변경 없음 |
| 데이터 | storage 키 `csspicker.layer3d.windowBounds`(`window-bounds.ts:8`) | 값은 `{left,top,width,height}` 4필드만 | 변경 없음 |

## 4. 기능 요구사항 (FR-n)
- **FR-01 복원(유효 저장값)**: 저장 bounds 4필드가 유효(정수·`|좌표| ≤ 100_000`·크기 > 0)하면 `windows.create` 에 저장 `left/top/width/height` 를 **클램핑 없이 그대로** 전달한다. SidePanel workArea 와 교차하지 않아도 무시한다.
- **FR-02 무효·부재 시 폴백**: 저장값이 없거나(`loadWindowBounds` null) 무효면 기존 `clampWindowBounds` 결과(중앙 배치·최소 480×360·workArea 경계)로 폴백한다. 현재 동작과 동일해야 한다.
- **FR-03 순수 헬퍼**: `window-bounds.ts` 에 `restoreWindowBounds(saved: DetachedWindowBounds | null | undefined, workArea: DetachedWindowBounds): DetachedWindowBounds` 를 추가한다. 판정 규칙은 (a) `parseWindowBounds(saved)` 성공 (b) `width ≥ MIN_WINDOW_SIZE.width(480)` 및 `height ≥ MIN_WINDOW_SIZE.height(360)` 충족 시 saved 를 그대로 반환, 그 외에는 `clampWindowBounds(saved, workArea)` 로 위임한다. `clampWindowBounds` 는 export·현재 시그니처·현재 동작을 유지한다.
- **FR-04 생성 후 대조·보정**: 저장값을 클램핑 없이 사용한 경우에만 `windows.create` 성공 후 `get?.(popupWindowId)` 를 호출하고, 반환 bounds 가 (a) `parseWindowBounds` 로 유효하며 (b) 요청한 4필드와 다르면 **반환값을 실제 배치로 채택**하고 `saveWindowBounds` 로 저장한다(브라우저가 창을 옮긴 경우 — 예: 저장 모니터 분리). 저장은 여전히 4필드 단일 경로(`window-bounds.ts:101-110`)만 사용한다.
- **FR-05 실패 허용**: `get` 이 없거나(`undefined`), throw 하거나, 유효하지 않은 값을 반환하거나, 반환값이 요청과 같으면 요청 bounds 를 유지하고 저장하지 않는다. 이 실패는 창 열기 결과(`kind: 'ok'`)를 바꾸지 않는다.
- **FR-06 되끌기 금지(negative)**: `windows.update` 를 사용해 창을 SidePanel workArea 안으로 재배치하지 않는다. `update` 호출은 기존 포커스 용도(`detached-window.ts:52` 시그니처 `{focused}`)로만 제한한다.
- **FR-07 수명주기·검증 계약 불변**: 대상 탭당 창 1개 보장(`pendingOpens` 직렬화), registry 등록(`detached-window.ts:235-241`), `broadcast 'open'`(`:242`), sender 검증(`:144-169`), 에러코드 `WINDOW_CREATE_FAILED`·`INVALID_TAB`(`:227-233`), OPEN 처리 경로(`:323-344`)는 변경하지 않는다.
- **FR-08 저장·권한 불변**: storage 키는 `csspicker.layer3d.windowBounds` 하나, 값은 4필드만, 쓰기 호출 지점은 `saveWindowBounds` 하나로 유지한다. 권한은 정확히 `['sidePanel','activeTab','debugger','storage']` 4개를 유지하고 `system.display` 등 신규 권한을 추가하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 최소 변경**: `clampWindowBounds` 시그니처·동작·기존 테스트(`window-bounds.test.ts:17`·`:26`·`:32`·`:55`·`:75`)를 변경하지 않는다. 신규 코드는 헬퍼 1개 + 호출부 교체 + deps 1줄 + 테스트로 한정한다.
- **NFR-02 데이터 최소주의**: storage 에 저장되는 값은 4필드뿐이며(선행 NFR-02, INT-20261209-165952 `spec.md:99`), 스냅샷·DOM 은 여전히 저장하지 않는다.
- **NFR-03 권한 불변**: `packages/extension/scripts/verify-manifest.mjs:76-86` 의 정확히 4개 검사와 `packages/extension/wxt.config.ts:13` 을 그대로 통과해야 한다.
- **NFR-04 실패 격리**: 신규 I/O(`get`) 실패는 open 실패로 전파되지 않는다(`try/catch` 로 흡수, 저장 실패도 무시 — 기존 `:505` 패턴과 동일).
- **NFR-05 추가 지연 최소**: 신규 `windows.get` 호출은 저장값 복원 시에만 1회, `broadcast` 이전 또는 직후 1회로 제한한다(폴링·재시도 루프 없음). 창 열기 응답은 기존과 동일하게 1회 반환.
- **NFR-06 검증 가능성**: 모든 FR 은 `window-bounds.test.ts`(순수 함수) 또는 `detached-window.test.ts`(DI 모킹)로 결정적으로 검증 가능해야 하며, 브라우저 수동 검증 없이도 회귀를 잡을 수 있어야 한다.

## 6. 인터페이스 · 데이터 스키마
**확정(변경 대상)**
- `packages/extension/lib/layer-3d/window-bounds.ts` 신규 export:
  ```ts
  export const restoreWindowBounds = (
    saved: DetachedWindowBounds | null | undefined,
    workArea: DisplayWorkArea,
  ): DetachedWindowBounds;
  ```
  - 반환은 항상 `DetachedWindowBounds`(4필드 필수). 유효 저장값이면 `saved` 와 shallow-equal.
- `packages/extension/lib/background/detached-window.ts` `DetachedWindowDeps.windows` 확장(선택 메서드):
  ```ts
  get?: (windowId: number) => Promise<
    { readonly left?: number; readonly top?: number; readonly width?: number; readonly height?: number } | undefined
  >;
  ```
  - 기존 `getLastFocused?`(`:54`)와 동일한 선택(optional) 패턴을 따른다. `WindowBoundsLike`(`:33-39`) 재사용 가능.
- `packages/extension/entrypoints/background.ts` 배선:
  ```ts
  get: (windowId) => browser.windows.get(windowId),
  ```
  - `browser.windows.get` 은 현재 `packages/extension` 내 사용처 0건이며, `browser` 는 WXT 자동 import 전역(`wxt prepare` 가 생성하는 `.wxt/types/imports.d.ts`, 저장소 미커밋 생성물)이라 별도 import 없이 사용 가능하다. `windows` 권한은 이미 보유(4개 유지).

**확정(변경 없음 · 회귀 금지)**
- storage 키 `csspicker.layer3d.windowBounds`(`window-bounds.ts:8`) 및 값 스키마 `{left,top,width,height}`(전부 정수, `|좌표| ≤ 100_000`, 크기 > 0).
- `DetachedWindowWorkArea`(`packages/extension/lib/messages/types.ts:275-281`), `OpenDetached3DWindowPayload`(`:283-288`), 메시지 타입 상수(`:43-46`), `parseOpenDetached3DWindow`(`packages/extension/lib/messages/schemas.ts:632-652`).
- 응답 형태 `{ kind: 'ok', popupWindowId, reused }` / `{ kind: 'error', code }`(`detached-window.ts:199-254`).
- `packages/shared` 계약: 변경 없음. bounds/workArea 타입은 extension 로컬(`window-bounds.ts:15-22`)이므로 shared 선갱신 절차 불필요.

**초안(구현 재량)**
- 후처리 함수 이름·형태(예: `createWindow` 내 인라인 블록 또는 `reconcileCreatedBounds(deps, popupWindowId, requested)` 내부 헬퍼)는 비공개 함수로 두고 export 하지 않는다.

## 7. 예외 · 엣지 케이스
| # | 상황 | 기대 동작 |
| :--- | :--- | :--- |
| E-01 | 저장 bounds 없음(`null`) | FR-02 폴백: 중앙 배치·1120×760·최소 480×360·workArea 경계 |
| E-02 | 저장 좌표 비정수·NaN·절대값 100_000 초과 | 무효로 판정 → FR-02 폴백 |
| E-03 | 저장 크기 0·음수·480×360 미만 | `restoreWindowBounds` 는 폴백(클램핑) 경로로 위임, 최소 480×360 보장 |
| E-04 | 저장 위치가 다른 모니터(workArea 밖)이고 그 모니터가 살아 있음 | 클램핑 없이 그대로 복원(FR-01). `get` 결과가 요청과 같으면 저장 없음 |
| E-05 | 저장 모니터가 분리되어 브라우저가 창을 다른 위치로 옮김 | `get` 반환값을 채택하고 `saveWindowBounds` 로 1회 저장(FR-04) |
| E-06 | `deps.windows.get` 미주입(테스트·구형 deps) | 검증 생략, 요청 bounds 유지, open 성공(FR-05) |
| E-07 | `get` throw(창이 이미 닫힘 등) | 예외 흡수, 요청 bounds 유지, open 성공 |
| E-08 | `get` 이 `undefined`/부분 필드/무효값 반환 | `parseWindowBounds` 실패로 간주 → 저장하지 않고 요청 bounds 유지 |
| E-09 | `get` 반환값이 요청과 동일 | 저장 호출 없음(불필요 쓰기 금지) |
| E-10 | `get` 자체는 성공하나 반환값이 화면 밖 | 이번 범위에서는 추가 클램핑 루프를 돌지 않는다(가짜 보정 금지·되끌기 금지, FR-06). 값만 저장 |
| E-11 | storage 읽기 throw | 기존과 동일하게 `saved = null` 로 폴백(`:206-211`) |
| E-12 | workArea 미전달·무효 | 기존과 동일하게 `getLastFocused` → 실패 시 `FALLBACK_WORK_AREA {0,0,0,0}`(`:193`) |
| E-13 | `windows.create` 가 id 미반환/throw | 기존과 동일하게 `WINDOW_CREATE_FAILED`(`:227-233`), 후처리 미실행 |
| E-14 | 같은 탭에 중복 OPEN | 기존 `pendingOpens` 직렬화·기존 창 포커스 유지(`:256-289`) |
| E-15 | 후처리 저장 실패 | 무시(창은 이미 열림), 에러코드 변경 없음 |

## 8. 수용 기준 (AC-n)
- **AC-01**: 저장 bounds `{left: 2000, top: 100, width: 900, height: 700}` + SidePanel workArea `{left:0,top:0,width:1440,height:900}` 로 open 하면 `windows.create` 인자가 `left: 2000, top: 100, width: 900, height: 700` 이다(클램핑 없음).
- **AC-02**: 저장 bounds 부재 시 `windows.create` 인자가 workArea 중앙 배치 + 1120×760 이고, workArea 가 480×360 보다 작으면 최소 480×360 이다.
- **AC-03**: 저장 좌표 `5000`(workArea 폭 1440)이라도 `restoreWindowBounds` 는 `5000` 을 유지하고, 저장값이 무효일 때만 `clampWindowBounds` 와 동일 결과를 낸다(헬퍼 단위 테스트).
- **AC-04**: `get` 이 요청과 다른 유효 bounds(`{left: 100, top: 100, width: 900, height: 700}`)를 반환하면 `saveWindowBounds` 가 그 값으로 1회 호출되고 storage 값이 갱신된다.
- **AC-05**: `get` 미주입·throw·무효값 각각에서 open 결과가 `kind: 'ok'` 이고 저장 호출이 0회다.
- **AC-06**: `windows.update` 호출 인자에 `left/top/width/height` 가 포함되지 않는다(포커스 전용 계약 유지).
- **AC-07**: storage 에 저장된 키는 `csspicker.layer3d.windowBounds` 1개이고 값 키는 정확히 `left/top/width/height` 4개다(`detached-window.test.ts:346-362` 기존 단언 유지).
- **AC-08**: `node scripts/verify-manifest.mjs` 가 통과해 권한이 정확히 `['sidePanel','activeTab','debugger','storage']` 4개이며, `system.display` 등 추가 권한이 없다.
- **AC-09**: `detached-window.test.ts:364` 케이스가 새 동작(저장값 유지)으로 갱신되고, 동일 탭 중복 OPEN 시 창 1개·기존 창 포커스 동작이 유지된다.

## 9. 가정과 리스크
**가정**
- A-01: `browser.windows.get` 은 `windows` 권한으로 동작하며 별도 권한이 필요 없다(`packages/extension` 내 사용처 0건, 신규 도입).
- A-02: Chrome 이 저장 좌표를 화면 밖으로 판단하면 `create` 단계에서 스스로 재배치하고, 그 결과는 `windows.get` 으로 관측 가능하다.
- A-03: `parseWindowBounds` 의 `MAX_ABS_COORDINATE 100_000`(`window-bounds.ts:13`) 상한이 다중 모니터 좌표(음수 포함)를 충분히 수용한다.
- A-04: 저장값 유효성 판정에 "현재 모니터 존재 여부"는 포함하지 않는다(권한 없이 알 수 없음 — 정책 B 의 전제).

**리스크**
- R-01: 브라우저가 `get` 시점에 아직 최종 배치를 확정하지 않아 반환값이 요청과 같게 나올 수 있다 → 이 경우 저장 생략(무해). 사용자 체감은 "복원됨".
- R-02: 최소 크기 미만 저장값을 그대로 넘기면 브라우저가 자체 보정할 수 있어, 헬퍼에서 `MIN_WINDOW_SIZE` 미만을 폴백으로 보내 결정성을 확보한다(E-03).
- R-03: `get` 호출 1회 추가로 open 응답이 미세하게 지연될 수 있다 → `broadcast`/응답 순서를 유지하고 실패를 흡수해 체감 회귀를 막는다(NFR-05).
- R-04: `detached-window.test.ts:364` 기존 단언이 "클램핑" 을 고정하고 있어 미갱신 시 테스트가 실패한다 → S4 에서 명시적으로 갱신 대상에 포함.
- R-05: 선행 브랜치(`d19919d`, INT-20261206-005147)가 main 미머지 상태이므로 착수 시 `window-bounds.ts`/`detached-window.ts` 라인 드리프트 가능 → 구현 착수 직후 `경로:라인` 재확인(재실존 ±0 확인은 본 문서 작성 시점 기준).

- 라인 참조 정합화(2026-10-12 아님 — 2026-12-10): 구현 반영으로 시프트된 `경로:라인` 87건을 실측값으로 갱신(FR/AC 의미 변경 0건).

**인계 충실성 11범주 대조표**
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:`(`intent.md:35-36`) | §1(원 요구 출처·정책) | §2(S1 이전 맥락) | 반영 |
| ② 문제·영향 | `## 문제`(`intent.md:14-15`) | §1·§2 | §5(R-04·R-05) | 반영 |
| ③ 제안 결과 | `## 제안 결과`(`intent.md:18-19`) | §4(FR-01·FR-02)·§8(AC-01~AC-03) | §3(T-01 매핑) | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향`(`intent.md:22-25`) + `- 참조:`(`:41-43`) | §3(전체 표) | §2(S1~S5 파일 지정) | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(`intent.md:28-32`) | §5(NFR-02·NFR-03)·§7(E-15) | §5(리스크·파급) | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`(`intent.md:37`)·`- D-04:`(`:40`) | §9(A-04·정책 B) | §5(정책 고정·재개방 금지) | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`(`intent.md:44`) | §2(Out-of-scope) | §5(형제 intent 경계) | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안`(`intent.md:37`)·`- D-04:`(`:40`) | §6(초안 구분)·§7(E-10) | §5(폐기 대안 A/C 미채택) | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:`(`intent.md:45`) | §5(NFR-06)·§9(R-05) | §2(S5 명령)·§4(DoD) | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`intent.md:49-50`)·`## 제약` | §9(A-01~A-04)·§10 | §5(R-01~R-03) | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`(`intent.md:46`) | §1(인계 절)·§9(모의 독해) | §3(T-01)·§6(실행 흐름) | 반영 |

- 6요소 인계 확인: 원 요구 / `D-n` / `경로:라인` / 범위 밖·전제 / 환경·재현 / 인계 지시 — 6/6 반영.
- 모의 독해 판정: **통과** — 새 세션이 본 spec/plan 만으로 대상 파일·변경 지점·FR/AC·검증 명령(`pnpm --filter @csspicker/extension test`·`typecheck`·`build`)을 재구성해 실행 가능하며, 남은 판단(후처리 함수 배치)은 §6 "초안" 범위 내 구현 재량이다.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
