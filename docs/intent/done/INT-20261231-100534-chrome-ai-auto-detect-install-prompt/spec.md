# Spec: Chrome AI 자동 감지 및 접속 직후 상단 설치 여부 프롬프트
- Intent: [INT-20261231-100534](intent.md) | 작성일: 2026-12-31
- Intent updated_at: 2026-12-31T10:39:57+09:00

## 1. 개요

`pnpm csspicker` 실행 후 브라우저 인스펙터(`InspectorPanel`)에 접속했을 때, 요소를 선택하기 전에도 마운트 직후 Chrome 내장 AI(Gemini Nano) 가용성을 자동 감지하고 조치가 필요한 상태(`downloadable`, `no-api`)에서는 패널 상단에 설치/설정 여부 프롬프트 배너를 자동 표시한다. 또한 `checked === true` 이후 `available` 및 `unavailable` 상태에서도 상단(`ConnectionStatus`와 함께 상단 영역)에 컴팩트한 1줄 상태 배지(`Chrome AI 준비됨` / `Chrome AI 사용 불가`, 클릭 시 상세 진단 안내 펼침/접힘 토글)를 상시 표시해 요소 선택 전에도 연결 상태를 한눈에 확인할 수 있게 한다. 사용자는 상단 프롬프트에서 즉시 모델 다운로드를 시작해 진행률(`%`)과 완료 안내(2.5초) 후 컴팩트 `Chrome AI 준비됨` 배지로 안착하는 흐름을 확인하거나, `나중에`(세션 숨김) · `다시 묻지 않기`(브라우저 영구 숨김)로 프롬프트를 닫을 수 있으며, `available`·`unavailable` 상세 진단 가이드(상단 배지 펼침 영역과 기존 하단 `ChromeAiStatusChip` 모두)에서 최신 Chrome의 `chrome://chrome-urls` 및 `chrome://on-device-internals` 확인 방법을 복사 버튼과 함께 제공한다.

## 2. 범위 (In-scope / Out-of-scope)

### In-scope (`packages/embed` 단일 패키지)
- `InspectorPanel` 상단(`ConnectionStatus`와 함께 상단 영역)에 Chrome AI 자동 감지 결과·설치 여부 프롬프트 배너 및 `available`/`unavailable` 컴팩트 1줄 상태 배지(`ChromeAiInstallPrompt`) 추가·연결.
- `useStyleRequestPreview` 훅의 초기 감지 완료 여부(`checked`) 및 상단 프롬프트 전용 2단계 닫기 상태(세션 `나중에`, `localStorage` 영구 `다시 묻지 않기`) 관리 추가.
- Chrome 데스크톱 브라우저 vs 비-Chrome 브라우저 판별 순수 유틸(`chrome-browser.ts`) 추가.
- `downloadable` 상태에서 `"모델 다운로드"` 클릭 시 `prepare()` 실행, 상단 프롬프트 내 진행률(`%`) 유지 및 `available` 전환 시 짧은 완료 안내(2.5초) 후 완료 알림 배너가 닫히며 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지로 안착.
- `ChromeAiStatusChip.tsx`에 `CHROME_AI_URLS_PAGE = 'chrome://chrome-urls'` 상수 export 추가 및 `ChromeAiInstallPrompt.tsx` 재사용; 양쪽 컴포넌트의 `available`·`unavailable` 상세 가이드에 `chrome://chrome-urls` + `chrome://on-device-internals` 복사 버튼·안내 문구·`다시 확인` 버튼 제공.
- 신규·수정 유틸·컴포넌트·훅·`InspectorPanel` 통합 단위 테스트 추가·갱신 및 `@csspicker/embed` `typecheck`·`test`와 전체 `pnpm build` 통과.

### Out-of-scope
- `packages/cli`의 OS 기본 브라우저 실행 로직 변경(D-04: OS 기본 브라우저 유지).
- `packages/daemon`의 외부 LLM 설정·API 변경(D-05: 외부 LLM 설정 여부와 무관하게 1회 안내).
- `packages/shared` 공유 계약 스키마 변경.
- 사용자 클릭(user gesture) 없는 `LanguageModel.create()` 자동 다운로드 트리거(브라우저 보안 정책 제약).

## 3. 현행 코드 근거

| 파일 경로:라인 | 확인한 사실 |
| :--- | :--- |
| `packages/embed/embed/InspectorPanel.tsx:66` | `InspectorPanel` 컴포넌트 진입점(`config`, `runtime`, `client`, `pageUrl`). |
| `packages/embed/embed/InspectorPanel.tsx:148-183` | `useStyleRequestPreview` 호출 및 `styleRequestPreview` 초기화 영역. |
| `packages/embed/embed/InspectorPanel.tsx:419-535` | 패널 상단 `<header>`, `<ConnectionStatus>`(`:505`), `<PreviewEmulationToggle>`, 데몬 경고 `<Banner>`, `<ChromeAiInstallPrompt>`(`:527`), `<PickToolbar>`, `<AgentPreviewPanel>`, 초기 안내 `<ol data-first-steps="">` 렌더 영역. |
| `packages/embed/embed/InspectorPanel.tsx:645` | `EditPanel`에 `chromeAi={styleRequestPreview.chromeAi}` 전달 지점(요소 선택 후에만 렌더). |
| `packages/embed/components/ChromeAiInstallPrompt.tsx:5` | `ChromeAiStatusChip`에서 플래그 URL 상수 import 지점(`CHROME_AI_URLS_PAGE`·`CHROME_AI_INTERNALS_URL` 추가 재사용 대상). |
| `packages/embed/components/ChromeAiInstallPrompt.tsx:68-102` | `downloading → available` 완료 알림 2.5초 자동 닫기 타이머(`:68-80`) 및 상태별 표시 분기(`:82-102`, `available`/`unavailable` 1줄 상태 배지 확장 지점). |
| `packages/embed/lib/style-request/use-style-request-preview.ts:52` | 기존 하단 칩 숨김 키 `CHROME_AI_ONBOARDING_HIDDEN_KEY = 'csspicker.chromeAiOnboardingHidden'`. |
| `packages/embed/lib/style-request/use-style-request-preview.ts:185-202` | `readDefaultStorage` · `readOnboardingHidden` 구현(`writeOnboardingHidden`은 `:203-212`). |
| `packages/embed/lib/style-request/use-style-request-preview.ts:293-299` | `chromeAiAvailability`(초기값 `'no-api'`), `chromeAiProgress`, `chromeAiError`, `chromeAiHidden` state 초기화. |
| `packages/embed/lib/style-request/use-style-request-preview.ts:331-371` | `updateAvailability`, `recheckChromeAi`, 마운트 시 `checkAvailability()` 백그라운드 호출(`:350-371`). |
| `packages/embed/lib/style-request/use-style-request-preview.ts:864-909` | `prepareChromeAi` 다운로드 실행·진행률(`onProgress`)·오류 복구 및 `setHidden` 콜백. |
| `packages/embed/lib/style-request/use-style-request-preview.ts:1237-1272` | `chromeAi` 메모이제이션 객체 및 훅 반환 객체 구성. |
| `packages/embed/components/ChromeAiStatusChip.tsx:8-10` | `CHROME_AI_PROMPT_FLAG_URL`, `CHROME_AI_MODEL_FLAG_URL`, `CHROME_AI_INTERNALS_URL` 상수(`CHROME_AI_URLS_PAGE` 추가 위치). |
| `packages/embed/components/ChromeAiStatusChip.tsx:18-26` | 5개 가용성 상태별 배지 메타(`CHIP_META`). |
| `packages/embed/components/ChromeAiStatusChip.tsx:46` | 기존 칩의 `hidden` 분기(`Chrome AI 안내 보기` 복원 버튼 렌더). |
| `packages/embed/components/ChromeAiStatusChip.tsx:62-71` | 상태별 칩 라벨 구성 및 `copyUrl` 클립보드 복사 헬퍼. |
| `packages/embed/components/ChromeAiStatusChip.tsx:216-286` | `unavailable`(`:216-264`)·`available`(`:266-286`) 상세 가이드 렌더 영역(D-08 보강 대상). |
| `packages/embed/components/ChromeAiStatusChip.tsx:303` | 기존 칩의 `이 브라우저에서 숨김` 클릭 핸들러(`setHidden(true)`). |
| `packages/embed/lib/style-request/chrome-ai.ts:20-25` | `ChromeAiAvailability` 5종 유니언(`'no-api' \| 'unavailable' \| 'downloadable' \| 'downloading' \| 'available'`). |
| `packages/embed/lib/style-request/chrome-ai.ts:88-96` | `ChromeAiOnboardingState` 인터페이스 정의. |
| `packages/embed/lib/style-request/chrome-ai.ts:143-171` | `getLanguageModelApi()` 안전한 `window.LanguageModel` 조회(getter 예외 방어). |
| `packages/embed/lib/style-request/chrome-ai.ts:313-592` | `createChromeAiClient()`의 `checkAvailability()`, `prepare()`, `generate()`, `destroy()` 구현. |
| `packages/embed/package.json:8-9` | 검증 스크립트(`"typecheck": "tsc --noEmit"`, `"test": "vitest run"`). |

## 4. 기능 요구사항 (Functional Requirements)

- **FR-1 (접속 직후 상단 자동 감지·노출, D-01)**: `InspectorPanel` 마운트 시 기존 `useStyleRequestPreview`의 `checkAvailability()`가 완료되면(`checked === true`), 요소를 선택하기 전(`selectedDraft === null && selection === null`)에도 패널 상단(`ConnectionStatus`/데몬 경고 배너 아래, `PickToolbar` 위)에 `ChromeAiInstallPrompt` 배너를 자동 표시한다. 초기 감지가 끝나기 전(`checked === false`)에는 `no-api` 깜박임을 막기 위해 상단 프롬프트를 렌더링하지 않는다.
- **FR-2 (표시 대상 상태 필터링, D-02·D-07)**: 상단 설치/설정 안내 프롬프트 배너는 초기 자동 노출 기준으로 `downloadable`과 `no-api` 상태에서만 표시하고 사용자가 `나중에`/`다시 묻지 않기`를 누르면 숨긴다. `available` 및 `unavailable` 상태에서는 전체 설치 프롬프트 배너를 띄우지 않고 FR-8의 컴팩트 1줄 상태 배지를 표시한다(단, FR-6에 따른 다운로드 진행 중 `downloading` 및 다운로드 완료 직후 2.5초 완료 안내는 배너로 표시한 뒤 컴팩트 배지로 전환).
- **FR-3 (상태별 안내 및 액션 — `downloadable` / `no-api` Chrome / `no-api` 비-Chrome, D-02·D-04)**:
  - `downloadable`: 온디바이스 Gemini Nano 모델 무료 실행 안내와 `"모델 다운로드"`(primary 버튼, 클릭 시 `chromeAi.prepare()` 호출) 및 `"다시 확인"` 버튼을 제공한다.
  - `no-api` + Chrome 데스크톱 브라우저 감지: 플래그 2개(`CHROME_AI_PROMPT_FLAG_URL`, `CHROME_AI_MODEL_FLAG_URL`) 안내, 주소 복사 버튼(`copyTextToClipboard` 재사용), `"다시 확인"`(`chromeAi.recheck()`) 버튼을 제공한다.
  - `no-api` + 비-Chrome 브라우저 감지: Chrome 데스크톱 브라우저 사용 안내 문구를 표시하고 불필요한 `chrome://flags` 주소 복사 UI는 생략한다(필요 시 `"다시 확인"` 제공 가능).
- **FR-4 (2단계 닫기 정책 및 기존 칩 상태 분리, D-03)**:
  - 상단 프롬프트는 `"나중에"`(세션 숨김: 메모리 상태만 `true`, 새로고침 시 다시 표시)와 `"다시 묻지 않기"`(브라우저 영구 숨김: `localStorage` 전용 키 `csspicker.chromeAiPromptDismissed`에 `'1'` 저장) 2개 닫기 버튼을 제공한다.
  - 상단 프롬프트 닫기는 기존 하단 칩의 숨김 키(`csspicker.chromeAiOnboardingHidden`, `chromeAi.hidden`)를 절대 변경하지 않는다. 영구 숨김 후에도 사용자가 요소를 선택하면 기존 `ChromeAiStatusChip`에서 언제든 상태를 확인하고 다운로드를 재진입할 수 있다.
- **FR-5 (외부 LLM 공존, D-05)**: 데몬 외부 LLM 설정 여부와 무관하게 위 조건(FR-1~FR-4)을 충족하면 상단 프롬프트를 1회 안내한다. 데몬 LLM 설정 조회를 상단 프롬프트 표시 조건에 결합하지 않는다.
- **FR-6 (상단 다운로드 진행률 유지 및 완료 후 자동 닫기, D-06)**:
  - 상단 프롬프트에서 `"모델 다운로드"`를 클릭해 `prepare()`가 시작되면 `availability === 'downloading'` 동안 상단 프롬프트를 닫지 않고 진행률(`0%`~`100%`) 텍스트와 `role="progressbar"`(`aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow`)를 유지한다.
  - 다운로드가 완료되어 `downloading` → `available`로 전이되면 상단 프롬프트에 짧은 완료 안내 문구를 표시한 뒤 지정 지연 시간(기본 `2500ms`) 후 완료 알림 배너를 닫고 FR-8의 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지로 자연스럽게 안착한다. 사용자가 완료 안내 중 직접 닫거나 컴포넌트가 언마운트되면 타이머를 즉시 정리한다.
- **FR-7 (CLI 변경 없음, D-04)**: `pnpm csspicker` CLI는 OS 기본 브라우저 실행을 그대로 유지하며, 비-Chrome 접속 안내를 전적으로 `packages/embed` 상단 프롬프트에서 처리한다.
- **FR-8 (상단 `available`/`unavailable` 컴팩트 1줄 상태 배지 상시 표시 및 상세 진단 토글, D-07)**:
  - `InspectorPanel` 상단(`ConnectionStatus`와 함께 상단 영역)에서 요소를 선택하기 전에도 Chrome AI 연결 상태를 한눈에 파악할 수 있도록, `checked === true` 이후 `available` 및 `unavailable` 상태에서도 상단 프롬프트 자리에 컴팩트한 1줄 상태 배지(`Chrome AI 준비됨` / `Chrome AI 사용 불가`)를 상시 표시한다.
  - 상태 배지 클릭 시 상세 진단 안내 패널이 펼침/접힘 토글되며(`aria-expanded`), `downloadable`·`no-api`의 `나중에`/`다시 묻지 않기` 닫기 동작과 분리되어 `available`/`unavailable` 상태 배지는 상시 확인 가능하게 유지한다.
  - `downloading → available` 자동 닫기(기본 `2500ms`)가 끝나면 완료 알림 배너가 닫히고 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지로 자연스럽게 안착한다.
- **FR-9 (`available`/`unavailable` 확인 방법 가이드 보강 — `chrome://chrome-urls`, D-08)**:
  - `packages/embed/components/ChromeAiStatusChip.tsx`에 `export const CHROME_AI_URLS_PAGE = 'chrome://chrome-urls';` 상수를 추가해 export하고, `ChromeAiInstallPrompt.tsx`에서도 `CHROME_AI_INTERNALS_URL`과 함께 재사용한다.
  - `available` 및 `unavailable` 상세 진단 가이드(상단 상태 배지 펼침 영역과 기존 `ChromeAiStatusChip` 상세 영역 모두)에 다음 확인 방법을 제공한다:
    1. `chrome://chrome-urls` 주소 표시 및 복사 버튼 + `"내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요"` 안내 문구
    2. `chrome://on-device-internals` 주소 표시 및 복사 버튼
    3. `"다시 확인"` 버튼(`chromeAi.recheck()` 호출)

## 5. 비기능 요구사항 (Non-Functional Requirements)

- **런타임 의존성 및 번들 제약**: `packages/embed`는 Node 내장 모듈을 import하지 않으며, 신규 외부 오픈소스 패키지를 추가하지 않는다.
- **TypeScript 규약**: `enum`·`namespace` 대신 `as const` 유니언을 사용하고(`erasableSyntaxOnly`), 타입 전용 import는 `import type`을 사용한다(`verbatimModuleSyntax`). named export를 기본으로 한다.
- **파일 명명 및 테스트 위치**: React 컴포넌트는 `PascalCase.tsx`, 유틸/훅은 `kebab-case.ts`, 단위 테스트는 대상 옆 `*.test.ts(x)`에 배치한다.
- **접근성(a11y)**: 상단 프롬프트 영역은 `role="region"` 또는 `aria-label="Chrome 내장 AI 안내"`를 부여하고, 다운로드 진행률은 `role="progressbar"` + `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, 오류 메시지는 `role="alert"`, 완료 안내는 `role="status"`로 노출한다.
- **인코딩·줄바꿈**: 모든 변경·신규 파일은 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 준수한다.
- **검증 통과**: `pnpm --filter @csspicker/embed typecheck` 및 `pnpm --filter @csspicker/embed test`가 기존 테스트 포함 100% 통과해야 한다.

## 6. 인터페이스 · 데이터 스키마

### 6.1 신규 `localStorage` 키 (확정)
- 파일: `packages/embed/lib/style-request/use-style-request-preview.ts`
- 기존 키(유지): `export const CHROME_AI_ONBOARDING_HIDDEN_KEY = 'csspicker.chromeAiOnboardingHidden';`
- 신규 키(추가): `export const CHROME_AI_PROMPT_DISMISSED_KEY = 'csspicker.chromeAiPromptDismissed';`
  - 저장 값: `'1'` (영구 숨김), 미존재 또는 기타 값(표시 허용).

### 6.2 `ChromeAiOnboardingState` 확장 (확정)
- 파일: `packages/embed/lib/style-request/chrome-ai.ts`
- 기존 필드를 보존하면서 초기 감지 완료 플래그 `checked`를 추가한다(하위 호환을 위해 `ChromeAiStatusChip` 기존 테스트/호출부도 함께 갱신):
```ts
export type ChromeAiOnboardingState = {
  readonly availability: ChromeAiAvailability;
  readonly checked: boolean;
  readonly progress: number | null;
  readonly error: string | null;
  readonly hidden: boolean;
  readonly promptDismissed: boolean;
  readonly prepare: () => Promise<void>;
  readonly recheck: () => Promise<void>;
  readonly setHidden: (hidden: boolean) => void;
  readonly dismissPromptPermanently: () => void;
};
```
- `promptSessionDismissed`는 상단 프롬프트 세션 전용 UI 상태이므로 `ChromeAiInstallPrompt` 내부 `useState(false)` 또는 `InspectorPanel` 상태로 관리한다(탭/페이지 유지 중 `나중에` 클릭 시 닫힘, 리로드 시 초기화).

### 6.3 Chrome 데스크톱 브라우저 감지 유틸 (확정)
- 파일: `packages/embed/lib/style-request/chrome-browser.ts`
```ts
export type BrowserNavigatorLike = {
  readonly userAgent?: string;
  readonly userAgentData?: {
    readonly mobile?: boolean;
    readonly brands?: readonly { readonly brand: string }[];
  };
};

export const isChromeDesktopBrowser = (nav?: BrowserNavigatorLike | null): boolean => ...;
```
- 판별 규칙:
  1. `nav` 미지정 시 `globalThis.navigator`를 안전하게(`try/catch`) 참조한다.
  2. `userAgentData?.brands`가 배열이면 `mobile !== true`이고 `brands`에 `'Google Chrome'`이 포함된 경우 `true`, 그 외(예: `'Microsoft Edge'`, `'Opera'`, 모바일)는 `false`.
  3. `userAgentData`가 없으면 `userAgent` 문자열로 판별: `Chrome/` 포함 AND 비-Chrome 파생/모바일 토큰(`Edg/`, `EdgA/`, `OPR/`, `Opera`, `SamsungBrowser`, `Vivaldi`, `YaBrowser`, `Firefox`, `FxiOS`, `CriOS`, `Android`, `Mobile`) 미포함 시 `true`, 그 외 `false`.

### 6.4 `ChromeAiInstallPrompt` 컴포넌트 Props (확정)
- 파일: `packages/embed/components/ChromeAiInstallPrompt.tsx`
```ts
export type ChromeAiInstallPromptProps = {
  readonly chromeAi: ChromeAiOnboardingState;
  /** 테스트 DI용 브라우저 감지 오버라이드. 미지정 시 isChromeDesktopBrowser() 사용. */
  readonly isChromeDesktop?: boolean;
  /** 완료 안내 후 자동 닫기 지연(ms). 기본값 2500. */
  readonly autoCloseMs?: number;
  /** 테스트 DI용 타이머 API. */
  readonly timers?: TimerApi;
};
```

### 6.5 Chrome 진단 URL 상수 공유 (확정, D-08)
- 파일: `packages/embed/components/ChromeAiStatusChip.tsx`
```ts
export const CHROME_AI_PROMPT_FLAG_URL = 'chrome://flags/#prompt-api-for-gemini-nano';
export const CHROME_AI_MODEL_FLAG_URL = 'chrome://flags/#optimization-guide-on-device-model';
export const CHROME_AI_URLS_PAGE = 'chrome://chrome-urls';
export const CHROME_AI_INTERNALS_URL = 'chrome://on-device-internals';
```
- `packages/embed/components/ChromeAiInstallPrompt.tsx`는 위 4개 상수를 `ChromeAiStatusChip`에서 import해 재사용한다(중복 정의 금지).

## 7. 예외 · 엣지 케이스

1. **`localStorage` 접근/쓰기 예외 (iframe·sandbox·프라이빗 모드)**:
   - `readPromptDismissed` / `writePromptDismissed`를 `try/catch`로 감싸 읽기 실패 시 `false`(표시 허용), 쓰기 실패 시 메모리 상태(`promptDismissed = true`)만 갱신하고 예외를 전파하지 않는다.
2. **`window.LanguageModel` getter 예외 또는 `checkAvailability()` reject**:
   - 기존 `getLanguageModelApi()` 및 `useEffect`의 catch 분기가 `'no-api'`로 안전 폴백하며, 이 경우에도 `checked`를 `true`로 전환해 상태가 영구 대기(`checked === false`)에 빠지지 않게 한다.
3. **초기 감지 완료 전 깜박임 방지 및 완료 후 1줄 상태 배지 안착**:
   - `checked === false`인 동안 `ChromeAiInstallPrompt`는 `null`을 반환한다. `checkAvailability()`가 `'available'` 또는 `'unavailable'`로 완료되면 설치 프롬프트 배너가 아니라 컴팩트 1줄 상태 배지(`Chrome AI 준비됨` / `Chrome AI 사용 불가`)만 렌더링된다.
   - `downloading → available` 완료 알림 배너의 `autoCloseMs`(2.5초) 타이머가 만료되면 `completedVisible`만 `false`로 전환해 완료 알림 배너를 닫고 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지로 자연스럽게 안착한다(`sessionDismissed`로 전체 컴포넌트를 숨기지 않는다).
4. **다운로드 중 오류 발생**:
   - 상단 프롬프트에서 `"모델 다운로드"`를 클릭한 뒤 `prepare()`가 실패해 `error !== null`이 되고 `availability`가 `'downloadable'`로 돌아오면 오류 메시지(`role="alert"`)를 프롬프트 내에 표시하고 재시도(`"모델 다운로드"`) 또는 닫기를 허용한다.
   - 실패 후 `availability`가 `'unavailable'`로 판정된 경우에도 사용자가 방금 다운로드를 시도한 직후라면 오류 메시지를 표시해 원인을 인지시키고 닫기 버튼으로 닫을 수 있게 한다.
5. **다운로드 중 사용자가 `나중에` / `다시 묻지 않기` 클릭**:
   - 상단 프롬프트는 즉시 닫히며 백그라운드 `prepare()`는 중단하지 않는다(사용자가 요소를 선택하면 하단 `ChromeAiStatusChip`에서 진행률/완료 상태를 계속 확인 가능).
6. **완료 안내 자동 닫기 타이머 정리**:
   - `downloading` → `available` 전이 시 예약된 `autoCloseMs` 타이머는 컴포넌트 언마운트 또는 수동 닫기 시 `clearTimeout`으로 정리해 메모리 누수·경고를 방지한다.
7. **비-Chrome UA 판별 엣지 케이스**:
   - Edge(`Edg/`), Opera(`OPR/`), Safari, Firefox, 모바일 Chrome(`Android`/`Mobile`/`CriOS`), 빈 UA(`''`)는 모두 `isChromeDesktopBrowser() === false`로 판정해 Chrome 데스크톱 사용 안내를 표시한다.
8. **클립보드 복사 실패 (`no-api` Chrome 안내)**:
   - `copyTextToClipboard`가 `false`를 반환하면 `role="status"`로 직접 복사 안내 문구를 표시한다.

## 8. 수용 기준 (Acceptance Criteria)

| ID | 수용 기준 | 확인 방법 (실행 명령 · 기대 결과 · 구분) |
| :--- | :--- | :--- |
| AC-1 | 접속 직후(요소 선택 전) `InspectorPanel` 상단에 `downloadable` 및 `no-api` 상태에서는 설치/설정 프롬프트 배너가 자동 표시되고, `checked === false` 상태에서는 아무것도 표시되지 않으며, `available` · `unavailable` 상태에서는 설치 프롬프트 배너 대신 컴팩트 1줄 상태 배지가 표시된다. | **자동**: `pnpm --filter @csspicker/embed test` (`InspectorPanel.test.tsx`, `ChromeAiInstallPrompt.test.tsx`) → `downloadable`/`no-api`에서 설치 프롬프트 배너 존재, `checked === false`에서 `null`, `available`/`unavailable`에서 컴팩트 1줄 상태 배지 검증 PASS. |
| AC-2 | `no-api` 상태에서 Chrome 데스크톱 브라우저는 플래그 2개 주소 복사 + `"다시 확인"` 가이드를, 비-Chrome 브라우저(Safari/Firefox/Edge/모바일 등)는 Chrome 사용 안내를 표시한다. | **자동**: `pnpm --filter @csspicker/embed test` (`chrome-browser.test.ts`, `ChromeAiInstallPrompt.test.tsx`) → UA/UserAgentData 매트릭스 및 조건부 렌더 검증 PASS. |
| AC-3 | 상단 프롬프트의 `"나중에"` 클릭 시 현재 세션에서만 숨겨지고(`localStorage` 미기록), `"다시 묻지 않기"` 클릭 시 `csspicker.chromeAiPromptDismissed = '1'`이 저장되어 재마운트 후에도 숨겨진다. | **자동**: `pnpm --filter @csspicker/embed test` (`ChromeAiInstallPrompt.test.tsx`, `use-style-request-preview.test.tsx`) → 세션 숨김 vs `localStorage` 영구 숨김 및 `storage` 예외 폴백 검증 PASS. |
| AC-4 | 상단 프롬프트 영구 숨김(`csspicker.chromeAiPromptDismissed`)은 기존 `ChromeAiStatusChip` 숨김 키(`csspicker.chromeAiOnboardingHidden`)와 분리되어, 영구 숨김 후에도 기존 하단 칩에서 재진입할 수 있다. | **자동**: `pnpm --filter @csspicker/embed test` (`use-style-request-preview.test.tsx`, `InspectorPanel.test.tsx`) → `dismissPromptPermanently()` 호출 후 `chromeAi.hidden === false` 및 기존 칩 렌더 유지 검증 PASS. |
| AC-5 | `"모델 다운로드"` 클릭 시 `prepare()`가 호출되고 `downloading` 동안 진행률(`%` · `role="progressbar"`)이 상단 프롬프트에 유지되며, `available` 완료 시 짧은 완료 안내(2.5초) 표시 후 완료 배너가 닫히고 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지로 안착한다. | **자동**: `pnpm --filter @csspicker/embed test` (`ChromeAiInstallPrompt.test.tsx`) → `downloadable` → `downloading(0.45)` → `available` 전이 및 타이머 경과 후 완료 배너 닫힘·컴팩트 `Chrome AI 준비됨` 1줄 배지 안착 검증 PASS. |
| AC-6 | 다운로드 실패(`error !== null`) 시 상단 프롬프트에 `role="alert"` 오류가 표시되고 재시도 또는 닫기가 가능하다. | **자동**: `pnpm --filter @csspicker/embed test` (`ChromeAiInstallPrompt.test.tsx`) → 오류 문구 노출 및 닫기/재시도 동작 검증 PASS. |
| AC-7 | 데몬 외부 LLM이 설정된 환경에서도 상단 프롬프트 노출이 억제되지 않는다. | **자동**: `pnpm --filter @csspicker/embed test` (`InspectorPanel.test.tsx`) → 외부 LLM 설정과 무관하게 `downloadable` 시 프롬프트 렌더 검증 PASS. |
| AC-8 | `packages/embed` 타입체크·전체 테스트 스위트 및 모노레포 전체 `pnpm build`가 기존 테스트 회귀 없이 통과하며, `packages/cli` · `packages/daemon` · `packages/shared`는 변경되지 않는다. | **자동**: `pnpm --filter @csspicker/embed typecheck` (exit 0), `pnpm --filter @csspicker/embed test` (exit 0, 전체 PASS), `pnpm build` (exit 0), `git status` 범위 확인. |
| AC-9 | `checked === true` 이후 `available` 및 `unavailable` 상태에서 `InspectorPanel` 상단(`ConnectionStatus`와 함께 상단 영역)에 컴팩트 1줄 상태 배지(`Chrome AI 준비됨` / `Chrome AI 사용 불가`)가 표시되고, 클릭 시 상세 진단 안내가 펼침/접힘 토글되며, `downloadable`·`no-api`의 `나중에`/`다시 묻지 않기` 닫기 정책은 기존대로 유지된다. | **자동**: `pnpm --filter @csspicker/embed test` (`ChromeAiInstallPrompt.test.tsx`, `InspectorPanel.test.tsx`) → `available`/`unavailable` 1줄 배지 렌더, 클릭 토글(`aria-expanded`), `downloading → available` 2.5초 후 배지 안착, `downloadable`/`no-api` 닫기 유지 검증 PASS. |
| AC-10 | `ChromeAiStatusChip.tsx`에서 `CHROME_AI_URLS_PAGE = 'chrome://chrome-urls'`를 export하고 `ChromeAiInstallPrompt.tsx`에서 재사용하며, 양쪽 컴포넌트의 `available`·`unavailable` 상세 가이드에 `chrome://chrome-urls` 복사 버튼 + `"내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요"` 안내 + `chrome://on-device-internals` 복사 버튼 + `다시 확인` 버튼이 모두 동작한다. | **자동**: `pnpm --filter @csspicker/embed test` (`ChromeAiStatusChip.test.tsx`, `ChromeAiInstallPrompt.test.tsx`) → 상수 export, 양쪽 `available`/`unavailable` 상세 가이드 안내 문구·2종 URL 복사(`copyTextToClipboard`)·`recheck()` 호출 검증 PASS. |

## 9. 가정과 리스크

### 가정
- `InspectorPanel`은 마운트 시 항상 `useStyleRequestPreview`를 호출하므로(`InspectorPanel.tsx:148`), 요소 선택 전에도 `checkAvailability()`가 자동 실행된다.
- 기존 `ChromeAiStatusChip`과 `ChromeAiInstallPrompt`는 플래그 URL 상수(`CHROME_AI_PROMPT_FLAG_URL`, `CHROME_AI_MODEL_FLAG_URL`)와 `copyTextToClipboard`를 공유해 중복 정의를 피한다.

### 리스크 및 완화
- **리스크 1 (기존 테스트 회귀)**: `ChromeAiOnboardingState`에 필수 필드(`checked`, `promptDismissed`, `dismissPromptPermanently`)를 추가하면 기존 테스트의 mock 헬퍼(`ChromeAiStatusChip.test.tsx`, `EditPanel.test.tsx`, `StyleRequestInput.test.tsx` 등)에서 타입 오류가 발생할 수 있다.
  - **완화**: 구현 시 `ChromeAiOnboardingState` 참조 전수 검색 후 테스트 헬퍼를 일괄 갱신하고 `pnpm --filter @csspicker/embed typecheck`로 0건 확인한다.
- **리스크 2 (happy-dom 환경의 `InspectorPanel.test.tsx` 영향)**: `InspectorPanel`이 마운트 직후 `no-api` 프롬프트를 렌더링하면 기존 `InspectorPanel.test.tsx`의 `role="status"` / 텍스트 assertion과 충돌할 수 있다.
  - **완화**: 상단 프롬프트의 일반 안내 영역은 `role="region"`을 사용하고, 오류/완료 알림만 `role="alert"`/`role="status"`로 한정한다. 전체 `InspectorPanel.test.tsx`를 즉시 실행해 회귀 0건을 검증한다.
- **리스크 3 (UA 스푸핑·브라우저 확장)**: 일부 Chromium 기반 브라우저가 `userAgent`를 Chrome과 동일하게 위장할 수 있다.
  - **완화**: `userAgentData.brands`를 우선 판별하고, 오탐 시에도 플래그 안내 + `"다시 확인"` + 2단계 닫기 버튼으로 안전하게 빠져나올 수 있다.

### 인계 충실성 대조표 (11범주)

| # | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 원 요구 | `## 배경 · 결정 · 참조` (원 요구) | `§1 개요`, `§4 FR-1~FR-9` | `§2 Step 1~8`, `§3` | 통과 |
| 2 | 문제 | `## 문제 (Problem)` | `§1 개요`, `§3 현행 코드 근거` | `§1 Tier 산정` | 통과 |
| 3 | 제안 결과 | `## 제안 결과 (Proposed outcome)` | `§4 FR-1~FR-9`, `§8 AC-1~AC-10` | `§2 Step 1~8`, `§4 DoD` | 통과 |
| 4 | 영향 사용자·시스템 | `## 영향 사용자 및 시스템` | `§2 범위 (In-scope)` | `§1 Tier 산정`, `§2` | 통과 |
| 5 | 기술·정책 제약 | `## 제약 (Constraints)` | `§2 Out-of-scope`, `§5 비기능 요구사항` | `§4 DoD`, `§5 리스크` | 통과 |
| 6 | 확정 결정 (`D-01`~`D-08`) | `## 배경 · 결정 · 참조` (`D-01`~`D-08`) | `§4 FR-1~FR-9`, `§6`, `§8 AC-1~AC-10` | `§2 Step 1~8`, `§3` | 통과 |
| 7 | 폐기 대안 | `## 배경 · 결정 · 참조` (`D-01`~`D-08` 폐기 대안) | `§2 Out-of-scope`, `§4 FR-1~FR-9` | `§1`, `§5` | 통과 |
| 8 | 코드 근거 (`경로:라인`) | `## 배경 · 결정 · 참조` (`- 참조:`) | `§3 현행 코드 근거` (23건 ±0행 재실존) | `§2 Step 1~8` | 통과 |
| 9 | 범위 밖·전제 | `## 배경 · 결정 · 참조` (범위 밖·전제) | `§2 Out-of-scope`, `§8 AC-8` | `§1`, `§5` | 통과 |
| 10 | 환경·재현 | `## 배경 · 결정 · 참조` (환경·재현) | `§1`, `§5`, `§8 AC-8` | `§4 DoD` | 통과 |
| 11 | 미해결 질문·인계 지시 | `## 미해결 질문`, `## 배경 · 결정 · 참조` (인계 지시) | `§10 미해결 질문` (`없음`) | `§4 DoD`, `§6 실행 흐름` | 통과 |

- **원문 보존 판정**: 통과 (수치·명령 `pnpm --filter @csspicker/embed test` · `pnpm --filter @csspicker/embed typecheck` · `pnpm build` · `csspicker.chromeAiOnboardingHidden` · `chrome://chrome-urls` · `chrome://on-device-internals` · 23개 `경로:라인` 원문 100% 보존)
- **코드 근거 재실존 판정**: 통과 (`InspectorPanel.tsx`, `use-style-request-preview.ts`, `ChromeAiStatusChip.tsx`, `ChromeAiInstallPrompt.tsx`, `chrome-ai.ts`, `package.json` 전 항목 ±0행 실존 확인)
- **새 세션 모의 독해 판정**: 통과 (`spec.md`·`plan.md`만으로 `packages/embed` 내 구현·테스트·검증을 추가 질의 없이 완결 가능)

## 10. 미해결 질문 (Open questions)

- 없음
