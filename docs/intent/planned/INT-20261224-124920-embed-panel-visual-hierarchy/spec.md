# Spec: embed 패널 시각 위계·입력 요소 경계 개선
- Intent: [INT-20261224-124920](intent.md) | Status: planned | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T12:49:20+09:00

> 코드 근거 기준은 HEAD `8f1b7cf`다. "미등록 호스트"는 문서 전역에 Tailwind `@property`가 등록되지 않은 페이지(Tailwind를 쓰지 않는 페이지), "등록 호스트"는 등록된 페이지를 뜻한다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 설계 결정(§9)이다. "시제품 실측"은 이 명세의 변경을 저장소 밖 사본에 적용해 빌드·테스트·Chromium으로 잰 값이다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." (출처: 대화 요청)
- **문제**: 패널·섹션 경계선이 거의 안 보이고, 입력 요소의 경계·포커스가 약하다. 섹션 제목 위계와 간격이 정리되지 않았고, 힌트 문구가 작은 회색 글씨라 읽기 어렵다. CSS 비전문가를 포함한 embed 패널 전체 사용자가 영향을 받는다.
- **근본 원인(경계선)**: 색이 옅은 것만이 아니다. 패널은 Shadow DOM 안에 있고(`packages/embed/embed/embed-app.tsx:84`), shadow root 안의 `@property`는 등록되지 않는다. 그래서 미등록 호스트에서 `.border`의 `border-style: var(--tw-border-style)`이 `none`이 되어 Panel·입력 요소 테두리가 `none 0px`로 계산된다(실측). 색 클래스만 바꾸면 효과가 없다.
- **해결**: `--tw-border-style` 초깃값을 보정하고, Panel 테두리 색을 한 단계 진하게 한다. 입력 3종은 공용 `.cp-field`로 묶어 테두리와 focus-visible을 준다. 제목 크기를 3단계로 나누고 섹션 간격을 넓히며, Pick 힌트를 키우고 진하게 한다.
- **다음 단계**: `plan.md` Step 1부터 진행한다. 구현 착수는 사용자 명시 지시 후에 한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- ① `Panel`(`default`·`muted`), `Panel`을 쓰지 않는 최상위 섹션(`InspectorPanel.tsx:965`), 패널 외곽(`.cp-embed-panel`)의 테두리.
- ② `Input`·`Select`·`Textarea`의 테두리와 focus-visible.
- ③ 섹션 제목 크기·굵기 위계와 최상위 섹션 간 간격.
- ④ `PickToolbar` 상태 안내 힌트.
### Out-of-scope
| 항목 | 처리 |
| :--- | :--- |
| 원시 버튼(dock·접기·FAB), checkbox·radio·range, Breadcrumb 선택 표시 | INT-20261224-125448 |
| Pick 힌트 외의 안내·빈 상태·상태 문구 대비(`InspectorPanel.tsx`의 `text-slate-400` 문구 포함) | INT-20261224-125449 |
| 문구 변경 / 키보드 접근성 / 좁은 폭 줄바꿈 | INT-20261224-130819 / INT-20261224-130821 / INT-20261224-130822 |
| 공통 버튼 스타일 / Pick 버튼 강조 | INT-20261224-124452 / INT-20261224-124453 (완료, 중복 수정 금지) |
| 디자인 토큰 전면 개편, 기능·레이아웃 구조 변경, 새 제목 추가, 태그·DOM 순서 변경, 번들 상한 상향 | 이번에 하지 않음 |

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (18개 파일, 모두 `packages/embed`)
| 파일 | 현재 근거 | 변경 |
| :--- | :--- | :--- |
| `embed/styles.css` | `:18` `@layer base {`, `:28` `.cp-btn {`, `:31` `&:focus-visible {`, `:93` `border: 1px solid #e2e8f0;` | §6 CSS |
| `components/ui/field-base.ts` | 없음 | 신규. `FIELD_BASE` 상수 |
| `components/ui/Input.tsx` | `:4` `const BASE =`, `:5` `'rounded border border-slate-300 bg-white text-slate-700 disabled:cursor-not-allowed disabled:opacity-40'` | `BASE` 삭제, `FIELD_BASE` 사용 |
| `components/ui/Select.tsx` | `:4`·`:5` (Input과 같은 문자열 복제) | 위와 같음 |
| `components/ui/Textarea.tsx` | `:4`·`:5` (`w-full`만 추가된 복제) | `'w-full', FIELD_BASE` 사용 |
| `components/ui/Panel.tsx` | `:7` `default: 'border border-slate-200',`, `:8` `muted: 'border border-slate-200 bg-slate-50',` | 두 곳 `border-slate-300` |
| `embed/InspectorPanel.tsx` | `:776` `space-y-3.5`, `:783` h1 `font-semibold`, `:872` `space-y-2.5`, `:965` `border-slate-200`, `:969` h3 `text-xs font-medium text-slate-700` | 간격·제목·테두리(§6) |
| `components/EditPanel.tsx` | `:93`·`:162` h2 `text-xs font-semibold text-slate-600` | 섹션 제목 |
| `components/ScopeSelector.tsx` | `:73` legend `px-1.5 text-xs font-semibold text-slate-600` | 섹션 제목(`px-1.5` 유지) |
| `components/AgentPreviewPanel.tsx` | `:112` h2 `truncate text-[13px] font-semibold text-slate-800` | 섹션 제목(`truncate` 유지) |
| `components/PlainControlsSection.tsx` | `:135` h3 `text-xs font-semibold text-slate-600` | 하위 제목 |
| `components/EditPromptPreview.tsx` | `:31` h3 `text-xs font-semibold text-slate-600` | 하위 제목 |
| `components/StyleRequestInput.tsx` | `:132` label `block text-xs font-semibold text-slate-600` | 하위 제목(`block` 유지) |
| `components/RawCssInput.tsx` | `:19` label `block text-xs font-semibold text-slate-600` | 하위 제목(`block` 유지) |
| `components/AdvancedOptions.tsx` | `:29` `... text-left text-xs font-semibold` | `text-xs` → `text-[13px]` |
| `components/PickToolbar.tsx` | `:31` `const hint = active`, `:89` `<span className="block text-xs text-slate-400">{hint}</span>` | `text-[13px] text-slate-600` |
| `components/ui/display-layout.test.tsx` | `:36` `border-slate-200` 단언 | `border-slate-300`으로 갱신 |
| `components/ui/form-controls.test.tsx` | `:39`·`:54` `border-slate-300` 단언 | `cp-field`로 갱신, Textarea 단언 추가 |

### 변경하지 않지만 관련된 코드
- `cn`은 단순 join이다(`packages/embed/components/ui/cn.ts:3`). 같은 속성의 클래스는 덧붙이지 말고 교체한다.
- `components/NoteInput.tsx:16`의 "참고 메모" 라벨(`block text-xs font-normal text-slate-500`)은 보조 정보라 그대로 둔다.
- `--tw-border-style` 보정으로 함께 나타나는 테두리: 원시 버튼, `components/ui/Banner.tsx:17`, `components/QueueItemRow.tsx:144`의 상자, `border-t` 구분선(`components/AdvancedOptions.tsx:40`, `components/EditPromptPreview.tsx:29` 등). 클래스에 이미 적힌 테두리가 의도대로 보이는 것이며, 클래스는 수정하지 않는다.
- 번들 상한: `packages/embed/scripts/build-embed.mjs:18` `const SIZE_LIMIT_BYTES = 570 * 1024;`(583,680B), `:108`에서 상한 이상이면 exit 1.
- 데이터·API·공유 계약: (해당 사항 없음)

## 4. 기능 요구사항 (FR-n)
- **FR-1 (패널 경계)**: `Panel` `default`·`muted`와 `InspectorPanel.tsx:965` 섹션은 호스트의 `@property` 등록 여부와 관계없이 `1px solid` slate-300 테두리를 표시한다. 패널 외곽도 같은 단계의 색(`#cbd5e1`)을 쓴다.
- **FR-2 (입력 경계)**: `Input`·`Select`·`Textarea`는 두 호스트 모두에서 `1px solid` slate-500 테두리를 표시한다. 흰 배경 대비 3:1 이상이고 Panel 테두리보다 진하다.
- **FR-3 (입력 포커스)**: 입력 3종은 focus-visible일 때 공통 버튼과 같은 `2px solid #0ea5e9` outline을 offset `2px`로 표시한다.
- **FR-4 (제목 위계)**: 제목은 앱 제목 17px, 섹션 제목 15px slate-800, 하위 제목 13px slate-700의 3단계이고 모두 semibold다. 대상은 §6 표와 같다.
- **FR-5 (섹션 간격)**: 최상위 섹션 간격은 20px로, 섹션 내부 간격 10px의 2배다. "선택한 요소" 안의 카드 간격도 20px이다.
- **FR-6 (힌트)**: Pick 힌트는 13px slate-600으로 표시한다. 문구와 표시 조건은 그대로다.
- **FR-7 (호환)**: 컴포넌트 props, 태그, 문구, DOM 순서, aria 속성, disabled 동작을 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (번들)**: `inspector.iife.js`는 583,680B 미만이어야 한다. 현재 583,568B(여유 112B), 시제품 실측 583,502B(여유 178B). 상한은 올리지 않는다.
- **NFR-2 (최소 변경)**: §3의 18개 파일만 수정한다(AGENTS.md §3 Surgical Changes).
- **NFR-3 (의존성)**: 신규 외부 라이브러리를 추가하지 않는다. 따라서 `THIRD_PARTY_NOTICES.md`도 변경하지 않는다.
- **NFR-4 (검증)**: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7)를 통과한다.

## 6. 인터페이스 · 데이터 스키마
- **공개 인터페이스(확정)**: `PanelProps`·`InputProps`·`SelectProps`·`TextareaProps` 변경 없음. `FIELD_BASE`는 ui 내부용이라 `components/ui/index.ts`에서 내보내지 않는다.
- **공용 상수(확정)**: `components/ui/field-base.ts`

```ts
export const FIELD_BASE =
  'cp-field rounded bg-white text-slate-700 disabled:cursor-not-allowed disabled:opacity-40';
```

- **CSS(확정, 시제품 실측 통과)**: `embed/styles.css`의 `@layer base` 첫 규칙으로 보정을 넣고, `.cp-btn`의 테두리·포커스 선언을 `.cp-field`와 공유한다. `.cp-embed-panel`의 `#e2e8f0`은 `#cbd5e1`로 바꾼다.

```css
@layer base {
  * {
    --tw-border-style: solid;
  }
  /* 기존 .cp-btn 규칙 유지 */
}

.cp-btn,
.cp-field {
  border-style: solid;
  border-width: 1px;
  &:focus-visible {
    outline: 2px solid #0ea5e9;
    outline-offset: 2px;
  }
}

.cp-field {
  border-color: var(--color-slate-500);
}

.cp-btn {
  /* 기존 &:enabled:hover, &:enabled:active 유지 */
}
```

- **제목 클래스(확정)**

| 단계 | 클래스 | 대상 |
| :--- | :--- | :--- |
| 앱 제목 | `text-[17px] font-semibold` | `InspectorPanel.tsx:783` h1 |
| 섹션 제목 | `text-[15px] font-semibold text-slate-800` | `EditPanel.tsx:93`·`:162`, `ScopeSelector.tsx:73`, `AgentPreviewPanel.tsx:112`, `InspectorPanel.tsx:969` |
| 하위 제목 | `text-[13px] font-semibold text-slate-700` | `PlainControlsSection.tsx:135`, `EditPromptPreview.tsx:31`, `StyleRequestInput.tsx:132`, `RawCssInput.tsx:19` |
| 하위 제목(버튼) | `text-[13px] font-semibold`, 색은 `ghost` 유지 | `AdvancedOptions.tsx:29` |

- **간격(확정)**: `InspectorPanel.tsx:776` `space-y-3.5` → `space-y-5`, `:872` `space-y-2.5` → `space-y-5`.

## 7. 예외 · 엣지 케이스
1. **Tailwind 유틸리티 금지**: `focus-visible:outline-2`·`ring-*`·`shadow-*`는 미등록 호스트에서 동작하지 않는다. 포커스는 순수 CSS로만 정의한다.
2. **보정 셀렉터는 `*`**: `:host`에 두면 값이 상속되어 `border-dashed` 같은 유틸리티가 자식에게까지 번진다. `*`는 요소마다 `solid`로 초기화하고, `@layer base`라서 유틸리티가 이긴다.
3. **입력 요소의 테두리 유틸리티 무효**: `.cp-field`는 레이어 밖이라 `Input` 등에 `border-*` 클래스를 넘겨도 적용되지 않는다. 현재 그런 사용처는 없다.
4. **포커스 링 잘림**: 패널은 `overflow: auto`다. 링이 차지하는 폭은 4px이고 패널 안쪽 여백은 14px이라 여유가 있다. 화면으로 확인한다.
5. **disabled 입력**: `opacity: 0.4`가 적용되어 테두리도 옅어진다. 비활성 표시이므로 허용한다.
6. **긴 제목**: 프리뷰 제목은 `truncate`를 유지해 커져도 한 줄로 잘린다.
7. **중첩 상자**: 편집 패널 → 고급 옵션 → hover 고정처럼 상자가 겹치는 곳은 테두리가 모두 보인다. 구조 변경은 범위 밖이다.

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1): 두 호스트 모두에서 편집 패널·범위 선택·배치 큐·프로젝트 루트 섹션의 계산 테두리가 `solid 1px`, `rgb(202, 213, 226)`이고 패널 외곽은 `solid 1px rgb(203, 213, 225)`다.
- **AC-2** (FR-2): 두 호스트 모두에서 입력 3종의 계산 테두리가 `solid 1px`이고 흰 배경 대비가 3:1 이상이다(시제품 4.76:1).
- **AC-3** (FR-3): 키보드 포커스 시 두 호스트 모두에서 outline이 `solid 2px rgb(14, 165, 233)`, offset `2px`다.
- **AC-4** (FR-4): 계산 글자 크기가 앱 제목 17px, 섹션 제목 15px, 하위 제목 13px이고 굵기는 모두 600이다.
- **AC-5** (FR-5): 최상위 섹션 사이와 "선택한 요소" 카드 사이의 간격이 20px이고 편집 패널 내부 간격은 10px이다.
- **AC-6** (FR-6): 힌트가 13px이고 흰 배경 대비 4.5:1 이상이다(현재 2.63:1, 시제품 7.58:1).
- **AC-7** (FR-7, NFR-4): `pnpm --filter @csspicker/embed test`가 exit 0이다. 고치는 기존 단언은 §3의 테두리 클래스 단언 3건뿐이다.
- **AC-8** (NFR-1): `pnpm --filter @csspicker/embed build`가 exit 0이고 출력이 583,680B 미만이다.
- **AC-9** (NFR-2): 코드 diff가 §3의 18개 파일뿐이고, `Button`의 테두리·포커스·hover·active 계산 스타일이 변경 전과 같다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 공통 버튼 어포던스(INT-20261224-124452)·Pick 강조(INT-20261224-124453)·패널 시각 위계/입력 경계(INT-20261224-124920) 3개 intent로 분리하고 디자인 토큰 전면 개편만 제외한다. 근거: 사용자 범위 확장 지시(2026-12-24, 최초 grill_me 선택 '공통 컴포넌트+주요 동작'을 확장). 폐기 대안: 버튼 한정 범위(최초 결정), 디자인 토큰 전면 개편.
- **D-02**: intent 등록만 하고 구현은 추후에 한다. 근거: 공통 Button 변경이 전 패널·기존 테스트에 파급되어 intent→spec/plan 경유가 안전하다. 폐기 대안: intent 파이프라인 즉시 실행, INBOX 캡처만.
- **D-03**: 그룹 3/3으로 패널 시각 위계·입력 경계만 분리한다. 근거: 독립 결과, 영향 경계(Panel/Input/Select/Textarea·섹션 컴포넌트 vs Button/ToggleButton/PickToolbar), 의존 0, 독립 검증, 사용자 지시. 폐기 대안: INT-20261224-124452에 병합.

### 명세 단계 설계 결정
- **S-1**: `--tw-border-style`만 전역 보정한다. 근거: 이번 결과에 필요한 변수는 이것뿐이다. 폐기 대안: 모든 `--tw-*` 보정(그림자·링까지 바뀌어 범위를 넘음), 색 클래스만 교체(미등록 호스트에서 효과 없음).
- **S-2**: Panel은 slate-300, 입력은 slate-500으로 한다. 근거: 입력은 조작 대상이라 비텍스트 대비 기준 3:1을 적용하고, Panel은 묶음 표시라 입력보다 옅어야 입력이 먼저 보인다. 폐기 대안: 둘 다 같은 색.
- **S-3**: 입력 3종의 `BASE`를 상수 하나로 합친다. 근거: 중복 제거로 번들 여유가 생겨 상한 안에 들어온다. 폐기 대안: 파일마다 클래스 추가, 상한 상향.
- **S-4**: 앱 제목 h1을 17px로 올린다. 근거: 섹션 제목을 15px로 올리면 현재 15px인 h1과 크기가 같아져 위계가 사라진다. 폐기 대안: h1 유지.
- **S-5**: 고급 옵션 토글 글자도 13px로 맞춘다. 근거: 편집 패널 안에서 다른 하위 제목과 같은 단계인데 혼자 12px로 남는다. `Button` 공통 스타일은 건드리지 않는다. 폐기 대안: 12px 유지.
- **S-6**: ④의 대상은 intent 모듈 목록에 있는 `PickToolbar` 힌트로 한정한다. 근거: 나머지 문구는 INT-20261224-125449 ④가 맡는다.

### intent 기록 정정 (intent.md는 수정하지 않음)
- 힌트 렌더 위치는 `packages/embed/components/PickToolbar.tsx:85`가 아니라 현재 `:89`다. INT-20261224-124453 구현으로 밀렸다.
- "Input과 BASE 공유 구조"는 사실과 다르다. `BASE`는 세 파일에 각각 복제되어 있다.
- "Panel default 테두리(`border-slate-200`)가 거의 식별되지 않음"의 원인은 색보다 테두리 자체가 그려지지 않는 것이다(미등록 호스트 `none 0px`).
- intent의 가정(대상 컴포넌트 미조사)은 §3·§6의 목록으로 해소했다.

### 환경·재현
- intent 원문: embed 패널에서 Panel default 테두리(`border-slate-200`)가 흰 배경에서 거의 식별되지 않음.
- 실측 환경: HEAD `8f1b7cf`, Tailwind 4.3.5, Chromium, `packages/embed/dist/inspector.iife.js`를 `/__csspicker/inspector.js`로 제공한 빈 페이지(데몬 없음). `Pick 시작` 후 페이지 요소를 클릭하면 편집 화면이 열린다.

| 항목 | 변경 전(미등록) | 시제품(미등록·등록 동일) |
| :--- | :--- | :--- |
| Panel 테두리 | `none 0px` | `solid 1px`, 대비 1.49:1 |
| 입력 테두리 | `none 0px` | `solid 1px`, 대비 4.76:1 |
| 입력 포커스 | `auto 1px` | `solid 2px rgb(14, 165, 233)`, offset `2px` |
| 섹션 / 하위 제목 | 12px / 12px | 15px / 13px |
| 최상위 / 카드 / 내부 간격 | 14 / 10 / 10px | 20 / 20 / 10px |
| 힌트 | 12px, 2.63:1 | 13px, 7.58:1 |
| 번들 | 583,568B | 583,502B |

- 시제품 단위 테스트: 1,186건 중 1,183건 통과, 실패 3건은 §3에서 갱신하는 단언과 같다. `tsc --noEmit`은 exit 0.
- 데몬 없이 재면 `/__csspicker` 요청 404와 WebSocket 연결 실패가 콘솔에 남는다. 변경 전에도 같으므로 새 오류로 세지 않는다.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 번들 여유가 178B로 작다 | 중간 | §6을 그대로 적용하고 Step마다 크기를 확인한다. 초과하면 상한을 올리지 않고 중단·보고한다 |
| R-2 | 보정으로 원시 버튼·Banner·큐 상자의 테두리도 나타난다 | 낮음 | 이미 적힌 클래스가 동작하는 것이다. INT-20261224-125448은 이 상태를 전제로 진행한다 |
| R-3 | 제목·간격이 커져 패널 스크롤이 길어진다 | 낮음 | 플로팅 패널(높이 상한 640px)에서 화면 확인 |
| R-4 | slate-300 Panel 테두리(1.49:1)가 일부 사용자에게 여전히 옅을 수 있다 | 낮음 | 테두리가 새로 그려지는 효과가 크다. 추가 조정은 토큰 개편 소관 |
| R-5 | INT-20261224-223231(번들 여유 확보)이 같은 `styles.css`를 수정한다 | 낮음 | 그 intent는 먼저 처리하기로 정했지만, 이 작업은 시제품에서 상한을 넘지 않아 순서에 의존하지 않는다. 나중에 하는 쪽이 라인을 다시 확인한다 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` ①~④ | §2·§4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3·§9(정정 포함) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§7·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9(정정 포함) | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정, `## 미해결 질문`(없음) | §3·§9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§3 | §3·§6 | 기록 |

- **새 세션 모의 독해**: 통과. 바꿀 위치와 클래스, CSS 전문, 측정 방법과 합격 수치가 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
