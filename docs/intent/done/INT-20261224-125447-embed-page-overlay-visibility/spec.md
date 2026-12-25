# Spec: 페이지 오버레이 하이라이트·레이어 메뉴 식별성 개선
- Intent: [INT-20261224-125447](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T12:54:47+09:00

> 코드 근거 기준은 HEAD `93aa0ee`(INT-20261224-223232 반영 후)다. "hover 박스"는 Pick 중 포인터를 따라다니는 하이라이트, "선택 박스"는 선택을 확정한 뒤 남는 하이라이트, "층 메뉴"는 우클릭으로 여는 층 목록(layer-menu)이다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 설계 결정(§9)이다. 근거는 코드 읽기이며, 브라우저 동작은 `plan.md` Step 6에서 확인한다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "미점검 화면도 조사해서 추가 intent 등록해줘" (출처: 대화 요청)
- **문제**: 하이라이트가 배경색에 따라 잘 보이지 않고, hover와 선택이 구분되지 않는다. 긴 라벨은 잘리고, 층 메뉴는 키보드로 이동할 때 현재 항목이 표시되지 않는다. embed로 요소를 고르는 사용자 전체(키보드 사용자 포함)가 영향을 받는다.
- **현재 동작**: 선택을 확정하면 하이라이트가 사라진다(`packages/embed/lib/overlay/controller.ts:571` `deps.highlight.hide();`). 확정 뒤에 보이는 박스는 Breadcrumb 층을 클릭할 때 뜨는 것뿐이고, 스크롤을 따라가지 않는다.
- **해결**: 하이라이트를 hover용과 선택용 2개로 나누고, 선택 박스는 확정 후에도 남아 요소를 따라가게 한다. 대비 외곽선, 라벨 줄바꿈, 층 메뉴 focus 표시를 더한다.
- **다음 단계**: `plan.md` Step 1부터 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 하이라이트 대비 외곽선, hover·선택 구분, 선택 박스 유지와 위치 추적.
- 라벨 크기·줄바꿈·화면 안 배치.
- 층 메뉴 항목의 focus 표시.
- 선택 박스를 지우기 위한 `InspectorPanel.tsx`의 메시지 전송 2곳(모양 변경 없음).
### Out-of-scope
- 패널 내부 컴포넌트의 모양(INT-20261224-125448·INT-20261224-125449), drop-indicator 변경.
- 디자인 토큰 전면 개편, 레이아웃 구조 변경.
- 라벨에 담는 클래스 수(현재 최대 2개). 이번에는 라벨 문자열이 잘리지 않게만 한다.
- 층 메뉴를 열 때 첫 항목으로 focus 이동, 방향키 이동, focus 시 페이지 하이라이트 연동. 후속 후보로 남긴다.
- 패널 키보드 접근성(INT-20261224-130821).

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (13개 파일)
| 파일 | 현재 근거 | 변경 |
| :--- | :--- | :--- |
| `packages/embed/lib/overlay/highlight.ts` | `:16` `BOX_STYLE`, `:26` `LABEL_STYLE`, `:47` `createHighlight`, `:67` 라벨 위치 | `variant` 인자, 외곽선, 라벨 줄바꿈·배치 |
| `packages/embed/lib/overlay/layer-menu.ts` | `:55` `ITEM_STYLE`, `:134`·`:141` hover 리스너 | `focus`·`blur` 외곽선 |
| `packages/embed/lib/overlay/selection-highlight.ts` | 없음 | 신규. 선택 박스 추적 |
| `packages/embed/lib/overlay/controller.ts` | `:84` `defaultLabelOf`, `:357` 주석 | `export` 추가, 주석 1줄 정정(S-7) |
| `packages/embed/lib/messages/install-content.ts` | §6 (c) | 선택 박스 생성·연결 |
| `packages/embed/embed/InspectorPanel.tsx` | `:317` `sendHighlight2D`, `:417-428` Breadcrumb 결과 처리 | 해제 메시지 전송 2곳 |
| `packages/embed/lib/overlay/highlight.test.ts` | `:10`·`:27`·`:35` 기존 3건 | 사례 추가 |
| `packages/embed/lib/overlay/layer-menu.test.ts` | 스타일 단언 없음 | 사례 추가 |
| `packages/embed/lib/overlay/selection-highlight.test.ts` | 없음 | 신규 |
| `packages/embed/lib/messages/install-content.test.ts` | `:536` `[data-cp-highlight]` | 선택자를 `[data-cp-highlight="selected"]`로 수정, 사례 추가 |
| `packages/embed/embed/InspectorPanel.test.tsx` | - | 사례 추가 |
| `e2e/tests/ui/layer-cycling.spec.ts` | `:64-74` 첫 박스의 표시 여부 확인 | 선택 박스 라벨 확인으로 수정, 사례 추가 |
| `e2e/tests/ui/pick-panel-passthrough.spec.ts` | `:80` `page.locator('[data-cp-highlight]')` | `[data-cp-highlight="hover"]`로 수정 |

intent의 모듈 목록에 없는 제품 파일은 `selection-highlight.ts`·`controller.ts`·`InspectorPanel.tsx` 3개다. 제안 결과 ②에 필요하다.

### 현재 하이라이트 흐름
- 생성: `packages/embed/lib/messages/install-content.ts:200` `const activeHighlight = createHighlight(deps.doc, host.shadow);`. 1개를 Pick 컨트롤러(`:231`)와 Breadcrumb(`:751-762`)이 함께 쓴다.
- hover: `packages/embed/lib/overlay/controller.ts:261` `updateHover` → `:288` `show`. 층 이동은 `:335` `stepLayer` → `:349`, 층 메뉴 hover는 `:220` `onHover` → `:225`.
- 패널 위 정리: `packages/embed/lib/overlay/controller.ts:356-364`가 패널에 들어갈 때 1회 `clearHover()`(`:254`)를 부른다.
- 선택 확정: 같은 파일 `:469`·`:478`·`:487`(`onClick`), `:233`(층 메뉴 `onSelect`)에서 `controller.disable()` 후 `onPick`. `disable`은 `:561`이다. Esc 취소도 `:501`에서 `disable`을 부른다.
- 스크롤·리사이즈: `:522` `onScrollOrResize`는 Pick 중에만 동작한다.
- Breadcrumb: `packages/embed/embed/InspectorPanel.tsx:427`이 rect를 보낸다. 층이 화면 밖이면 아무것도 보내지 않으며, 해제(`nodeId: null`)를 보내는 호출은 없다.
- 확정 처리 순서: `onPick` → `packages/embed/embed/session.ts:49` `requestPick` → `runPick` → `:61` `features?.onPickResult(result);`가 동기로 이어진다.

### 변경하지 않지만 관련된 코드
- 요소 찾기 재사용: `packages/embed/lib/pick/layer-selection.ts:63` `resolveLayerTarget`. 실제 선택 경로인 `packages/embed/lib/pick/run-pick.ts:109`도 쓴다.
- 자기 UI 판정 재사용: `packages/embed/lib/overlay/pick-guard.ts:13` `isOwnOverlayElement`.
- 외곽선 선례: `packages/embed/lib/overlay/drop-indicator.ts:27-29`. `'background: #2563eb'`, `'border-radius: 2px'`, `'box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.85)'`.
- 마우스를 받지 않는 호스트: `packages/embed/lib/overlay/host.ts:16` `'pointer-events: none'`.
- 패널은 오버레이보다 나중에 붙는다: `packages/embed/embed/embed-app.tsx:78`(세션 생성), `:90`(패널 추가). z-index는 같다(`:36`).
- 첫 `[data-cp-highlight]`를 hover로 읽는 e2e: `e2e/support/ui.ts:85`, `e2e/tests/ui/layer-cycling.spec.ts:16`·`:23`, `e2e/tests/ui/pick-panel-passthrough.spec.ts:30`.
- 데이터·API: (해당 사항 없음). 메시지 형식과 `packages/shared`는 바꾸지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-1** (제안 ①): 하이라이트에 흰색 대비 외곽선을 두어 배경색과 무관하게 식별된다.
- **FR-2** (제안 ②): hover와 선택을 선 종류·두께·문구·색으로 구분한다.
- **FR-3** (제안 ②): 확정 후 선택 박스가 남고 스크롤·리사이즈·요소 크기 변화·프리뷰·DOM 이동을 따라간다.
- **FR-4** (제안 ②): 선택 박스는 새 선택을 확정하면 교체되고, 요소 분리·Pick 실패·패널 접기·정리 시 사라진다.
- **FR-5** (제안 ③): 라벨은 12px이며 잘리지 않고 전체가 보인다.
- **FR-6** (제안 ③): 라벨이 화면 안에 놓인다.
- **FR-7** (제안 ④): 층 메뉴 항목의 focus가 보이고 hover 표시와 공존한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (격리)**: Shadow DOM 인라인 스타일을 유지한다. `<style>`, 페이지 DOM 쓰기, `innerHTML`을 추가하지 않는다.
- **NFR-2 (비간섭)**: 박스·라벨은 `pointer-events: none`을 유지하고 페이지 focus를 옮기지 않는다.
- **NFR-3 (성능)**: 선택 박스가 없으면 추가 리스너는 0개다. 위치 갱신은 프레임당 최대 1회다.
- **NFR-4 (번들·의존성)**: 번들은 583,680B(`570 * 1024`, `packages/embed/scripts/build-embed.mjs:18`) 미만이어야 한다. 현재 565,473B, 여유 18,207B다. 신규 의존성은 없다.

## 6. 인터페이스 · 데이터 스키마
데이터 스키마 변경은 없다. 아래는 embed 내부 인터페이스다(확정, 실행 검증 전).

**(a) 타입과 생성 함수**
```ts
// highlight.ts — Highlight 타입(show/hide/destroy)은 그대로
export type HighlightVariant = 'hover' | 'selected';
export const createHighlight = (
  doc: Document,
  shadow: ShadowRoot,
  variant: HighlightVariant = 'hover',
): Highlight

// selection-highlight.ts (신규)
export type SelectionHighlight = {
  track(element: Element): void;                      // 요소 추적
  showRect(rect: HighlightRect, label: string): void; // Breadcrumb(요소 없음)
  refresh(): void;                                    // 프레임당 1회로 합쳐 재측정
  hide(): void;                                       // 추적·리스너 해제
  destroy(): void;
};
export const createSelectionHighlight = (
  doc: Document,
  highlight: Highlight,
): SelectionHighlight
```
- 박스는 `data-cp-highlight="hover|selected"`, 라벨은 `data-cp-highlight-label="hover|selected"`를 갖는다.
- **hover를 먼저 생성한다.** 기존 e2e가 첫 `[data-cp-highlight]`를 hover로 읽는다.

**(b) `selection-highlight.ts` 동작**
- `track`: 요소를 보관하고 `getBoundingClientRect`로 표시한다. 라벨은 `defaultLabelOf(element, rect)`다.
- 표시 중에만 `doc`의 `scroll`(capture, passive), `defaultView`의 `resize`, 요소의 `ResizeObserver`를 붙이고 `hide`에서 모두 뗀다. `ResizeObserver`가 없으면 건너뛴다.
- `refresh`: 요소가 `isConnected === false`면 `hide`한다. rect만 있는 상태면 아무것도 하지 않는다.
- rect만 있는 상태에서 scroll·resize가 오면 `hide`한다.
- 상시 rAF 루프는 쓰지 않는다.

**(c) `install-content.ts` 연결**
| 현재 위치 | 변경 |
| :--- | :--- |
| `:150`·`:200` 부근 | hover 다음에 `createHighlight(doc, shadow, 'selected')`와 `createSelectionHighlight` 생성 |
| `:235` `onPick` | `deps.requestPick`(`:242`) 전에 `resolveLayerTarget({ selection: selection ?? { source: 'chain', index: 0 }, point }, { doc: deps.doc, isExcluded: isOwnOverlayElement })`. ok면 `track`, 아니면 `hide` |
| `:768` `onPickResult` | `!payload.ok`이면 `hide` 후 return |
| `:751` `HIGHLIGHT_2D_NODE` | 대상을 hover에서 선택 박스로 바꾼다. null이면 `hide`, 아니면 `showRect` |
| `:765` `handleMessage` | dispatch 뒤 `refresh` |
| `:209` DOM 이동 `onCommit` | `refresh` |
| `:649` `PREVIEW_CLEAR` | `hide` |
| `:779` `destroy` | 선택 박스 `destroy` |

**(d) `InspectorPanel.tsx` 연결**
- `:417-428`: 층이 화면 밖이면 `sendHighlight2D(null)`을 보낸다.
- `open`이 false가 되면 `sendHighlight2D(null)`을 보내는 effect를 추가한다. 다시 열어도 박스를 복원하지 않는다. `sendHighlight2D`는 `:299` effect 안의 지역 함수라 밖으로 꺼낸다.

**(e) 시각 사양**
| 항목 | hover | selected |
| :--- | :--- | :--- |
| 테두리 | `2px dashed #2563eb` | `3px solid #c2410c` |
| 배경 | `rgba(37, 99, 235, 0.08)` 유지 | `transparent` |
| 대비 외곽선 | `box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.85)` | 같음 |
| 라벨 배경·글자 | `#1d4ed8`·`#ffffff` | `#c2410c`·`#ffffff` |
| 라벨 문구 | 기존 그대로 | `선택됨 · ` 접두 |
| 겹침 | 박스·라벨 `z-index: 1`(위) | 없음 |

- 박스·라벨에 `top: 0`, `left: 0`을 추가한다(`packages/embed/lib/overlay/drop-indicator.ts:23-24`와 같음).
- 라벨 글꼴은 `12px/1.4`(글꼴 종류 유지)다. `overflow: hidden`·`text-overflow: ellipsis`·`white-space: nowrap`을 없애고 `white-space: normal`, `overflow-wrap: anywhere`, `box-sizing: border-box`, `max-width: min(480px, calc(100vw - 8px))`를 쓴다.
- 층 메뉴 focus: `outline: 2px solid #93c5fd`, `outline-offset: -2px`. blur와 `ITEM_STYLE` 기본값은 `outline: none`이다. hover 배경(`:138`·`:142`)은 그대로 둔다.

**(f) 라벨 위치** — 문구를 넣은 뒤 `offsetWidth`(w)·`offsetHeight`(h)를 측정한다. 여백은 4px다.
1. x = `clamp(rect.x, 4, innerWidth - w - 4)`. 하한 4를 우선한다.
2. 위: `rect.y - h - 4 >= 4`이면 `rect.y - h - 4`.
3. 아래: `rect.y + rect.height + 4 + h <= innerHeight - 4`이면 `rect.y + rect.height + 4`.
4. 둘 다 안 되면 요소 안쪽 위: `max(rect.y, 0) + 4`.

## 7. 예외 · 엣지 케이스
1. **새 Pick의 hover 중, Esc 취소 후**: 패널의 선택이 유지되므로 선택 박스도 유지한다.
2. **Pick 중 포인터가 패널로 들어감**: hover 박스만 사라지고 선택 박스는 남는다.
3. **Pick 중 패널 접기**: Pick은 유지되고 선택 박스만 사라진다.
4. **선택 요소가 페이지에서 제거됨**: 다음 `refresh`·스크롤·리사이즈 때 숨긴다.
5. **Breadcrumb 층 박스**: 요소 참조가 없어 스크롤·리사이즈 때 숨긴다. 틀린 위치를 보이는 것보다 낫다.
6. **Pick 실패**: 먼저 띄운 선택 박스를 숨긴다. 결과가 동기로 오므로 표시 순서를 바꾸면 실패 때 박스가 남는다.
7. **크기 0 요소**: 기존 규칙대로 숨긴다(`packages/embed/lib/overlay/highlight.ts:73`).
8. **페이지 전체를 선택**: 바깥 외곽선은 화면 밖이지만 테두리는 안쪽이라 보인다.
9. **라벨이 화면보다 큼**: 왼쪽·위쪽을 우선해 보인다.
10. **층 메뉴에서 hover와 focus가 다른 항목에 있음**: 배경과 외곽선으로 각각 표시한다.

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1): 흰색·`#0f172a`·`#2563eb`·`#c2410c` 배경에서 두 박스가 식별된다(브라우저 스크린샷).
- **AC-2** (FR-1, FR-2): hover는 `2px dashed`, 선택은 `3px solid`이고 둘 다 대비 외곽선이 있다. 선택 라벨은 `선택됨 · `으로 시작한다.
- **AC-3** (FR-3): 확정 직후 선택 박스는 보이고 hover 박스는 숨겨진다. 스크롤 후 선택 박스가 요소 rect와 ±1px 안에서 일치한다.
- **AC-4** (FR-4): 요소 제거·Pick 실패·패널 접기·`destroy` 후 선택 박스가 보이지 않는다.
- **AC-5** (FR-4): 새 Pick의 hover 중, 패널 진입 시, Esc 후에 선택 박스가 유지된다.
- **AC-6** (FR-5): 480px보다 긴 라벨도 전체 문구가 보인다(`scrollWidth <= clientWidth`).
- **AC-7** (FR-6): 화면 네 모서리 요소에서 라벨이 viewport 안에 있다(라벨이 화면보다 큰 경우 제외).
- **AC-8** (FR-7): focus 항목에 `2px solid #93c5fd` 외곽선이 보이고, 다른 항목의 hover 배경과 함께 표시된다.
- **AC-9** (NFR-1~NFR-4): `plan.md` §4의 명령이 합격 기준을 충족하고 번들이 583,680B 미만이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 기존 3개 intent(INT-20261224-124452·INT-20261224-124453·INT-20261224-124920)가 다루지 않는 화면을 3개 intent로 추가한다. 디자인 토큰 전면 개편·레이아웃 구조 변경은 제외한다. 근거: 사용자 지시 2026-12-24와 조사 결과. 폐기 대안: INT-20261224-124920에 병합(범위 과대·검증 결합).
- **D-02**: 당시에는 intent 등록만 하고 구현은 spec/plan 뒤로 미룬다. 근거: 사용자 지시. 폐기 대안: 즉시 구현. 이후 사용자가 구현을 지시해 이 문서로 착수한다.
- **D-03**: 페이지 오버레이 식별성만 단독으로 분리한다(그룹 1/3). 근거: 독립 결과, 영향 경계(`lib/overlay` vs 패널 컴포넌트), 의존 0, 독립 검증. 폐기 대안: 단일 intent로 묶음.

### 명세 단계 설계 결정
- **S-1**: 하이라이트 인스턴스를 hover·선택 2개로 나눈다. 폐기 대안: 1개의 색만 바꿈(새 Pick의 hover가 선택 박스를 덮어씀).
- **S-2**: 선택 요소는 `resolveLayerTarget`으로 찾는다. 근거: 실제 선택 경로와 같은 규칙이다. 폐기 대안: `data-cp-mount` 토큰(컴포넌트의 첫 호스트 요소에 붙어(`packages/embed/lib/main-world/stamp.ts:45`) 실제 선택 요소와 다를 수 있음).
- **S-3**: 라벨은 줄바꿈으로 전체를 보인다. 폐기 대안: `title` 툴팁(라벨과 호스트가 `pointer-events: none`이라 동작하지 않고, 켜면 페이지 클릭을 가로챔).
- **S-4**: 층 메뉴 focus는 `focus`·`blur` 리스너로 표시한다. 근거: 인라인 스타일로는 `:focus-visible`을 쓸 수 없다. 외곽선은 메뉴 스크롤 영역에 잘리지 않게 안쪽에 둔다.
- **S-5**: 선택 박스 배경은 투명으로 한다. 근거: 편집 중인 색을 가리지 않는다.
- **S-6**: 색 외에 선 종류·두께·문구로도 구분한다. 흰색 대비는 `#2563eb` 5.17:1, `#c2410c` 5.18:1, `#1d4ed8` 6.70:1이다(계산값). 선과 외곽선의 명암 차가 커서 배경색과 무관하게 한쪽은 보인다.
- **S-7**: `controller.ts:357` 주석("매번 hide 하면 Breadcrumb 강조까지 지워진다")은 인스턴스 분리 후 사실이 아니므로 1줄만 고친다. 1회 정리 동작은 그대로 둔다.

### INT-20261224-223232 변경과의 충돌 확인
**설계를 바꿀 충돌은 없다.** 반영한 차이는 다음과 같다.
| 확인 항목 | 결과 |
| :--- | :--- |
| 패널 진입 시 hover 정리(`packages/embed/lib/overlay/controller.ts:356-364`) | 충돌 없음. `deps.highlight`는 hover 인스턴스만 가리키므로 선택 박스는 지워지지 않는다 |
| 하이라이트 공유 | 223232는 Breadcrumb과의 공유를 전제로 1회만 정리한다. 분리하면 공유가 사라지고 코드는 그대로 동작한다. 주석만 낡는다(S-7) |
| Pick 중 패널 클릭 통과(`:452-454`) | 충돌 없음. 이제 Pick 중에도 Breadcrumb 클릭과 패널 접기가 실행되므로 §7-3을 추가했다 |
| 223232가 추가한 e2e `e2e/tests/ui/pick-panel-passthrough.spec.ts:80` | **수정 필요.** `[data-cp-highlight]`가 2개가 되어 Playwright strict mode 위반으로 실패한다. hover 선택자로 바꾼다 |
| 223232가 추가한 단위 테스트 | 영향 없음. 하이라이트 대역을 쓰고 시그니처가 그대로다 |

### intent 기록과 현재의 차이 (intent.md의 해당 기록은 수정하지 않음)
- `install-content.ts:192` `createHighlight` 호출은 현재 `:200`이다.
- `InspectorPanel.tsx`의 raw `<button>` 771·787·1040은 현재 787·803·1057이다(범위 밖 배경 정보).
- 작은·옅은 글자 사용 26건은 현재 25건이다(범위 밖 배경 정보). raw `<input>` 6개와 `focus:`/`focus-visible:` 0건은 그대로다.
- `highlight.ts`·`layer-menu.ts`·`drop-indicator.ts` 인용은 모두 유효하다. 단 `drop-indicator.ts:28`은 `'border-radius: 2px'`다.
- "focus 스타일 없음"은 자체 스타일이 없다는 뜻이다. `outline: none`도 없어 브라우저 기본 링은 나올 수 있다(미확인).

### 환경·재현
- 집계 대상은 `packages/embed/{embed,components,lib}/**/*.tsx`(test·`components/ui` 제외)다.
- 재현: Pick을 켜고 페이지 요소를 hover한 뒤 클릭하면 하이라이트가 사라진다. 우클릭으로 층 메뉴를 열고 Tab으로 이동하면 자체 focus 표시가 없다.
- pnpm 모노레포. 기본 검증은 `pnpm --filter @csspicker/embed test`이며 전체 명령은 `plan.md` §4에 있다.

### 가정·미확인
- 번들 증가량은 약 1.5~2.5KB로 추정한다.
- 층 메뉴가 문서 끝에 있어 Tab을 많이 눌러야 할 수 있다.
- `ResizeObserver`의 happy-dom 동작은 확인하지 않았다. 테스트는 스텁을 쓴다.
- 패널이 오버레이 위에 그려지는지는 코드의 추가 순서로만 판단했다. 브라우저에서 확인한다.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 선택 박스·라벨이 편집 중 주변을 가린다 | 중간 | 배경 투명, 패널을 접으면 숨김. 거슬리면 라벨만 숨기는 후속 검토 |
| R-2 | 위치만 바뀌는 변화(형제 증감, 위치 transition)는 다음 스크롤·메시지까지 어긋날 수 있다 | 낮음 | 알려진 한계로 둔다 |
| R-3 | hover마다 라벨 크기 측정이 추가된다 | 낮음 | hover는 이미 rAF로 묶여 있다 |
| R-4 | 하이라이트가 2개가 되어 첫 요소나 단일 요소를 가정한 테스트가 깨진다 | 중간 | hover를 먼저 생성하고, §3의 테스트 3곳을 수정 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` ①~④ | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3·§9(정정) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5 | §4·§5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정, `## 미해결 질문`(없음) | §6(확정)·§9·§10 | §2(Step 6)·§5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`·`- 관련 intent:` | §1·§2 | §2·§3 | 기록 |

- **새 세션 모의 독해**: 통과. 인터페이스, 연결 위치, 시각 수치, 테스트 사례, 검증 명령이 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
