# Result: 자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용
- Intent: [INT-20261206-005538](intent.md) | 완료일: 2026-12-07 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 메모와 분리된 `styleRequest` 전용 필드·입력란(`StyleRequestInput`)을 신설하고, 전송 불변식을 `changes`·`rawCss`·`styleRequest` 중 ≥1로 확장했다(메모 단독 전송 금지 E-09 유지).
- shared 길이 상한·제어문자 정제, 데몬 저장 전 정제, MCP 응답의 `userDesiredVisualResult` 단일 노출, 큐 행 `스타일 요청: …` 요약 표시를 반영했다(커밋 `1e006da`).
- 계약 문서(core-contract §6.1.6·014557 §7 E-09) 선갱신과 014558 spec의 `styleRequest` 해석 규칙 인계를 확인했다. 전체 검증 Exit 0·AC-9 대체 환경 브라우저 확인·`필수(하드)` 2-pass 재판정 PASS_WITH_NOTES로 완료했다(소비자 반영 구간은 014558 미구현으로 UNVERIFIED·비차단).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.6 `styleRequest` 필드·불변식·해석 경계(D-05)·구조적 가드(D-06) 요약 |
| `docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/spec.md` | 수정 | §7 E-09 문구를 `styleRequest` 포함으로 확장 |
| `packages/shared/src/schemas/pending-change.ts` | 수정 | `styleRequest` 필드·`STYLE_REQUEST_MAX_LENGTH` 상한·확장 불변식 |
| `packages/shared/src/normalize/style-request.ts` | 신규 | `normalizeStyleRequest` 제어문자 제거·trim |
| `packages/shared/src/schemas/mcp.ts` · `constants.ts` · `index.ts` | 수정 | MCP 응답 라벨 필드 스키마·상수·재수출 |
| `packages/daemon/src/pipeline/change-pipeline.ts` | 수정 | 저장 전 `styleRequest` 정제(빈 값이면 키 생략) |
| `packages/mcp-server/src/tools.ts` · `pending-view.ts` | 수정/신규 | description 문구 추가·`userDesiredVisualResult` 단일 노출 매핑 |
| `packages/extension/lib/edit-store/{types,reducer,provider,selectors,effects}.ts(x)` · `lib/diff/draft.ts` | 수정 | 상태·직렬화·전송 조건·안내 문구 |
| `packages/extension/components/StyleRequestInput.tsx` | 신규 | 자연어 스타일 요청 입력란 |
| `packages/extension/components/EditPanel.tsx` · `NoteInput.tsx` · `QueueItemRow.tsx` | 수정 | 입력란 배치·주석 정정·`summaryOf` 스타일 요청 요약 |
| 각 패키지 `*.test.ts(x)` | 수정/신규 | shared·daemon·mcp-server·extension 회귀·보안 단언 테스트 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 3·§2 Step 0~8 |
| 정적 분석·린트 | Pass | 2026-12-07 실측(빌드 기준: 커밋 `1e006da` + 미커밋 작업 트리[185956 편집 패널 변경·저장소 lint/format 일괄 정리·014556 spec §6.5 정정] 포함): `pnpm lint` exit 0(`verify-docs` r1~r5=0), `pnpm format:check` exit 0, `pnpm typecheck` exit 0, `pnpm typecheck:e2e` exit 0 |
| 단위·통합 테스트·빌드 | Pass | 동일 기준: `pnpm test` exit 0(shared 125·daemon 376·extension 668·mcp-server 39), `pnpm build` exit 0(`[verify-manifest] ok`, 출력 `output/chrome-mv3`) |
| E2E (`pnpm test:e2e`) | Fail(비차단 — styleRequest 무관 기존 결함) | exit 1: 31 pass/4 fail — token-batch flaky(HEAD 기준선 임시 worktree에서도 동일 문자열 1/5 실패), hover-portal `SNAPSHOT_3D_RESULT` 타임아웃(HEAD 빌드 A/B 동일 실패), domirror-gaps E-9(HEAD 기준선 실패), E-3·`driver.resolution[next-webpack]` flaky |
| 브라우저 검증(ego→Aside→Playwright) | Pass(AC-9, 대체 환경) | Playwright headed Chromium + 빌드 확장 `output/chrome-mv3` + 실제 데몬(ego-browser는 unpacked 확장 로드 불가, Aside 프로필 미연결로 폴백). ① teraplan(`localhost:5173`): '일일 스케줄' 요소 styleRequest 단독 "배경색 토마토로" → 전송 활성 → pending `a19d0137-…` 등록 → MCP `list_pending_changes`(claim:false) `userDesiredVisualResult.text="배경색 토마토로"`(공개 페이지에 인스턴스 2개 요소 없음·로그인 계정 부재). ② 인스턴스 2개 조건은 임시 Vite React 앱(Chip×2, 포트 5199)으로 대체: 배지 "영향 인스턴스: 2개", 미확인 시 전송 비활성("영향 인스턴스 확인이 필요합니다"), 확인 후 활성 → pending `c0f3534d-4d0f-450d-ad89-e2a54e68e0f6`(status pending, instanceCount 2, changes [], scope instance) → MCP `userDesiredVisualResult {label:"user's desired visual result", text:"배경색 토마토로"}`. 스크린샷(scratchpad, 휘발성): `/private/tmp/claude-501/s/464754329751/scratchpad/bv-ac9app-005538-ac9-ready.png`·`bv-ac9app-005538-ac9-sent.png`·`bv-005538-ac9-ready.png` |
| 소비자 반영 구간 | UNVERIFIED(비차단 — spec §2 Out-of-scope·A-4·R-3·E-10 근거) | diff 보고·커밋 0·스타일 외 요청 skipped 미검증. 관찰: teraplan 항목이 외부 소비자에 의해 skipped "rawCss·changes·note 모두 비어 반영할 CSS 변경 내용 부재" — 배포된 `z_skill_csspicker` SKILL.md가 `userDesiredVisualResult` 미인지(014558 미구현, E-10 예견 동작) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `[배포·계약 자산 경로]` 변경 0건 — sync 대상 아님) | 해당 없음 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 · ② 공개 계약 변경 · ④ 보안(프롬프트 인젝션 경계 D-05·D-06) / 방식: 2-pass(사후 재판정 포함; 초회 2-pass FAIL → 수정·증거 보강 후 재판정 PASS_WITH_NOTES) / 미검증: 해당 없음 | `plan.md` §4 게이트 판정 기록·오케스트레이터 게이트 판정 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES(비차단) | 재판정 2-pass: 1차 PASS_WITH_NOTES(조건부), 2차 PASS_WITH_NOTES — 신규 구현 결함 0건. 조건: (a) 범위 밖 사용자 승인 변경 기록 (b) 검증 증거 기록 — 본 표·아래 「범위 밖 변경」 반영 |

## 범위 밖 변경(사용자 승인)
- `1e006da`에 섞인 확장 빌드 출력 경로 `.output`→`output` 및 `verify-manifest` 구버전 `output/` 가드 제거는 사용자 확인으로 의도된 변경(`output/`은 `.gitignore` 대상, `git check-ignore` 확인·추적 파일 0).
- INT-20261206-190001(done) spec §1 목표·§2 In-scope 2·4항(구버전 `output/` 미존재 회귀 가드)과 의미 충돌 → 190001 AC 개정 후속 항목.

## 잔여 리스크 및 후속
- 잔여 리스크: ① 014558 반영 전까지 `styleRequest` 단독 항목은 실제 반영 없이 모두 skip ② 비가시 문자(U+3164·U+115F·U+FFA0·U+2800·U+034F·U+FE0F·U+FFF9, variation selector)만으로 된 요청이 정제를 통과 — spec 집합 밖, 후속 spec 개정 필요 ③ `QueueItemRow` 요약 `slice(0,40)` 서로게이트 분할(표시만).
- 후속 항목: 190001 AC 개정, 014558 스킬 갱신 우선순위, 비가시 문자 정제 범위 확장 intent, hover-portal 3D 스냅샷 타임아웃·token-batch flaky 추적.
- 알려진 제약: `styleRequest` 단독 항목은 전송 전 프리뷰 불가(D-02), 에이전트 측 D-06 가드 집행은 014558 `z_skill_csspicker` 갱신 후 활성 / 롤백: `git revert 1e006da`(빌드 출력 경로 변경 동반 주의).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `1e006da`
