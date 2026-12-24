# Spec: Pick 중 패널 클릭이 뒤 페이지 요소를 선택하는 문제 수정
- Intent: [INT-20261224-223232](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T22:32:44+09:00

> 코드 근거 기준은 HEAD `06d96d3`다. "자기 UI"는 `data-cp-overlay`가 붙은 패널·오버레이 호스트와 그 내부, "층 메뉴"는 페이지에서 우클릭하면 열리는 층 목록, "패널 입력란"은 패널 안의 `input`·`textarea`·`select`다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 설계 결정(§9)이다. 브라우저 동작 서술은 코드와 DOM 표준에 근거하며, 실제 재현은 `plan.md` Step 1에서 확인한다.

## 1. 개요
- **원 요구**: "'Pick 끄기' 클릭 현상: 데몬 없는 페이지에서 'Pick 끄기'를 누르면 '선택한 요소' 영역이 나타납니다. 이번 변경 전에도 같았고, 원인은 조사하지 않았습니다." (출처: 대화 요청 2026-12-24)
- **문제**: Pick 중 패널을 클릭하면 버튼이 실행되지 않고 패널 뒤 페이지 요소가 선택된다. Space/Enter로 누르면 좌표 (0,0)의 요소가 선택된다. Pick 중에 패널을 조작하는 모든 embed 사용자가 영향을 받는다.
- **원인**: `controller.ts`의 `onClick`이 이벤트 출처를 보지 않고 document 캡처 단계에서 전파를 끊는다(`:422-423`). 그래서 버튼 `onClick`까지 이벤트가 닿지 않고, 이어서 좌표로 대상을 찾을 때 자기 UI를 건너뛰어 뒤 요소를 고른다.
- **해결**: 자기 UI에서 온 이벤트는 가로채지 않고 통과시킨다. 판정에는 기존 `isOwnOverlayElement`를 재사용한다.
- **다음 단계**: `plan.md` Step 1(재현 확인)부터 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `controller.ts`의 `onClick`·`onPointerMove`·`onContextMenu`·`onKeyDown`에 자기 UI 판정 적용.
- 단위 테스트 추가, 실제 마우스·키보드를 쓰는 e2e 추가.
### Out-of-scope
- DOM 이동 컨트롤러(같은 문제 없음, 코드 근거), Pick 버튼 모양.
- `onWheel`(Alt+휠). D-03 대상이 아니다.
- 패널에서 누르고 페이지에서 떼는 경우의 Pick. 기존 동작을 유지한다.
- INT-20261224-223231(번들 여유 확보). 같은 요청에서 나온 선행 작업이며 완료됐다.

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (3개 파일)
| 파일 | 현재 근거 | 변경 |
| :--- | :--- | :--- |
| `packages/embed/lib/overlay/controller.ts` | `:66` 모듈 상수, `:112` `isExcluded` | 상수 1개, 판정 헬퍼 2개 추가 |
| 〃 | `:239` `updateHover`의 null 분기 `:253-256` | `clearHover()`로 추출 |
| 〃 | `:333` `onPointerMove`, `:367` `onContextMenu`, `:408-455` `onClick`, `:457` `onKeyDown` | 자기 UI 분기 추가 |
| `packages/embed/lib/overlay/controller.test.ts` | `packages/embed/lib/overlay/controller.test.ts:156` `never picks its own elements`는 패널 뒤에 페이지 요소가 있는 경우를 다루지 않음 | U-1~U-10 추가(기존 테스트 무수정) |
| `e2e/tests/ui/pick-panel-passthrough.spec.ts` | 없음 | 신규, E-1~E-7 |

### 변경하지 않지만 관련된 코드
- 리스너 등록: `packages/embed/lib/overlay/controller.ts:497-503`. document 캡처에 `pointermove`·`click`·`keydown`·`wheel`·`contextmenu`·`scroll`, window에 `resize`. pointerdown·mousedown 리스너는 없어 포커스 이동은 지금도 정상이다.
- 원인 위치: `packages/embed/lib/overlay/controller.ts:408-455` `onClick`. 대상 찾기는 같은 파일 `:158` `targetAt`, Escape 분기는 `:461`.
- 자기 UI 판정: `packages/embed/lib/overlay/pick-guard.ts:13` `isOwnOverlayElement`. 패널 호스트 표시는 `packages/embed/embed/embed-app.tsx:82`.
- 층 메뉴 내부 판정: `packages/embed/lib/overlay/layer-menu.ts:188` `containsEvent`.
- 'Pick 끄기' 경로: `packages/embed/embed/InspectorPanel.tsx:605-626` `togglePick` → `packages/embed/embed/direct-runtime.ts:32` → `packages/embed/lib/messages/install-content.ts:351-353` `controller.disable()`. 이 경로에는 데몬 통신이 없다.
- 잘못된 선택이 보이는 이유: `packages/embed/lib/messages/install-content.ts:235-248` `onPick`이 Pick을 끄고 선택을 요청해 '선택한 요소'(`packages/embed/embed/InspectorPanel.tsx:872`)가 나타난다.
- 강조 객체는 Breadcrumb의 `HIGHLIGHT_2D_NODE`(`packages/embed/lib/messages/install-content.ts:751`)와 공유한다.
- 기존 e2e의 한계: `e2e/support/inspector.ts:206-240` `clickPanelButton`은 `:232` `button.click()`(isTrusted=false)을 써서 이 결함을 잡지 못한다.
- 회귀 확인 대상: `packages/embed/lib/messages/install-content.test.ts`, `packages/embed/lib/overlay/pick-guard.test.ts`, `e2e/tests/ui/layer-cycling.spec.ts`.
- 기존 요구: `docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/spec.md` 73행(FR-02) — Overlay 호스트는 Pick 대상에서 제외, Escape로 취소.
- 발견 기록: `docs/intent/done/INT-20261224-124453-embed-pick-button-emphasis/result.md:44`.
- 데이터·API: (해당 사항 없음)

## 4. 기능 요구사항 (FR-n)
- **FR-1**: Pick 중 패널에서 발생한 click(마우스·Space·Enter)은 가로채지 않으며 페이지 요소를 선택하지 않는다.
- **FR-2**: 'Pick 끄기'는 아무것도 선택하지 않고 Pick만 끈다.
- **FR-3**: 포인터가 패널 위에 있으면 뒤 요소를 강조하지 않고, 남아 있던 강조도 지운다.
- **FR-4**: 패널 우클릭은 층 목록을 열지 않고 브라우저 기본 동작을 허용한다.
- **FR-5**: 패널 입력란의 ↑/↓는 막지 않는다. 그 외 패널 요소에 포커스가 있으면 층 순환을 유지한다.
- **FR-6**: Escape 취소는 패널에 포커스가 있어도 동작한다.
- **FR-7**: 층 메뉴가 열린 상태의 패널 클릭은 메뉴만 닫는다(D-04). 메뉴 항목 선택은 기존과 같다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (계약)**: `createPickController`·`PickControllerDeps`·`onPick`의 시그니처와 의미를 바꾸지 않는다.
- **NFR-2 (번들)**: 번들은 상한 583,680B(`570 * 1024`, `packages/embed/scripts/build-embed.mjs:18`) 미만이어야 한다. 현재 565,211B, 여유 18,469B다.
- **NFR-3 (성능)**: `pointermove`에서 레이아웃 조회를 추가하지 않는다(조상 속성 확인만).
- **NFR-4 (의존성)**: 신규 라이브러리를 추가하지 않는다.

## 6. 인터페이스 · 데이터 스키마
공개 인터페이스와 데이터 스키마 변경은 없다. 아래는 `controller.ts` 내부 변경이다(확정, 실행 검증 전).

**(a) 모듈 상수** — `:66` 부근
```ts
const PANEL_INPUT_SELECTOR = 'input, textarea, select';
```

**(b) 판정 헬퍼** — `:112` `isExcluded` 뒤, 핸들러 앞
```ts
// document 리스너의 event.target 은 Shadow DOM 호스트로 retarget 된다.
// composedPath 로 판정하면 페이지 자체 Shadow DOM 요소까지 자기 UI 로 오판한다.
const isOwnEvent = (event: Event): boolean =>
  event.target instanceof Element && isExcluded(event.target);

const isOwnInputEvent = (event: Event): boolean => {
  if (!isOwnEvent(event)) {
    return false;
  }
  const origin = event.composedPath()[0];
  return origin instanceof Element && origin.matches(PANEL_INPUT_SELECTOR);
};
```

**(c) 강조 정리** — `updateHover`의 null 분기(`:253-256`)를 추출해 함께 쓴다. `invalidateCache()`는 `componentNameCache`까지 비우므로 쓰지 않는다.
```ts
const clearHover = (): void => {
  cachedPoint = null;
  chainCandidates = [];
  currentChainIndex = 0;
  deps.highlight.hide();
};
```

**(d) `onPointerMove`** — 기존 가드(`:334-336`) 직후
```ts
if (isOwnEvent(event)) {
  if (lastPointerPoint !== null) {
    lastPointerPoint = null;
    cancelPendingFrame();
    clearHover();
  }
  return;
}
```

**(e) `onContextMenu`** — `:370` 뒤, `:371` `preventDefault` 앞
```ts
if (isOwnEvent(event) && !layerMenu.containsEvent(event)) {
  return;
}
```

**(f) `onClick`** — `:420`(메뉴 분기 끝) 뒤, `:421` 주석 앞
```ts
if (isOwnEvent(event)) {
  return;
}
```

**(g) `onKeyDown`** — `:473`(메뉴 열림 분기 끝) 뒤, `:474` `ArrowUp` 앞
```ts
if (isOwnInputEvent(event)) {
  return;
}
```

## 7. 예외 · 엣지 케이스
1. **`event.target`이 `document`인 경우**: 기존 단위 테스트가 이렇게 dispatch한다. `instanceof Element` 가드가 없으면 TypeError가 난다.
2. **페이지 자체 Shadow DOM 요소**: 기존처럼 Pick할 수 있어야 한다. 그래서 자기 UI 판정에는 `event.target`만 쓰고, `composedPath()[0]`은 자기 UI로 판정된 뒤 입력란인지 볼 때만 쓴다.
3. **패널 진입 직전에 예약된 프레임**: 취소한다. 강조가 뒤늦게 나타나지 않는다.
4. **패널 위에서 pointermove가 반복되는 경우**: 정리는 처음 1회만 한다. 매번 `hide()`하면 Breadcrumb 강조까지 지워진다.
5. **패널 진입 후 scroll·resize**: `lastPointerPoint`가 null이므로 옛 좌표를 다시 강조하지 않는다.
6. **패널 버튼 포커스 + ↑/↓**: 층 순환을 유지한다(S-1).
7. **층 메뉴 열림 + 패널 좌클릭**: 메뉴만 닫히고 버튼은 실행되지 않는다(D-04).
8. **층 메뉴 열림 + 패널 우클릭**: 브라우저 기본 메뉴가 뜨고 층 메뉴는 열린 채 남는다(S-2).
9. **층 메뉴 내부 우클릭**: 현재 동작을 유지한다.
10. **Pick 중 'DOM 이동' 클릭**: 이제 실행된다. `packages/embed/lib/messages/install-content.ts:364-367`이 Pick을 끄고 이동 모드를 시작한다.
11. **Pick 중 위치 버튼·접기·FAB**: 동작을 실행하고 Pick은 유지한다.

## 8. 수용 기준 (AC-n)
U-n은 단위 테스트, E-n은 e2e이며 내용은 `plan.md` §4에 있다.
- **AC-1** (FR-1, FR-2): 마우스로 'Pick 끄기'를 누르면 선택된 요소 없이 Pick이 꺼진다. — U-1, E-1
- **AC-2** (FR-1, FR-2): Space와 Enter로 눌러도 AC-1과 같다. — U-2, E-2
- **AC-3** (FR-1): Pick 중 '하단'을 누르면 위치가 바뀌고 Pick은 유지된다. — E-3
- **AC-4** (FR-3): 포인터가 패널 위에 있으면 강조가 보이지 않는다. — U-4, U-5, E-4
- **AC-5** (FR-4): 패널을 우클릭해도 층 목록이 열리지 않는다. — U-6
- **AC-6** (FR-5): 패널 입력란의 ↑/↓는 막히지 않고, 패널 버튼 포커스에서는 층 순환이 된다. — U-8, U-9, E-5
- **AC-7** (FR-6): 패널에 포커스가 있어도 Escape로 취소된다. — U-10, E-7
- **AC-8** (FR-7): 층 메뉴가 열린 상태에서 패널을 누르면 메뉴만 닫히고, 메뉴 항목 선택은 정상이다. — U-7, 기존 `controller.test.ts:790`, `layer-cycling.spec.ts`
- **AC-9** (FR-1, NFR-1, NFR-2): 페이지 요소 선택이 유지되고, 기존 테스트가 수정 없이 통과하며, 번들이 583,680B 미만이다. — U-3, E-6, 전체 회귀, 빌드

## 9. 가정과 리스크
### intent 결정
- **D-01**: Pick 중 패널 클릭만 단독으로 분리한다(그룹 2/2). 근거: 독립 결과, 영향 경계, 독립 검증. 폐기 대안: 1개로 묶음.
- **D-02**: `controller.ts`에서 자기 UI에서 온 이벤트는 가로채지 않고 통과시킨다(`isOwnOverlayElement` 재사용). 근거: `onClick`이 이벤트 출처를 확인하지 않는 것이 원인이다. 폐기 대안: InspectorPanel에서 선택 결과 무시(버튼에 이벤트가 닿지 않는 문제가 남음).
- **D-03**: `onPointerMove`·`onContextMenu`·`onKeyDown`에도 같은 규칙을 적용한다. 단 Escape 취소는 패널에 포커스가 있어도 유지한다. 근거: 같은 파일·같은 규칙이라 함께 고치는 편이 단순하다.
- **D-04**: 층 메뉴가 열린 상태에서 패널을 누르면 메뉴만 닫는 현재 동작을 유지한다. 근거: 최소 변경.

### 명세 단계 설계 결정
- **S-1 (D-03 해석: 키 입력 범위)**: `onKeyDown`의 통과는 **패널 입력란으로 한정**한다. 근거: D-03 본문도 "패널 입력란 ↑/↓ 차단"을 문제로 적었다. 실제 마우스로 'Pick 시작'을 누르면 포커스가 그 버튼에 남으므로, 자기 UI 키 이벤트를 모두 통과시키면 페이지 위 ↑/↓ 층 순환(INT-20261206-011009)이 멈춘다. 폐기 대안: 자기 UI 키 이벤트 전부 통과.
- **S-2 (D-03·D-04 해석: 메뉴 열림 중 우클릭)**: 층 메뉴가 열린 상태의 패널 **우클릭은 D-03을 적용해 통과**시킨다. 근거: D-04는 클릭 규칙이다. 지금은 뒤 요소 기준으로 층 메뉴가 다시 열린다. 폐기 대안: 우클릭도 메뉴만 닫기.
- **S-3**: 자기 UI 판정은 `event.target`으로 한다. 근거: document 리스너에서는 Shadow DOM 호스트로 retarget된다. 폐기 대안: `composedPath()[0]` 판정(`pick-guard.ts:18`이 shadow root 안의 모든 요소를 자기 UI로 보므로 페이지 웹 컴포넌트를 Pick할 수 없게 됨).
- **S-4**: `onClick`의 새 분기는 메뉴 열림 분기 뒤에 둔다. 근거: 층 메뉴도 자기 UI라, 앞에 두면 D-04가 깨진다.

### intent 기록과 현재의 차이 (intent.md는 수정하지 않음)
- "번들 여유가 112B"는 해소됐다. 선행 INT-20261224-223231 완료 후 현재 번들은 565,211B, 여유는 18,469B다.
- 환경의 HEAD `8f1b7cf`는 현재 `06d96d3`이다. intent가 인용한 `경로:라인`은 모두 그대로 유효하다.

### 환경·재현
- 재현: Playwright Chromium, 데몬 없는 페이지에서 'Pick 시작'을 누른 뒤 실제 마우스로 'Pick 끄기'를 클릭하면 '선택한 요소' 영역이 나타난다.
- pnpm 모노레포. 검증 명령은 `pnpm --filter @csspicker/embed build` · `pnpm --filter @csspicker/embed test` · `pnpm --filter @csspicker/embed typecheck` · `pnpm lint`, 전체는 `pnpm build` 후 `pnpm test:e2e`다.

### 가정·미확인
- 데몬 연결과 무관한 문제로 본다. 코드 근거는 있으나 연결 상태에서 재현하지 않았다.
- D-03의 세 핸들러 문제는 코드 근거만 있다. Step 1에서 수정 전 실패로 재현을 확인한다.
- 마우스 클릭 후 Pick 버튼에 포커스가 남는지는 E-5로 확인한다.
- 번들 증가량은 수백 B로 추정한다.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 키 이벤트 통과 범위가 넓어져 층 순환이 멈춘다 | 중간 | 입력란으로 한정(S-1), U-9·E-5 |
| R-2 | 페이지 웹 컴포넌트를 Pick할 수 없게 된다 | 중간 | `event.target` 판정(S-3), 코드 주석. 단위 테스트 환경(happy-dom)은 retarget을 구현하지 않아 자동 검증하지 않는다 |
| R-3 | Breadcrumb 강조가 지워진다 | 낮음 | 정리는 패널 진입 시 1회만(§7-4), U-4 |
| R-4 | INT-20261224-130821이 같은 파일의 Escape 처리를 다룬다 | 낮음 | 이 작업을 먼저 끝낸다. 그 intent의 라인 인용(`:461`, `:474`, `:479`)은 착수 때 다시 확인한다 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1·§2 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §1·§4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-04:` | §9(S-1·S-2 해석 포함) | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:`·`- 재현:` | §9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정, `## 미해결 질문`(없음) | §9·§10 | §2(Step 1)·§5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §2(Step 1)·§3 | 기록 |

- **새 세션 모의 독해**: 통과. 넣을 코드와 위치, 테스트 절차와 기대값, 검증 명령이 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
