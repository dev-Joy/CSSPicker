# Spec: 패널 스크롤 경계에서 포커스 링이 잘리는 문제 수정
- Intent: [INT-20261225-003529](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:29+09:00

## 1. 개요
- **원 요구·출처**: embed 패널 `hover 고정` 버튼에 키보드 포커스 시 포커스 링 아래쪽 4px이 패널 스크롤 경계에 걸려 잘림 — `packages/embed/components/HoverPinToggle.tsx`, `INT-20261224-124920` 검증 중 발견(변경 전부터 존재, 2026-12-25) (출처: `IDEA-20261225-002822`).
- **목적**: 키보드로 `hover 고정`(현행 라벨: `마우스 올림 상태 고정`) 버튼 및 패널 내 포커스 가능한 컨트롤로 이동할 때 포커스 링이 패널 스크롤 경계에서 잘리지 않고 네 방향 모두 온전히 보이도록 수정한다.
- **선행 확인**: 원인은 아직 브라우저에서 실측되지 않은 추정 상태이므로, 구현 착수 시 첫 행동은 브라우저에서 해당 잘림 현상을 재현해 스크롤 컨테이너 경계 원인 여부를 확정하는 것이다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  - 브라우저에서 키보드 `Tab` 이동으로 `HoverPinToggle` 버튼 포커스 링 아래쪽 4px 잘림 재현 및 원인 확정.
  - 스크롤 컨테이너(`.cp-embed-panel`) 경계 원인으로 확정 시, 패널 내 모든 포커스 가능 컨트롤(`.cp-btn`·`.cp-field`·체크박스/라디오/레인지·활성 `.cp-pick`)의 포커스 링이 상·하·좌·우 네 방향 모두 잘리지 않도록 `scroll-padding` 등 컨테이너 수준 CSS 보정 적용(`floating`·`right`·`bottom` 모든 dock 모드 포함).
  - 버튼 문구에 의존하지 않는 선택자 기반 키보드 포커스 E2E 회귀 테스트 추가 및 기존 `@csspicker/embed` 단위 테스트·빌드 검증.
- **Out-of-scope**:
  - 포커스 링의 색(`#0ea5e9`), 두께(`2px`), `outline-offset` 등 `focus-visible` 시각 스타일 자체 변경(`INT-20261224-130821` 범위 밖 기준 유지).
  - 버튼 라벨·문구 변경(`INT-20261224-130819`에서 `마우스 올림 상태 고정`으로 기완료) 및 문구 대비 조정(`INT-20261224-125449` 소관).
  - 가로 넘침 레이아웃 개편(`INT-20261224-130822` 소관).
  - `@csspicker/shared` 계약·데몬·MCP 서버 변경.

## 3. 영향 시스템 · 모듈 · 데이터
- **대상 패키지**: `@csspicker/embed` 및 루트 `e2e/` 테스트(공유 계약·데몬·MCP 서버 무변경).
- **실존 파일 및 심볼 근거 (HEAD `0679905` 기준 실존 확인, 위치는 줄 번호 대신 심볼·선택자로 표기)**:

| 경로 · 심볼 | 확인된 사실 | 비고 |
| :--- | :--- | :--- |
| `packages/embed/embed/styles.css` `.cp-btn, .cp-field` 기본 규칙 | `.cp-btn, .cp-field` 기본 `border: 1px` 스타일 | - |
| `packages/embed/embed/styles.css` 공통 `:focus-visible` 규칙 | `:is(.cp-btn, .cp-field, [type='checkbox'], [type='radio'], [type='range']):focus-visible { outline: 2px solid #0ea5e9; outline-offset: 2px; }` (바깥 4px) | 일반 컨트롤 포커스 링 돌출 4px |
| `packages/embed/embed/styles.css` 활성 `.cp-pick` `:focus-visible` 규칙 | `.cp-pick &[aria-pressed='true']:focus-visible { outline-offset: 4px; }` (바깥 6px) | 활성 `.cp-pick` 돌출 6px |
| `packages/embed/embed/styles.css` `.cp-embed-panel` 규칙 | `.cp-embed-panel { pointer-events: auto; position: fixed; overflow: auto; overflow-wrap: break-word; background: #fff; border: 1px solid #cbd5e1; }` | `scroll-padding`·`scroll-margin`은 `packages/embed/`·`e2e/` 전체 0건 |
| `packages/embed/embed/styles.css` `data-dock='floating'` 규칙 | `.cp-embed-panel[data-dock='floating']` dock 변형 규칙 | - |
| `packages/embed/embed/styles.css` `data-dock='right'` 규칙 | `.cp-embed-panel[data-dock='right']` dock 변형 규칙 | - |
| `packages/embed/embed/styles.css` `data-dock='bottom'` 규칙 | `.cp-embed-panel[data-dock='bottom']` dock 변형 규칙 | - |
| `packages/embed/embed/InspectorPanel.tsx` 패널 루트(`data-cp-embed-panel`) | 스크롤 컨테이너 루트(`className="cp-embed-panel space-y-5 p-3.5 text-[15px]"`, `data-cp-embed-panel=""`, `data-dock={dock}`) | - |
| `packages/embed/components/HoverPinToggle.tsx` `Panel` 루트 | `<Panel as="section" className="space-y-1.5 text-xs" aria-label={UI_TERMS.hoverPin} ...>` (기본 `padding='md'` = `p-2.5`, `Panel.tsx`의 `Panel`), `data-hover-pin-cdp-unsupported="true"` | - |
| `packages/embed/components/HoverPinToggle.tsx` 토글 행 | 바깥 `<div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">`, 안쪽 `<div className="flex flex-wrap items-center gap-2">` | **드리프트**: `intent.md` 기재 `flex items-center gap-2`에서 `flex-wrap` 추가됨 |
| `packages/embed/components/HoverPinToggle.tsx` `ToggleButton` | `<ToggleButton pressed={active} tone="sky" size="sm" aria-label={...} className="font-medium">` | 버튼 자체 `data-testid` 없음 |
| `packages/embed/components/HoverPinToggle.tsx` 상태 표시 `span` | `data-hover-pin-mode={effectiveMode}` | 문구 비의존 선택자 기준점 |
| `packages/embed/lib/ui-terms.ts` `UI_TERMS.hoverPin` | `hoverPin: '마우스 올림 상태 고정'` | `INT-20261224-130819` 기완료 반영(`docs/intent/done/INT-20261224-130819-embed-plain-language-copy/result.md`) |
| `docs/intent/done/INT-20261224-124920-embed-panel-visual-hierarchy/result.md` "잔여 리스크 및 후속" 절 | "`hover 고정` 버튼의 포커스 링 아래쪽 4px이 스크롤 경계에 걸린다." (변경 전부터 있던 문제) | 원문 일치 |
| `e2e/tests/ui/panel-keyboard.spec.ts` | `[data-cp-embed-panel]` 참조 기존 키보드 테스트 | 회귀 테스트 확장 대상 |
| `packages/embed/components/HoverPinToggle.test.tsx` | 컴포넌트 단위 테스트 | 기존 회귀 확인 대상 |
| `e2e/tests/ui/panel-narrow.spec.ts` · `e2e/tests/ui/hover-portal.spec.ts` | 인접 E2E 테스트 | 회귀 확인 대상 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (브라우저 재현 및 원인 확정)**: 실제 브라우저 환경에서 스크롤이 발생하는 embed 패널에 키보드 `Tab`으로 이동해 `HoverPinToggle` 버튼 포커스 시 포커스 링 아래쪽 4px이 `.cp-embed-panel` 스크롤 경계에 걸려 잘리는지 재현하고, 원인이 스크롤 컨테이너의 자동 스크롤 경계(요소 border-box까지만 스크롤)인지 또는 별도 클리핑(`overflow`) 원인인지 실측 확정한다.
- **FR-2 (스크롤 컨테이너 포커스 링 여유 확보)**: 원인이 `.cp-embed-panel` 스크롤 컨테이너로 확정되면, `packages/embed/embed/styles.css`의 `.cp-embed-panel`에 `scroll-padding: 8px;`를 추가하여 키보드 포커스로 자동 스크롤될 때 일반 컨트롤 포커스 링 돌출(4px = `outline: 2px` + `outline-offset: 2px`)과 활성 `.cp-pick` 포커스 링 돌출(6px = `outline: 2px` + `outline-offset: 4px`) 모두 상·하·좌·우 네 방향에서 2px 이상의 여유를 두고 스크롤 경계 안쪽에 온전히 표시되게 한다.
- **FR-3 (패널 전반 컨트롤 및 Dock 모드 일관성)**: `HoverPinToggle` 버튼뿐 아니라 패널 내부의 다른 `.cp-btn`·`.cp-field`·체크박스/라디오/레인지·활성 `.cp-pick` 컨트롤로 키보드 포커스가 이동할 때도 `floating`·`right`·`bottom` 모든 dock 상태에서 동일한 포커스 링 잘림이 없어야 한다.
- **FR-4 (문구 비의존 회귀 테스트)**: `e2e/tests/ui/panel-keyboard.spec.ts`에 버튼 표시 문구(`hover 고정`·`마우스 올림 상태 고정`)에 의존하지 않는 구조 선택자(편집 패널도 `section`이라 `:not(:has(section))`로 가장 안쪽만 고름. 없으면 버튼 4개가 잡힘, `[data-cp-embed-panel] section:has([data-hover-pin-mode]):not(:has(section)) button[aria-pressed]`)로 토글을 찾아 포커스 링 여유(상·하·좌·우 ≥ 4px, 활성 `.cp-pick`은 ≥ 6px)를 검증하는 E2E 테스트 K-8을 추가한다. 측정 방식: 뷰포트 높이 400에서 대상을 패널 스크롤 경계에 6px 걸치게 두고, 이웃 탭 정지점에서 실제 `Tab`(아래 경계)·`Shift+Tab`(위 경계)으로 들어가 잰다. 대상은 dock 3종 × (hover 토글, `요소 상태` select) × 위·아래 12건과 활성 `.cp-pick` 1건(패널 위쪽에 있어 위 경계만)이다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (레이아웃·시각 무변경)**: `scroll-padding` 적용은 스크롤 스냅/자동 스크롤 오프셋에만 영향을 주며, 패널의 시각적 `padding`(`p-3.5`)·크기·배치·포커스 링 색상(`#0ea5e9`)·두께(`2px`)·`outline-offset`을 변경하지 않는다.
- **NFR-2 (테스트 문구 비의존성)**: K-8은 hover 고정 버튼 문구(AC-4의 금지 문구 2종)에 의존하지 않고, 이 버튼은 `data-hover-pin-mode`·`aria-pressed` 구조 선택자로 찾는다. 요소 선택 준비 단계의 공용 헬퍼, `.cp-pick` 상태 버튼(`pickOn`/`pickOff`), `요소 상태` select는 기존 K 테스트와 같은 라벨 기반 locator를 쓴다.
- **NFR-3 (패키지 경계 및 인코딩 준수)**: `packages/embed`는 Node 내장 모듈을 import하지 않으며, 모든 수정 파일은 UTF-8(No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 유지한다.
- **NFR-4 (빌드·테스트 무결성)**: `pnpm --filter @csspicker/embed test`와 `pnpm --filter @csspicker/embed build`가 오류 없이 통과해야 한다.

## 6. 인터페이스 · 데이터 스키마
- **확정 — CSS 규칙 변경 (`packages/embed/embed/styles.css` `.cp-embed-panel`)**:
  ```css
  .cp-embed-panel {
    pointer-events: auto;
    position: fixed;
    overflow: auto;
    overflow-wrap: break-word;
    scroll-padding: 8px;
    background: #fff;
    border: 1px solid #cbd5e1;
  }
  ```
- **확정 — E2E 테스트 선택자 계약**:
  - 패널 스크롤 컨테이너: `[data-cp-embed-panel]` (`InspectorPanel.tsx` 패널 루트, `panel-keyboard.spec.ts`)
  - Hover 고정 토글 버튼(문구 비의존): `[data-cp-embed-panel] section:has([data-hover-pin-mode]):not(:has(section)) button[aria-pressed]` (`HoverPinToggle.tsx` `ToggleButton`·상태 표시 `span`)
- **API·데이터 스키마·공유 계약(`@csspicker/shared`)**: `(해당 사항 없음)` — 런타임 데이터 구조 및 컴포넌트 props 변경 없음.

## 7. 예외 · 엣지 케이스
- **E-1 (원인이 스크롤 컨테이너가 아닌 경우)**: 브라우저 재현 결과 `scroll-padding`이 해소하지 못하는 중간 래퍼의 `overflow: hidden`/`clip` 또는 Shadow DOM/포털 레이어 잘림이 원인이라면, `styles.css` 단독 패치를 강행하지 않고 원인을 `zAgent-code-planner`로 회귀 보고해 최소 수정 범위를 재설계한다.
- **E-2 (스크롤 최상단·최하단 경계 요소)**: 요소가 스크롤 컨테이너의 물리적 최상단 또는 최하단에 위치해 더 이상 스크롤할 수 없는 경우 `scroll-padding`만으로 추가 이동은 불가능하나, 현재 `.cp-embed-panel`의 `p-3.5`(14px)와 `Panel`의 `p-2.5`(10px) 내부 패딩이 합산 24px(최소 14px)로 포커스 링 돌출(최대 6px)보다 크므로 물리적 끝단에서도 링이 잘리지 않음을 브라우저에서 함께 확인한다.
- **E-3 (활성 `.cp-pick` 6px 돌출)**: `.cp-pick &[aria-pressed='true']:focus-visible`은 `outline: 2px` + `outline-offset: 4px` = 6px 돌출하므로, `scroll-padding: 4px`를 쓰면 활성 `.cp-pick`에서 2px이 다시 잘린다. 반드시 `8px`(≥ 6px) 이상을 사용한다.
- **E-4 (좁은 뷰포트·Dock 전환)**: `floating`·`right`·`bottom` dock 및 좁은 뷰포트(`panel-narrow.spec.ts` 조건)에서 가로·세로 스크롤이 동시에 발생할 때도 4방향 shorthand `scroll-padding: 8px;`가 상·하·좌·우 모두에 적용되어 잘림을 방지한다.
- **E-5 (기각 대안 — 버튼 개별 `scroll-margin` 또는 `focus-visible` 축소)**: 개별 버튼에만 `scroll-margin`을 주면 다른 `.cp-btn`·`.cp-field`에서 동일 문제가 재발하고, `outline-offset`을 줄이는 방식은 Out-of-scope(`INT-20261224-130821` 범위 밖 제약)에 위배되므로 채택하지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1 (재현·원인 확인)**: 브라우저에서 스크롤 상태의 embed 패널에 `Tab`으로 이동했을 때 기존 잘림 원인이 확인·기록된다(실측 결과: `plan.md` Step 1).
- **AC-2 (`HoverPinToggle` 4방향 가시성)**: 키보드 `Tab`으로 `[data-cp-embed-panel] section:has([data-hover-pin-mode]):not(:has(section)) button[aria-pressed]`에 포커스했을 때, 버튼의 `getBoundingClientRect()`가 스크롤 컨테이너(`[data-cp-embed-panel]`)의 가시 영역 안쪽으로 상·하·좌·우 최소 4px 이상 여유를 확보하여 포커스 링(4px)이 네 방향 모두 잘리지 않는다.
- **AC-3 (패널 타 컨트롤 일관성)**: 패널 내 다른 `.cp-btn`·`.cp-field` 및 활성 `.cp-pick`(`[aria-pressed='true']`)에 키보드 포커스로 스크롤 이동했을 때 포커스 링(일반 4px, 활성 `.cp-pick` 6px)이 스크롤 경계에 걸려 잘리지 않는다.
- **AC-4 (문구 비의존 테스트 통과)**: 신규·수정 E2E 테스트에 버튼 라벨 문자열(`hover 고정`, `마우스 올림 상태 고정`)이 포함되지 않으며, `panel-keyboard.spec.ts` 및 관련 E2E 테스트가 통과한다.
- **AC-5 (패키지 검증 통과)**: `pnpm --filter @csspicker/embed test`와 `pnpm --filter @csspicker/embed build`가 Exit Code 0으로 통과한다.

## 9. 가정과 리스크
- **가정**:
  - A-1: 잘림 원인은 브라우저의 `focus()` 자동 스크롤이 요소 border-box까지만 스크롤해 바깥 4px(`outline` 2px + `outline-offset` 2px)이 `.cp-embed-panel`(`overflow: auto`) 경계에 걸리는 현상이다(브라우저 재현으로 확인됨 — `plan.md` Step 1 실측 결과).
  - A-2: 대상 브라우저는 Chromium/모던 브라우저이며 CSS `scroll-padding` shorthand를 표준 지원한다.
- **결정 및 관련 Intent 정합**:
  - `D-01`: 별도 intent로 진행 — 근거: `125449`는 이 버튼의 문구 대비만, `130821`은 `focus-visible` 시각 스타일을 범위 밖으로 명시, `130822`는 가로 넘침만 다룸.
  - 관련 intent: `INT-20261225-003530`, `INT-20261224-130819`(`done` 전이 완료, `packages/embed/lib/ui-terms.ts` `hoverPin: '마우스 올림 상태 고정'` 기반영 — 문구 비의존 테스트 제약 유지).
- **리스크**:
  - R-1: 브라우저 재현 시 스크롤 컨테이너 외 다른 조상 요소의 `overflow: hidden`이 원인일 가능성 → Step 1 실측 후 원인 불일치 시 설계 회귀.
  - R-2: `HoverPinToggle.tsx` 토글 행의 `flex-wrap` 추가 등 `06d96d3` → `0679905` 사이 코드 이동 → 본 명세는 줄 번호 대신 심볼·선택자로 위치를 표기한다.

### 인계 충실성 대조표 (11범주)
| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (`IDEA-20261225-002822`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (`hover 고정` 4px 잘림, 키보드 사용자) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (네 방향 가시성, 타 버튼·입력 확장) | §4(FR-2·FR-3)·§8(AC-2·AC-3) | §3 | 통과 |
| ④ 영향 시스템·코드 위치 | `## 영향` + `- 참조:` (`styles.css`, `HoverPinToggle.tsx`, `InspectorPanel.tsx`, `result.md` "잔여 리스크 및 후속" 절) | §3(HEAD `0679905` 심볼 표기) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (원인 추정·미재현, `scroll-padding` 후보, `130819` 문구 비의존) | §4(FR-1·FR-4)·§5(NFR-2)·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (`125449`·`130821`·`130822` 분리 근거) | §2·§7(E-5)·§9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (포커스 링 색·두께 변경, 라벨 변경) | §2·§5(NFR-1) | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:`·`## 제약` (문구 비의존 선택자, 개별 `scroll-margin`/스타일 축소 기각) | §6·§7(E-5) | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`→`0679905`, `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`) | §3·§5(NFR-4)·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`), `## 제약`(원인 추정) | §9(A-1)·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (첫 행동: 브라우저 재현·원인 확인, Spec/Plan Gate 선행) | §1·§4(FR-1)·§9(모의 독해) | §2(Step 1)·§3·§6 | 통과 |

- **충실성 3종 검증**:
  - 코드 위치 재실존: 통과 (`zAgent-researcher` HEAD `0679905` 실측 기준; 2026-12-25 줄 번호 인용을 심볼·절 표기로 전환, `HoverPinToggle.tsx` 토글 행 `flex-wrap` 차이 명시).
  - 원문 보존: 통과 (`06d96d3`, `0679905`, `IDEA-20261225-002822`, `INT-20261224-124920`, `INT-20261224-130819`, `INT-20261225-003530`, `4px`, `6px`, `outline: 2px`, `outline-offset: 2px`, `p-2.5`, `p-3.5`, `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build` 등 원문 토큰 100% 보존).
  - 새 세션 모의 독해 판정: **통과** — 새 세션이 `spec.md`와 `plan.md`만으로 Step 1 브라우저 재현 → `styles.css` `.cp-embed-panel` `scroll-padding: 8px` 적용 → 문구 비의존 E2E 테스트 및 패키지 검증까지 추가 맥락 조회 없이 즉시 실행 가능하다.

## 10. 미해결 질문 (Open questions)
- 없음
