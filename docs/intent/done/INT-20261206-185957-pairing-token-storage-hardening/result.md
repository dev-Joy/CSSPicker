# Result: 페어링 토큰 chrome.storage.local 저장·setAccessLevel 미호출 보강
- Intent: [INT-20261206-185957](intent.md) | 완료일: 2026-12-07 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- Extension 페어링 토큰 저장소를 `browser.storage.local`에서 `browser.storage.session`으로 전환(`background.ts`·`sidepanel/App.tsx`)하고, SW 기동 시 `hardenPairingStorage` 헬퍼로 `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` 명시 및 레거시 `storage.local` 평문 토큰 1회 best-effort 정리를 적용했다(T-01 완료).
- 코어 E2E 하네스(INT-20261204-014558 D-09) 토큰 주입·조회 경로 및 타입 선언(`e2e/fixtures/stack.ts`·`e2e/tests/ui/pairing.spec.ts`·`e2e/support/chrome-globals.d.ts`)과 관련 주석·단위 테스트를 `chrome.storage.session` 기준으로 정합화했다(T-02 완료).
- `pnpm typecheck`(4/4)·`pnpm typecheck:e2e`·`pnpm build`(4/4, `[verify-manifest] ok`)·`oxlint`(0 warnings/0 errors)·`verify-invariants`(0건)·`@csspicker/extension` test(89 files / 567 tests)·Playwright `pairing.spec.ts`(1 passed) 전수 통과 및 정합성 게이트 `필수(하드)` `2-pass` `PASS_WITH_NOTES`를 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/background/pairing-storage-init.ts` | 신규 | `hardenPairingStorage` 헬퍼 추가(`setAccessLevel('TRUSTED_CONTEXTS')` 명시 및 레거시 `storage.local` 1회 best-effort 정리) |
| `packages/extension/lib/background/pairing-storage-init.test.ts` | 신규 | `hardenPairingStorage` 정상·미지원·예외 격리 단위 테스트 추가 |
| `packages/extension/entrypoints/background.ts` | 수정 | 페어링 저장소 바인딩 `browser.storage.session` 전환 및 SW 기동 시 `hardenPairingStorage` 호출 |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | `createDaemonConnection` 주입 `StorageLike`를 `browser.storage.session`으로 전환 |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | SidePanel 페어링 저장소 목을 `browser.storage.session` 기준으로 정합화 |
| `packages/extension/lib/daemon-client/pairing-store.ts` | 수정 | 저장소 주석을 `chrome.storage.session` 기준으로 정합화 |
| `packages/extension/lib/constants.ts` | 수정 | `PAIRING_STORAGE_KEY` 주석을 `chrome.storage.session` 기준으로 정합화 |
| `packages/extension/lib/daemon-client/connection.ts` | 수정 | 페어링 저장소 관련 주석을 `chrome.storage.session` 기준으로 정합화 |
| `packages/extension/wxt.config.ts` | 수정 | `storage` 권한 관련 주석을 `chrome.storage.session` 기준으로 정합화 |
| `packages/extension/lib/testing/memory-storage.ts` | 수정 | 테스트용 메모리 스토리지 주석을 `chrome.storage.session` 기준으로 정합화 |
| `e2e/support/chrome-globals.d.ts` | 수정 | `chrome.storage.session` 전역 타입 선언 추가·정합화 |
| `e2e/fixtures/stack.ts` | 수정 | 코어 E2E 하네스(D-09) 페어링 토큰 주입 경로를 `chrome.storage.session`으로 전환 |
| `e2e/tests/ui/pairing.spec.ts` | 수정 | 페어링 UI E2E 검증 저장소 조회 경로를 `chrome.storage.session`으로 전환 |
| `docs/intent/` | 수정/이동 | `INT-20261206-185957` 완료 전이(`active/` → `done/`), `result.md` 생성, `INDEX.md` 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | 대상 11개 파일 실측 일치, 누락 참조 0건, Tier 2·`필수(하드)` 2-pass 교차 확인 |
| 정적 분석·린트 | Pass | `pnpm typecheck` Exit 0 (4/4 패키지), `pnpm typecheck:e2e` Exit 0, `pnpm build` Exit 0 (4/4 패키지, `[verify-manifest] ok`), `oxlint` 0 warnings/0 errors (383 files), `verify-invariants.mjs` OK (위반 0건), `pnpm format:check` 본 작업 수정/신규 라인 위반 0건 (기존 베이스라인 20파일 제외); `verify-docs.mjs` Exit 1은 타 `planned` intent 5건(`r4=28`) 기존 베이스라인(본 intent 위반 0건) (`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` Exit 0 (89 test files passed, 567 tests passed) (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm exec playwright test --config=e2e/playwright.config.ts e2e/tests/ui/pairing.spec.ts` Exit 0 (1 passed — `chrome.storage.session` 저장 및 connected 상태 실측); `pnpm test:e2e:core` 20 passed, 1 failed (`e2e/tests/core/domirror-gaps.spec.ts:188` E-9는 `workspace-isolation-filter.ts:20` 기존 베이스라인 정책 불일치, 본 변경 무관) (`zAgent-code-tester` 원시 출력) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 로컬 프로젝트, 전역 배포 대상 아님) / Pass(인코딩·보안) | 변경 13개 파일 전수 UTF-8 (No BOM)·순수 LF·끝 개행·토큰 비노출·Node import 0건 확인 (오케스트레이터 실행 로그) |
| 정합성 게이트 | `필수(하드)` / 근거: ④ 보안·인증·자격증명 / 방식: `2-pass` / 미검증: 해당 없음 | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | Pass 1 & Pass 2 독립 2-pass 모두 `PASS_WITH_NOTES`, 신규 결함 0건 — 비차단 근거: `verify-docs.mjs` 타 `planned` intent 5건 및 `domirror-gaps.spec.ts:188` E-9는 본 변경과 무관한 기존 베이스라인 이슈 |

## 잔여 리스크 및 후속
- 후속 intent 후보: - (해당 사항 없음)
- 알려진 제약: `chrome.storage.session` 전환 트레이드오프로 브라우저 재시작 시 1회용 URL 재페어링 필요; 범위 외 기존 베이스라인 이슈(`verify-docs.mjs` 타 `planned` intent 5건 `r4=28`, `domirror-gaps.spec.ts:188` E-9, `format:check` 미수정 20파일) 별도 존재 / 롤백: `git checkout -- packages/extension/entrypoints/background.ts packages/extension/entrypoints/sidepanel/App.tsx packages/extension/entrypoints/sidepanel/App.test.tsx packages/extension/lib/daemon-client/pairing-store.ts packages/extension/lib/constants.ts packages/extension/lib/daemon-client/connection.ts packages/extension/wxt.config.ts packages/extension/lib/testing/memory-storage.ts e2e/support/chrome-globals.d.ts e2e/fixtures/stack.ts e2e/tests/ui/pairing.spec.ts` 및 신규 2파일(`pairing-storage-init.ts`·`pairing-storage-init.test.ts`) 삭제

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋/PR: - (미확정)
