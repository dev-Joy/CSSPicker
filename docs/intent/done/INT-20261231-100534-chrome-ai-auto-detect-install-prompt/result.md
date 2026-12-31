# Result: Chrome AI 자동 감지 및 접속 직후 상단 설치 여부 프롬프트
- Intent: [INT-20261231-100534](intent.md) | 완료일: 2026-12-31 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `packages/embed`에 Chrome 데스크톱 판별 유틸(`chrome-browser.ts`), `ChromeAiOnboardingState` 확장(`checked`·`promptDismissed`·`dismissPromptPermanently`), 상단 설치 여부 프롬프트(`ChromeAiInstallPrompt.tsx`) 및 `InspectorPanel` 연동을 구현했다.
- 접속 직후 `downloadable`·`no-api` 상태 상단 프롬프트(2단계 닫기·진행률·완료 자동 닫기)에 더해, `available`/`unavailable` 1줄 상태 배지·상세 진단 펼침(D-07·D-08, FR-8·FR-9) 및 `chrome://chrome-urls` 가이드(`ChromeAiStatusChip`)를 추가하고 `InspectorPanel` 상단에 배치했다.
- `@csspicker/embed` `typecheck`(exit 0), Vitest(`148/148` 파일, `2143/2143` 테스트, exit 0), 전체 `pnpm build`(exit 0), 인코딩·LF·Node import 검사 및 `zAgent-conformance-reviewer` `PASS_WITH_NOTES`(차단 0건)를 충족했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/chrome-browser.ts` | 신규 | `userAgentData.brands` 우선 및 UA 폴백 기반 Chrome 데스크톱 판별 유틸(`isChromeDesktopBrowser`) 구현 |
| `packages/embed/lib/style-request/chrome-browser.test.ts` | 신규 | Chrome·Edge·Opera·Safari·Firefox·모바일 등 데스크톱 판별 단위 테스트 추가 |
| `packages/embed/components/ChromeAiInstallPrompt.tsx` | 신규 | 상단 Chrome AI 설치/설정 안내, 2단계 닫기, 진행률·완료 자동 닫기, `available`/`unavailable` 1줄 상태 배지·상세 진단 펼침(URL 복사·recheck) 컴포넌트 구현 |
| `packages/embed/components/ChromeAiInstallPrompt.test.tsx` | 신규 | 상태별 자동 노출·배지, Chrome/비-Chrome 분기, 2단계 닫기, 진단 펼침·URL 복사·recheck, 다운로드 진행·완료 자동 닫기 및 오류 처리 단위 테스트 추가 |
| `packages/embed/components/ChromeAiStatusChip.tsx` | 수정 | `chrome://chrome-urls` 상수 및 진단 가이드 추가 |
| `packages/embed/components/ChromeAiStatusChip.test.tsx` | 수정 | 확장된 `ChromeAiOnboardingState` mock 헬퍼 갱신 및 `chrome://chrome-urls` 가이드 테스트 추가 |
| `packages/embed/components/StyleRequestInput.test.tsx` | 수정 | 확장된 `ChromeAiOnboardingState` 타입에 맞춰 테스트 mock 헬퍼 갱신 |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | 상단 배너 영역에 `ChromeAiInstallPrompt` 연결, 데몬 경고 배너 2개를 `ConnectionStatus`와 함께 상단 묶음으로 이동 |
| `packages/embed/embed/InspectorPanel.test.tsx` | 수정 | 접속 직후 자동 노출, 상태 필터링·상태 배지 상단 배치, 영구 숨김 후 기존 칩 재진입 및 외부 LLM 공존 통합 테스트 추가 |
| `packages/embed/lib/style-request/chrome-ai.ts` | 수정 | `ChromeAiOnboardingState`에 `checked`, `promptDismissed`, `dismissPromptPermanently` 필드 추가 |
| `packages/embed/lib/style-request/use-style-request-preview.ts` | 수정 | 초기 감지 완료 플래그 `checked` 및 상단 프롬프트 전용 영구 숨김 키(`csspicker.chromeAiPromptDismissed`) 상태 분리 관리 추가 |
| `packages/embed/lib/style-request/use-style-request-preview.test.tsx` | 수정 | `checked` 전이, 영구 닫기 키 분리 및 `localStorage` 예외 폴백 단위 테스트 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `spec.md` §1~§10 · `plan.md` §1~§6 기준 Tier 2 구현 완료 |
| 정적 분석·린트 | Pass | `pnpm --filter @csspicker/embed typecheck` → exit `0` (오류 0건) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/embed test` → exit `0` (`148 passed (148)` test files, `2143 passed (2143)` tests, `25.34s`) |
| 브라우저 검증(Playwright) | 미수행(사유: 실제 Chrome 런타임 수동 E2E는 자동 단위·통합 테스트로 대체) | `ChromeAiInstallPrompt.test.tsx`, `ChromeAiStatusChip.test.tsx`, `InspectorPanel.test.tsx` happy-dom 통합 검증으로 대체 |
| 배포·인코딩 검증 | Pass | `pnpm build` → exit `0` (`packages/cli/dist/inspector.iife.js` 682404→687375 bytes) / 인코딩 검사: 12/12 파일 UTF-8 No BOM·CR 0·Node import 0·`.bak` 0 |
| 정합성 게이트 | 게이트: 권장(소프트) / 근거: 단일 패키지(@csspicker/embed) 상단 상태 배지·진단 가이드 확장(D-07·D-08, FR-8·FR-9, AC-9·AC-10) 및 AC-1·AC-5·AC-8 정합화 / 방식: 1-pass / 미검증: 실제 Chrome에서의 Gemini Nano 다운로드·클립보드·chrome:// 페이지 동작(happy-dom 모의 환경으로만 검증) | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | `PASS_WITH_NOTES` (차단 0건, 무결성 `#14` 통과) |

### 수용 기준 (AC-n) 검증 매핑
| AC | 충족 여부 | 증거 (실행 명령 · 결과) |
| :--- | :--- | :--- |
| AC-1 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`InspectorPanel.tsx:529`, `use-style-request-preview.ts:319,371,387,394`, `ChromeAiInstallPrompt.tsx:62-90,92,262-438,384-389`, `ChromeAiInstallPrompt.test.tsx:59-87`, `InspectorPanel.test.tsx:1912-1973`) |
| AC-2 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`chrome-browser.ts:38-61`, `ChromeAiInstallPrompt.tsx:171-249`, `chrome-browser.test.ts:4-83`, `ChromeAiInstallPrompt.test.tsx:89-147`) |
| AC-3 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`use-style-request-preview.ts:58,217-236,325-327,940-943`, `ChromeAiInstallPrompt.tsx:120-128,287-309`, `ChromeAiInstallPrompt.test.tsx:149-174`, `use-style-request-preview.test.tsx:631-701`) |
| AC-4 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`use-style-request-preview.ts:57-58,935-943`, `use-style-request-preview.test.tsx:631-675`, `InspectorPanel.test.tsx:1975-2029`) |
| AC-5 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`ChromeAiInstallPrompt.tsx:62-90,92,262-438,384-389`, `ChromeAiInstallPrompt.test.tsx:176-243`) |
| AC-6 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`ChromeAiInstallPrompt.tsx:91,278-285`, `ChromeAiInstallPrompt.test.tsx:245-291`) |
| AC-7 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`InspectorPanel.tsx:529`, `InspectorPanel.test.tsx:1895-1934`) |
| AC-8 | 충족 | `pnpm --filter @csspicker/embed typecheck` → exit `0`, `pnpm --filter @csspicker/embed test` → exit `0` (`148/148`, `2143/2143`), `pnpm build` → exit `0`, `packages/cli`·`daemon`·`shared` 소스 무변경 확인 |
| AC-9 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`ChromeAiInstallPrompt.tsx:113-222`, `InspectorPanel.tsx:507-523`, `ChromeAiInstallPrompt.test.tsx:82-147,241-286`, `InspectorPanel.test.tsx:1911-1992`) |
| AC-10 | 충족 | `pnpm --filter @csspicker/embed test` → exit `0` (`ChromeAiStatusChip.tsx:10-11,234-277,295-338`, `ChromeAiInstallPrompt.tsx:5-10,158-208`, `ChromeAiStatusChip.test.tsx`, `ChromeAiInstallPrompt.test.tsx:82-147`) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 실제 Chrome(Gemini Nano 지원 빌드) 환경에서 `pnpm csspicker` 실행 후 다운로드 진행률·자동 닫기·클립보드 복사·`chrome://` 페이지 안내 실동작 수동 스모크 테스트.
- 알려진 제약: 브라우저 보안 정책상 `LanguageModel.create()`는 사용자 클릭(user gesture)으로만 트리거 가능하며, 자동 검증은 happy-dom 단위·통합 테스트로 수행됨 / 롤백: `git checkout -- packages/embed/` 및 신규 4파일 삭제.
- 참고 사항: ① `InspectorPanel` 데몬 경고 배너 2개가 `PreviewEmulationToggle` 아래→위로 이동(`ConnectionStatus`와 상단 묶음, FR-1/FR-8) ② 접힘·URL 복사·recheck는 컴포넌트 단위 테스트에서만 검증.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` (미기록 — 프로젝트 미운용) · 커밋/PR: `- (미확정)`
