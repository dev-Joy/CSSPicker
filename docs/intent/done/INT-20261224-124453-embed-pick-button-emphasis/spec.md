# Spec: PickToolbar 'Pick 시작' 버튼 주 동작 강조
- Intent: [INT-20261224-124453](intent.md) | Status: done | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T12:49:47+09:00

> 코드 근거 기준은 HEAD `a9fe99d`이다. "미등록 호스트"는 문서에 Tailwind `@property`가 등록되지 않은 페이지(Tailwind를 쓰지 않는 페이지), "등록 호스트"는 등록된 페이지를 뜻한다. `(D-nn)`은 intent 결정, `(S-n)`은 이 명세의 설계 결정(§9)이다. "실측"은 저장소 밖 사본에서 최종안을 빌드해 Playwright Chromium으로 잰 값이다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." (출처: 대화 요청)
- **문제**: 'Pick 시작'은 가장 먼저 눌러야 하는 핵심 동작인데, 비활성 상태가 흰 배경+연한 테두리(`sky-outline` → `outline` variant)라 버튼으로 인지되지 않는다. embed 패널을 처음 쓰는 사용자가 영향을 받는다.
- **해결**: Pick 버튼만 진한 sky 채움과 조준선 아이콘으로 바꾼다. 활성 상태에는 버튼 둘레의 ring과, 버튼 옆에서 점이 깜빡이는 '선택 중' 표시를 더한다.
- **다음 단계**: `plan.md` Step 1부터 진행한다. 구현 착수는 사용자 명시 지시 후에 한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `PickToolbar`의 Pick 버튼: 채움, 아이콘, 활성 ring, '선택 중' 표시, 모션 최소화 대응.
- `styles.css`에 위 표현용 CSS를 추가하고, 번들 여유를 위해 쓰이지 않는 `.container` 유틸리티 생성을 막는다(S-5).
- `PickToolbar` 단위 테스트 추가.
### Out-of-scope
| 항목 | 처리 |
| :--- | :--- |
| DOM 이동·Undo/Redo 버튼 스타일, 패널 레이아웃 | 변경하지 않음(intent 범위 밖) |
| 패널 시각 위계·입력 경계, hint 문구의 가독성 | INT-20261224-124920 |
| 'Pick 시작'·'Pick 끄기' 등 문구 변경 | INT-20261224-130819 |
| 원시 버튼·Breadcrumb 링 | INT-20261224-125448 |
| `sky` variant 자체의 대비(`4.02:1`), 번들 상한 상향, 전역 `--tw-*` 보정, 디자인 토큰 전면 개편 | 이번에 하지 않음 |

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (3개 파일, 모두 `packages/embed`)
| 파일 | 현재 근거 | 변경 |
| :--- | :--- | :--- |
| `packages/embed/components/PickToolbar.tsx` | `:40` `<ToggleButton`, `:41` `pressed={active}`, `:42` `tone="sky-outline"`, `:46` `className="font-medium"`, `:48` `{active ? 'Pick 끄기' : 'Pick 시작'}`, `:84` 버튼 행 끝 | Pick 토글을 `Button variant="sky"`로 교체, 아이콘 추가, 행 끝에 '선택 중' 표시 추가 |
| `packages/embed/embed/styles.css` | `:10` 마지막 `@source not`, `:27-40` `.cp-btn` 규칙 | `:10` 뒤에 `.container` 제외 1줄, `:40` 뒤에 `.cp-pick`·`.cp-live` 규칙 |
| `packages/embed/components/PickToolbar.test.tsx` | `:11-22` 상태 전환 테스트 | 새 테스트 1건 추가, 기존 단언은 그대로 |

- `styles.css`는 intent 모듈 목록에 없던 추가 파일이다. ring과 점멸은 Tailwind 유틸리티로 구현할 수 없기 때문이다(S-3).

### 변경하지 않지만 관련된 코드
- `packages/embed/components/ui/ToggleButton.tsx:3` `TOGGLE_TONES`의 `'sky-outline': { active: 'sky', inactive: 'outline' }`(`:7`)는 그대로 둔다. `packages/embed/components/PickToolbar.tsx:53`과 `packages/embed/components/AgentPreviewPanel.tsx:123`도 이 tone을 쓰고, `packages/embed/components/ui/ToggleButton.test.tsx:53-54`·`:61-62`가 현재 값을 단언한다.
- `packages/embed/components/ui/Button.tsx:14` `sky: 'bg-sky-600 text-white'`도 그대로 쓴다. 공통 클래스는 `:4` `BASE`(`cp-btn` 포함), 결합 순서는 `:43`이다. `packages/embed/components/ui/cn.ts:3-5`는 단순 join이다.
- 렌더 위치는 `packages/embed/embed/InspectorPanel.tsx:837`, Shadow DOM 생성은 `packages/embed/embed/embed-app.tsx:84`다.
- 번들 상한은 `packages/embed/scripts/build-embed.mjs:18`(`570 * 1024` = 583,680B)이고, `:108`에서 상한 이상이면 exit 1이다.
- E2E 셀렉터: `e2e/support/inspector.ts:227`은 버튼 `textContent.trim()`의 완전 일치로 찾는다. 호출은 `:451`, `e2e/support/ui.ts:109`, `e2e/tests/ui/layer-cycling.spec.ts:7`이다. 'Pick 끄기'는 `e2e/support/inspector.ts:427`, `e2e/support/ui.ts:110`, `e2e/tests/ui/layer-cycling.spec.ts:8`에서 접근성 이름으로 찾는다.
- 데이터·API·공유 계약: (해당 사항 없음)

## 4. 기능 요구사항 (FR-n)
- **FR-1 (채움)**: 비활성 Pick 버튼은 sky 채움 배경과 흰 글자로 표시한다. 글자 대비는 기본·hover·누름 상태 모두 4.5:1 이상이다.
- **FR-2 (아이콘)**: 라벨 앞에 14px 인라인 SVG 조준선 아이콘을 표시한다. 아이콘은 `aria-hidden`이며 `<title>`이 없다. 비활성·활성 모두 표시한다.
- **FR-3 (활성 ring)**: 활성 상태에서 버튼 둘레에 3px ring을 표시한다. 호스트의 `@property` 등록 여부와 무관하게 보이고, 키보드 포커스 링과 겹치지 않아 둘을 구분할 수 있다.
- **FR-4 (선택 중 표시)**: 활성 상태에서만 버튼 행 끝에 점과 '선택 중' 텍스트를 표시한다. 점만 깜빡이고 텍스트는 고정이다. 이 표시는 버튼 바깥에 둔다.
- **FR-5 (모션 최소화)**: `prefers-reduced-motion: reduce`이면 점이 깜빡이지 않고 고정 표시된다. ring과 텍스트는 그대로다.
- **FR-6 (호환)**: Pick 버튼의 라벨, `aria-pressed`, `disabled`, `onToggle`, 첫 번째 버튼이라는 위치, 상태 전환 시 같은 DOM 요소 유지, `PickToolbarProps`를 바꾸지 않는다. DOM 이동·Undo/Redo의 모양도 그대로다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (번들)**: `inspector.iife.js`는 583,680B 미만이어야 하고 상한은 올리지 않는다. 현재 583,204B(여유 476B), 최종안 실측 583,568B(여유 112B).
- **NFR-2 (격리)**: 새 셀렉터는 `.cp-pick`·`.cp-live`로 한정한다. 생성 CSS에서 사라지는 것은 `.container` 관련 규칙뿐이어야 한다.
- **NFR-3 (최소 변경)**: §3의 3개 파일만 수정한다(AGENTS.md §3 Surgical Changes).
- **NFR-4 (의존성)**: 신규 아이콘 라이브러리를 도입하지 않는다. 인라인 SVG이므로 `THIRD_PARTY_NOTICES.md` 고지는 불필요하다.
- **NFR-5 (검증)**: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7)를 통과한다.

## 6. 인터페이스 · 데이터 스키마
- **공개 인터페이스(확정)**: `PickToolbarProps`·`ButtonProps`·`ToggleButtonProps`·`ToggleTone` 변경 없음.
- **마크업·CSS(확정, 실측 통과)**: 전체 코드는 `plan.md` Step 1·2에 있다.

| 요소 | 값 | 이유 |
| :--- | :--- | :--- |
| Pick 버튼 | `Button variant="sky" size="md"` + `aria-pressed={active}` + `cp-pick gap-1.5 font-medium` | 공통 tone을 바꾸지 않고 Pick만 채운다 |
| 배경 | `.cp-pick { background-color: var(--color-sky-700); }`, 레이어 밖 | utilities 레이어의 `bg-sky-600`을 항상 이긴다 |
| ring | `box-shadow: 0 0 0 3px #7dd3fc`, 레이어 밖 | `--tw-*`에 의존하지 않고, `@layer base`의 `.cp-btn` 그림자를 대신한다 |
| 활성+포커스 | `outline-offset: 4px` | 3px ring 바깥에 포커스 링이 따로 보인다 |
| 선택 중 | `<span className="cp-live text-xs text-sky-700">선택 중</span>`, 점은 `::before` | 텍스트 내용은 '선택 중'만 남는다 |
| 점멸 | `cp-live 1.6s infinite`, 50%에서 `opacity: 0.2`, `no-preference`일 때만 | 초당 1회 미만의 느린 점멸 |

## 7. 예외 · 엣지 케이스
1. **Tailwind `ring-*`·`shadow-*`·`focus-visible:outline-2` 사용 금지**: 미등록 호스트에서 `none`으로 계산된다. 순수 CSS만 쓴다.
2. **`className`으로 배경 덮어쓰기 금지**: `cn`이 충돌 클래스를 제거하지 않으므로 `bg-sky-700`을 넘기는 방식은 생성 순서에 좌우된다.
3. **아이콘·표시가 라벨에 섞이는 경우**: 버튼 `textContent`가 정확히 'Pick 시작'/'Pick 끄기'여야 단위 테스트와 E2E가 동작한다. 버튼 안에 다른 텍스트를 넣지 않는다.
4. **좁은 폭**: 320px 폭에서는 버튼 행이 지금처럼 두 줄이 되고 '선택 중'은 둘째 줄 끝에 놓인다(실측, 가로 넘침 없음).
5. **DOM 이동과 배타 관계**: Pick을 켜면 DOM 이동이 꺼지는 기존 동작은 그대로다. DOM 이동 중에는 '선택 중'을 표시하지 않는다.
6. **disabled**: 기존 `disabled:opacity-40`이 채움 버튼에도 적용된다.
7. **고대비(forced-colors) 모드**: `box-shadow`가 사라질 수 있으나 라벨과 '선택 중' 텍스트로 상태를 알 수 있다.

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1): 미등록·등록 호스트 모두에서 비활성 Pick의 배경이 `oklch(0.5 0.134 242.749)`(sky-700), 글자가 흰색이고 대비가 기본·hover·누름 모두 4.5:1 이상이다.
- **AC-2** (FR-2): Pick 버튼 안에 폭 14px, `aria-hidden="true"`인 `svg`가 있고 `<title>`은 없다. 접근성 이름은 라벨과 정확히 같다.
- **AC-3** (FR-3): 두 호스트 모두에서 활성 Pick의 `box-shadow`가 `rgb(125, 211, 252) 0px 0px 0px 3px`이다. Tab 포커스 시 outline이 `2px solid rgb(14, 165, 233)`, offset `4px`다.
- **AC-4** (FR-4): '선택 중'은 활성일 때만 버튼 바깥에 있고, 점의 `opacity`가 시간에 따라 변한다.
- **AC-5** (FR-5): `prefers-reduced-motion: reduce`에서 점의 `animation-name`이 `none`이고 `opacity`가 1로 유지된다.
- **AC-6** (FR-6): 기존 단언을 고치지 않고 `pnpm --filter @csspicker/embed test`가 통과하며, FR-1·2·4를 확인하는 새 테스트가 있다.
- **AC-7** (FR-6): `pnpm test:e2e --project=ui-shadcn`이 통과한다(빌드 선행).
- **AC-8** (NFR-1·2): `pnpm --filter @csspicker/embed build`가 exit 0이고 583,680B 미만이다. 생성 CSS에서 제거된 규칙은 `.container` 관련뿐이다.
- **AC-9** (FR-6·NFR-3): 320px 폭에서 버튼 행과 패널에 가로 넘침이 없고, DOM 이동 버튼의 클래스가 변경 전과 같으며, 코드 diff가 §3의 3개 파일뿐이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 공통 버튼 어포던스(INT-20261224-124452)·Pick 강조(INT-20261224-124453)·패널 시각 위계/입력 경계(INT-20261224-124920) 3개 intent로 분리하고 디자인 토큰 전면 개편만 제외한다. 근거: 사용자 범위 확장 지시(2026-12-24). 폐기 대안: 버튼 한정 범위, 디자인 토큰 전면 개편.
- **D-02**: intent 등록만 하고 구현은 추후에 한다. 근거: 공통 Button 변경이 전 패널·기존 테스트에 파급되어 intent→spec/plan 경유가 안전하다. 폐기 대안: intent 파이프라인 즉시 실행, INBOX 캡처만.
- **D-03**: 채운 버튼+아이콘+켜짐 표시로 강조한다. 근거: 꺼진 상태에서 클릭 가능성을 즉시 인지하고, 켜진 상태는 링·점멸로 '선택 중'을 구분한다. 폐기 대안: outline 유지·테두리만 진하게(sky-500 2px), 전폭 대형 버튼(높이 40px). (grill_me 2026-12-24 사용자 선택)
- **D-04**: 그룹 2/3으로 Pick 강조만 단독 분리한다. 근거: ①독립 결과 ③영향 경계(PickToolbar.tsx vs Button.tsx·ToggleButton.tsx) ④의존 0 ⑤독립 검증 가능. 폐기 대안: 공통 버튼 어포던스와 1개 intent로 묶음.

### 명세 단계 설계 결정
- **S-1**: Pick만 `ToggleButton` 대신 `Button variant="sky"`에 `aria-pressed`를 직접 준다. 근거: 두 상태가 모두 채움이라 tone 매핑이 필요 없다. 폐기 대안: `sky-outline` 정의 변경(범위 밖 2곳과 기존 테스트가 깨짐), 사용처가 하나뿐인 새 tone 추가.
- **S-2**: Pick 배경은 sky-700으로 한다. 근거: sky-600의 흰 글자 대비는 `4.02:1`로 미달인데, sky-700은 CSS 한 줄로 `5.86:1`이 된다. 폐기 대안: sky-600 유지 후 잔여 리스크로 기록.
- **S-3**: ring과 점멸은 `styles.css`의 순수 CSS로 구현한다. 근거: §7-1. 폐기 대안: Tailwind `ring-*`·`animate-pulse`, 전역 `--tw-*` 보정.
- **S-4**: '선택 중'은 버튼 바깥, 행의 끝에 둔다. 근거: 라벨 완전 일치 셀렉터를 깨지 않고, 켜고 끌 때 다른 버튼이 밀리지 않는다(실측에서 위치 동일). 상태는 이미 `aria-pressed`로 전달되므로 live region은 추가하지 않는다. 폐기 대안: 버튼 안에 배치, hint 문구에 합치기.
- **S-5**: `styles.css`에 `@source not inline('container');`를 추가한다. 근거: 제외 없이 빌드한 시도 4종은 583,703~583,790B로 모두 상한을 넘었다. `.container`는 변수명을 Tailwind가 클래스로 오인해 만든 규칙으로 실제 사용처가 없고, 제외하면 272B가 줄어든다. 폐기 대안: 상한 상향, 점멸·아이콘 생략.

### 환경·재현
- intent 원문: embed 패널 PickToolbar 비활성 상태에서 'Pick 시작'이 흰 배경+border-slate-300 outline으로 표시됨.
- 실측 환경: 저장소 밖 사본, Tailwind 4.3.5, Playwright Chromium. 빈 페이지(미등록)와 `@property`를 문서에 넣은 페이지(등록)에 번들을 로드했다. 데몬은 연결하지 않았다.

### 실측 결과 (최종안)
| 항목 | 값 |
| :--- | :--- |
| 번들 | 583,568B(기준 583,204B 대비 +364B, 여유 112B), CSS 16,698B. 사본의 변경 전 빌드는 583,204B로 원본과 일치 |
| 생성 CSS 차이 | 제거 6개 모두 `.container`, 추가는 `.cp-pick`·`.cp-live` 관련 6개뿐 |
| 대비(흰 글자) | 기본 `5.86:1`, hover `5.61:1`, 누름 `5.33:1` |
| ring·포커스 | 두 호스트 모두 AC-3 값과 일치 |
| 점멸 | `no-preference`에서 `opacity` 0.20~1.00 변화, `reduce`에서 `animation-name: none`·`opacity` 1.00 고정 |
| 320px 폭 | 버튼 행 266/266px, 패널 294/294px(`scrollWidth`/`clientWidth`), 넘침 없음 |
| 토글 시 크기 | 버튼 95.58×32px로 동일(실측 환경 글꼴 기준) |
| 정적·단위 | 타입 검사 exit 0, embed 전체 테스트 129파일 1,186건 통과(새 테스트 1건 포함) |

### 미실측 항목
- E2E, 루트 `pnpm lint`.
- 한글 글꼴이 있는 환경의 폭(실측 환경에는 한글 글꼴이 없어 네모로 표시됨), 고대비 모드, Chromium 외 브라우저, disabled 상태의 화면.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 번들 여유가 112B로 줄어 다음 embed 변경이 상한에 걸리기 쉽다 | 중간 | 이번에는 plan의 코드를 그대로 쓴다. 후속 INT-20261224-124920·INT-20261224-125448·INT-20261224-130819에 여유를 알린다 |
| R-2 | 나중에 Tailwind `container` 클래스를 쓰면 적용되지 않는다 | 낮음 | 현재 사용처 없음. `styles.css`의 제외 줄로 원인을 찾을 수 있다 |
| R-3 | ring과 흰 배경의 대비가 `1.67:1`로 옅다 | 낮음 | 버튼 배경과는 `3.51:1`이고, 라벨·'선택 중' 표시가 상태를 함께 알린다 |
| R-4 | 점멸은 활성 상태 동안 계속된다 | 낮음 | 느린 점멸이고, Pick을 끄거나 모션 최소화 설정으로 멈춘다 |
| R-5 | 글꼴에 따라 420px 패널에서도 '선택 중'이 다음 줄로 넘어갈 수 있다 | 낮음 | `flex-wrap`이라 넘침은 없다. 한글 글꼴 환경에서 화면 확인 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-nn`·근거·폐기 대안 | `- D-01:` ~ `- D-04:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-nn`의 폐기 대안 | §7·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`(모션 최소화 미확정 가정) | FR-5로 확정 | §2·§4 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 | §3·§6 | 기록 |

- **새 세션 모의 독해**: 통과. 적용할 코드 전문, 삽입 위치, 합격 수치, 측정 방법이 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
