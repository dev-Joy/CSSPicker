# Result: hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명
- Intent: [INT-20261207-213138](intent.md) | 완료일: 2026-12-08 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- M1(`hover-portal.spec.ts:40` force-hover 미출현)을 **하네스 레이스(C1)**로 분류했다. 하네스가 overlay hover 반영 전에 click 하면 overlay가 headed 창 위 OS 커서의 stale hover 좌표(`cachedPoint`)로 pick 해 엉뚱한 요소(`fiberKey "unknown"`)가 선택된다.
- `e2e/support/ui.ts`에 비공개 `hoverPickTarget`을 추가해 `pickFromSidePanel` click 직전 hover 반영을 기다리게 했다(커밋 `7e15bf5`, `packages/` diff 0·retry/timeout/설정 변경 0). 수정 후 전체 스위트 3회 모두 hover-portal pass, 단독 10/10 pass.
- M2(`:70` hover 배경 미변경)는 이번 측정에서 재현 0건으로 **미확정**이다(spec §7 E-2 — 수정으로 해결된 것으로 기록하지 않음). 재개 조건은 「잔여 리스크 및 후속」에 기록했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/support/ui.ts` | 수정(+36줄) | 비공개 `hoverPickTarget(stack, target)` — `target.hover()` 후 overlay shadow `[data-cp-highlight]`가 표시되고 rect가 대상 `boundingBox` ±1px 안에 들 때까지 `expect.poll`(기본 timeout), `pickFromSidePanel` click 직전 1줄 호출. 시그니처 불변 |
| `package.json`·`VERSION`·`CHANGELOG.md` | 수정 | 커밋 `7e15bf5` 버전·변경 이력(의존성 변경 0건) |
| `packages/**` | 변경 없음 | 제품 코드 diff 0줄(AC-6) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 2 산정·§2 S-01~S-06 |
| 정적 분석·린트 | Pass(조건부, 비차단) | `oxlint` Exit 0(출력 0줄)·`verify-invariants: OK (위반 0건)`·`pnpm typecheck` Exit 0·`pnpm typecheck:e2e`(`tsc -p e2e/tsconfig.json --noEmit`) Exit 0. `pnpm lint` Exit 1 — `verify-docs` r4 1건 `docs/intent/planned/INT-20261207-213140-token-batch-flaky-reclassify/spec.md:123 [no-line-ref]`(HEAD `git archive` 결과도 동일 출력·Exit 1, 이번 diff 무관 기존 결함). `oxfmt` `ui.ts` 기존 위반 5곳은 HEAD 동일, 신규 블록 위반 0 |
| 단위·통합 테스트 | 해당 없음(e2e 하네스 전용 변경) | 영향 모듈은 E2E — 아래 브라우저 검증 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(기존 실패 1건 분리) | 프로젝트 E2E(Playwright 1.65.2, headed Chromium) — 아래 「실행별 측정 표」. 수정 후 `pnpm test:e2e` 3회 각 35 passed / 1 failed(hover-portal 3/3 pass), 단독 10/10(18.9s). 잔여 1 failed는 `[next-webpack] driver.resolution.spec.ts:17` "Expected to fail, but passed." — 이번 diff 무관(「기존 실패 분리」) |
| 전역 배포(sync/Status)·인코딩 | 해당 없음(전역 배포 대상 아님) | 변경 텍스트 파일 UTF-8 No BOM·LF |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 ③ 미충족(FR 6건·AC 9건) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 `§A` 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1-pass PASS_WITH_NOTES — N-1~N-5 비차단(N-3 실행별 측정 표·N-4 태스크↔스텝 대응은 본 문서 「실행별 측정 표」·「태스크↔스텝 대응」으로 반영) |

### 실행별 측정 표 (spec §6 서식 · FR-1 ①~⑦)
- 공통 조건(모든 실행 동일)
  - ① commit: HEAD `dadaa21`(수정 전·후 측정 모두 작업트리 기준, 수정분은 이후 `7e15bf5`로 커밋)
  - ② dirty: `docs/intent` 4건만, `packages/` diff 0줄
  - ③ 산출물: `packages/extension/output/chrome-mv3/background.js`·`main-world.js` mtime `Dec 8 00:55:30 2026`, 소스 대비 `find -newer` 0줄 → plan S-02 (b) 재빌드 불요, `INT-20261207-213139` 최신성 preflight 통과
  - ④ 환경: Playwright 1.65.2, macOS 26.7.3, headed Chromium, workers 1
  - ⑤ 명령: 전체 `pnpm test:e2e` / 단독 `pnpm exec playwright test --config=e2e/playwright.config.ts e2e/tests/ui/hover-portal.spec.ts --repeat-each=10`(수정 전 단독은 `--trace on` 추가)
  - ⑥ 직전 spec: 전체 스위트에서 hover-portal은 실행 순서 #28, 직전 #27 `force-release.spec.ts:14`(단독 실행은 해당 없음)
  - ⑦ 결과: 아래 표

| # | 명령 | commit(+dirty) | background.js mtime | 직전 spec | 결과(라인·소요) | 관측 메모 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 수정 전 전체 1회(`hp-full-1`) | `dadaa21`(+docs 4) | `Dec 8 00:55:30 2026` | `force-release.spec.ts:14` | hover-portal pass 1.7s / 전체 32 passed·4 failed | 실패는 driver.resolution(X-14)·layer-3d-planes 2건·token-batch |
| 2 | 수정 전 전체 2회(`hp-full-2`) | 동일 | 동일 | 동일 | **M1** `hover-portal.spec.ts:40:60` `TimeoutError: locator.waitFor: Timeout 10000ms exceeded.` 11.6s / 31 passed·5 failed | preview-release 동반 실패 |
| 3 | 수정 전 전체 3회(`hp-full-3`) | 동일 | 동일 | 동일 | hover-portal pass 1.7s / 33 passed·3 failed | token-batch 실패 |
| 4 | 수정 전 단독 `--repeat-each=10 --trace on`(`hp-solo`) | 동일 | 동일 | 해당 없음 | 6 passed·4 failed — repeat 4·6·7·10 모두 **M1** `:40:60`(11.8s·11.8s·11.9s·11.8s) | M2 0건 |
| 5 | 계측 단독 `--repeat-each=10`(`hp-diag1`~`3`, HP-DIAG 임시 계측) | 동일(+임시 계측) | 동일 | 해당 없음 | 8p/2f · 4p/6f · 6p/4f — 실패 전부 force-hover 대기(M1 상당, 계측 삽입으로 라인 이동) | 실패 회차 요약 `선택: :1:1` 12건, 성공 회차 `UpgradeButton.tsx:3:26` |
| 6 | 수정 후 단독 `--repeat-each=10`(`hp-fix-solo`) | 동일(+`ui.ts`) | 동일 | 해당 없음 | 10 passed (22.5s) | — |
| 7 | 수정 후 호출처 4 spec(`hp-fix-callers`) | 동일(+`ui.ts`) | 동일 | 해당 없음 | 4 passed (8.2s) — daemon-429-notices·force-release·preview-release·token-batch | `pickFromSidePanel` 공용 호출처 회귀 0 |
| 8 | 수정 후 전체 1~3회(`tester-e2e-run1`~`3`, `zAgent-code-tester`) | 동일(+`ui.ts`) | 동일 | `force-release.spec.ts:14` | 각 35 passed·1 failed — hover-portal 3/3 pass(각 1.5s) | 잔여 1건 driver.resolution "Expected to fail, but passed." |
| 9 | 수정 후 단독 `--repeat-each=10`(`tester-e2e-hover-repeat10`, `zAgent-code-tester`) | 동일(+`ui.ts`) | 동일 | 해당 없음 | 10 passed (18.9s) | — |

### 원인 분류 (FR-3 · AC-2)
- **M1 (`:40` force-hover 미출현) = 하네스(C1)**
  - 실패 회차 원문(`diag3.jsonl`): `PICK_REQUEST {"requestId":"…","x":1205.59765625,"y":643.01171875,"layerSelection":{"source":"chain","index":0}}` → `PICK_RESULT` `"fiberKey":"unknown"`, `"location":{"file":"","line":1,"column":1,"source":"unresolved"}`, textSnippet `CSSPicker Fixture React 19 + Tailwind v4`, warning `react-fiber-not-found`.
  - 성공 회차 원문: `PICK_REQUEST {"requestId":"…","x":353,"y":200}` → `선택: UpgradeButton…/src/components/UpgradeButton.tsx:3:26`.
  - 실패 회차 관측: `[data-cp-mount]` 0개(`"mounts":[]`), 사이드패널 요약 `선택: :1:1`, relay `forwarded`에 `SET_HOVER_PIN` 존재(→ C2 "토글 미전달" 배제), `backgroundBefore` 전 회차 `oklch(0.588 0.158 241.966)` 동일(→ C3 "초기 배경 상이" 배제).
  - 메커니즘: `packages/extension/lib/overlay/controller.ts:409-410` — hover 체인(`chainCandidates`)이 있으면 click 좌표 대신 `cachedPoint`를 우선 사용한다. `cachedPoint`는 `:241`(hover 갱신)과 rAF 예약 `:282-283`(`flushHover`)으로만 갱신된다. 하네스가 hover 반영 전 `target.click()`하면 headed 창 위 OS 커서의 stale 좌표(1205,643)로 pick 되어 버튼이 아닌 루트 컨테이너가 선택되고, 이후 force-hover 대상이 없어 `:40`이 10s 타임아웃된다.
  - 배제: H1(MAIN 핸드셰이크 미완 — PICK_RESULT가 `ok:true`로 도착하므로 래치 이후) · H3(stale 빌드 — ③ 산출물 최신·preflight 통과).
- **M2 (`:70` hover 배경 미변경) = 미확정** — 이번 측정 전 실행에서 재현 0건(spec §7 E-2). "수정으로 해결"로 기록하지 않는다. 재개 조건은 아래 「잔여 리스크 및 후속」.

### AC 판정
| AC | 결과 | 근거 |
| :--- | :--- | :--- |
| AC-1 | Pass | 「실행별 측정 표」 공통 ①~⑦ + 행별 ⑦ 기록(누락 0) |
| AC-2 | Pass | M1 하네스(로그 원문 인용), M2 미확정(재현 0건·재개 조건) |
| AC-3 | Pass | 수정 후 `pnpm test:e2e` 3회 연속 hover-portal pass(`tester-e2e-run1`~`3`) |
| AC-4 | Pass | 단독 `--repeat-each=10` 10/10(`tester-e2e-hover-repeat10` 18.9s, `hp-fix-solo` 22.5s) |
| AC-5 | Pass | `e2e/playwright.config.ts`·`e2e/playwright.core.config.ts` diff 0줄, hover-portal timeout 상향 0·`retries` 신규 0 |
| AC-6 | Pass | `packages/` diff 0줄(시작·종료 동일) |
| AC-7 | Pass | HP-DIAG 임시 계측 제거 — `grep -rn "HP-DIAG" e2e` 0건 |
| AC-8 | Pass | M2 재개 조건 기록, 제품 잠재 레이스는 사용자 결정으로 신규 intent 등록 |
| AC-9 | PASS_WITH_NOTES | `oxlint`·`verify-invariants`·`typecheck`·`typecheck:e2e` Exit 0. `pnpm lint` Exit 1은 `verify-docs` r4 기존 결함(`INT-20261207-213140` 소관, HEAD 동일) — 비차단 |

### 기존 실패 분리
- `[next-webpack] e2e/tests/core/driver.resolution.spec.ts:17` "Expected to fail, but passed." — 수정 전·후 전 실행에서 동일 발생. spec 18행 `test.fail(testInfo.project.name === 'next-webpack', 'X-14: ① F-1 …')` 표식이 `edb2307`(`INT-20261206-190005` F-1 구현)으로 낡음. 해당 spec은 `ui.ts`를 import하지 않으므로 이번 diff 무관 → 신규 intent `INT-20261208-014828`로 이관.
- 참고: 수정 전 실패했던 token-batch(`hp-full-1`·`hp-full-3`)·preview-release(`hp-full-2`)는 수정 후 전체 3회 모두 통과 — `INT-20261207-213140` 재분류 시 참고 자료.

### 태스크↔스텝 대응 (N-4)
| Task | Steps | 상태 |
| :--- | :--- | :--- |
| T-01 | S-01~S-04 | 완료 |
| T-02 | S-05a(하네스 경로; S-05b·S-05c 미해당) | 완료 |
| T-03 | S-06 · AC-3~AC-6·AC-9 | 완료 |
- [plan.md](plan.md) §3은 T-01·T-02만 매핑하며 S-06을 T-02에 포함한다. active 전이 시 검증 단계(S-06·AC-3~AC-9)를 T-03으로 분리 추가했다 — plan 매핑의 상위집합(범위 변경 없음)이므로 `updated_at` 불변(진행 기록).

## 잔여 리스크 및 후속
- 후속 intent 후보: ① 제품 잠재 레이스(실사용자도 큰 이동 직후 같은 프레임 click 시 stale `cachedPoint`로 오pick, `controller.ts:409-410`) — 사용자 승인 요청 결과 신규 intent **`INT-20261208-014827`**(P2) 등록 ② `driver.resolution.spec.ts` stale `test.fail` 표식 제거 — 신규 intent **`INT-20261208-014828`**(P3, `IDEA-20261208-011216` 승격) ③ `pnpm lint` `verify-docs` r4 결함은 `INT-20261207-213140` 소관 ④ token-batch·preview-release 수정 전 실패·수정 후 통과 관측은 `INT-20261207-213140` 재분류 시 참고.
- M2 재개 조건: `:70` 재발 시 ① force-hover 대상 요소(`[data-cp-force-hover]`) ② '구독하기' 버튼의 `data-cp-mount`·`data-cp-force-hover`·computed `background-color` ③ preview(`#__csspicker_preview__`) force-hover 규칙 텍스트 ④ `backgroundBefore` 값을 수집해 후보를 판별 — H1'(동일 클래스 Button 오pick), clone/cascade(`packages/extension/lib/hover-pin/stylesheet-clone.ts:121` `cloneHoverRules`), Tailwind v4 `@media (hover:hover)` 래핑.
- 알려진 제약: 하네스 hover 대기는 실사용자의 hover→click 순서를 재현할 뿐 제품 레이스 자체를 고치지 않음(후속 ①) / 롤백: `git revert 7e15bf5` 또는 `git checkout dadaa21 -- e2e/support/ui.ts`(e2e 범위만 원복).
- 원시 로그는 세션 임시 디렉터리(`/private/tmp/claude-501/s/349045587092/scratchpad/`)에 있어 영구 보존되지 않으며, 핵심 라인은 본 문서에 원문 인용했다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 디렉터리 없음) · 커밋/PR: `7e15bf5` (main, 버전 `0.1.61`)
