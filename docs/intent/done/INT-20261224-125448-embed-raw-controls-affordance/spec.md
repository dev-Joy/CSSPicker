# Spec: 공통 프리미티브 밖 raw 버튼·입력 컨트롤 어포던스 개선
- Intent: [INT-20261224-125448](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T12:54:48+09:00

> 코드 근거는 HEAD `73ae60d`에 INT-20261224-125447 구현(커밋 `51858b8`)이 더해진 코드다. "dock"은 패널 위치 버튼(플로팅·우측·하단), "FAB"는 화면 구석의 'CSSPicker' 버튼, "미등록 호스트"는 Tailwind `@property`가 문서에 등록되지 않은 페이지(Tailwind 없는 페이지), "현재 노드"는 Breadcrumb에서 `aria-current="true"`인 항목이다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 설계 결정(§9)이다. "산출"은 계산값, "미확인"은 실측이 필요한 값이다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "미점검 화면도 조사해서 추가 intent 등록해줘" (출처: 대화 요청)
- **문제**: 공통 `Button`/`Input`을 쓰지 않는 raw 컨트롤에는 앞선 버튼·입력 개선이 반영되지 않는다. Breadcrumb의 현재 노드도 잘 보이지 않는다. embed 패널 사용자 전체(키보드 사용자 포함)가 영향을 받는다.
- **해결**: dock·접기는 공통 컴포넌트로 바꾸고, FAB는 공통 버튼 클래스를 공유한다. checkbox·radio·range와 Breadcrumb 현재 노드는 `styles.css`에서 통일한다.
- **이미 해결된 것**: dock·접기 버튼의 테두리는 INT-20261224-124920의 `--tw-border-style: solid` 보정(`packages/embed/embed/styles.css:22-25`)으로 이미 보인다.
- **다음 단계**: `plan.md` Step 1(선행 확인과 변경 전 기록)부터 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `InspectorPanel.tsx`의 raw 버튼 3곳(dock·접기·FAB). dock은 반복 렌더라 화면에는 버튼이 5개다.
- raw checkbox 4개·radio 1개·range의 크기·accent·포커스·cursor.
- Breadcrumb 현재 노드 표시.
### Out-of-scope
- 공통 `Button`/`ToggleButton` 자체(INT-20261224-124452), 공통 `Input`/`Select`/`Textarea`(INT-20261224-124920), 페이지 오버레이(INT-20261224-125447).
- 디자인 토큰 전면 개편, 레이아웃 구조 변경(D-01). 좁은 폭 줄바꿈은 INT-20261224-130822.
- 공통 포커스 링의 색 변경, 스크롤 경계에서 링이 잘리는 문제(INT-20261225-003529).
- `RangeInput.tsx`·`ValueSlider.tsx` 수정. `ValueSlider`는 화면에 마운트되지 않는다.

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (6개 파일)
| 파일 | 현재 근거 | 변경 |
| :--- | :--- | :--- |
| `packages/embed/embed/styles.css` | `:35-43` 공통 테두리·포커스, `:49-56` `.cp-btn` hover·active, `:89-101` `.cp-embed-fab`(`:97` `padding: 8px 14px;`) | 포커스 규칙 분리, 입력 3종, 현재 노드, FAB |
| `packages/embed/embed/InspectorPanel.tsx` | `:12` import, `:797-810` dock, `:813-821` 접기, `:1067-1076` FAB | 공통 컴포넌트 교체, FAB 클래스 추가 |
| `packages/embed/components/Breadcrumb.tsx` | `:2` import, `:50-53` className | 링 유틸리티 제거 |
| `packages/embed/components/PlaygroundNumberField.tsx` | `:79` `className="w-full accent-slate-700 disabled:opacity-40"` | `accent-slate-700` 제거 |
| `packages/embed/components/Breadcrumb.test.tsx` | `aria-current` 단언 없음 | 테스트 1건 추가 |
| `packages/embed/embed/embed-app.test.tsx` | `:164-200` FAB·dock·접기 테스트 | 단언 추가 |

### intent 인용과 현재 위치
| intent 인용 | 현재 위치 | 비고 |
| :--- | :--- | :--- |
| `packages/embed/embed/InspectorPanel.tsx:771-779` dock | `:797-810`(className `:802-806`) | 비활성 `:805` `'border-slate-200 bg-white text-slate-600'`, 활성 `:804` `'border-slate-700 bg-slate-800 text-white'` |
| `packages/embed/embed/InspectorPanel.tsx:787-791` 접기 | `:813-821`(className `:817`) | 문자열 동일 |
| `packages/embed/embed/InspectorPanel.tsx:1040-1042` FAB | `:1067-1076`(className `:1069`) | `className="cp-embed-fab"` |
| `packages/embed/embed/styles.css:24-36` | `:89-101` | `:hover`·`:focus-visible`·`cursor` 없음 |
| `packages/embed/components/QueueItemRow.tsx:255-261` | 동일 | className 없음, `disabled={terminal}` |
| `packages/embed/components/EditPanel.tsx:257` | `:262-267` | `aria-label="프리뷰"`, className 없음 |
| `packages/embed/components/PlainControlsSection.tsx:106` | `:106-111` | className 없음 |
| `packages/embed/components/InstanceImpactBadge.tsx:31` | `:31-36` | `className="mt-0.5"` |
| `packages/embed/components/ScopeSelector.tsx:81` | `:83-92` | radio, `className="mt-0.5"` |
| `packages/embed/components/RangeInput.tsx:37`, `:46` | 동일 | `className={className}` |
| `packages/embed/components/ValueSlider.tsx:65` | 동일 | 화면에 마운트되지 않음. `packages/embed/embed/styles.css:5`·`:8`에서 스캔 제외. 실제 range 사용처는 `packages/embed/components/PlaygroundNumberField.tsx:79` |
| `packages/embed/components/Breadcrumb.tsx:51-52` | 동일(강조 `:52`) | `activeIndex === index && 'ring-1 ring-sky-500',` |

### 변경하지 않지만 관련된 코드
- 재사용 자산: `packages/embed/components/ui/Button.tsx:19` `xs` 크기(`min-h-[32px] px-2 py-1 text-xs`), `packages/embed/components/ui/ToggleButton.tsx:5` `'slate-outline'`(활성 `primary`, 비활성 `outline`).
- dock 목록: `packages/embed/embed/InspectorPanel.tsx:69-73` `DOCKS`.
- 현재 노드 초깃값: `packages/embed/embed/InspectorPanel.tsx:374` `setActiveChainIndex(fiberMissing ? null : 0);`. `aria-current`는 `packages/embed/components/Breadcrumb.tsx:48`에 이미 있다.
- 스타일 격리: `packages/embed/embed/shadow-styles.ts:4` `applyShadowStyles`가 shadow root에만 주입한다.
- e2e: `e2e/tests/ui/layer-cycling.spec.ts:87-92`(Breadcrumb 클릭), `e2e/tests/ui/pick-panel-passthrough.spec.ts:69`('하단' 클릭), `e2e/tests/ui/edit-plain-controls.spec.ts:38`·`:66`·`:94`(checkbox·range), `e2e/support/inspector.ts:418-420`(checkbox 클릭). 모두 역할·속성 셀렉터라 수정하지 않는다.
- 데이터·API: (해당 사항 없음)

## 4. 기능 요구사항 (FR-n)
- **FR-1**: dock 3개와 접기 버튼은 공통 `ToggleButton`/`Button`으로 렌더하고 hover·active·focus-visible·pointer 반응을 보인다.
- **FR-2**: FAB는 FR-1과 같은 반응을 보이고 위치·외곽 크기·이름을 유지한다.
- **FR-3**: checkbox 4개·radio·range는 accent sky-700, 공통 포커스 링, 상태별 cursor를 쓴다. checkbox·radio는 16x16px이다.
- **FR-4**: Breadcrumb 현재 노드는 2px sky-700 외곽과 굵은 글자로 표시하고, `disabled`여도 흐려지지 않는다.
- **FR-5**: 태그, DOM 순서, 문구, 접근 가능한 이름, `data-*`, `aria-*`, disabled 동작을 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (번들)**: 583,680B(`570 * 1024`, `packages/embed/scripts/build-embed.mjs:18`) 미만이어야 하고 상한은 바꾸지 않는다. 현재 작업 트리의 `dist/inspector.iife.js`는 567,325B, 여유 16,355B다.
- **NFR-2 (범위)**: §3의 6개 파일만 수정한다. 공통 `Button`·`ToggleButton`은 수정하지 않는다.
- **NFR-3 (의존성)**: 신규 라이브러리를 추가하지 않고(`THIRD_PARTY_NOTICES.md` 변경 없음) Node 내장 모듈을 import하지 않는다.
- **NFR-4 (호스트 독립)**: 추가 스타일은 호스트의 Tailwind·`@property` 유무에 의존하지 않는다.

## 6. 인터페이스 · 데이터 스키마
공개 props와 데이터 스키마 변경은 없다. 아래는 확정 코드다(실행 검증 전).

**(a) `styles.css` 포커스 규칙 분리** — `:35-43` 블록을 교체
```css
.cp-btn,
.cp-field {
  border-style: solid;
  border-width: 1px;
}

:is(.cp-btn, .cp-field, [type='checkbox'], [type='radio'], [type='range']):focus-visible {
  outline: 2px solid #0ea5e9;
  outline-offset: 2px;
}
```

**(b) `styles.css` 입력 3종** — (a) 바로 뒤
```css
[type='checkbox'],
[type='radio'],
[type='range'] {
  accent-color: var(--color-sky-700);
  &:enabled {
    cursor: pointer;
  }
  &:disabled {
    cursor: not-allowed;
  }
}

[type='checkbox'],
[type='radio'] {
  flex: none;
  width: 16px;
  height: 16px;
}
```

**(c) `styles.css` 현재 노드** — `.cp-btn` hover·active 블록(`:49-56`) 뒤
```css
.cp-btn[aria-current] {
  border-color: var(--color-sky-700);
  box-shadow: 0 0 0 1px var(--color-sky-700);
  font-weight: 600;
  opacity: 1;
}
```

**(d) `styles.css` FAB** — `.cp-embed-fab`에서 `padding: 8px 14px;`를 `padding: 7px 13px;`로 바꾸고 `cursor: pointer;`를 추가한다. 나머지 선언은 유지한다.

**(e) `InspectorPanel.tsx`** — import와 버튼 3곳
```tsx
import { Banner, Button, Input, ToggleButton } from '../components/ui';
```
```tsx
<ToggleButton
  key={option.dock}
  pressed={dock === option.dock}
  tone="slate-outline"
  size="xs"
  className="cursor-pointer"
  data-cp-embed-dock={option.dock}
  onClick={() => setDock(option.dock)}
>
  {option.label}
</ToggleButton>
```
```tsx
<Button
  variant="outline"
  size="xs"
  className="cursor-pointer"
  data-cp-embed-collapse=""
  aria-label="패널 접기"
  onClick={() => setOpen(false)}
>
  접기
</Button>
```
FAB는 `className="cp-btn cp-embed-fab"`로만 바꾼다. `type="button"`은 `Button` 기본값이고 `aria-pressed`는 `ToggleButton`이 붙인다. 바깥 `role="group"`은 유지한다.

**(f) `Breadcrumb.tsx`** — `:50-53`을 아래로 바꾸고 `:2`에서 `cn`을 뺀다.
```tsx
className={selectable ? 'hover:underline' : undefined}
```

**(g) `PlaygroundNumberField.tsx:79`** — `className="w-full disabled:opacity-40"`

### 시각 변화
- dock·접기: 글자 11px → 12px, 글자색 slate-600 → slate-700, 테두리 slate-200 → slate-300, dock 활성 배경 slate-800 → slate-900. 높이 32px와 여백은 같다.
- range: accent slate-700 → sky-700. 너비는 `w-full`, 높이는 지정하지 않는다.

## 7. 예외 · 엣지 케이스
1. **위치 정보 없는 현재 노드**: `disabled:opacity-40`이 강조까지 흐리게 하므로 `opacity: 1`로 덮는다. `disabled` 속성·`not-allowed` 커서·툴팁은 그대로다.
2. **현재 노드 없음**: `activeIndex`가 `null`이면(React Fiber를 찾지 못한 경우) 강조가 없다.
3. **미등록 호스트의 `ring-1`**: `--tw-ring-offset-width` 등의 초깃값이 없어 `box-shadow`가 무효가 될 가능성이 높다. 번들 CSS 분석이며 INT-20261224-124452 spec §7도 링이 안 보인다고 기록했다. 새 강조는 `--tw-*`를 쓰지 않는다.
4. **비활성 checkbox·radio**: 투명도를 추가하지 않는다. `ScopeSelector` label에 이미 `opacity-50`이 있어 이중으로 흐려진다.
5. **Pick 버튼의 포커스 링**: `.cp-pick[aria-pressed='true']:focus-visible`(`packages/embed/embed/styles.css:63-65`)의 offset 4px을 유지한다. 분리한 규칙의 명시도는 지금과 같은 (0,2,0)이다.
6. **FAB의 투명 테두리**: `.cp-btn`이 1px 테두리를 더하므로 padding을 1px씩 줄여 외곽 크기를 유지한다. 공통 버튼의 옅은 그림자(`0 1px 2px #0002`)가 함께 생긴다.
7. **FAB hover**: `.cp-embed-fab`의 `background`보다 `.cp-btn:enabled:hover`의 명시도가 높아 overlay가 적용된다.
8. **페이지 글꼴 크기**: 입력 크기는 `rem`이 아닌 `px`로 지정해 페이지 설정의 영향을 받지 않는다.

## 8. 수용 기준 (AC-n)
"두 호스트"는 미등록·등록 호스트다. 절차는 `plan.md` §4에 있다.
- **AC-1** (FR-1, NFR-4): 두 호스트에서 dock·접기의 hover overlay, `cursor: pointer`, 포커스 outline(`2px rgb(14, 165, 233)`, offset 2px)이 계산값으로 확인된다.
- **AC-2** (FR-2, NFR-4): FAB도 AC-1과 같고, 변경 전과 외곽 크기 차이가 1px 이하다.
- **AC-3** (FR-3, NFR-4): checkbox·radio가 16x16px이고, 3종의 accent·포커스가 같으며, 비활성 항목은 `not-allowed`다.
- **AC-4** (FR-4, NFR-4): 현재 노드 1개만 `aria-current="true"`이고, 테두리 1px + 링 1px sky-700, 굵기 600, opacity 1이다. 배경 대비는 3:1 이상이다.
- **AC-5** (FR-5): embed 단위 테스트가 exit 0이고 기존 단언을 고치지 않는다.
- **AC-6** (NFR-1): 빌드 exit 0, 번들 583,680B 미만.
- **AC-7** (NFR-2, NFR-3): typecheck·lint exit 0, 변경 파일 포맷 통과, 코드 변경은 §3의 6개 파일뿐이다.
- **AC-8** (FR-5): `ui-shadcn` e2e가 통과하고 새 콘솔 오류가 0건이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 범위는 기존 3 intent(INT-20261224-124452 공통 버튼, INT-20261224-124453 Pick 강조, INT-20261224-124920 패널 위계·입력 경계)가 다루지 않는 공통 프리미티브 밖 화면이며, 디자인 토큰 전면 개편·레이아웃 구조 변경은 제외한다. 근거: 사용자 지시 2026-12-24와 조사 결과. 폐기 대안: INT-20261224-124920에 병합(범위 과대·검증 결합).
- **D-02**: intent 등록만 하고 구현은 추후(spec/plan 선행). 폐기 대안: 즉시 구현. 이후 사용자가 전체 구현을 지시했으므로 이 문서로 게이트를 충족한 뒤 진행한다.
- **D-03**: 그룹 2/3, raw 컨트롤 어포던스만 단독 분리한다. 근거: 독립 결과, 영향 경계, 의존 0, 독립 검증. 폐기 대안: 단일 intent로 묶음.

### 명세 단계 설계 결정
- **S-1**: dock·접기는 공통 컴포넌트를 재사용한다. 근거: 높이·여백이 `size="xs"`와 같고 토글 의미가 `ToggleButton`과 일치한다. `cursor-pointer`는 호출부에만 붙인다. 폐기 대안: raw 버튼에 클래스만 추가(중복이 남음).
- **S-2**: FAB는 raw 버튼을 유지하고 `cp-btn`만 더한다. 근거: 고정 위치·알약 모양·자체 글꼴이라 공통 variant·size와 겹치지 않는다. 폐기 대안: 공통 `Button`으로 교체.
- **S-3**: checkbox·radio·range는 `styles.css`의 속성 셀렉터로 통일한다. 근거: checkbox·radio 컴포넌트 5곳을 고치지 않고 이후 추가되는 입력에도 적용된다. accent는 Pick 버튼과 같은 sky-700이다. 폐기 대안: 컴포넌트마다 클래스 추가.
- **S-4**: 현재 노드 강조는 `aria-current`에 연결한 CSS로 한다. 근거: 두께와 굵기가 색 이외의 단서가 되고 미등록 호스트에서도 보인다. 사용자 코드/라이브러리 배경 구분(sky-50/slate-100)은 유지한다. 폐기 대안: `border-sky-700` 유틸리티(`cn`은 단순 join이라 `border-slate-300`과 순서 경쟁).

### 선행 구현과의 대조
- 설계는 INT-20261224-223232·INT-20261224-125447 구현 전에 작성됐다. 현재 작업 트리와 대조한 결과 **설계를 바꿀 충돌은 없다**.
- INT-20261224-125447은 `InspectorPanel.tsx`에 선택 박스 해제 로직을 더해 버튼 위치를 10줄 밀었다. 버튼 마크업과 `styles.css`·`Breadcrumb.tsx`는 바꾸지 않았다. `setOpen(false)`가 선택 박스 해제로 이어지므로 접기·FAB의 `onClick`은 그대로 둔다.
- INT-20261224-223232로 Pick 중에도 dock·접기·FAB 클릭이 실행된다. 새 e2e가 '하단' 버튼을 역할과 이름으로 누르므로 이름을 유지한다(FR-5).
- 설계 당시 번들은 565,211B, 여유 18,469B였다. 현재 값은 NFR-1에 있다.

### 대비 (산출, sRGB 근사)
| 대상 | 값 | 판정 |
| :--- | :--- | :--- |
| sky-700 / 흰색 · slate-50 · amber-50 · sky-50 | 5.86 · 5.60 · 5.65 · 5.49 | 3:1 충족 |
| dock 비활성 글자(slate-700/흰색) 기본 · hover · active | 10.36 · 9.01 · 7.77 | 4.5:1 충족 |
| dock 활성 글자(흰색/slate-900) | 17.83 | 4.5:1 충족 |
| FAB 글자 기본 · hover · active | 17.85 · 15.10 · 12.27 | 4.5:1 충족 |
| 포커스 링 `#0ea5e9` / 흰색 · FAB 배경 · 검정 | 2.77 · 6.44 · 7.58 | 흰 배경에서 3:1 미달(R-1) |
| dock 비활성 테두리 slate-300 / 흰색 | 1.49 | 기존 공통 버튼과 동일 |

### 환경·재현
- intent의 grep 집계(test·components/ui 제외): raw `<button>` 3개(InspectorPanel.tsx 771·787·1040), raw `<input>` 6개, `focus:`/`focus-visible:` 사용 0건, `text-slate-400`·`text-[11px]`·`text-[10px]` 사용 26건(라인 기준). 대상은 `packages/embed/{embed,components,lib}/**/*.tsx`다.
- 현재 raw `<button>` 3개(`InspectorPanel.tsx` 797·813·1067), raw `<input>` 6개로 개수가 같다.
- 검증: `pnpm --filter @csspicker/embed test`. 전체 명령은 `plan.md` §4에 있다.

### 가정·미확인
- 미등록 호스트에서 변경 전 Breadcrumb 링의 `box-shadow`가 `none`인지는 Step 1에서 잰다. 결과와 관계없이 설계는 같다.
- range의 실제 높이(약 16px 추정)와 번들 증감(CSS 약 0.6~0.7KB 추가, `ring-1` 제거로 일부 상쇄 추정)은 실측으로 확정한다.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 포커스 링이 흰 배경에서 2.77:1이다 | 중간 | 공통 값을 유지한다. 색 상향은 공통 버튼·입력까지 바꾸므로 후속 후보 |
| R-2 | 320px 폭에서 헤더가 약 9px 더 필요하다(산출: 변경 전 약 281px, 변경 후 약 290px, 가용 266px) | 낮음 | 전후 실측, 구조 대응은 INT-20261224-130822 |
| R-3 | 현재 노드가 굵어져 줄바꿈 위치가 조금 바뀔 수 있다 | 낮음 | 실측 후 수용 |
| R-4 | 포커스 규칙 분리로 기존 버튼·입력이 회귀한다 | 중간 | 명시도 동일, Pick 버튼 offset 4px을 포함해 재측정 |
| R-5 | dock·접기만 pointer이고 다른 공통 버튼은 기본 화살표다 | 낮음 | intent ① 충족용. 공통 적용은 후속 후보 |
| R-6 | 페이지의 `color-scheme`에 따라 네이티브 입력이 어둡게 보일 수 있다(미확인) | 낮음 | 이번 범위에서 바꾸지 않음 |
| R-7 | INT-20261224-125447과 같은 `InspectorPanel.tsx`를 고쳐 변경이 섞일 수 있다 | 중간 | 125447 커밋(`51858b8`) 뒤 착수(`plan.md` Step 1) |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3(현재 위치 대조) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정, `## 미해결 질문`(없음) | §6·§9(S-1~S-4로 확정)·§10 | §2(Step 1)·§5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §2(Step 1)·§3 | 기록 |

- **새 세션 모의 독해**: 통과. 넣을 코드와 위치, 테스트 단언, 실측 항목, 검증 명령이 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
