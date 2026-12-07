# Result: E2E 빌드 산출물 최신성 preflight 및 baseline 전용 3건 재측정
- Intent: [INT-20261207-213139](intent.md) | 완료일: 2026-12-08 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- E2E globalSetup에 빌드 산출물 최신성 preflight를 도입했다. 기존 존재 검사 통과 후 shared·daemon·mcp-server·extension 4개 그룹의 "산출물 mtime < 입력 최신 mtime"을 stale로 판정하고, 산출물·최신 입력 경로·mtime·빌드 명령을 안내한 뒤 E2E를 시작하지 않는다(자동 빌드·재시도·우회 env 없음, 테스트 전용 파일 제외, `CSSPICKER_E2E_EXTENSION_PATH` 지정 시 extension만 skip 경고).
- `e2e/README.md`에 preflight 동작과 측정·baseline 재측정 절차를 고정했다(커밋 `fb6dccf`, main, v0.1.59). `packages/`·루트 의존성·lockfile 변경 0건.
- baseline `d46f39f`를 분리 worktree에서 신규 빌드해 baseline 전용 실패 3건을 재측정한 결과 3 passed로, 가설 "status 혼합 빌드 산출물"을 **검증**했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/support/build-freshness.ts` | 신규 | 4개 그룹 입력 재귀 `stat`(테스트 전용·`node_modules`/`dist`/`output`/`.wxt` 제외)·stale 수집·안내 메시지 생성(Node 내장 `fs`·`path`만 사용) |
| `e2e/global-setup.ts` | 수정 | 존재 검사(FR-3) 이후 최신성 검사 호출, stale 시 throw, 외부 확장 경로 지정 시 extension 그룹 skip 경고 1줄 |
| `e2e/README.md` | 수정 | preflight 대상·비교 기준·실패 시 명령, 측정 절차, baseline 재측정 절차(worktree·신규 빌드·mtime 기록·`--project`) |
| `package.json`·`VERSION`·`CHANGELOG.md` | 수정 | 버전 v0.1.59 및 변경 이력(의존성 변경 0건) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 2 산정 |
| 정적 분석·린트 | Pass(조건부) | `pnpm typecheck:e2e` Exit 0. `pnpm lint` Exit 1 — `oxlint` Exit 0·`verify-invariants` OK, `verify-docs` r4 1건 `docs/intent/planned/INT-20261207-213140-token-batch-flaky-reclassify/spec.md:123 [no-line-ref]`은 HEAD(`git archive`)에서도 재현되는 사전 위반 → AC-7 예외(비차단), 사용자 결정으로 `INT-20261207-213140`에서 처리 |
| 단위·통합 테스트 | Pass | AC별 실측(`zAgent-code-tester` 보고) — 아래 「AC 판정」 표 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(회귀 1건 범위 밖) | `pnpm test:e2e:core`: globalSetup 통과, 20 passed / 1 failed(`[next-webpack] driver.resolution.spec.ts:17` "Expected to fail, but passed" — 이번 diff 무관, `edb2307` 이후 낡은 `test.fail`, IDEA로 이관). 형제 flake(hover-portal·token-batch) 미재현 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음(전역 배포 대상 아님) | 변경 텍스트 파일 UTF-8 No BOM·LF |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 ③ 미충족(FR 6건·AC 9건) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 `§A` 판정 기록 — 수정 루프 0회 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1-pass PASS_WITH_NOTES(비차단 NOTE 요지는 「잔여 리스크 및 후속」 참조) |

### AC 판정
| AC | 결과 | 근거(테스터 보고) |
| :--- | :--- | :--- |
| AC-1 | Pass | fresh 상태 `--project isolation` 1 passed |
| AC-2 | Pass | `packages/daemon/src/bin.ts` touch → Exit 1, 메시지에 `dist/bin.js`·newer source·`build: pnpm build` 포함, 재빌드 후 통과 |
| AC-3 | Pass | extension 소스 touch → 메시지에 `manifest.json`·`background.js` 및 `pnpm --filter @csspicker/extension build` 포함 |
| AC-4 | Pass | 테스트 전용 파일 5개 touch(`packages/daemon/src/testing/daemon-harness.ts`·`packages/daemon/src/bin.test.ts`·`packages/shared/src/constants.test.ts`·`packages/extension/components/Breadcrumb.test.tsx`·`packages/extension/lib/constants.test.ts`) → 통과 |
| AC-5 | Pass | `CSSPICKER_E2E_EXTENSION_PATH` 지정 시 skip 경고 1줄·통과, 같은 조건 daemon touch → Exit 1 |
| AC-6 | Pass | mcp-server `dist` 임시 이동 → "CSSPicker E2E prerequisites are missing"(stale 메시지 없음), 원복 |
| AC-7 | 조건부 Pass | `typecheck:e2e` Exit 0·의존성 변경 0·`packages/` diff 0, `pnpm lint` Exit 1은 위 사전 위반 예외 |
| AC-8 | Pass | `e2e/README.md` preflight·측정·baseline 재측정 절차 기재 |
| AC-9 | Pass | 아래 「baseline 재측정(FR-6)」 |

### baseline 재측정(FR-6 · AC-9)
- 환경: baseline `d46f39f`를 `$TMPDIR` 분리 worktree에서 신규 빌드 — `pnpm install --frozen-lockfile`·`e2e:setup`·`e2e:install`·`pnpm build`·extension build 모두 Exit 0. retries·타임아웃 변경 없음.
- 산출물 mtime(측정 시점 2026-12-08T00:55:05; 원시 `stat` 출력은 로그에 미보존 — 테스터 보고값): `packages/shared/dist/index.js` 2026-12-08T00:55:03 · `packages/daemon/dist/bin.js` 00:55:04 · `packages/mcp-server/dist/index.js` 00:55:05 · extension `manifest.json` 00:55:05 · `background.js` 00:55:05.
- 결과(baseline): `isolation.spec.ts:9` pass 5.7s · `mui-portal.spec.ts:6` pass 1.4s · `symlink.spec.ts:18` pass 2.6s (3 passed).
- 대조(HEAD): 3 passed(3.2s / 1.4s / 1.7s), preflight 통과. worktree 제거·`git worktree prune` 완료.
- 판정: 가설 "status 혼합 빌드 산출물" **검증**(신규 빌드 조건에서 baseline 전용 실패 3건 미재현).

## 잔여 리스크 및 후속
- 후속 intent 후보: ① `pnpm lint` verify-docs r4 사전 위반 → `INT-20261207-213140`에서 처리(사용자 결정) ② `e2e/tests/core/driver.resolution.spec.ts:18` next-webpack `test.fail` 낡음 → INBOX IDEA(관련 `INT-20261204-014558` 인계 범위) ③ stale 메시지 줄 끝 `(…시각)`이 Playwright 가짜 스택 프레임으로 재표시 → INBOX IDEA(우선순위 낮음).
- 알려진 제약: NFR-5 Windows/WSL 실측 미수행(경로는 `node:path` 조합으로 정적 확인); checkout·worktree 직후 mtime 역전에 따른 보수적 stale 오탐은 의도된 동작(재빌드로 해소); Phase 1에서 `INDEX.md`를 부분 수정했던 계약 편차는 본 done 전이의 폴더 스캔 전체 재작성으로 해소 / 롤백: `git revert fb6dccf`(제품 코드 무관, e2e 범위만 원복).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 디렉터리 없음) · 커밋/PR: `fb6dccf` (main, 버전 `0.1.59`)
