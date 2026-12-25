# Spec: 패널 키보드·스크린리더 접근성 보강
- Intent: [INT-20261224-130821](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T13:08:21+09:00

> 코드 위치는 2026-12-25 작업 트리 기준이다. `0ed5bab`에 INT-20261224-130820의 미커밋 변경이 더해진 상태이며, 그 변경의 커밋이 이 작업의 선행 조건이다. 약칭: `E/` = `packages/embed/`, `IP` = `packages/embed/embed/InspectorPanel.tsx`, `FAB` = 패널을 열고 접는 떠 있는 버튼. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 결정(§9), `(P-n)`은 구현 중 확인할 전제(§9)다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "5개 영역 조사해서 intent 등록해줘"(용어·첫 사용 안내·오류 메시지·접근성·패널 크기 대응) (출처: 대화 요청)
- **문제**: `role="dialog"` 패널이 Escape로 닫히지 않고 포커스 관리가 없다. 단축키 안내가 없고, 오류도 `role="status"`라 스크린리더에서 낮은 우선순위로 전달된다. 키보드·스크린리더 사용자와 단축키를 모르는 일반 사용자가 영향을 받는다.
- **해결**: 포커스가 패널 안에 있을 때 Escape로 닫고, 열고 닫을 때 포커스를 옮긴다. 순서 바꾸기 단축키를 다시 연결해 안내하고, 사용자 조작의 실패는 `alert`로 알린다.
- **다음 단계**: `plan.md` Step 1부터 진행한다.

### intent 문구와 다른 결정 2건
완료 보고에서 사용자에게 알린다.

| 결정 | intent 문구 | 이 명세 |
| :--- | :--- | :--- |
| S-1 | 단축키가 "화면에 안내되지 않"는다(동작한다는 전제) | Ctrl/Cmd+Z·Y는 지금 **동작하지 않는다**. 안내만 넣으면 거짓이 되므로 **패널에 포커스가 있을 때만** 다시 연결한다 |
| S-5 | ③ 오류 알림은 `role="alert"`로 구분 | 고정 폴더 목록 오류(`IP:1005`)와 대기열 행 경고 2개(`E/components/QueueItemRow.tsx:140`·`:147`)는 `status`로 **유지**한다 |

### 코드로 확인한 사실
1. **순서 바꾸기 단축키는 연결이 끊겨 있다.** `domMoveShortcutOf`(`E/lib/edit-store/dom-move.ts:75`)를 부르는 곳은 테스트뿐이다. 예전 연결(커밋 `c8595e9` 직전의 `packages/extension/entrypoints/sidepanel/App.tsx:932-950`)은 확장 제거 때 함께 사라졌다. 기능은 완료된 INT-20261215-140844의 "단축키 및 UI" 요구다.
2. **패널은 페이지 로드 때 열린 채로 시작한다**(`IP:129`). 마운트 때 포커스를 옮기면 페이지의 포커스를 빼앗는다.
3. **요소 선택의 키 처리는 document 캡처다**(`E/lib/overlay/controller.ts:536`). Escape에서 `preventDefault()`만 하고 전파는 막지 않아(`:495-503`) 같은 이벤트가 패널까지 온다. `defaultPrevented`로 구분해야 한다.
4. **순서 바꾸기 모드의 Escape는 `stopPropagation()`까지 한다**(`E/lib/overlay/dom-move-controller.ts:454-455`). 패널에 도달하지 않는다.
5. **층 메뉴는 별도 overlay host에 있고 자체 키 처리가 없다.** Escape는 `controller.ts:497-500`이 메뉴만 닫는다.
6. **두 컨트롤러 모두 `isComposing`을 보지 않는다.** 조합 중 Escape가 key `Escape`로 오는 환경에서는 모드가 꺼진다.
7. **React 루트 컨테이너가 패널 shadow root 안에 있다**(`E/embed/embed-app.tsx:84-92`). React 핸들러에서 전파를 막으면 페이지의 버블 리스너에 닿지 않고, `event.target`도 실제 입력란이다. 페이지의 캡처 리스너는 먼저 실행된다.
8. **접으면 패널 하위가 언마운트된다.** 초안·선택·미리보기 상태는 `IP`와 store에 남는다. 시안 수정 피드백(`E/components/AgentPreviewPanel.tsx:37-38`)과 행별 경로 입력(`E/components/QueueItemRow.tsx:85`) 같은 로컬 값은 사라지며, 지금의 '접기'와 같다.
9. **Cmd+Y는 단축키가 아니다.** `dom-move.ts:87`은 `metaKey`가 있는 Y를 받지 않는다. intent의 "Ctrl/Cmd+Z·Y"는 `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl+Y`로 고쳐 적용한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 패널의 Escape 닫기와 열기·닫기 때의 포커스 이동.
- 순서 바꾸기 단축키 재연결(패널 포커스 안에서만)과 단축키 안내 2건.
- `notice`와 후보 조회 실패의 `alert`/`status` 구분.
- 두 overlay 컨트롤러의 IME 조합 가드.
- 버튼이 비활성으로 바뀌며 포커스가 body로 빠지는 문제의 최소 처리(P-1에서 재현되어 적용, `sourceCapabilities` 지원 브라우저 한정).
- 위 변경의 단위 테스트와 e2e.

### Out-of-scope
- focus-visible 시각 스타일(INT-20261224-124452·INT-20261224-124920·INT-20261224-125448), 층 메뉴 포커스(INT-20261224-125447).
- embed에 마운트되지 않는 PairingBanner·AgentRunStatus, 디자인 토큰 전면 개편, 레이아웃 구조 변경(D-01).

### 비목표
- 층 메뉴의 포커스와 방향키 이동.
- 요소 선택 자체의 키보드 조작.
- Alt+휠과 우클릭 안내.
- FAB에 포커스가 있을 때 Escape로 닫기.
- 폴더 고정·해제에서 같은 오류가 반복될 때의 재낭독.
- 미마운트 AgentRunStatus·PairingBanner의 접근성.
- 한글 자판용 `event.code` 보조 판정(P-5).

### 다른 intent와의 경계
| intent | 경계 |
| :--- | :--- |
| INT-20261224-130820 | 오류 문구를 바꾼 작업이다. 문구와 `noticeOfSend`는 건드리지 않는다. 커밋된 뒤 착수한다 |
| INT-20261224-130822 | `flex-wrap`·`min-w-0`·폭 CSS는 바꾸지 않는다. 새 안내의 320px 확인은 그 작업의 몫이다. `IP`·`QueueItemRow`·`BatchQueue`의 라인이 밀리므로 착수 때 다시 대조한다 |
| INT-20261225-011041 | 자동완성 목록의 Escape는 `preventDefault()`를 호출해야 패널이 함께 닫히지 않는다 |
| INT-20261225-011040 | Ctrl/Cmd+Z가 순서 바꾸기 전용으로 동작한다는 전제는 이 작업 뒤에야 참이 된다 |
| INT-20261225-003526 | 파일 분할로 `IP` 라인이 어긋난다. 이 작업을 먼저 끝낸다 |
| INT-20261225-003529 | 포커스 링 잘림 수정이다. 코드 충돌은 없다 |

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 파일 |
| :--- | :--- |
| 소스(수정 6) | `IP`, `E/components/PickToolbar.tsx`, `E/components/QueueItemRow.tsx`, `E/components/BatchQueue.tsx`, `E/lib/overlay/controller.ts`, `E/lib/overlay/dom-move-controller.ts` |
| 단위 테스트(수정 7) | `E/embed/embed-app.test.tsx`, `E/embed/InspectorPanel.test.tsx`, `E/components/PickToolbar.test.tsx`, `E/components/QueueItemRow.test.tsx`, `E/components/BatchQueue.test.tsx`, `E/lib/overlay/controller.test.ts`, `E/lib/overlay/dom-move-controller.test.ts` |
| e2e(신규 1·수정 1) | `e2e/tests/ui/panel-keyboard.spec.ts`(신규), `e2e/tests/ui/pick-panel-passthrough.spec.ts`(단언 1줄) |

- 합계 15개 파일이다. 데이터·API·스키마 변경: (해당 사항 없음).
- **바꾸지 않는 파일**: `E/components/RawCssInput.tsx`(alert 있음), `E/components/AgentPreviewPanel.tsx`(alert 있음), `E/components/StyleRequestInput.tsx`(`aria-live="polite"` 하나로 충분), `E/lib/edit-store/dom-move.ts`, `E/embed/styles.css`. `docs/code-asset-index/COMPONENTS.md`는 새 export가 없어 그대로다.

### intent 인용과 현재 위치
| intent 인용 | 현재 위치 |
| :--- | :--- |
| `packages/embed/embed/InspectorPanel.tsx:761` `role="dialog"` | `:793`. Escape·포커스·`onKeyDown` 코드는 지금도 없다 |
| `packages/embed/lib/overlay/controller.ts:461` Escape | `:495` |
| `packages/embed/lib/overlay/controller.ts:474` `ArrowUp`·`:479` `ArrowDown` | `:511`·`:516` |
| `packages/embed/lib/overlay/dom-move-controller.ts:451` | 동일 |
| `packages/embed/components/PickToolbar.tsx:32` | `:33` |
| `packages/embed/lib/edit-store/dom-move.ts:84-87` | 동일 |
| `packages/embed/embed/InspectorPanel.tsx:954`·`:1033` Banner | `:1005`·`:1086` |
| `packages/embed/components/QueueItemRow.tsx:130`·`:136`·`:170` | `:140`·`:147`·`:184` |
| `packages/embed/components/RawCssInput.tsx:33`, `packages/embed/components/AgentPreviewPanel.tsx:64` `role="alert"` | `:34`, `:65` |
| `packages/embed/components/AgentRunStatus.tsx:104`(미마운트) | 동일 |
| `packages/embed/components/StyleRequestInput.tsx:134` `aria-live="polite"` | `:210` |
| `packages/embed/embed/styles.css:4`·`:6` | 동일 |

- intent의 집계(test 제외 `aria-label` 40·`role=` 27·`aria-live` 1·`htmlFor`/`<label` 9줄, 입력 18곳 모두 label 연결, 아이콘 전용 버튼 없음)는 조사 시점 값이다. 이번 변경의 근거로 쓰지 않아 다시 세지 않았다.

## 4. 기능 요구사항 (FR-n)
- **FR-1** (포커스 이동): 사용자가 패널을 열면 포커스가 패널로, 닫으면 FAB로 간다. 최초 마운트에서는 옮기지 않는다(S-3). 상세는 §6.2.
- **FR-2** (Escape 닫기): 포커스가 패널 안에 있고 다른 처리기가 쓰지 않은 Escape는 패널을 닫는다. 입력란에서도 한 번에 닫는다(S-2·S-6).
- **FR-3** (한 단계씩): Escape 한 번은 한 단계만 닫는다. 순위는 §6.1을 따르고, 키를 누르고 있어 반복된 Escape로는 패널이 닫히지 않는다.
- **FR-4** (IME): 조합 중 Escape는 요소 선택, 순서 바꾸기, 패널 어느 것도 끄지 않는다(S-7).
- **FR-5** (단축키 재연결): 패널에 포커스가 있을 때만 `Ctrl/Cmd+Z`는 되돌리기, `Ctrl/Cmd+Shift+Z`와 `Ctrl+Y`는 다시 실행을 한다. `input`·`textarea`·`select`에서는 동작하지 않는다(S-1).
- **FR-6** (안내): 요소 선택 중에는 ↑/↓ 키를, 순서 바꾸기 기록이 있을 때는 단축키를 화면에 안내한다. `Cmd+Y`는 적지 않는다(S-8).
- **FR-7** (알림 구분): `notice`는 실패면 `alert`, 성공이면 `status`다. 후보 조회 실패는 `alert`이고, 같은 origin의 여러 행 중 첫 행만 낭독한다. 지속 상태는 `status`로 둔다(S-5).
- **FR-8** (포커스 유실): 전송·되돌리기·다시 실행 버튼이 비활성이 되며 포커스가 body로 빠지면(P-1에서 재현됨) 그 경우에만 패널 `section`으로 되돌린다. 사용자가 다른 곳으로 옮긴 포커스는 빼앗지 않는다. 적용 범위는 `sourceCapabilities`를 지원하는 브라우저로 한정한다(§6.6).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (불변)**: 스키마·프로토콜·오류 문구·`domMoveShortcutOf`·`noticeOfSend`의 시그니처는 그대로다. 컴포넌트 prop은 선택 항목 1개(`announceRootNotice`)만 늘어난다.
- **NFR-2 (번들)**: 583,680B(`570 * 1024`, `packages/embed/scripts/build-embed.mjs:18`) 미만이어야 한다. 현재 570,649B로 여유는 13,031B이고, 증가는 약 1~2KB로 추정한다.
- **NFR-3 (페이지 비간섭)**: 포커스가 페이지에 있으면 Escape와 Ctrl+Z에 관여하지 않는다. document나 window에 키 리스너를 새로 달지 않는다.
- **NFR-4 (콘솔·폭)**: 콘솔 error 0건이고, 420px 패널에서 새 안내가 가로로 넘치지 않는다.
- **NFR-5 (의존성)**: 신규 라이브러리와 Node 내장 모듈 import가 없다.

## 6. 인터페이스 · 데이터 스키마
아래 표와 코드는 확정안이다. §6.6은 P-1이 재현되어 적용한다.

### 6.1 Escape 우선순위
| 순위 | 상태 | 처리 주체 | 결과 | 패널 |
| :---: | :--- | :--- | :--- | :--- |
| 0 | IME 조합 중(포커스 위치 무관) | IME | 조합만 취소. 모드·패널 유지 | 유지 |
| 1 | 요소 선택 중 + 층 메뉴 열림 | `controller.ts:497` | 메뉴만 닫힘 | 유지 |
| 2 | 요소 선택 중(패널 입력란 포함) | `controller.ts:501` | 선택 모드만 취소 | 유지 |
| 3 | 순서 바꾸기에서 끄는 중 | `dom-move-controller.ts:456` | 끌기만 취소 | 유지 |
| 4 | 순서 바꾸기 모드 | `dom-move-controller.ts:460` | 모드만 종료 | 유지 |
| 5 | 하위 컴포넌트나 페이지 캡처 리스너가 `preventDefault` | 해당 처리기 | 그쪽만 처리 | 유지 |
| 6 | 위에 해당 없음 + 포커스가 패널 안 | `handlePanelKeyDown` | 패널 닫힘. 페이지 버블 리스너로 전파하지 않음 | 닫힘 |
| 7 | 위에 해당 없음 + 포커스가 페이지·FAB | 페이지 | CSSPicker는 관여하지 않음 | 유지 |

키를 누르고 있어 반복된 Escape(`event.repeat`)는 6번을 실행하지 않는다.

### 6.2 포커스 이동
| 계기 | 포커스 |
| :--- | :--- |
| 최초 마운트(자동으로 열림) | 옮기지 않음 |
| FAB로 열기 | 패널 `section`. 다음 Tab은 패널의 첫 버튼 |
| Escape·'접기'·FAB로 닫기 | FAB |
| 페이지에서 요소 선택 완료 | 옮기지 않음(페이지의 팝오버가 닫힐 수 있음) |
| 패널 위치 변경, 모드 취소 | 그대로 |
| 패널 빈 곳 클릭 | 패널 `section`(`tabIndex=-1`의 효과). 단축키 안내의 전제 |
| 누른 버튼이 비활성이 되어 body로 빠짐 | 패널 `section`. `sourceCapabilities` 지원 브라우저만 해당(§6.6) |

포커스는 `host.shadowRoot.activeElement`로 확인한다. `document.activeElement`는 host만 가리킨다.

### 6.3 `IP`
- `:1` import에 `type KeyboardEvent as ReactKeyboardEvent`를, `:34` import에 `domMoveShortcutOf`를 추가한다.
- `:98` 뒤, 컴포넌트 밖에 추가한다.
```ts
type Notice = { readonly role: 'alert' | 'status'; readonly text: string };
const errorNotice = (text: string): Notice => ({ role: 'alert', text });
```
- `:139`는 `useState<Notice | null>(null)`로 바꾼다.
- 다음 13곳의 `setNotice(문자열)`을 `setNotice(errorNotice(문자열))`로 감싼다: `:389`·`:400`·`:496`·`:546`·`:558`·`:638`·`:658`·`:712`·`:754`·`:982`·`:989`·`:1037`·`:1069`. `:628`·`:648`의 `null`은 그대로다.
- `handleSend`(`:765`)의 `:768-769`를 아래로 바꾼다. `noticeOfSend`는 그대로 둔다.
```ts
setNotice(null); // 같은 실패가 반복돼도 다시 낭독되게 한다.
const result = await store.sendPending();
setNotice({ role: result.kind === 'ok' ? 'status' : 'alert', text: noticeOfSend(result) });
```
- ref는 `:157` 뒤, effect는 `:325` 뒤에 넣는다.
```ts
const panelRef = useRef<HTMLElement>(null);
const fabRef = useRef<HTMLButtonElement>(null);
const prevOpenRef = useRef(open);

useEffect(() => {
  // 처음 마운트될 때는 페이지의 포커스를 빼앗지 않는다.
  if (prevOpenRef.current === open) return;
  prevOpenRef.current = open;
  (open ? panelRef : fabRef).current?.focus({ preventScroll: true });
}, [open]);
```
- `sendDomMoveRedo`(`:676-688`) 뒤에 추가한다.
```ts
const handlePanelKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
  // 요소 선택·층 메뉴·하위 컴포넌트가 이미 처리한 키와 IME 조합 키는 건드리지 않는다.
  if (event.defaultPrevented || event.nativeEvent.isComposing) return;
  if (event.key === 'Escape') {
    if (event.repeat) return; // 누르고 있을 때 모드 취소에 이어 패널까지 닫히지 않게 한다.
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    return;
  }
  if (event.target instanceof Element && event.target.matches('input, textarea, select')) return;
  const shortcut = domMoveShortcutOf(event, storeRef.current.state);
  if (shortcut === null) return;
  event.preventDefault();
  event.stopPropagation();
  if (shortcut === 'undo') sendDomMoveUndo();
  else sendDomMoveRedo();
};
```
- `:791` section에 `ref={panelRef} tabIndex={-1} onKeyDown={handlePanelKeyDown}`을, `:1093` FAB에 `ref={fabRef}`를 추가한다. `aria-modal`은 넣지 않는다(S-4).
- `:1086-1088`은 아래로 바꾼다. `key`는 status와 alert가 바뀔 때 요소를 새로 만들기 위한 것이다.
```tsx
<Banner key={notice.role} as="p" tone="neutral" bordered={false} role={notice.role}>
  {notice.text}
</Banner>
```
- `:840`·`:845`·`:905`·`:1005`의 `role="status"`는 유지한다(S-5).

### 6.4 단축키 안내 `E/components/PickToolbar.tsx`
- `:33`은 `'페이지에서 요소를 클릭하세요. ↑/↓ 키로 바깥쪽·안쪽 요소를 고를 수 있습니다 (Escape 취소)'`로 바꾼다. 실제 동작은 ↑가 `stepLayer(1)`(부모), ↓가 `stepLayer(-1)`(자식)이다(`controller.ts:511-518`).
- `:35`는 그대로 둔다.
- `:92` 뒤에 추가한다.
```tsx
{onUndoMove !== undefined && (undoCount > 0 || redoCount > 0) ? (
  <span className="block text-xs text-slate-600" data-move-shortcuts="">
    {UI_TERMS.move} 단축키 — 패널의 빈 곳을 누른 뒤 Ctrl/Cmd+Z {UI_TERMS.undo}, Ctrl/Cmd+Shift+Z
    또는 Ctrl+Y {UI_TERMS.redo}
  </span>
) : null}
```

### 6.5 IME 가드와 후보 조회 실패
- `E/lib/overlay/controller.ts:495` → `if (event.key === 'Escape' && !event.isComposing) {`
- `E/lib/overlay/dom-move-controller.ts:451` → `if (keyEvent.key !== 'Escape' || keyEvent.isComposing) {`
- `E/components/QueueItemRow.tsx`: prop `readonly announceRootNotice?: boolean`(기본 `true`)을 추가하고 `:184`를 `role={announceRootNotice ? 'alert' : undefined}`로 바꾼다. `:140`·`:147`은 `status`를 유지한다.
- `E/components/BatchQueue.tsx`: 같은 origin의 여러 행이 같은 문장을 그린다(`:158`). `:87` 부근에 `const announcedOrigins = new Set<string>();`을 두고 `:140` 뒤에 아래를 넣은 다음 `announceRootNotice={announceRootNotice}`로 넘긴다.
```ts
const announceRootNotice =
  candidateState?.error !== undefined &&
  item.verification?.rootResolutionSource === 'unresolved' &&
  !announcedOrigins.has(originKey);
if (announceRootNotice) announcedOrigins.add(originKey);
```

### 6.6 포커스 유실 처리
P-1이 재현되어 `IP`에 넣는다. 아래를 **모두** 만족할 때 `panelRef`로 `focus({ preventScroll: true })`를 한 번 부른다.
1. 패널이 열려 있고, 직전에 포커스를 가진 전송·되돌리기·다시 실행 버튼이 `disabled`가 됐다.
2. `shadowRoot.activeElement`가 `null`이고 `document.activeElement`가 body(또는 `null`)다.
3. 브라우저가 포커스를 빼기 전에 사용자가 포커스를 옮기지 않았다. 페이지 빈 곳을 눌러도 포커스는 body가 되므로 2번만으로는 구분할 수 없다.

3번은 blur 이벤트로 가른다. 버튼이 비활성이 되어 브라우저가 포커스를 뺀 blur는 대상이 `:disabled`이고 `relatedTarget`과 `sourceCapabilities`가 모두 `null`이다. 비활성이 된 직후 사용자가 페이지 빈 곳을 누른 blur도 앞의 두 조건은 같지만 `sourceCapabilities`가 `null`이 아니므로 복원하지 않는다. `sourceCapabilities`를 지원하지 않는 브라우저에서는 둘을 구분할 수 없어 복원하지 않는다.

그 밖의 경우(페이지 입력란, 다른 패널 요소, 페이지 빈 곳 클릭)에는 아무것도 하지 않는다. document 리스너나 타이머 반복은 쓰지 않는다.

## 7. 예외 · 엣지 케이스
1. **Escape를 누르고 있음**: 첫 입력이 모드를 취소하고, 반복 입력은 패널을 닫지 않는다.
2. **페이지 캡처 리스너가 Escape를 `preventDefault`**: 패널이 닫히지 않는다. 의도한 양보이며 '접기'를 쓴다.
3. **전송 중**: `domMoveShortcutOf`가 `null`을 돌려줘 단축키가 동작하지 않는다.
4. **기록 0건**: 단축키가 동작하지 않고 안내도 보이지 않는다. 이때 Ctrl+Z는 막지 않는다.
5. **입력란에서 Ctrl+Z**: 브라우저의 글자 되돌리기가 그대로 동작한다.
6. **입력란에서 Escape**: 패널이 닫힌다. 초안은 store에 남고, 사라지는 로컬 입력은 '접기'와 같다(§1 확인 사실 8).
7. **같은 전송 실패가 반복됨**: 전송 시작 때 `notice`를 비우므로 다시 낭독된다.
8. **인증 배너(status)와 전송 401 알림(alert)이 겹침**: 같은 문장이 두 번 읽힐 수 있다(R-2).
9. **같은 origin의 미확정 행이 여러 개**: 문구는 모든 행에 보이고 `alert`는 첫 행 하나다.
10. **한글 자판의 Ctrl/Cmd+Z**: `event.key`가 `z`가 아니면 동작하지 않을 수 있다(P-5).
11. **`<select>` 목록이 열린 상태의 Escape**: 첫 Escape는 목록만 닫고, 다음 Escape가 패널을 닫는다(P-2).
12. **`sourceCapabilities` 미지원 브라우저에서 버튼이 비활성이 됨**: 포커스를 되돌리지 않는다. 패널을 다시 눌러야 Escape와 단축키가 동작한다(R-6).

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1): 로드 직후 포커스가 패널 host에 없다. FAB로 열면 패널 `section`, 닫으면 FAB에 포커스가 있다.
- **AC-2** (FR-2·NFR-3): 패널 안 Escape로 패널이 닫히고 페이지의 버블 리스너는 0회 호출된다. 포커스가 페이지에 있으면 Escape로 패널이 닫히지 않는다.
- **AC-3** (FR-3): 층 메뉴 → 선택 모드 → 패널 순으로 Escape 한 번에 한 단계씩 닫힌다. `repeat`이거나 이미 `preventDefault`된 Escape로는 패널이 닫히지 않는다.
- **AC-4** (FR-4): `isComposing`인 Escape에서 요소 선택, 순서 바꾸기, 패널이 모두 유지된다.
- **AC-5** (FR-5): 패널 포커스에서 Ctrl+Z로 원복, Ctrl+Shift+Z와 Ctrl+Y로 재적용된다. 입력란 포커스에서는 순서가 바뀌지 않는다.
- **AC-6** (FR-6): 선택 중 안내에 `↑/↓`가 있다. 단축키 안내는 기록이 1건 이상일 때만 보이고 `Cmd+Y`라는 문자열이 없다.
- **AC-7** (FR-7): 전송 실패·일부 미확인·후보 조회 실패는 `alert`, 전송 성공은 `status`다. 같은 origin의 2행에서 `alert`는 1개다. `IP:1005`와 행 경고 2개는 `status`다.
- **AC-8** (FR-8): `sourceCapabilities` 지원 브라우저(e2e는 Chromium)에서 전송·되돌리기 뒤 포커스가 패널 `section`에 있고, 그 사이 사용자가 페이지 입력란이나 빈 곳으로 옮긴 포커스는 되가져오지 않는다. 미지원 브라우저에서는 복원하지 않는 것이 정상이다.
- **AC-9** (NFR-1·NFR-2·NFR-4·NFR-5): 단위·e2e 전체 통과, 번들 583,680B 미만, 420px에서 새 가로 넘침 0건, 콘솔 error 0건, 새 의존성 0건이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 5개 영역 조사(zAgent-researcher) 결과 문제가 확인된 부분을 4개 intent로 등록한다(용어와 첫 사용 안내는 통합). embed에 마운트되지 않는 PairingBanner·AgentRunStatus, 디자인 토큰 전면 개편, 레이아웃 구조 변경은 제외한다. 근거: 사용자 지시 2026-12-24와 조사 결과. 폐기 대안: 5개 영역 각 1 intent.
- **D-02**: intent 등록만 하고 구현은 추후(spec/plan 선행). 폐기 대안: 즉시 구현. 이 문서로 게이트를 충족한 뒤 진행한다.
- **D-03**: 그룹 3/4, 패널 키보드·스크린리더 접근성만 단독 분리한다. 근거: 독립 결과, 영향 경계, 의존 0, 독립 검증. 폐기 대안: 단일 intent로 묶음.

### 명세 단계 설계 결정
- **S-1**: 순서 바꾸기 단축키를 **패널에 포커스가 있을 때만** 다시 연결한다. 근거: 예전에도 사이드패널 안에서만 동작했다. 폐기 대안: 안내 생략(제안 결과 ② 미달), document 전역 처리(페이지 편집기의 Ctrl+Z를 가로챔).
- **S-2**: 패널 Escape도 포커스가 패널 안일 때만 처리한다. 폐기 대안: document 리스너(페이지 모달의 Escape와 충돌).
- **S-3**: 최초 마운트에서는 포커스를 옮기지 않는다. 제안 결과 ①의 "열릴 때"를 "사용자가 열 때"로 해석한 것이다.
- **S-4**: 비모달이며 포커스를 가두지 않는다. 근거: 페이지를 함께 조작하는 도구다. 폐기 대안: `aria-modal`, `<dialog>`, 포커스 트랩.
- **S-5**: `alert`는 사용자 조작의 실패, 입력 오류, 재시도 버튼이 있는 조회 실패에, `status`는 지속 상태와 성공에 쓴다. **제안 결과 ③을 문자 그대로보다 좁힌 결정이다.**
  - `bindingsError`(`IP:1005`)는 마운트 때 자동 조회된다. 데몬이 꺼지면 연결 배너와 같이 뜨고, 인증 실패 때는 배너와 문장까지 같다.
  - 행 경고 2개(`QueueItemRow.tsx:140`·`:147`)는 행마다 반복되고 패널을 다시 열 때마다 새로 삽입된다.
  - 폐기 대안: rose 색 문구 전부 `alert`.
- **S-6**: 입력란에서도 Escape 한 번으로 닫는다. 폐기 대안: 두 번 눌러 닫기.
- **S-7**: IME 가드는 기존 `E/components/StyleRequestInput.tsx:161`과 같은 `isComposing`만 쓴다.
- **S-8**: 순서 바꾸기 단축키 안내는 기록이 있을 때만 보인다. 폐기 대안: 상시 표시(동작하지 않는 때에도 보임).
- **S-9**: 패널 포커스 링은 브라우저 기본값을 쓰고 CSS를 추가하지 않는다. focus-visible 시각 스타일은 intent의 범위 밖이다.

### 구현 중 확인할 전제와 결과
| # | 전제 | 확인 | 결과별 처리 | 확인 결과 |
| :--- | :--- | :--- | :--- | :--- |
| P-1 | 전송·되돌리기 버튼이 눌린 뒤 `disabled`가 되면 Chromium이 포커스를 body로 옮길 수 있다. 그러면 패널을 다시 누르기 전까지 Escape와 단축키가 동작하지 않는다 | plan Step 2 | 재현: §6.6을 적용하고 K-7을 추가한다. 미재현: 코드를 넣지 않고 결과만 기록한다 | **재현됨.** 복원을 적용했다 |
| P-2 | 네이티브 `<select>` 목록이 열린 상태의 Escape가 keydown으로 전달되어 패널까지 닫을 수 있다 | plan Step 2에서 Escape 전달 여부, Step 7에서 패널 유지 | 전달되지 않음: 변경 없음. 전달됨: `select`에 포커스가 있는 Escape만 패널 닫기에서 제외하고 완료 보고에 남긴다 | 열린 목록이 첫 Escape를 소비한다. 변경 없음, e2e 1건 추가 |
| P-3 | '플랜 비교' 대화상자가 열린 동안 페이지의 포커스 트랩이 패널 포커스를 되가져갈 수 있다 | plan Step 7 | 되가져감: 포커스 다툼을 만들지 않고 "그 페이지에서는 '접기'를 쓴다"를 한계로 기록한다. 아니면 변경 없음 | fixture에서는 충돌 없음. 변경 없음 |
| P-4 | 실제 한글 IME의 Escape가 `isComposing=true`로 온다. Safari가 조합 종료 뒤 `isComposing=false`로 보내는지는 미확인이다 | plan Step 8 | 자동화가 어려우면 U-3·U-7·U-8로 갈음하고 수동 확인 항목으로 남긴다. 다른 값이 오면 한계로 기록하고 S-7을 넓히지 않는다 | CDP 조합으로만 확인했다. 실제 한글 IME와 Safari는 미확인이라 수동 확인 항목으로 남긴다 |
| P-5 | 한글 자판에서 Ctrl/Cmd+Z의 `event.key`가 `z`로 온다. `ㅋ`이면 단축키가 동작하지 않는다 | plan Step 8 | 실측이 불가하면 `event.code` 보조 판정을 **추가하지 않고** 한계로 기록한다. 실측에서 `ㅋ`이 확인돼도 이번에는 고치지 않고 후속 후보로 보고한다 | 실측 불가. `event.code` 판정을 추가하지 않고 한계로 기록한다 |
| P-6 | happy-dom이 `shadowRoot.activeElement`와 `focus()`를 지원한다(U-1·U-2의 전제) | plan Step 2 | 미지원: 단위 테스트는 `focus` 호출 대상만 확인하고, 실제 포커스는 K-1·K-2가 맡는다 | 지원됨. U-1·U-2를 그대로 쓴다 |

### 환경·재현
- 조사 대상은 `packages/embed/{embed,components,lib}/**/*.tsx`(`*.test.tsx` 제외)다. 미마운트 근거는 `packages/embed/embed/styles.css:4` `@source not '../components/AgentRunStatus.tsx';`와 `:6` `@source not '../components/PairingBanner.tsx';`다(조사 2026-12-24).
- 제약: 요청 범위만 최소 수정, `pnpm --filter @csspicker/embed test`로 검증, Node 내장 모듈 import 금지.
- intent의 가정 2건: 테스트 단언 갱신은 2곳이다(`plan.md` §4). Escape 닫기와 요소 선택 취소의 우선순위는 §6.1로 확정했다.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 페이지의 캡처 리스너가 Escape를 막으면 패널이 닫히지 않는다 | 낮음 | 의도한 양보다. '접기'가 남아 있다 |
| R-2 | 인증 배너(status)와 전송 401 알림(alert)이 겹쳐 같은 문장이 두 번 읽힐 수 있다 | 낮음 | 배너는 지속 상태라 그대로 둔다 |
| R-3 | 포커스를 되돌리는 처리가 사용자의 포커스를 빼앗는다 | 중간 | §6.6의 세 조건을 모두 볼 때만 실행하고 K-7의 반대 사례로 확인한다 |
| R-4 | 버튼이 비활성이 아니라 행째로 사라지는 경우(대기열 삭제 등)에도 포커스가 빠질 수 있다 | 낮음 | §6.6의 대상이 아니다. 실측에서 보이면 한계로 기록한다 |
| R-5 | 후속 intent의 `경로:라인`이 어긋난다 | 중간 | §2 경계 표의 intent는 이 작업 뒤 위치를 다시 대조한다 |
| R-6 | `sourceCapabilities` 미지원 브라우저(Firefox·Safari로 추정, 미실측)에서는 포커스 복원이 동작하지 않아, 패널을 다시 눌러야 Escape·단축키가 동작한다 | 중간 | 사용자의 포커스를 빼앗지 않는 쪽을 택했다. 알려진 한계로 기록한다 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §1(다른 결정 2건)·§4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3(현재 위치 대조)·§6 | §2·§4 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§9 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정 2건 | §6.1·§9 | §2·§4 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 | §2(Step 1)·§3 | 기록 |

- **새 세션 모의 독해**: 통과. 우선순위 표, 넣을 코드와 위치, 전제별 처리 방침, 테스트와 명령이 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
