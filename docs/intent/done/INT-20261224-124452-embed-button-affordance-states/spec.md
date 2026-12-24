# Spec: embed 공통 버튼 어포던스(hover·focus·경계선) 개선
- Intent: [INT-20261224-124452](intent.md) | Status: planned | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T12:49:47+09:00

> 코드 근거 기준은 HEAD `e83e940`이다. "미등록 호스트"는 문서 전역에 Tailwind `@property`가 등록되지 않은 페이지(Tailwind를 쓰지 않는 페이지), "등록 호스트"는 등록된 페이지를 뜻한다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 설계 결정(§9)이다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." (출처: 대화 요청)
- **문제**: embed 패널의 버튼이 클릭 가능한 요소로 인지되지 않는다. CSS 비전문가를 포함한 패널 전체 사용자가 영향을 받는다.
- **근본 원인**: 패널은 Shadow DOM 안에 있다(`packages/embed/embed/embed-app.tsx:84`). Tailwind 4.3.5의 `.border`·`.shadow`·`.ring-1`은 `@property`로 등록된 `--tw-*` 초깃값에 의존하는데, shadow root 안의 `@property`는 등록되지 않는다. 그래서 미등록 호스트에서는 `.border`가 `none 0px`, `.shadow`·`.ring-1`이 `none`으로 계산되어, 클래스가 있는 `outline` 버튼도 경계선이 보이지 않는다.
- **해결**: 공통 `Button`에 `cp-btn` 클래스를 붙이고, `--tw-*`에 의존하지 않는 CSS로 테두리·그림자·hover·active·focus-visible을 정의한다. `ToggleButton`은 `Button`에 위임하므로 자동 반영된다.
- **다음 단계**: `plan.md` Step 1부터 진행한다. 구현 착수는 사용자 명시 지시 후에 한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 공통 `Button`(전 variant)과 이를 쓰는 `ToggleButton`의 테두리·그림자·hover·active·focus-visible.
- `packages/embed/embed/styles.css`에 버튼 전용 `.cp-btn` 규칙 추가.
- `Button`·`ToggleButton` 단위 테스트 보강.
### Out-of-scope
| 항목 | 처리 |
| :--- | :--- |
| Panel·Input·Select·Textarea 테두리, 섹션 카드 경계·구분선·제목 위계·간격, 전역 `--tw-*` 보정 | INT-20261224-124920 (§9 인계 메모) |
| Pick 버튼 강조 | INT-20261224-124453 |
| `<Button>`을 쓰지 않는 원시 버튼(`packages/embed/embed/InspectorPanel.tsx:787`·`:803`·`:1057`), Breadcrumb 선택 링(`packages/embed/components/Breadcrumb.tsx:52`) | INT-20261224-125448 |
| 번들 상한 상향, `warning`·`sky`의 기존 대비 문제, 디자인 토큰 전면 개편, 패널 레이아웃 구조 변경 | 이번에 하지 않음 |

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (4개 파일, 모두 `packages/embed`)
| 파일 | 현재 근거 | 변경 |
| :--- | :--- | :--- |
| `packages/embed/components/ui/Button.tsx` | `:4` `const BASE = 'transition-colors disabled:cursor-not-allowed disabled:opacity-40';`, `:8` `secondary: 'bg-slate-100 text-slate-700'`, `:9` `outline: 'border border-slate-300 bg-white text-slate-700'` | `BASE`에 `cp-btn`, `secondary`에 `border border-slate-300` 추가 |
| `packages/embed/embed/styles.css` | `:12-15` `:host { all: initial; display: block; }`, 버튼 규칙 없음 | `.cp-btn` 규칙 추가(§6) |
| `packages/embed/components/ui/Button.test.tsx` | 클래스 단언 `:17-22`·`:34-39`·`:50-52` | 새 클래스 단언 추가 |
| `packages/embed/components/ui/ToggleButton.test.tsx` | 클래스 단언 `:15`·`:19-20`·`:32-33`·`:41`·`:51-52`·`:59-60` | 새 클래스 단언 추가 |

- `styles.css`는 intent 모듈 목록에 없던 추가 파일이다. 근본 원인이 CSS에 있고, 클래스만으로 구현하면 번들 상한을 넘기 때문이다(S-1).

### 변경하지 않지만 관련된 코드
- `packages/embed/components/ui/ToggleButton.tsx:3` `TOGGLE_TONES`가 pressed를 active/inactive variant로 매핑하고 `:23`에서 `Button`을 렌더링한다. 수정할 필요가 없다.
- 클래스 결합 순서는 `BASE` → variant → size → `className`이다(`packages/embed/components/ui/Button.tsx:43`). `cn`은 단순 join이라(`packages/embed/components/ui/cn.ts:3-5`) 충돌 클래스를 제거하지 않는다. 우선순위는 CSS 레이어와 규칙 순서로만 정해진다.
- `packages/embed/components/AdvancedOptions.tsx:22`는 모서리 둥글림이 없는 전폭 `ghost` 버튼이다.
- `packages/embed/components/Breadcrumb.tsx:52`는 `Button`에 `ring-1 ring-sky-500`을 넘긴다. 테스트 단언은 `packages/embed/components/Breadcrumb.test.tsx:54-55`다.
- 번들 상한: `packages/embed/scripts/build-embed.mjs:18`(`570 * 1024` = 583,680B), `:108-111`에서 상한 이상이면 exit 1.
- 데이터·API·공유 계약: (해당 사항 없음)

## 4. 기능 요구사항 (FR-n)
- **FR-1 (경계선)**: `secondary`·`outline` 버튼은 호스트의 `@property` 등록 여부와 관계없이 `1px solid` slate-300 테두리를 표시한다.
- **FR-2 (폭 유지)**: 나머지 variant는 투명 `1px` 테두리를 가져, 같은 라벨의 `ToggleButton`이 pressed 전환 때 크기가 변하지 않는다.
- **FR-3 (그림자)**: `ghost`를 뺀 모든 variant에 `0 1px 2px #0002` 그림자를 표시한다. `ring-1` 같은 유틸리티가 있으면 유틸리티가 이긴다.
- **FR-4 (focus-visible)**: 키보드 포커스 시 `2px solid #0ea5e9` outline을 offset `2px`로 표시한다.
- **FR-5 (hover·active)**: 활성 버튼은 hover와 active에서 배경 위에 회색 오버레이를 표시하며 강도는 hover < active다. 현재 대비가 4.5:1 이상인 variant는 hover에서도 4.5:1 이상을 유지한다.
- **FR-6 (disabled)**: disabled 버튼은 hover·active에 반응하지 않고 기존 `disabled:cursor-not-allowed`·`disabled:opacity-40`을 유지한다.
- **FR-7 (호환)**: `Button`·`ToggleButton`의 props, 기본값, 기존 클래스를 모두 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (번들)**: `inspector.iife.js`는 583,680B 미만이어야 한다. 현재 582,836B, 여유 844B.
- **NFR-2 (격리)**: 새 CSS 셀렉터는 `.cp-btn`으로 한정한다. Panel·Input·Select·Textarea와 원시 버튼의 계산 스타일은 변하지 않는다.
- **NFR-3 (최소 변경)**: §3의 4개 파일만 수정한다(AGENTS.md §3 Surgical Changes).
- **NFR-4 (의존성)**: 신규 라이브러리를 추가하지 않는다. 따라서 `THIRD_PARTY_NOTICES.md`도 변경하지 않는다.
- **NFR-5 (검증)**: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7)를 통과한다.

## 6. 인터페이스 · 데이터 스키마
- **공개 인터페이스(확정)**: `ButtonProps`·`ButtonVariant`·`ButtonSize`·`ToggleButtonProps`·`ToggleTone` 변경 없음.
- **클래스(확정)**: `BASE`는 `cp-btn transition-colors disabled:cursor-not-allowed disabled:opacity-40`, `secondary`는 `border border-slate-300 bg-slate-100 text-slate-700`.
- **CSS(초안)**: `:host` 규칙 뒤에 추가한다. 레이어 배치는 확정이고, 오버레이 값은 시작값이며 구현 시 실측으로 확정한다.

```css
@layer base {
  .cp-btn {
    border-color: #0000;
    box-shadow: 0 1px 2px #0002;
  }
  .cp-btn.bg-transparent {
    box-shadow: none;
  }
}

.cp-btn {
  border-style: solid;
  border-width: 1px;
  &:focus-visible {
    outline: 2px solid #0ea5e9;
    outline-offset: 2px;
  }
  &:enabled:hover {
    background-image: linear-gradient(#8882 0 0);
  }
  &:enabled:active {
    background-image: linear-gradient(#8884 0 0);
  }
}
```

| 선언 | 위치 | 이유 |
| :--- | :--- | :--- |
| `border-style`·`border-width` | 레이어 밖 | `.border`의 `border-style: var(--tw-border-style)`을 이겨야 한다. `@layer components`에 넣으면 `.border`에 밀려 `none`이 된다(실측) |
| `border-color`·`box-shadow` | `@layer base` | `border-slate-300`·`ring-1` 유틸리티가 이겨야 한다 |
| outline·오버레이 | 레이어 밖 | `--tw-*`에 의존하지 않는다. 배경색 클래스는 그대로 두고 `background-image`만 얹는다 |

## 7. 예외 · 엣지 케이스
1. **Tailwind `focus-visible:outline-2` 사용 금지**: 미등록 호스트에서 outline이 `none`이 되어 현재 보이는 기본 포커스 링까지 사라진다.
2. **테두리 두께·모양 유틸리티 무효화**: `border-style`·`border-width`가 레이어 밖에 있어 `Button`에 `border-0`·`border-2`·`border-dashed`를 넘겨도 적용되지 않는다. 현재 그런 사용처는 없다.
3. **Breadcrumb 선택 링**: 등록 호스트에서는 `ring-1`이 그림자를 대신해 표시되어야 한다. 미등록 호스트에서는 지금처럼 링이 안 보이고, 선택된 항목은 그림자도 없을 수 있다. 링 복구는 INT-20261224-125448 소관이다.
4. **전폭 `ghost`(AdvancedOptions)**: 버튼 모서리가 각져 있어 hover 오버레이가 부모의 둥근 모서리와 어긋나거나, 패널 스크롤 영역(`.cp-embed-panel`의 `overflow: auto`)에서 포커스 링이 잘릴 수 있다. 화면으로 확인한다.
5. **disabled**: `:enabled` 조건으로 hover·active를 막는다.
6. **터치 기기**: 탭한 뒤 hover 표시가 남을 수 있다. 약한 오버레이라 허용한다.

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1): 미등록·등록 호스트 모두에서 `secondary`·`outline`의 계산 스타일이 `border-style: solid`, `border-width: 1px`, slate-300 색이다.
- **AC-2** (FR-2): 나머지 variant의 테두리가 `solid 1px` 투명이고, 같은 라벨 `ToggleButton`의 pressed 전환 전후 폭·높이 차이가 0px이다.
- **AC-3** (FR-3): `ghost`를 뺀 variant의 `box-shadow`가 `none`이 아니고 `ghost`는 `none`이다. 등록 호스트에서 `ring-1 ring-sky-500`을 넘긴 버튼은 링이 보인다.
- **AC-4** (FR-4): Tab 포커스 시 두 호스트 모두에서 outline이 `solid 2px rgb(14, 165, 233)`, offset `2px`다.
- **AC-5** (FR-5): hover와 active의 `background-image`가 `none`이 아니고 서로 다르며 active가 더 강하다. `primary`·`secondary`·`outline`·`ghost`·`danger`·`subtle`·`sky-soft`는 hover 대비가 4.5:1 이상이다.
- **AC-6** (FR-6): disabled 버튼은 hover해도 `background-image: none`이고 `cursor: not-allowed`, `opacity: 0.4`다.
- **AC-7** (FR-7): 기존 단언을 고치지 않고 `pnpm --filter @csspicker/embed test`가 통과하며, `cp-btn`과 `secondary`의 `border-slate-300`을 확인하는 단언이 추가된다.
- **AC-8** (NFR-1): `pnpm --filter @csspicker/embed build`가 exit 0이고 출력 크기가 583,680B 미만이다.
- **AC-9** (NFR-2·3): 변경 전후 Panel·Input·원시 버튼의 테두리 계산 스타일이 같고, 코드 diff가 §3의 4개 파일뿐이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 공통 버튼 어포던스(INT-20261224-124452)·Pick 강조(INT-20261224-124453)·패널 시각 위계/입력 경계(INT-20261224-124920) 3개 intent로 분리하고 디자인 토큰 전면 개편만 제외한다. 근거: 사용자 범위 확장 지시(2026-12-24). 폐기 대안: 버튼 한정 범위, 디자인 토큰 전면 개편.
- **D-02**: intent 등록만 하고 구현은 추후에 한다. 근거: 공통 Button 변경이 전 패널·기존 테스트에 파급되어 intent→spec/plan 경유가 안전하다. 폐기 대안: intent 파이프라인 즉시 실행, INBOX 캡처만.
- **D-03**: 그룹 1/3로 공통 버튼 어포던스만 분리한다. 근거: 독립 결과, 영향 경계(Button.tsx·ToggleButton.tsx vs PickToolbar.tsx), 의존 0, 독립 검증 가능. 폐기 대안: Pick 강조와 1개 intent로 묶음.

### 명세 단계 설계 결정
- **S-1**: 상태 스타일은 `.cp-btn` CSS로 구현한다. 근거: `.cp-btn` CSS 안은 실측 583,150B(+314B)로 상한을 통과한다. 폐기 대안: variant별 Tailwind hover/active 클래스(+2,282~2,776B로 빌드 실패).
- **S-2**: 테두리 모양·두께는 레이어 밖, 테두리 색·그림자는 `@layer base`에 둔다. 근거: §6 표. 폐기 대안: 전부 `@layer components`(`.border`에 밀림), 전부 레이어 밖(등록 호스트의 `ring-1`까지 가림, 추론).
- **S-3**: 전 variant에 투명 `1px` 테두리를 둔다. 근거: 토글 시 폭 변동 방지. 폐기 대안: `secondary`·`outline`에만 테두리.
- **S-4**: 오버레이 시작값은 hover `#8882`, active `#8884`다. 근거: `#8883`은 `sky-soft` 대비를 5.49에서 4.47로 떨어뜨린다. 폐기 대안: `#8883`/`#8885`.
- **S-5**: `--tw-*` 보정은 전역으로 하지 않는다. 근거: Panel·Input까지 바뀌어 INT-20261224-124920의 범위를 침범한다.

### intent 기록 정정
- intent `환경·재현`의 "키보드 Tab 포커스 시 시각 변화 없음"은 실측과 다르다. 현재도 브라우저 기본 포커스 링(`auto 1px`)이 보인다. 이번 작업은 없던 링을 만드는 것이 아니라 더 뚜렷하게 바꾸는 것이다. hover 변화가 없다는 기록은 맞다. intent.md는 수정하지 않는다.

### 환경·재현
- intent 원문: embed 패널에서 secondary/outline 버튼에 마우스 hover·키보드 Tab 포커스 시 시각 변화 없음(`Button.tsx:4` BASE에 hover/focus 클래스 부재).
- 실측 환경: Chromium, Tailwind를 쓰지 않는 빈 페이지에 `packages/embed/dist/inspector.iife.js`를 로드. `Button`과 Panel 테두리가 모두 `none 0px`였고, 문서 전역에 `@property`를 등록하면 정상 표시되었다.
- 대비 기준값(회색 오버레이 없음 → `#8883` → `#8885`): `sky-soft` 5.49 → 4.47 → 3.87. `warning`(3.20)·`sky`(4.02)는 현재도 4.5 미만이다.
- `#8882`/`#8884`의 `sky-soft` 대비는 계산상 약 4.81/4.18이다(브라우저 실측 전).

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | S-2·S-3의 레이어 분리와 투명 테두리 조합은 아직 브라우저에서 실측하지 않았다 | 중간 | AC-1~AC-3을 두 호스트에서 확인 |
| R-2 | 번들 여유 844B. 최종 CSS는 실측한 안(+314B)보다 선언이 많다 | 중간 | Step마다 빌드 크기 확인. 초과 시 상한을 올리지 않고 CSS를 줄인다 |
| R-3 | 미등록 호스트에서 모든 버튼이 `1px` 테두리만큼 커져 좁은 폭에서 줄바꿈이 달라질 수 있다 | 낮음 | 플로팅 패널과 `Mobile 390` 폭에서 화면 확인 |
| R-4 | active에서 `sky-soft` 대비가 4.5:1 미만이 된다 | 낮음 | 누르는 순간의 상태라 허용 |
| R-5 | 같은 버튼을 다루는 INT-20261224-124453과 충돌 | 낮음 | 이 작업을 먼저 끝내고, 뒤 작업은 `.cp-btn` 규칙을 전제로 진행 |
| R-6 | slate-300 테두리는 옅어 일부 사용자에게는 여전히 약할 수 있다 | 낮음 | 그림자·hover로 보완. 색 조정은 디자인 토큰 개편 소관 |

### INT-20261224-124920 인계 메모
- Panel·Input·Select·Textarea의 테두리가 안 보이는 것도 §1과 같은 원인이다. 클래스를 더 추가해도 해결되지 않으며 `--tw-border-style` 등의 초깃값 보정이 필요하다. 그 작업에서 전역 보정을 넣더라도 `.cp-btn`은 `--tw-*`에 의존하지 않아 그대로 동작한다.

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | §6·§7·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9(정정 포함) | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음) | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 기록 |

- **새 세션 모의 독해**: 통과. 변경할 클래스와 CSS 초안, 레이어 배치 이유, 측정 방법과 합격 수치가 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
