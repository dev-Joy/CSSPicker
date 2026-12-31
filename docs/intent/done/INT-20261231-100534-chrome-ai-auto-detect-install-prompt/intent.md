---
id: INT-20261231-100534
title: Chrome AI 자동 감지 및 접속 직후 상단 설치 여부 프롬프트
status: done
priority: P2
created: 2026-12-31
updated: 2026-12-31
updated_at: 2026-12-31T10:39:57+09:00
---

# Intent: Chrome AI 자동 감지 및 접속 직후 상단 설치 여부 프롬프트

## 문제 (Problem)
- 현재 `packages/embed/lib/style-request/use-style-request-preview.ts:350-371`에서 마운트 시 `checkAvailability()`를 백그라운드 호출하지만, UI(`ChromeAiStatusChip`)가 `StyleRequestInput` 하단에 접힌 작은 칩으로만 존재해 요소를 선택하기 전에는 전혀 보이지 않는다.
- `pnpm csspicker` 실행 후 브라우저 인스펙터에 접속한 사용자가 칩을 직접 찾아 펼쳐 다운로드 버튼을 눌러야만 Chrome AI(Gemini Nano) 모델 설치가 시작되어 온디바이스 AI 기능 발견성과 온보딩 전환율이 낮다.

## 제안 결과 (Proposed outcome)
- 페이지 접속 직후(요소 선택 전에도) `InspectorPanel` 상단(`ConnectionStatus`와 함께 상단 영역)에 Chrome AI 감지 결과 및 설치 여부 프롬프트 배너 또는 컴팩트 1줄 상태 배지를 표시한다.
- `downloadable`(모델 다운로드 필요 → 즉시 `"모델 다운로드"` 버튼으로 `prepare()` 호출)과 `no-api`(미감지 → Chrome 플래그 설정 가이드 또는 비-Chrome 브라우저 감지 시 Chrome 사용 안내) 상태에서는 설치/설정 안내 프롬프트를 자동 표시하고, `나중에`/`다시 묻지 않기`를 누르면 숨긴다.
- `checked === true` 이후 `available` 및 `unavailable` 상태에서도 요소를 선택하기 전에 Chrome AI 연결 상태를 한눈에 파악할 수 있도록 상단 프롬프트 자리에 컴팩트한 1줄 상태 배지(`Chrome AI 준비됨` / `Chrome AI 사용 불가`, 클릭 시 상세 진단 안내 펼침/접힘 토글)를 상시 표시한다.
- 상단 프롬프트에 `나중에`(이번 탭/세션만 숨김, session-level dismiss)와 `다시 묻지 않기`(브라우저 영구 숨김, `localStorage` 저장) 2단계 닫기 버튼을 제공하며, 영구 숨김 후에도 기존 `ChromeAiStatusChip`에서 언제든 다시 열 수 있도록 기존 칩의 숨김 상태(`csspicker.chromeAiOnboardingHidden`)와 분리한다.
- `pnpm csspicker` CLI는 OS 기본 브라우저 실행을 그대로 유지하고, 비-Chrome 브라우저로 접속된 경우 인스펙터 상단 프롬프트에서 Chrome 사용을 안내한다.
- 데몬 외부 LLM이 이미 설정되어 있어도 온디바이스 무료 실행 옵션으로 상단 프롬프트를 1회 안내한다(`다시 묻지 않기`로 해제 가능).
- 상단 프롬프트에서 `"모델 다운로드"` 클릭 시 다운로드 진행률(`%`)을 상단 프롬프트에 그대로 유지하고, 완료(`available`)되면 짧은 완료 안내(2.5초) 후 완료 알림 배너가 닫히면서 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지로 자연스럽게 안착한다.
- `available` 및 `unavailable` 상세 진단 가이드(상단 상태 배지 펼침 영역과 기존 `ChromeAiStatusChip` 상세 영역 모두)에 최신 Chrome 확인 방법으로 `chrome://chrome-urls` 복사 버튼 + `"내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요"` 안내 + `chrome://on-device-internals` 복사 버튼 + `다시 확인` 버튼을 제공한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: `pnpm csspicker`로 개발 서버를 열어 스타일 자연어 요청 기능을 사용하는 개발자
- 시스템/모듈: `packages/embed` (단일 패키지 — `InspectorPanel`, `ChromeAiStatusChip`, `use-style-request-preview`, `chrome-ai` 및 신규 상단 프롬프트 컴포넌트/유틸)

## 제약 (Constraints)
- 브라우저 보안 정책상 Chrome `LanguageModel.create()`(Gemini Nano 다운로드 트리거)는 사용자 클릭(user gesture)에서만 실행 가능하므로 자동 다운로드는 불가하고 클릭 버튼으로 트리거한다.
- `packages/embed`는 Node 내장 모듈을 import하지 않으며, `@csspicker/shared` 외 불필요한 런타임 의존성을 추가하지 않는다.
- React 컴포넌트는 `PascalCase.tsx`, 그 외 유틸/훅은 `kebab-case.ts`, 단위 테스트는 대상 옆 `*.test.ts(x)`를 사용한다.
- 단일 패키지 수정 검증: `pnpm --filter @csspicker/embed test` 및 `pnpm --filter @csspicker/embed typecheck` (기존 테스트 포함 전체 통과).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `pnpm csspicker` 실행 후 브라우저 인스펙터에서 Chrome AI(Gemini Nano)를 자동으로 감지하고, 설치(다운로드) 여부를 자동으로 물어보는 온보딩 프롬프트를 제공한다. (출처: 대화 요청 + 사전 HITL grill-me 6건 확정)
- D-01: 노출 시점·위치 — 페이지 접속 직후 `InspectorPanel` 상단에 자동 프롬프트 표시 — 근거: 요소 선택 전에도 Chrome AI 감지 결과와 설치 옵션을 즉시 인지 가능 / 폐기 대안: 요소 선택 시 기존 칩 자동 펼침, CLI 터미널 프롬프트
- D-02: 표시 대상 상태 — `downloadable` + `no-api`에서만 자동 표시(`unavailable`·`available` 제외) — 근거: 사용자가 조치 가능한 상태에만 배너를 띄워 불필요한 시각 방해 차단 / 폐기 대안: `downloadable` 단독, `available` 외 전체
- D-03: 닫기 정책 — `나중에`(세션 숨김) + `다시 묻지 않기`(`localStorage` 영구 숨김, 기존 `ChromeAiStatusChip` 재진입 유지) 2단계 — 근거: 일시 보류와 영구 해제 수요를 모두 충족하면서 기존 칩의 `csspicker.chromeAiOnboardingHidden`과 분리해 재진입 경로 보존 / 폐기 대안: 1버튼 영구 숨김, 매 접속 재노출
- D-04: CLI 브라우저 실행 — `pnpm csspicker`는 OS 기본 브라우저 유지, 비-Chrome 접속 시 인스펙터에서 Chrome 사용 안내 — 근거: OS별 Chrome 경로 탐색·프로필 충돌 없이 `packages/embed` 단일 패키지로 해결 / 폐기 대안: CLI에서 Chrome 바이너리 강제 탐색·실행
- D-05: 외부 LLM 공존 — 데몬 외부 LLM 설정 여부와 무관하게 1회 안내(`다시 묻지 않기`로 해제) — 근거: 외부 LLM 사용자에게도 온디바이스 무료 실행 옵션을 1회 인지시킨 뒤 선택권 부여 / 폐기 대안: 외부 LLM 감지 시 자동 생략
- D-06: 다운로드 진행 UI — 상단 프롬프트에서 `"모델 다운로드"` 클릭 시 진행률(`%`)을 상단에 유지하고 `available` 완료 시 짧은 완료 안내 후 자동 닫기(D-07에서 닫힌 뒤 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지 안착으로 확장) — 근거: 사용자가 설치 진행과 완료 피드백을 시선 이동 없이 확인 가능 / 폐기 대안: 클릭 직후 닫고 하단 칩에만 진행률 표시
- D-07: 상단 Chrome AI 상태 배지 상시 표시 — 요소를 선택하기 전에도 `InspectorPanel` 상단(`ConnectionStatus`와 함께 상단 영역)에서 Chrome AI 연결 상태를 한눈에 알 수 있도록, `checked === true` 이후 `available` 및 `unavailable` 상태에서도 상단 프롬프트 자리에 컴팩트한 1줄 상태 배지(`Chrome AI 준비됨` / `Chrome AI 사용 불가`, 클릭 시 상세 진단 안내 펼침/접힘 토글)를 표시한다. `downloadable`·`no-api`는 기존대로 설치/설정 안내 프롬프트를 자동 표시하고 `나중에`/`다시 묻지 않기`로 숨기며, `downloading → available` 자동 닫기(2.5초)가 끝나면 완료 알림 배너가 닫히고 컴팩트 `Chrome AI 준비됨` 1줄 상태 배지로 자연스럽게 안착한다 — 근거: 요소 선택 전에도 Chrome AI 준비/사용 불가 상태를 즉시 인지하고 진단 진입점을 제공(D-02 확장) / 폐기 대안: `available`·`unavailable` 완전 미노출 유지
- D-08: 확인 방법 가이드 보강(최신 Chrome `chrome://chrome-urls` 안내) — `ChromeAiStatusChip.tsx`에 `CHROME_AI_URLS_PAGE = 'chrome://chrome-urls'` 상수를 추가해 export하고 `ChromeAiInstallPrompt.tsx`에서도 재사용한다. `available` 및 `unavailable` 상세 가이드(상단 상태 배지 펼침 영역과 기존 `ChromeAiStatusChip` 상세 영역 모두)에 `chrome://chrome-urls` 복사 버튼 + `"내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요"` 안내 + `chrome://on-device-internals` 복사 버튼 + `다시 확인` 버튼을 제공한다 — 근거: 최신 Chrome에서 `chrome://on-device-internals` 접근 전 `chrome://chrome-urls`에서 내부 디버그 페이지 활성화가 필요하므로 사용자가 모델 상태를 막힘없이 확인 가능 / 폐기 대안: `chrome://on-device-internals` 단독 안내 유지
- 참조: `packages/embed/embed/InspectorPanel.tsx:66` 인스펙터 패널 마운트·상단 상태 구성 진입점
- 참조: `packages/embed/embed/InspectorPanel.tsx:148-183` `InspectorPanel` 상단 훅·상태 초기화 영역
- 참조: `packages/embed/embed/InspectorPanel.tsx:419-535` `InspectorPanel` 상단 헤더·`<ConnectionStatus>`(`:505`)·`<ChromeAiInstallPrompt>`(`:527`) 렌더 영역
- 참조: `packages/embed/embed/InspectorPanel.tsx:645` `InspectorPanel` 하위 패널 연결 지점
- 참조: `packages/embed/components/ChromeAiInstallPrompt.tsx:1-312` 상단 Chrome AI 프롬프트 구현 본체(`:68-80` 2.5초 자동 닫기 타이머, `:82-102` 상태별 표시 분기)
- 참조: `packages/embed/components/ChromeAiStatusChip.tsx:216-286` 기존 `unavailable`·`available` 상세 가이드 영역
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:52` Chrome AI 상태 관련 타입·상수 정의 지점
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:185-202` Chrome AI 상태 state 초기화 구간
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:293-299` Chrome AI 관련 ref/핸들러 정의 구간
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:331-371` 마운트 시 `checkAvailability()` 백그라운드 호출(`:350-371`) 포함 초기화 이펙트
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:864-909` `prepare()` 다운로드 실행 및 진행률 처리 구간
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:1237-1272` 훅 반환 객체의 Chrome AI 상태·액션 노출 구간
- 참조: `packages/embed/components/ChromeAiStatusChip.tsx:8-10` 기존 온보딩 칩 숨김 키(`csspicker.chromeAiOnboardingHidden`) 및 상수
- 참조: `packages/embed/components/ChromeAiStatusChip.tsx:18-26` `ChromeAiStatusChip` props 정의
- 참조: `packages/embed/components/ChromeAiStatusChip.tsx:46` `localStorage` 기반 기존 칩 숨김 상태 관리 지점
- 참조: `packages/embed/components/ChromeAiStatusChip.tsx:62-71` 상태별 온보딩 안내·액션 분기 구간
- 참조: `packages/embed/components/ChromeAiStatusChip.tsx:303` 기존 `ChromeAiStatusChip` 하단 렌더 마무리 지점
- 참조: `packages/embed/lib/style-request/chrome-ai.ts:20-25` Chrome AI 가용성 상태 타입(`downloadable`, `no-api`, `unavailable`, `available` 등)
- 참조: `packages/embed/lib/style-request/chrome-ai.ts:88-96` Chrome AI 어댑터 인터페이스·상태 정의
- 참조: `packages/embed/lib/style-request/chrome-ai.ts:143-171` `checkAvailability()` 감지 구현
- 참조: `packages/embed/lib/style-request/chrome-ai.ts:313-592` `prepare()` 및 `LanguageModel.create()` 다운로드·진행률 처리 본체
- 참조: `packages/embed/package.json:8-9` 검증 스크립트(`"typecheck": "tsc --noEmit"`, `"test": "vitest run"`)
- 범위 밖·전제: `packages/cli` 브라우저 실행 로직 변경, `packages/daemon` 외부 LLM 설정 변경, `packages/shared` 계약 스키마 변경은 범위 밖이다.
- 환경·재현: macOS/Windows/Linux에서 `pnpm csspicker <target-dir> --yes` 실행 후 브라우저 접속 시 `packages/embed` 인스펙터가 마운트된다.
- 인계 지시: `z-intent-specplan`으로 `spec.md`·`plan.md` 작성 후 `z-intent-run`으로 `packages/embed` 구현 및 단위 테스트·타입체크 검증(`pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`).

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] Chrome 데스크톱 브라우저 감지 유틸(`chrome-browser.ts`) 구현 및 단위 테스트 작성 (2026-12-31)
- [x] T-02 [P2] `ChromeAiOnboardingState` 확장 및 `use-style-request-preview` 훅 `checked`·영구 닫기 상태 분리 및 단위 테스트·기존 mock 갱신 (2026-12-31)
- [x] T-03 [P2] `ChromeAiInstallPrompt` 상단 온보딩 프롬프트 컴포넌트 구현 및 단위 테스트 작성 (depends: T-01, T-02) (2026-12-31)
- [x] T-04 [P2] `InspectorPanel` 상단 프롬프트 연결 및 통합 테스트 추가 (depends: T-03) (2026-12-31)
- [x] T-05 [P2] `@csspicker/embed` 전체 `typecheck`·`test` 실행 및 회귀·인코딩 검증 (depends: T-04) (2026-12-31)
- [x] T-06 [P2] ChromeAiStatusChip에 chrome://chrome-urls 상수·가이드 추가 및 테스트 갱신 (2026-12-31)
- [x] T-07 [P2] ChromeAiInstallPrompt에 available/unavailable 1줄 상태 배지·상세 진단 펼침 및 InspectorPanel 상단 배치/테스트 갱신 (2026-12-31)
- [x] T-08 [P2] @csspicker/embed typecheck·test 및 전체 pnpm build 검증 (2026-12-31)

## 결과
- 완료일: 2026-12-31. `packages/embed`에 Chrome 데스크톱 판별 유틸(`chrome-browser.ts`), `ChromeAiOnboardingState` 확장(`checked`·`promptDismissed`·`dismissPromptPermanently`), 상단 설치/설정 프롬프트 및 `available`/`unavailable` 1줄 상태 배지·상세 진단 펼침(`ChromeAiInstallPrompt.tsx`), `chrome://chrome-urls` 진단 가이드(`ChromeAiStatusChip.tsx`)와 `InspectorPanel` 상단 연동을 구현했다.
- `@csspicker/embed` `typecheck`(exit 0)·Vitest(`148/148` 파일, `2,143` 테스트, exit 0)·전체 `pnpm build`(exit 0) 통과, `zAgent-conformance-reviewer` `PASS_WITH_NOTES`(차단 0건).
- 상세: [result.md](result.md)
