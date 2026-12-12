# Result: 실사용 QA 결함 수정 — 페어링 복구 경로·Pick 실패 표면화 및 문서 정합성
- Intent: [INT-20261212-172621](intent.md) | 완료일: 2026-12-12 | Tier: 2 (자동 판정) | Spec/Plan: 미작성(회고 기록 — 구현·검증 완료 후 사후 작성)

## 결과 요약
- 실사용 QA에서 드러난 두 결함을 수정했다: ① 안내된 재페어링 명령을 실행할 수 없던 문제(daemon `pair` 스크립트 신설·README 3개 절 명령 통일·만료/재발급 안내) ② 확장 재로드 후 기존 탭 Pick 무반응이 "Pick 켜짐"으로 은닉되던 문제(`PICK_STATE.reason='content-unavailable'`·토글 복원·새로고침 안내 문구).
- 진단 중 드러난 문서 검증 드리프트를 동봉 정리했다: `verify-docs` `[-]` 마커 인정·`EXPECTED_ENDPOINTS` 16개(`POST /changes/renew`)·줄번호 참조 3건 교정·`PICK_STATE` 계약 행 갱신.
- 태스크: `T-01`·`T-02`·`T-03` 모두 완료(2026-12-12). 회고 기록이므로 spec/plan은 작성하지 않았고 증거는 아래 원시 출력으로 인용한다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/package.json` | 수정 | `"pair": "node dist/bin.js pair"` 스크립트 추가 — 문서·배너 안내 명령을 실제 실행 가능하게 함 |
| `README.md` | 수정 | §2-4·§8 3개 절을 `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 통일 + 60초 만료·`401 invalid-pair-code` 재발급 안내 |
| `packages/extension/lib/messages/types.ts` | 수정 | `PICK_STATE_REASONS=['content-unavailable']`·`reason?` 추가 |
| `packages/extension/lib/messages/schemas.ts` | 수정 | `parsePickState`에서 `reason` 검증(허용 목록 외 거부) |
| `packages/extension/lib/messages/background-router.ts` | 수정 | `:292` `swallow(deps.tabs.sendMessage(...))` 경로에서 enable 포워딩 reject 시에만 `PICK_STATE{tabId, enabled:false, reason:'content-unavailable'}` broadcast, content 발신 reason strip |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | `:736` 낙관적 `setPickActive(true)` 후 실패 수신 시 토글 복원 + `"대상 탭에 CSSPicker가 연결되지 않았습니다. 탭을 새로고침한 뒤 다시 시도하세요."`, `:197`·`:892` 재페어링 안내 문구를 `pnpm --filter @csspicker/daemon pair`로 통일 |
| `packages/extension/components/ConnectionStatus.tsx` | 수정 | `:23` hint → `pnpm --filter @csspicker/daemon pair 로 다시 연결하세요` |
| `packages/extension/components/PairingBanner.tsx` | 수정 | `:34` 대기 안내·`:49-50` 실패 안내 문구를 `pnpm --filter @csspicker/daemon pair` 명령으로 통일 |
| `packages/extension/lib/messages/schemas.test.ts` | 수정 | reason 스키마 회귀 테스트 1건 추가 |
| `packages/extension/lib/messages/background-router.test.ts` | 수정 | reject→broadcast·성공 시 미전송·content 발신 strip 테스트 3건 추가 |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | 토글 복원·안내 문구 노출 테스트 2건 추가 |
| `scripts/verify-docs.mjs` | 수정 | `T_DEF_RE`가 `[-]` 마커 인정, `isTaskDefinitionLine` export |
| `scripts/verify-docs.test.mjs` | 수정 | `[-]` 인식 테스트 추가, `EXPECTED_ENDPOINTS` 16개(`POST /changes/renew`) 반영 |
| `package.json` | 수정 | `test:scripts`에 docs 테스트 배선 |
| `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md` | 수정 | 줄번호 참조 3건 교정 |
| `docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/spec.md` | 수정 | §6.4 `PICK_STATE` 행에 `reason?: 'content-unavailable'` 반영 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 미수행(사유: 회고 기록 — 구현·검증 완료 후 사후 문서화) | — |
| 정적 분석·린트 | Pass | `pnpm lint` → exit 0 (verify-docs `r1=0 r2=0 r3=0 r4=0 r5=0`), `pnpm --filter @csspicker/extension typecheck` → exit 0 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` → 103 files / 733 tests Pass (신규 6건: schemas 1, background-router 3, App 2), `pnpm test:scripts` → exit 0 (16 + 6 tests) |
| 빌드·포맷 | Pass | `pnpm --filter @csspicker/extension build` → exit 0, `output/chrome-mv3` 재빌드, `pnpm format:check` → exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(범위 한정: 페어링 흐름) | Playwright headed Chromium + 빌드 확장 + 실제 데몬에서 `/pair?code=` → `chrome.storage.session` 저장 → SidePanel `연결됨` 확인 — Pick 실패 안내의 실 SidePanel 브라우저 검증은 자동화 불가로 미수행(단위 통합 테스트로 대체). |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 배포 자산 경로 변경 0건·로컬 확장 빌드로 검증) | — |
| 정합성 게이트 | 1-pass / 근거: 두 실사용 결함 + 문서 정합성 동봉(Tier 2) / 방식: 1-pass / 미검증: 없음 → **PASS_WITH_NOTES** | 정합성 리뷰 리포트(아래 NOTE) |
| zAgent-conformance-reviewer | **PASS_WITH_NOTES** — NOTE 2건: ① spec §6.4 `PICK_STATE` reason 미반영(이번 문서 정리에서 반영 완료) ② 브라우저 E2E는 실 SidePanel 자동화 불가로 미수행(단위 통합 테스트 대체) | 판정 리포트 요약 |

## 잔여 리스크 및 후속
- 후속 intent 후보: ① 실제 Chrome SidePanel에서 "확장 재로드 → 기존 탭 Pick" 수동 재현 1회(자동화 불가) ② `pickActive`가 탭 스코프가 아니어서 탭 전환 시 거짓 활성 여지 ③ `tabs.sendMessage`가 resolve하지만 content가 적용하지 않는 경우는 감지 불가(이번 범위 밖) ④ 자동 주입(`chrome.scripting.executeScript`) 도입 검토(권한·중복 주입 위험).
- 알려진 제약: 회고 기록으로 spec/plan 미작성(당시 구현·검증 증거만 인용), `packages/shared` 계약·매니페스트 권한 무변경, `127.0.0.1` 바인딩·60초 TTL 유지, 페어링 토큰·1회용 코드 비기록. / 롤백: `git checkout -- README.md package.json packages/daemon/package.json packages/extension scripts/verify-docs.mjs scripts/verify-docs.test.mjs docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/spec.md` 후 확장 재빌드.

## 참조
- 요구: [intent.md](intent.md) · 명세: 미작성(회고 기록) · 계획: 미작성(회고 기록)
- 워크로그: `docs/works/WORKS_HISTORY.md` — 미기록(사유: `docs/works/` 미존재·회고 기록 요청 범위 밖) · 커밋/PR: 본 작업 커밋 4건(확장 Pick 수정 / daemon pair·README / intent·문서 정합성 / 페어링 UI 안내 문구)
