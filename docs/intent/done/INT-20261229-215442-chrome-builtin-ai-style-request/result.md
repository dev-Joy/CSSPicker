# Result: Chrome 내장 AI(Prompt API) 기반 스타일 요청 해석 전환 및 자연어 규칙 파서 정리
- Intent: [INT-20261229-215442](intent.md) | 완료일: 2026-12-30 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 브라우저 내장 `window.LanguageModel`(Gemini Nano) 어댑터·5상태 온보딩 상태 칩 UI(`ChromeAiStatusChip`)·3단계 폴백(`Chrome 내장 AI` → `기존 데몬 외부 LLM` → `CSS 직입력 최소 파서 + 에이전트 원문 전달`)을 구현하고 `LayoutControls` 공존 구조를 재편했다.
- 공유 계약 SSOT(`INT-20261204-014556` spec §6.1.16·§6.4.4) 선행 갱신 후 `shared`·`daemon`·`embed`·`cli`·`e2e` 전반의 `unparsed-log`와 자연어 규칙 파서·부가 모듈을 정리해 번들을 `639,369 bytes`(상한 `786,432 bytes` 이내)로 유지했다.
- 정적 분석·빌드·대상 단위 테스트·Playwright `ui-shadcn` 53/53 통과 및 `zAgent-conformance-reviewer` 2-pass `PASS_WITH_NOTES`(Windows NTFS 기존 POSIX 16파일 환경 제약 예외 합의)로 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.16·§6.4.4 `unparsed-log` 계약 폐기 선행 갱신 |
| `packages/shared/src/{constants,index,schemas/style-preview}.ts` | 수정 | `unparsed-log` 상수·스키마·타입·export 제거 |
| `packages/daemon/src/{routes/style-previews,server}.ts`, `unparsed-log-store{,.test}.ts` | 수정·삭제 | `/style-previews/unparsed` 4라우트·스토어 제거, `generate`/`config` 유지 |
| `packages/embed/lib/style-request/{chrome-ai,chrome-ai-prompt,chrome-ai.test}.ts` | 신규 | `window.LanguageModel` 어댑터·5상태 정규화·언어 폴백·단일 기본 세션 + `clone()`/`destroy()`·`AbortController`·안전 필터 구현 |
| `packages/embed/components/ChromeAiStatusChip{,.test}.tsx` | 신규 | 입력란 하단 소형 상태 칩·5상태 펼침 가이드(플래그 복사·1클릭 다운로드·진행률·사양 체크리스트·숨김 토글) 구현 |
| `packages/embed/lib/style-request/{parse-style-request,use-style-request-preview}.ts` | 수정 | CSS 직입력 최소 파서(260줄)·3단계 폴백 훅·`LayoutControls` 공존 재편 |
| `packages/embed/lib/style-request/{dictionary,state-phrases,condition-phrases,token-names,structured-requests}.ts`, `lib/preview/inline-style.ts`, `lib/verify/verify-applied.ts`, `components/{StyleRequestInput,StyleRequestChoices,EditPanel,use-clipboard-copy}.ts(x)`, `embed/InspectorPanel.tsx`, `lib/edit-store/daemon-adapter.ts` | 수정 | 공용 최소 유틸 분리 보존·온보딩 UI 연결·`rawCss` 변수 검증 보완·`unparsed` 제거 |
| `packages/embed/` 자연어 규칙·부가·`unparsed-log`·`parse-layout` 프로덕션 14개 + 테스트 12개 + 고아 헬퍼 1개, `e2e/` 폐기 스펙 6개 | 삭제 | 기존 자연어 규칙 파서·부가 모듈·`unparsed-log`·`parse-layout` 및 폐기 E2E 스펙 제거 |
| `packages/cli/src/proxy.test.ts`, `e2e/tests/ui/{style-preview-llm,layout-controls,applied-verification}.spec.ts` | 수정 | `unparsed` 테스트 정리 및 Chrome AI·`LayoutControls`·`applied-verification` E2E 정비 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | 6개 패키지 Blast Radius, `window.LanguageModel` 자체 최소 타입·세션 생명주기, 3단계 폴백, 온보딩 UI, 비-`style-request` 최소 유틸 제자리 축소 및 9단계 원자적 구현 계획 수립([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 분석·린트 | Pass | `pnpm typecheck` (6/6, Exit 0), `pnpm typecheck:e2e` (Exit 0), `pnpm lint` (`oxlint` 7 baseline warnings / 0 errors / 신규 경고 0건, `verify-invariants` 19/19 위반 0건, `verify-docs` 위반 0건, Exit 0), `pnpm build` (6/6, `packages/embed/dist/inspector.iife.js` `639,369 bytes < 786,432 bytes`, Exit 0) |
| 단위·통합 테스트 | Pass (환경 제약 예외 포함) | `@csspicker/shared` 30/30(476), `@csspicker/embed` 137/137(1,821), `csspicker` 16/16(290), `@csspicker/vite-plugin` 2/2(10), `@csspicker/daemon` `style-previews.test.ts` 17/17 및 `server.test.ts` 24/24 모두 Exit 0 (환경 제약 예외: 워크스페이스 `node_modules` Windows 바인딩 + NTFS 제약으로 기존 POSIX 전용 16파일(`daemon` 15 · `mcp-server` 1) 미통과, 사용자 명시 예외 합의) |
| 브라우저 검증(Playwright) | Pass | `ui-shadcn` 53/53 전원 통과 (`style-preview-llm.spec.ts` 14/14, `applied-verification.spec.ts` 12/12, `layout-controls.spec.ts` 26/26, `style-request.spec.ts` 1/1, 콘솔·페이지 에러 0건, 잔류 프로세스 0건) |
| 전역 배포(sync/Status)·인코딩 | Pass | 변경·신규 48파일 전체 UTF-8 No BOM · 순수 LF · 파일 끝 개행 (전역 배포 대상 저장소 아님) |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 · ② 공개 계약 변경(`packages/shared`) · ③ 브레이킹 체인지(`unparsed-log` 제거) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 순방향 `PASS_WITH_NOTES` 19/19·컨벤션 13/13, 2차 반증 전용 `PASS_WITH_NOTES` 반증 24건·신규 결함 0건 (비차단 근거: Windows NTFS 기존 POSIX 16파일 환경 제약 사용자 명시 합의 + 실기 Chrome 데스크톱 Gemini Nano `plan.md` §5.5 환경 한계 및 모킹 전 경로 검증 완료) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 실기 데스크톱 Chrome Gemini Nano 한국어 CSS 변환 프롬프트 튜닝 및 수동 QA 체크리스트 확인, `docs/code-asset-index/COMPONENTS.md` 인덱스 갱신(`z_skill_code_asset_indexer`)
- 알려진 제약: ① Windows 호스트 NTFS 제약으로 기존 POSIX 테스트 16파일(`daemon` 15·`mcp-server` 1) 미실행(Linux 네이티브 `node_modules` 환경에서 회귀 가능) ② Chrome 데스크톱 실기 Gemini Nano(여유 공간 22GB·VRAM 4GB↑/RAM 16GB↑·플래그 2종)는 수동 실기 확인 필요 / 롤백: `git revert`로 직전 커밋 복원 가능

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 저장소) · 커밋/PR: `- (미확정)`
