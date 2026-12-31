# Plan: Chrome AI 자동 감지 및 접속 직후 상단 설치 여부 프롬프트
- Intent: [INT-20261231-100534](intent.md) | Tier: 2 | 작성일: 2026-12-31
- Intent updated_at: 2026-12-31T10:39:57+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **등급**: **Tier 2** (중간 규모 기능 추가)
- **산정 근거**:
  - 변경 범위가 `packages/embed` 단일 패키지에 한정되며 `packages/shared` 계약 스키마·`packages/daemon`·`packages/cli` 수정이 없다.
  - 신규 순수 유틸(`chrome-browser.ts`), 신규 React 컴포넌트(`ChromeAiInstallPrompt.tsx`), 기존 훅 상태 확장(`use-style-request-preview.ts`), 호스트 패널 연결(`InspectorPanel.tsx`) 및 단위 테스트 추가가 포함되어 단순 수정(Tier 1)을 초과하고 아키텍처/다중 패키지 변경(Tier 3)에는 해당하지 않는다.

## 2. 구현 단계 (Atomic Steps)

### Step 1 — Chrome 데스크톱 브라우저 감지 유틸 추가 (`FR-3`, `AC-2`)
- **변경 파일**:
  - 신규: `packages/embed/lib/style-request/chrome-browser.ts` (`BrowserNavigatorLike`, `isChromeDesktopBrowser`)
  - 신규: `packages/embed/lib/style-request/chrome-browser.test.ts`
- **내용**: `userAgentData.brands` 우선 판별 + `userAgent` 폴백(Chrome 데스크톱 vs Safari/Firefox/Edge/Opera/모바일/빈 UA) 구현 및 단위 테스트 작성.
- **검증**: `pnpm --filter @csspicker/embed test lib/style-request/chrome-browser.test.ts`
- **롤백**: 신규 2개 파일 삭제.

### Step 2 — `ChromeAiOnboardingState` 확장 및 `use-style-request-preview` 훅 상태 추가 (`FR-1`, `FR-4`, `AC-1`, `AC-3`, `AC-4`)
- **변경 파일**:
  - 수정: `packages/embed/lib/style-request/chrome-ai.ts` (`ChromeAiOnboardingState`에 `checked`, `promptDismissed`, `dismissPromptPermanently` 추가)
  - 수정: `packages/embed/lib/style-request/use-style-request-preview.ts` (`CHROME_AI_PROMPT_DISMISSED_KEY = 'csspicker.chromeAiPromptDismissed'`, `readPromptDismissed`/`writePromptDismissed`, `chromeAiChecked`, `chromeAiPromptDismissed`, `dismissPromptPermanently` 구현; 기존 `CHROME_AI_ONBOARDING_HIDDEN_KEY` 및 `setHidden` 불변 유지)
  - 수정: `ChromeAiOnboardingState` mock을 사용하는 기존 테스트 파일(`ChromeAiStatusChip.test.tsx` 및 타입체크로 식별되는 mock 헬퍼)
  - 수정/추가: `packages/embed/lib/style-request/use-style-request-preview.test.tsx` (초기 `checked` 전이, `dismissPromptPermanently` 저장·`storage` 예외 폴백·`hidden` 독립성 검증)
- **검증**: `pnpm --filter @csspicker/embed typecheck && pnpm --filter @csspicker/embed test lib/style-request/use-style-request-preview.test.tsx`
- **롤백**: `git checkout -- packages/embed/lib/style-request/chrome-ai.ts packages/embed/lib/style-request/use-style-request-preview.ts` 및 테스트 변경 원복.

### Step 3 — 상단 온보딩 프롬프트 컴포넌트 `ChromeAiInstallPrompt` 구현 (`FR-1`~`FR-6`, `AC-1`~`AC-6`)
- **변경 파일**:
  - 신규: `packages/embed/components/ChromeAiInstallPrompt.tsx`
  - 신규: `packages/embed/components/ChromeAiInstallPrompt.test.tsx`
- **내용**:
  - `checked === false`, `promptDismissed === true`, `sessionDismissed === true` 시 미노출(`null`).
  - `downloadable` · `no-api`(Chrome 플래그 복사 가이드 vs 비-Chrome 사용 안내)에서 자동 노출; `unavailable` · `available` 초기 상태 미노출.
  - `"나중에"`(세션 숨김) + `"다시 묻지 않기"`(`dismissPromptPermanently()`) 2단계 닫기 버튼 제공.
  - `"모델 다운로드"` 클릭 → `downloading` 진행률(`%`, `role="progressbar"`) 유지 → `available` 전이 시 짧은 완료 안내(`role="status"`) 후 `autoCloseMs`(기본 `2500ms`) 뒤 자동 닫기 및 타이머 cleanup.
  - 다운로드 실패 시 `role="alert"` 오류 노출 및 재시도/닫기 허용.
- **검증**: `pnpm --filter @csspicker/embed test components/ChromeAiInstallPrompt.test.tsx`
- **롤백**: 신규 2개 파일 삭제.

### Step 4 — `InspectorPanel` 상단 프롬프트 연결 및 통합 테스트 (`FR-1`, `FR-4`, `FR-5`, `AC-1`, `AC-4`, `AC-7`)
- **변경 파일**:
  - 수정: `packages/embed/embed/InspectorPanel.tsx` (`ConnectionStatus`/데몬 경고 배너 아래, `PickToolbar` 위에 `<ChromeAiInstallPrompt chromeAi={styleRequestPreview.chromeAi} />` 배치)
  - 수정: `packages/embed/embed/InspectorPanel.test.tsx` (요소 선택 전 `downloadable`/`no-api` 자동 노출, `available`/`unavailable` 미노출, 외부 LLM 공존, `다시 묻지 않기` 후 기존 칩 재진입 유지 테스트 추가)
- **검증**: `pnpm --filter @csspicker/embed test embed/InspectorPanel.test.tsx`
- **롤백**: `git checkout -- packages/embed/embed/InspectorPanel.tsx packages/embed/embed/InspectorPanel.test.tsx`

### Step 5 — 패키지 전체 타입체크·테스트 및 회귀 확인 (`AC-8`)
- **변경 파일**: 없음(검증 단계)
- **내용**: `packages/embed` 전체 타입체크 및 단위 테스트 실행, `packages/cli`·`packages/daemon`·`packages/shared` 무변경 및 UTF-8 No BOM·순수 LF 확인.
- **검증**: `pnpm --filter @csspicker/embed typecheck && pnpm --filter @csspicker/embed test`
- **롤백**: 해당 없음.

### Step 6 — `ChromeAiStatusChip`에 `chrome://chrome-urls` 상수·가이드 추가 및 테스트 갱신 (`FR-9`, `AC-10`)
- **변경 파일**:
  - 수정: `packages/embed/components/ChromeAiStatusChip.tsx` (`export const CHROME_AI_URLS_PAGE = 'chrome://chrome-urls'` 추가, `available` 및 `unavailable` 상세 가이드에 `chrome://chrome-urls` 복사 버튼 + `"내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요"` 안내 + `chrome://on-device-internals` 복사 버튼 + `다시 확인` 버튼 반영)
  - 수정: `packages/embed/components/ChromeAiStatusChip.test.tsx` (`CHROME_AI_URLS_PAGE` export 및 `available`/`unavailable` 상세 가이드 안내 문구·복사 버튼·`recheck()` 검증 추가)
- **검증**: `pnpm --filter @csspicker/embed test components/ChromeAiStatusChip.test.tsx`
- **롤백**: `git checkout -- packages/embed/components/ChromeAiStatusChip.tsx packages/embed/components/ChromeAiStatusChip.test.tsx`

### Step 7 — `ChromeAiInstallPrompt` 1줄 상태 배지·상세 진단 펼침 및 `InspectorPanel` 상단 배치/테스트 갱신 (`FR-2`, `FR-6`, `FR-8`, `FR-9`, `AC-1`, `AC-5`, `AC-9`, `AC-10`)
- **변경 파일**:
  - 수정: `packages/embed/components/ChromeAiInstallPrompt.tsx` (`checked === true` 이후 `available`/`unavailable` 컴팩트 1줄 상태 배지 `Chrome AI 준비됨`/`Chrome AI 사용 불가` 상시 표시, 클릭 시 상세 진단 안내 펼침/접힘 토글 및 `CHROME_AI_URLS_PAGE`·`CHROME_AI_INTERNALS_URL` 재사용, `downloading → available` 2.5초 완료 알림 후 완료 배너 닫힘 및 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지 안착, `downloadable`/`no-api` 닫기 정책 유지)
  - 수정: `packages/embed/embed/InspectorPanel.tsx` (`ConnectionStatus`와 함께 상단 영역 배치 확인 및 조정)
  - 수정: `packages/embed/components/ChromeAiInstallPrompt.test.tsx`, `packages/embed/embed/InspectorPanel.test.tsx` (1줄 상태 배지 렌더·토글·진단 URL 복사·`recheck()`·완료 후 배지 안착·`downloadable`/`no-api` 닫기 유지 테스트 갱신)
- **검증**: `pnpm --filter @csspicker/embed test components/ChromeAiInstallPrompt.test.tsx embed/InspectorPanel.test.tsx`
- **롤백**: `git checkout -- packages/embed/components/ChromeAiInstallPrompt.tsx packages/embed/components/ChromeAiInstallPrompt.test.tsx packages/embed/embed/InspectorPanel.tsx packages/embed/embed/InspectorPanel.test.tsx`

### Step 8 — `@csspicker/embed` `typecheck`·`test` 및 전체 `pnpm build` 검증 (`AC-8`, `AC-9`, `AC-10`)
- **변경 파일**: 없음(검증 단계)
- **내용**: `@csspicker/embed` 타입체크·단위 테스트와 모노레포 전체 `pnpm build` 실행, 범위 외 패키지 무변경 및 UTF-8 No BOM·순수 LF 확인.
- **검증**: `pnpm --filter @csspicker/embed typecheck && pnpm --filter @csspicker/embed test && pnpm build`
- **롤백**: 해당 없음.

## 3. Intent 태스크 매핑

| Intent 태스크 | Plan Step | 비고 |
| :--- | :--- | :--- |
| `T-01` — Chrome 데스크톱 브라우저 감지 유틸 | Step 1 | `chrome-browser.ts` + 테스트 (완료) |
| `T-02` — 훅 `checked` · 영구 닫기 상태 분리 | Step 2 | `chrome-ai.ts`, `use-style-request-preview.ts` + 테스트 (완료) |
| `T-03` — `ChromeAiInstallPrompt` 상단 프롬프트 UI | Step 3 | `ChromeAiInstallPrompt.tsx` + 테스트 (완료) |
| `T-04` — `InspectorPanel` 상단 연결 및 통합 테스트 | Step 4 | `InspectorPanel.tsx` + 테스트 (완료) |
| `T-05` — 1차 타입체크·테스트·회귀 검증 | Step 5 | 1차 DoD 검증 (완료) |
| `T-06` — `ChromeAiStatusChip` `chrome://chrome-urls` 상수·가이드 추가 및 테스트 갱신 | Step 6 | D-08 반영 |
| `T-07` — `ChromeAiInstallPrompt` 1줄 상태 배지·상세 진단 펼침 및 `InspectorPanel` 상단 배치/테스트 갱신 | Step 7 | D-07·D-08 반영 |
| `T-08` — `@csspicker/embed` `typecheck`·`test` 및 전체 `pnpm build` 검증 | Step 8 | 최종 DoD 검증 |

## 4. 검증 계획 (DoD)

- **정합성 게이트**: `게이트: 권장(소프트) / 근거: 단일 패키지(@csspicker/embed) 신규 온보딩 UI·훅 상태 추가 및 상단 상태 배지·진단 가이드 확장 / 방식: 1-pass / 미검증: 해당 없음`
- **프로젝트 필수 검증 명령**:
  1. `pnpm --filter @csspicker/embed typecheck` → 종료 코드 `0`, TypeScript 오류 0건.
  2. `pnpm --filter @csspicker/embed test` → 종료 코드 `0`, 신규 및 기존 Vitest 스위트 전체 PASS.
  3. `pnpm build` → 종료 코드 `0`, 모노레포 전체 빌드 성공.
- **수용 기준(`spec.md §8`) 매핑**:
  - `AC-1`: Step 2·3·4·7 (`ChromeAiInstallPrompt.test.tsx`, `InspectorPanel.test.tsx`)
  - `AC-2`: Step 1·3 (`chrome-browser.test.ts`, `ChromeAiInstallPrompt.test.tsx`)
  - `AC-3`: Step 2·3 (`use-style-request-preview.test.tsx`, `ChromeAiInstallPrompt.test.tsx`)
  - `AC-4`: Step 2·4 (`use-style-request-preview.test.tsx`, `InspectorPanel.test.tsx`)
  - `AC-5`: Step 3·7 (`ChromeAiInstallPrompt.test.tsx`)
  - `AC-6`: Step 3 (`ChromeAiInstallPrompt.test.tsx`)
  - `AC-7`: Step 4 (`InspectorPanel.test.tsx`)
  - `AC-8`: Step 5·8 (`typecheck` · `test` · `pnpm build` · `git status`)
  - `AC-9`: Step 7 (`ChromeAiInstallPrompt.test.tsx`, `InspectorPanel.test.tsx`)
  - `AC-10`: Step 6·7 (`ChromeAiStatusChip.test.tsx`, `ChromeAiInstallPrompt.test.tsx`)

## 5. 리스크 · 파급

- **기존 테스트 mock 호환성**: `ChromeAiOnboardingState` 필드 추가 시 `packages/embed` 내 테스트 mock 헬퍼를 모두 갱신해야 타입체크가 통과한다(Step 2에서 전수 갱신).
- **기존 `InspectorPanel.test.tsx` DOM 쿼리 영향**: happy-dom 환경에서 `window.LanguageModel`이 부재하므로 `no-api` 상단 프롬프트가 기본 렌더링된다. `role="region"`을 사용하고 `role="alert"`/`role="status"`를 오류·완료 시에만 렌더해 기존 알림 assertion과 충돌하지 않도록 격리한다.
- **외부 패키지 무파급**: `packages/shared`·`packages/daemon`·`packages/cli`는 수정하지 않으므로 모노레포 다른 패키지에 파급이 없다.

## 6. 실행 흐름

```mermaid
flowchart TD
  S1["Step 1: chrome-browser.ts 유틸 + 테스트"] --> S2["Step 2: ChromeAiOnboardingState · useStyleRequestPreview 확장"]
  S2 --> S3["Step 3: ChromeAiInstallPrompt 컴포넌트 + 테스트"]
  S3 --> S4["Step 4: InspectorPanel 상단 연결 + 통합 테스트"]
  S4 --> S5["Step 5: 1차 typecheck · test 검증"]
  S5 --> S6["Step 6: ChromeAiStatusChip chrome://chrome-urls 상수·가이드 + 테스트"]
  S6 --> S7["Step 7: ChromeAiInstallPrompt 1줄 상태 배지·상세 진단 펼침 + InspectorPanel/테스트"]
  S7 --> S8["Step 8: @csspicker/embed typecheck · test 및 전체 pnpm build 검증"]
```
