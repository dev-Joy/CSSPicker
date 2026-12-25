# Plan: 패널 스크롤 경계에서 포커스 링이 잘리는 문제 수정
- Intent: [INT-20261225-003529](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:29+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 2 (Standard)**
- **근거**:
  - 단일 프론트엔드 패키지(`@csspicker/embed`)의 CSS 스크롤 컨테이너 규칙(`packages/embed/embed/styles.css`)과 E2E 키보드 회귀 테스트(`e2e/tests/ui/panel-keyboard.spec.ts`)에 국한된 국소 수정이다.
  - `@csspicker/shared` 스키마·데몬·MCP 서버·배포 자산 변경은 없으나, 실제 브라우저 키보드 포커스·스크롤 동작 재현 및 E2E 검증이 필요하므로 Tier 1(Fast)이 아닌 Tier 2(Standard)로 산정한다.

## 2. 실행 순서 (Steps)
- **전제 (spec 누락분)**: `HoverPinToggle`은 요소를 선택한 뒤 고급 옵션(`EditPanel.tsx`의 `AdvancedOptions`)을 펼쳐야 보이므로, Step 1·Step 3은 이 상태를 먼저 만든다.

1. **Step 1 — 브라우저 재현 및 원인 확정 (FR-1, AC-1)**
   - **작업**: 기존 E2E 환경(`e2e/tests/ui/panel-keyboard.spec.ts` 기준) 또는 브라우저 도구로 스크롤이 발생하는 embed 패널을 열고, 키보드 `Tab`으로 `[data-cp-embed-panel] section:has([data-hover-pin-mode]):not(:has(section)) button[aria-pressed]`에 이동해 포커스 링 아래쪽 4px이 `.cp-embed-panel` 경계에 걸려 잘리는지 실측 확인한다.
   - **검증**: 버튼 `getBoundingClientRect()`와 `[data-cp-embed-panel]` 뷰포트 경계 차이를 측정해 원인이 스크롤 컨테이너 자동 스크롤 경계인지 판정한다.
   - **실측 결과 (AC-1)**: 수정 전 dock 3종 × (hover 토글, `요소 상태` select) × 위·아래 12건에서 링이 4px, 활성 `.cp-pick` 위쪽 1건에서 6px 잘렸다. 원인은 자동 스크롤이 대상을 스크롤 경계에 여유 0px로 붙이는 것이다. 수정 후 13조합 모두 잘림 0. 활성 `.cp-pick`은 위 경계만 측정했다.
   - **롤백/분기**: 코드 변경 없음(읽기/관측 단계). 원인이 스크롤 컨테이너가 아닌 별도 `overflow: hidden` 등이라면 구현을 중단하고 `zAgent-code-planner`로 회귀한다.
2. **Step 2 — `.cp-embed-panel`에 `scroll-padding: 8px` 적용 (FR-2, FR-3, NFR-1)**
   - **작업**: `packages/embed/embed/styles.css`의 `.cp-embed-panel` 규칙에 `scroll-padding: 8px;`를 추가한다(일반 컨트롤 4px, 활성 `.cp-pick` 6px 모두 4방향 커버, `floating`·`right`·`bottom` dock 공통 적용).
   - **검증**: 브라우저에서 `HoverPinToggle` 버튼·타 `.cp-btn`/`.cp-field`·활성 `.cp-pick` 포커스 이동 시 4방향 포커스 링이 잘리지 않고 레이아웃 크기/패딩 변화가 없음을 확인한다.
   - **롤백**: `git checkout -- packages/embed/embed/styles.css`.
3. **Step 3 — 문구 비의존 E2E 회귀 테스트 추가 (FR-4, NFR-2, AC-2, AC-3, AC-4)**
   - **작업**: `e2e/tests/ui/panel-keyboard.spec.ts`에 `[data-cp-embed-panel] section:has([data-hover-pin-mode]):not(:has(section)) button[aria-pressed]` (편집 패널도 `section`이라 `:not(:has(section))` 필요), `요소 상태` select, 활성 `.cp-pick`의 포커스 링 여유(일반 ≥ 4px, 활성 `.cp-pick` ≥ 6px)를 검증하는 K-8을 추가한다. 뷰포트 높이 400에서 대상을 경계에 6px 걸치고 실제 `Tab`/`Shift+Tab`으로 들어가 잰다(hover 고정 버튼 문구 2종 사용 금지, 그 밖의 라벨 기반 locator는 spec NFR-2를 따른다).
   - **검증**: `panel-keyboard.spec.ts` 및 인접 UI E2E(`e2e/tests/ui/panel-narrow.spec.ts`, `e2e/tests/ui/hover-portal.spec.ts`) 실행 통과 확인.
   - **롤백**: `git checkout -- e2e/tests/ui/panel-keyboard.spec.ts`.
4. **Step 4 — 패키지 단위 테스트 및 빌드 검증 (NFR-3, NFR-4, AC-5)**
   - **작업**: `pnpm --filter @csspicker/embed test`와 `pnpm --filter @csspicker/embed build`를 실행하고, 수정 파일의 UTF-8(No BOM)·순수 LF·문구 비의존성·최소 변경(Minimal Diff)을 확인한다.
   - **검증**: 모든 명령 Exit Code 0.
   - **롤백**: 실패 원인에 따라 Step 2 또는 Step 3으로 회귀.

## 3. Intent 태스크 매핑
- `intent.md` 현재 상태: `active` 전이 시 `T-01`~`T-04`로 분해 완료(2026-12-25).

| Intent 태스크 | 대응 Step | 대응 FR / AC | 설명 |
| :--- | :--- | :--- | :--- |
| `T-01` | Step 1 | FR-1, AC-1 | 브라우저 재현 및 스크롤 경계 원인 확정 |
| `T-02` | Step 2 | FR-2, FR-3, AC-2, AC-3 | `packages/embed/embed/styles.css` `.cp-embed-panel` `scroll-padding: 8px` 적용 |
| `T-03` | Step 3 | FR-4, AC-2, AC-3, AC-4 | `e2e/tests/ui/panel-keyboard.spec.ts` 문구 비의존 회귀 테스트 추가 |
| `T-04` | Step 4 | NFR-3, NFR-4, AC-5 | `@csspicker/embed` 단위 테스트·빌드 및 인접 E2E 회귀 검증 |

## 4. 검증 계획 (DoD)
- **정합성 게이트**: `게이트: 조건부-실행 / 근거: Tier 2 embed 스타일·접근성 수정(공유 계약·배포 자산 미수정) / 방식: 1-pass`
- **필수 검증 명령 (Tier 2 표준 확인)**:
  - 단위 테스트: `pnpm --filter @csspicker/embed test` (기존 `packages/embed/components/HoverPinToggle.test.tsx` 포함)
  - 패키지 빌드·타입 확인: `pnpm --filter @csspicker/embed build`
  - 브라우저·E2E 검증: `e2e/tests/ui/panel-keyboard.spec.ts`(신규 회귀 케이스 포함) 및 인접 `e2e/tests/ui/panel-narrow.spec.ts`, `e2e/tests/ui/hover-portal.spec.ts` 실행(브라우저 도구 우선순위: `ego-browser → Aside MCP → 프로젝트 E2E(Playwright)`).
- **완료 조건**:
  - AC-1~AC-5 모두 충족, 콘솔 에러 0건, `zAgent-code-tester` Pass 보고 수신.
  - `zAgent-conformance-reviewer` 1-pass `PASS`(또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`).

## 5. 리스크 · 파급
- **원인 가설 불일치 리스크**: `intent.md` 작성 시점(`06d96d3`)에 브라우저 미재현 상태였으므로 Step 1에서 스크롤 컨테이너 외 원인(중간 래퍼 `overflow` 등)이 드러날 수 있음 → Step 1을 선행 게이트로 두어 잘못된 CSS 수정 방지.
- **활성 `.cp-pick` 6px 돌출 누락 리스크**: `intent.md`의 4px 기준만 보고 `scroll-padding: 4px`를 넣으면 `styles.css`의 활성 `.cp-pick` 포커스 규칙(6px)에서 2px 잘림 잔존 → `8px`로 설계해 선제 차단.
- **문구 변경 결합 리스크**: `INT-20261224-130819`로 라벨이 `마우스 올림 상태 고정`으로 변경되었고 추후 재변경 가능 → 구조 선택자(`[data-cp-embed-panel] section:has([data-hover-pin-mode]):not(:has(section)) button[aria-pressed]`) 고정으로 결합 차단.
- **파급 범위**: `.cp-embed-panel`의 `scroll-padding`은 스크롤 포지셔닝 여백만 조정하므로 기존 레이아웃·시각 스타일(`INT-20261224-125449`·`130821`·`130822`) 및 다른 패키지(`shared`·`daemon`·`mcp-server`)에 부작용 없음.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: 브라우저 Tab 재현 및 원인 확정"] --> C1{"스크롤 컨테이너\n경계 원인인가?"}
  C1 -- "예" --> S2["Step 2: styles.css .cp-embed-panel\nscroll-padding: 8px 적용"]
  C1 -- "아니오" --> R1["zAgent-code-planner 회귀\n(원인 기반 재설계)"]
  S2 --> S3["Step 3: panel-keyboard.spec.ts\n문구 비의존 E2E 회귀 테스트 추가"]
  S3 --> S4["Step 4: embed test / build\n및 인접 E2E 검증"]
  S4 --> CR["zAgent-conformance-reviewer\n1-pass 정합성 검증"]
  CR --> DONE["완료 보고 (active 유지, done 전이는 사용자 확인 후)"]
```
