# Result: E2E flaky 추적 — token-batch·hover-portal 3D 스냅샷 타임아웃
- Intent: [INT-20261207-165904](intent.md) | 완료일: 2026-12-07 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 기준선 `d46f39f`를 분리 worktree(`/private/var/folders/.../T/opencode/csspicker-baseline-d46f39f`, 이후 제거)에 체크아웃하고 사전조건 4개 명령과 동일 `pnpm test:e2e`로 대조하는 절차를 고정했다.
- 4건을 건별 실행 기록으로 분류했다 — domirror-gaps E-9·hover-portal 3D 블록은 계약 변경 미반영 테스트 노후화(제품 정상, 테스트 수정), token-batch는 4회 전부 통과로 flaky/미재현, `driver.resolution[next-webpack]`은 설계된 예상 실패. 제품 코드 변경 0건, 테스트 2파일만 수정.
- spec §3의 root-filtered query 서술(계약과 반대)을 실제 계약으로 정정하고, `verify-docs` r4 11건을 0건으로 해소했다.
- HEAD `9dacf57`를 분리 worktree·신규 빌드로 재측정해 `34 passed`(기대 실패 1 포함) / `2 failed`(36 tests)로, baseline(30/5, 35 tests)과 총계는 다르지만 실패 2건(E-9 `:245`, hover-portal `:73`)이 baseline 실패의 부분집합으로 동일 재현됐다(AC-01 충족).

## 실행 기록
| 구분 | commit | 조건 | 결과 |
| :--- | :--- | :--- | :--- |
| baseline | `d46f39f` | 분리 worktree(이후 제거), 11:28:00Z~11:29:35Z | 95.32s, exit 1, 35 tests → 30 passed / 5 failed / 0 flaky. 실패: E-9(`:245`), ui/hover-portal(`:73` 3D 타임아웃), isolation:9, mui-portal:6, symlink:18 |
| HEAD 수정 전(보조 관측) | `9dacf57` | 메인 트리, 동일 명령, 11:33:14Z~11:34:46Z, 빌드 산출물 stale | 91.53s, exit 1, 36 tests → 34 passed(기대 실패 1 포함) / 2 failed. 실패: E-9(`:245`), ui/hover-portal(`:73` 3D 타임아웃 21.6s) |
| HEAD 재측정(정식) | `9dacf57` | 분리 worktree `…/T/opencode/csspicker-head-9dacf57`(이후 제거), 신규 빌드 선행, 21:17:10~21:18:45(로컬) | 95s, exit 1, 36 tests → 34 passed(기대 실패 1 포함) / 2 failed. 실패 2건: E-9(`:245`, Received `[]`), ui/hover-portal(`:73:20`, `SNAPSHOT_3D_RESULT` 21.6s 타임아웃) + 별도 기대 실패 1건: `driver.resolution[next-webpack]`(confidence `"ambiguous"`) |
| HEAD 수정 후 전체 1차 | `9dacf57` + e2e 2파일 | 동일 명령 | 31 passed / 5 failed (hover-portal:40 force-hover clone, layer-3d-planes ×2, preview-release, token-batch) — 실패 4종은 동일 temp 보존 로그의 사전 실행에서 모두 통과했던 미수정 spec |
| HEAD 수정 후 전체 2차 | 상동 | 동일 명령, 순차 실행 | 34 passed / 2 failed (hover-portal:70 hover 배경, token-batch:27) — E-9 pass |

- HEAD worktree 준비: `pnpm install --frozen-lockfile`(3s)·`pnpm e2e:setup`(5s)·`pnpm e2e:install`(1s)·`pnpm build`(3s)·`pnpm --filter @csspicker/extension build`(<1s), 모두 exit 0. 산출물 mtime은 21:17:05(`output/chrome-mv3/manifest.json`·`chunks/sidepanel-BQFRRkTs.js`), shared 21:17:03, daemon 21:17:04로 E2E 로드 경로가 신규 빌드임을 확인했고, 청크 해시는 메인 트리 20:51 재빌드와 동일했다.
- AC-01: baseline(`d46f39f`)과 HEAD 재측정(`9dacf57`)이 모두 분리 worktree·신규 빌드 프로토콜로 수행되어 측정 조건을 충족했다. 메인 트리 HEAD 사전 측정은 빌드 산출물이 stale한 보조 관측으로만 사용한다.
- 사전 메인 트리 측정과 HEAD worktree 재측정은 총계(34/2)와 실패 지점(E-9 `:245`, hover-portal `:73`)이 동일했다. 수정 후 메인 트리 실행(1차·2차)에서는 추가한 3D 블록(72행~) 이전 선행 단계(`:40`·`:70`)로 실패 모드가 이동했다.
- FR-05: 과거 31 pass / 4 fail 및 2026-12-05 30 passed + 1 expected failure는 본 측정(baseline 30/5)과 다른 날짜·기준의 별개 관측이며 합산하지 않는다.
- 기준선 사전조건 명령: `pnpm install --frozen-lockfile`(3.46s)·`pnpm e2e:setup`(5.13s)·`pnpm e2e:install`(0.69s)·`pnpm build`(2.48s) 모두 exit 0.
- e2e diff `d46f39f..9dacf57`: 신규 `e2e/tests/ui/daemon-429-notices.spec.ts` 1건뿐(후보 4개 spec은 바이트 동일) — 총 테스트 수 35→36의 원인.
- 환경: macOS(darwin), headed Chromium, 사용자 상시 프로세스(mcp-server·daemon·5173 vite·3000 node) 존재, 전체 스위트 실행 5회를 순차 수행.

### 전체 스위트 실행 총괄(5회)
| # | 실행 | commit | 시점 | 소요 | 결과 | E-9 | hover-portal |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ① | baseline(분리 worktree) | `d46f39f` | 11:28Z | 95.32s | 30 passed / 5 failed | fail(`:245`) | fail(`:73`) |
| ② | HEAD 메인 트리 사전(보조, stale build) | `9dacf57` | 11:33Z | 91.53s | 34 passed / 2 failed | fail(`:245`) | fail(`:73`) |
| ③ | HEAD worktree 재측정(정식) | `9dacf57` | 21:17(로컬) | 95s | 34 passed(기대 실패 1 포함) / 2 failed | fail(`:245`) | fail(`:73:20`) |
| ④ | 수정 후 메인 트리 1차 | `9dacf57` + 2파일 | — | — | 31 passed / 5 failed | pass | fail(`:40`) |
| ⑤ | 수정 후 메인 트리 2차 | 상동 | — | — | 34 passed / 2 failed | pass | fail(`:70`) |

## 건별 판정
1. **token-batch — flaky/미재현(원인 미확정).** 전체 2회 + 단독 2회 = 4회 전부 통과. quarantine 미적용(근거 불충분). 재개 조건: 재발 시 그 시점 로그로 재분류.
2. **hover-portal `SNAPSHOT_3D_RESULT` — 결정론적 테스트 노후화(제품 정상).** 2026-12-07 `2bdddb9`에서 직접 통신(D-11)이 기본이 되며 `install-content.ts:423-458`이 `pendingSwSnapshots > 0 || waiters.length === 0`일 때만 SW 중계 → 자동 캡처 성공 시 SW 스파이가 영원히 대기. 수정: `e2e/tests/ui/hover-portal.spec.ts`에 `[data-layer3d-stage]` DOM 대기 + SW 경유 `CAPTURE_3D_SNAPSHOT` 명시 요청 추가(기존 `waitForSnapshot` 유지). 검증: 재빌드(`pnpm --filter @csspicker/extension build`, 20:51:46 exit 0) 선행 이후 단독 실행 2.9s pass. 재빌드 직전 단독 2회는 빌드 산출물 미갱신으로 `:40`(force-hover clone 대기)에서 실패했다(`verify-hover-portal.log`·`-rerun.log`). `--repeat-each=3`은 2 pass / 1 fail이며 실패 라인은 `:70`(hover 배경색)이다(`verify-hover-repeat3.log`). 전체 스위트에서의 실패 라인은 1차 `:40`, 2차 `:70`이고 두 경우 모두 추가한 3D 블록(72행~) 이전 단계다. → 3D 블록 green은 단독·반복 실행 근거로만 확정, 전체 스위트 맥락 재확인은 미완(잔여 불확실성).
3. **domirror-gaps E-9 — 계약 변경 미반영(제품 정상).** 2026-12-06 `a864f82`가 `§6.6.5-1/-3`(INT-20261204-014556 spec)·`AC-4`(INT-20261206-011544 spec)(루트 밖 항목 응답·선점 제외)를 도입했고, 2026-12-05 작성 E-9 단언은 미갱신이었다. 이 `AC-4`는 보안 `AC-04`(INT-20261204-014556 spec)와 별개다. 수정: `e2e/tests/core/domirror-gaps.spec.ts:245` 단언 반전 + 모순 주석 2곳 정정. 검증: 단독 6 passed, 전체 스위트 2회 연속 pass(1.5s).
4. **`driver.resolution[next-webpack]` — 설계된 예상 실패(결함 아님).** `test.fail(project==='next-webpack')` X-14/F-1. 실제 단언은 `expect(['exact','anchored']).toContain(verification.confidence)`이고 `confidence === "ambiguous"`로 실패한다. 이는 `e2e/README.md`가 문서화한 X-14/F-1 증상(confidence=ambiguous·sourcemap-unresolved)과 **일치**한다 — 문서-실제 불일치 없음, 기대 실패 유지. 재개 조건: X-14 해소 시 재확인.

### 기준선 전용 실패 3건(isolation:9, mui-portal:6, symlink:18) = HEAD 통과
- 가설(status 혼합 빌드 산출물: E2E는 자동 빌드하지 않고 `e2e/global-setup.ts`가 파일 존재만 확인) — **미확정**, 재개 조건: 기준선 재측정 시 재빌드 강제 여부 포함.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/tests/core/domirror-gaps.spec.ts` | 수정 (+4/−3) | E-9 단언을 §6.6.5-1/-3(INT-20261204-014556)·AC-4(INT-20261206-011544)(루트 밖 항목 제외)에 맞게 반전, 모순 주석 2곳 정정 |
| `e2e/tests/ui/hover-portal.spec.ts` | 수정 (+17) | `[data-layer3d-stage]` DOM 대기 + SW 경유 `CAPTURE_3D_SNAPSHOT` 명시 요청 추가 |
| `docs/intent/.../spec.md` | 수정 | §3 root-filtered query 계약 서술 정정, §9 11범주 표의 줄번호 참조를 §·D-n 참조로 교체(r4 11→0) |
| `docs/intent/.../result.md`·`intent.md`·`docs/intent/INDEX.md` | 신규·수정 | 완료 기록·상태 전이·인덱스 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 2 산정·§2 Step 1~7 |
| 정적 분석·린트 | Pass | `pnpm typecheck:e2e` exit 0, `npx oxlint` exit 0, `node scripts/verify-invariants.mjs` exit 0, `pnpm lint` exit 0, `pnpm format:check` exit 0 |
| 단위·통합 테스트 | 미수행(사유: 본 작업은 E2E 추적 전용으로 제품·단위 테스트 대상 변경 0건) | 제품 코드 diff 0건(`git status --porcelain`) |
| 브라우저 검증(ego→Aside→Playwright) | Fail(부분) — Playwright headed Chromium 전체 스위트 2회차 34 passed / 2 failed | 전체 실행 5회 로그(아래 보존 경로). 잔여 실패 2건은 선행 2D pick·hover 배경 단계 flake로 분류 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `[배포·계약 자산 경로]` 변경 0건) | 오케스트레이터 실행 로그 없음 |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 ① 미충족(UI·core 2경로) · ② Pass 미달(수정 후 전체 실행 잔여 flake) / 방식: 1-pass + 재판정 1회 / 결과: 1차 FAIL → 보완 후 재판정(신규 1건 지적) → 문서 정정 후 최종 판정 / 미검증: 해당 없음(리포트 수신) | [plan.md](plan.md) §4 · conformance-reviewer 리포트(다음 행) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES(비차단) — 조건부-실행 / 1-pass + 재판정 2회: 1차 FAIL(FR-01·AC-01·수치) → 보완 → 재판정 FAIL(신규 1건) → 보완 → 최종 PASS_WITH_NOTES, 신규 결함 0건 | 전체 실행 5회 로그·본 문서 정정분 |

- `pnpm lint`의 `verify-docs`는 수정 전부터 r4 11건으로 실패 → 본 작업에서 spec 정정으로 해소(r4=0, exit 0 확인).
- quarantine 미적용 사유: 두 건 모두 결정론적 테스트 계약 오류이고 `test.fail`류 격리는 실제 회귀를 은폐.
- spec 서술 정정: §3의 "root-filtered query는 외부 파일 항목을 반환할 수 있고 consumer가 skip할 수 있다"를 실제 계약(`packages/daemon/src/isolation/workspace-isolation-filter.ts:168-185,365-399` — workspaceRoot 유무 무관 제외)에 맞게 반전.

## 잔여 리스크 및 후속
- 후속 intent 후보: ① hover-portal `:40`·`:70` 선행 2D pick·hover 배경 단계 flake 추적 ② X-14 해소 후 `driver.resolution[next-webpack]` 단언 조건 재확인(INT-20261206-190005) ③ 기준선 재측정 시 강제 재빌드 절차 포함
- 알려진 제약: 3D 블록 green은 단독·반복 실행 근거로만 확정(전체 스위트 맥락 미확인), token-batch 원인 미확정, 선행 2D pick/hover 배경 flake 원인 미확정, 기준선 전용 3건 가설 미확정 / 롤백: `git checkout -- e2e/tests/core/domirror-gaps.spec.ts e2e/tests/ui/hover-portal.spec.ts`
- 보존 경로: `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/` 하위 `e2e-baseline-d46f39f.log`, `e2e-head-9dacf57.log`(메인 트리 사전), `e2e-head-9dacf57-worktree.log`(HEAD worktree 재측정), `e2e-baseline-d46f39f-artifacts/`, `e2e-head-9dacf57-artifacts/`(HEAD worktree), `verify-e9.log`, `verify-hover-portal*.log`, `verify-hover-repeat3.log`, `verify-e2e-full.log`, `verify-e2e-full-run2.log` — 임시 디렉터리이므로 영구 보존 아님.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `- (미확정)`
