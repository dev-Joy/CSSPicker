# Spec: E2E flaky 추적 — token-batch·hover-portal 3D 스냅샷 타임아웃
- Intent: [INT-20261207-165904](intent.md) | Status: done | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T16:59:04+09:00

## 1. 개요
`d46f39f` 기준 `pnpm test:e2e`의 4 fail을 기준선과 현재 HEAD에서 재현 가능하게 대조하고, token-batch·hover-portal·domirror-gaps E-9·`driver.resolution[next-webpack]`을 각각 근거 기반으로 분류한다. 결과는 각 건별 테스트 전용 수정 또는 quarantine 판단과 이유·재개 조건으로 남긴다. 이 문서는 조사·판정의 요구사항이며, 아직 어느 실패의 원인이나 수정안을 확정하지 않는다.

입력은 동일 실행 명령을 사용한 분리 worktree 기준선/HEAD 비교다. 원 요구의 재현 명령은 `pnpm test:e2e`, 기준선 분리 방식은 `git worktree add`, 기준 커밋은 `d46f39f`, 기록 환경은 macOS(darwin)이다. 조사자는 테스트나 worktree를 실행하지 않았으므로 실제 재현 결과는 미확정이다.

## 2. 범위 (In-scope / Out-of-scope)
**In-scope**
- E2E 기준선 비교 절차를 커밋, worktree, 명령, 실행 환경, 결과·증거 기록 기준과 함께 고정한다.
- 네 실패군을 서로 독립적으로 baseline/HEAD 결과에 대조하고, 제품 결함·환경 또는 실행 변동·재현 불가 등 증거가 뒷받침하는 범주로 분류한다. 원인 추정은 확인된 사실과 분리해 미확정으로 표시한다.
- 각 실패별로 테스트 코드/테스트 설정 범위의 수정 또는 quarantine 여부를 근거·영향·재개 조건과 함께 결정한다.
- 제품 코드 변경이 필요하다고 판단되면 즉시 멈추고 별도 사용자 승인을 요청한다.

**Out-of-scope**
- 제품 코드 수정은 별도 승인 전 범위 밖이다.
- E2E 신규 시나리오, CI 파이프라인 도입, 실행 시간 단축 리팩토링은 하지 않는다.
- flaky 은폐 목적의 일괄 타임아웃 상향 또는 무조건 retry 증가는 금지한다.
- 본 명세 작성 단계에서는 E2E 실행·worktree 생성·코드 수정·테스트 설정 변경을 하지 않는다.

## 3. 영향 시스템 · 모듈 · 데이터
- 실행 진입점은 `package.json:19-23,28`의 E2E 명령과 `e2e/playwright.config.ts:14-26,27-74`의 기본/UI 설정이다. 기본 설정의 workers는 1, test timeout은 120_000ms, expect는 10_000ms, trace는 off이며, 8 projects가 있다. ui-shadcn은 vite-react19-shadcn-tw4, pairingMode code, timeout 180_000ms이고, config 검색에서는 `retries`가 없다.
- 스냅샷 전달 경로는 `e2e/support/extension.ts:53-91,112-137`이다. 서비스 워커 메시지 리스너는 `SNAPSHOT_3D_RESULT`와 배열형 `payload.snapshot.nodes`를 포착하고 snapshot 및 sender tab/frame ID를 저장한다. `waitForSnapshot`의 기본 deadline은 20s, polling은 50ms이며 일치 결과가 없으면 `timed out waiting for a matching SNAPSHOT_3D_RESULT`를 throw한다.
- UI 대상은 `e2e/tests/ui/hover-portal.spec.ts:23-70,72-86` 및 `e2e/tests/ui/token-batch.spec.ts:16-35,37-83,85-95`다. hover-portal은 fixtureTabId와 UpgradeButton snapshot을 기다린 뒤 user node/inspector를 확인하며, 같은 spec은 hover·forced selector·`@layer` utilities·computed background도 테스트한다. token-batch는 token hint와 2-item batch send 이후 queue 두 항목과 `change:claimed`를 확인하며 현재 `waitForSnapshot`/`SNAPSHOT_3D_RESULT` 대기는 없다.
- Core 대상은 `e2e/tests/core/domirror-gaps.spec.ts:188-218,220-260` 및 `e2e/tests/core/driver.resolution.spec.ts:15-26,28-61`다. E-9는 fixture 루트 밖 임시 파일·draft와 `path-outside-project-root`, `protected-area`, `https://example.com` origin의 `non-local-origin`을 확인한다. 별도 isolation spec이 격리 증명을 소유하며, root-filtered query는 `workspaceRoot` 지정·미지정 두 분기 모두에서 루트 밖 항목을 응답에서 제외하므로 consumer의 skip에 의존하지 않는다(`packages/daemon/src/isolation/workspace-isolation-filter.ts:168-185,365-399`: `path-outside-project-root`·확정 항목의 루트 밖 `location.file`·미지정 분기의 절대경로 미확정 항목을 `shouldExclude`가 제외). next-webpack의 X-14는 `test.fail(...)`로 기대 실패 처리하며 draft 위치·verification·user component를 이후 확인한다.
- 설정·환경 사실: `e2e/playwright.core.config.ts:4-17`은 shadcn, next-turbopack, next-webpack, isolation, path-normalization core projects를 선언한다. `e2e/README.md:6-21,32-38`은 X-14의 Webpack transformed coords/inline eval sourcemap unresolved 증상과 expected failure·제거 기준을 설명하고, UI harness가 실제 side panel이 아닌 regular tab과 SW relay를 사용한다고 기록한다. 이는 관찰된 문서/코드 사실이지 이번 네 건의 원인 확정이 아니다.
- 실행 환경 구성은 `e2e/fixtures/browser.ts:27-36,38-61`의 headed Chromium·persistent context 1280x900·extension 및 `e2e/fixtures/stack.ts:145-179,195-227,275-287`의 temp HOME, Chromium/SW capture, daemon, fixture dev server, hydration, MCP/WS와 cleanup 경로다. 실제 runtime browser binary version은 확인되지 않았다. `e2e/global-setup.ts:5-22,24-49`는 제품 build outputs, 네 fixture package.json/lockfile/node_modules를 점검하고 미준비 시 준비 안내와 함께 중단한다.
- Fixture 서버의 loopback/readiness 제약은 `e2e/fixtures/fixture-registry.ts:22-39,41-69` 및 `e2e/fixtures/fixture-server.ts:22-28,30-60`에 있다. Vite/Next는 127.0.0.1에 bind하며, shadcn Vite·MUI/monorepo Vite readiness는 45s, Next는 120s; Next Webpack은 `--webpack`을 사용한다. Fixture URL은 loopback이고 기본 daemon port를 거부하며 등록 timeout 내 HTTP readiness를 기다린다.
- E2E 의존성은 `package.json:19-23,28` 및 `pnpm-lock.yaml:17-19,2814-2818`에서 Playwright 1.65.2 / playwright-core 1.65.2로 확인된다. `e2e/cross-os-matrix.md:3-4,16-24`에는 별도 2026-12-05 headed Chromium 기록으로 UI token-batch·hover-portal Pass, 전체 30 passed + 1 expected failure, X-14 expected failure가 있다. 이것은 다른 날짜·실행 기준이다.
- 과거 실행 기록 `docs/intent/done/INT-20261206-185956-note-first-edit-panel-ux/result.md:26,31-37`은 31 pass / 4 fail, token-batch 수정 후 2회 연속 실패 및 baseline 비교 미완료를 기록하고 docs/works 부재도 언급한다. 이 기록과 2026-12-05 cross-OS 기록은 동일 기준선으로 비교하지 않는다.
- 계획된 baseline 작업은 intent에 지정된 `d46f39f`를 분리 worktree에서 확인하고, 비교 대상 HEAD도 별도 분리 worktree에서 동일 명령으로 실행하는 것이다. 실행 전후 commit과 환경이 기록되지 않으면 비교 결과는 유효한 기준선 판정으로 취급하지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-01 — 재현 절차:** 기준선과 비교 대상의 commit, 분리 worktree 경로, OS/실행 환경, 정확한 실행 명령 `pnpm test:e2e`, 실행 시각, 종료 코드 및 실패 목록을 남겨 두 결과를 재현·대조할 수 있어야 한다. 실행은 두 worktree에서 같은 명령과 가능한 한 동일한 환경으로 수행한다.
- **FR-02 — 건별 분류:** token-batch, hover-portal, domirror-gaps E-9, `driver.resolution[next-webpack]` 각각에 대해 baseline/HEAD 결과와 증거를 별도 기록하고, 분류·근거·미확정 사항을 구분해야 한다. 네 건을 단일 원인으로 일괄 판정하지 않는다.
- **FR-03 — 건별 처리 결정:** 각 실패는 증거가 충분하면 테스트 전용 수정 또는 quarantine 중 하나의 처리 결론과 근거·위험을 기록해야 하며, 증거가 부족하면 미확정 이유와 다음 조사 조건을 기록해야 한다. quarantine에는 재개 조건을 포함하고 지원 메커니즘이 확인되지 않은 경우 적용했다고 간주하지 않는다.
- **FR-04 — 제품 코드 승인 경계:** 제품 코드 변경이 원인 대응에 필요하다고 판단되면 관련 변경을 시작하지 않고 즉시 중단해 별도 사용자 승인을 요청해야 한다. 승인 전 계획은 테스트/테스트 설정 범위에 한정한다.
- **FR-05 — 기준선 기록 구분:** 31 pass / 4 fail 기록과 30 passed + 1 expected failure 기록은 날짜·실행 기준이 다르므로 동일 baseline으로 합산·비교하지 않고 각각 출처와 범위를 유지해야 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 재현성:** 두 실행은 분리된 worktree를 사용하고 commit, 명령, OS 및 확인 가능한 실행 조건을 결과와 함께 기록한다. 필요한 fixture/build 준비가 충족되지 않은 실행은 테스트 실패와 구분해 환경 차단으로 기록한다.
- **NFR-02 증거성:** 관찰 결과와 원인 가설을 구분하고, 각 건의 판정이 해당 실행 결과 또는 검증된 코드/설정 사실로 추적 가능해야 한다. 실제 Chromium binary version 등 미확인 값은 추정하지 않는다.
- **NFR-03 비은폐:** flaky를 숨기기 위한 전역 timeout 상향 또는 무조건 retry 증가는 하지 않는다. 필요한 국소 변경이 발견되면 원인 및 영향 근거를 먼저 제시한다.
- **NFR-04 범위 보전:** 테스트 코드·테스트 설정만 검토 대상으로 한다. E2E 신규 시나리오, CI 도입, 성능 리팩토링은 포함하지 않으며 제품 코드 변경은 별도 승인 없이는 금지한다.

## 6. 인터페이스 · 데이터 스키마
현행 E2E 결과 산출물의 별도 스키마는 확인되지 않았다. 다음은 구현 전 검토용 **초안 기록 구조**이며, 새 파일 포맷이나 자동화 도입이 확정된 것은 아니다.

| 필드 | 의미 | 상태 |
| :--- | :--- | :--- |
| `case` | 네 실패군 중 하나의 식별자와 spec 경로 | 초안 |
| `baseline` / `head` | commit, worktree, 실행 결과·종료 코드 | 초안 |
| `environment` | OS 및 실제 확인한 실행 조건·의존성 준비 상태 | 초안 |
| `command` | 원문 명령 `pnpm test:e2e` | 확정 |
| `evidence` | 두 실행의 출력, 실패/통과 항목 및 비교 메모 | 초안 |
| `classification` | 증거 기반 분류와 미확정 원인 | 초안 |
| `decision` | 테스트 전용 수정 또는 quarantine 결론·근거 | 초안 |
| `reopen_condition` | quarantine을 적용한 경우 재검토 조건 | 초안 |

기록 위치와 형식은 조사 결과 및 저장소의 기존 관행을 확인한 뒤 정한다. 이를 위해 테스트 시나리오, CI 또는 전용 결과 스키마를 새로 도입하지 않는다.

## 7. 예외 · 엣지 케이스
- baseline과 HEAD 모두 같은 실패를 보이거나 한쪽에서만 실패해도 각 실행의 원시 결과를 보존하고, 재현 사실만으로 제품 결함을 확정하지 않는다.
- 같은 commit·명령·환경으로 반복해도 결과가 달라지면 변동성을 별도 기록하고 원인을 미확정으로 둔다. 한 번의 성공만으로 flaky 해소를 선언하지 않는다.
- global setup의 제품 build output 또는 fixture 의존성이 없어 실행이 시작되지 않으면 사전조건 미충족으로 분류하고 결과 비교를 보류한다.
- 기준선 기록과 현재 실행의 날짜·실행 방식이 다르면 서로 다른 관측으로 표시한다. `cross-os-matrix.md`의 2026-12-05 결과와 2026-12-06 historical result를 같은 실행으로 취급하지 않는다.
- quarantine 기능/표기가 기존 테스트 설정에서 확인되지 않으면 적용했다고 기록하지 말고, 제안·근거·재개 조건을 남겨 별도 결정 대상으로 둔다.
- 해결에 제품 코드 변경이 필요하면 즉시 중단하고 승인 대기한다. timeout/retry 일괄 증가는 대체 해결책으로 사용하지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-01:** baseline과 비교 대상 HEAD의 분리 worktree, commit, OS/확인된 환경, `pnpm test:e2e`, 종료 코드와 실패 목록이 결과 기록에 함께 있어야 한다. 이 기준을 충족하지 못한 비교는 판정에 사용하지 않는다.
- **AC-02:** 네 실패군 각각에 baseline 결과, HEAD 결과, 증거, 분류 및 미확정 사항이 독립된 항목으로 기록되어야 한다.
- **AC-03:** 네 건 각각에 테스트 전용 수정 또는 quarantine의 결론과 근거가 있거나, 판정 불충분 사유와 다음 조사 조건이 기록되어야 한다. quarantine에는 재개 조건이 있어야 한다.
- **AC-04:** 제품 코드가 필요한 결론은 코드 변경 없이 승인 요청/중단으로 남아야 하며, 무조건 retry 증가나 일괄 timeout 상향이 포함되지 않아야 한다.
- **AC-05:** 2026-12-05 cross-OS 결과와 2026-12-06 31 pass / 4 fail 기록이 날짜·실행 기준이 다른 관측으로 구분되어야 한다.

## 9. 가정과 리스크
- 현재 확정 사실은 제공된 read-only 연구의 경로·라인 관찰과 intent에 기재된 과거 실행 기록뿐이다. 연구자는 테스트와 worktree를 실행하지 않았으며, 네 실패의 원인은 확인되지 않았다.
- runtime Chromium binary version, 과거 실행과 현재 HEAD의 동일 조건 여부 및 기존 quarantine 메커니즘의 존재는 미확정이다. 이 값을 가정해 원인이나 실행 결과를 확정하지 않는다.
- `d46f39f`는 intent가 지정한 기준 커밋이다. 비교 시점의 HEAD commit도 실제로 기록해야 하며, 두 결과는 서로 다른 commit에 대한 동일 명령 비교로 해석한다.
- 제품 코드 수정 승인 전까지는 테스트 전용 범위를 유지한다. 추가 시나리오·CI·성능 리팩토링 및 원인 은폐성의 전역 설정 변경은 제외한다.

### 인계 충실성 대조표 — 11범주
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | 인계 `원 요구`(출처 포함) | §1·§4 | §2 | 기록 |
| ② 문제·영향 | `§문제`·`§영향 사용자 및 시스템` | §1·§2·§3 | §1·§5 | 기록 |
| ③ 제안 결과 | `§제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·경로:라인 | `§영향 사용자 및 시스템`·인계 `참조` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `§제약` | §2·§5·§7 | §1·§4·§5 | 기록 |
| ⑥ 결정 D-01·근거·폐기 대안 | `D-01` | §2·§9 | §1·§5 | 기록 |
| ⑦ 범위 밖·전제 | 인계 `범위 밖·전제` | §2·§7·§9 | §1·§5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `§제약`·`D-01` | §2·§5·§6 | §1·§5 | 기록 |
| ⑨ 환경·재현 | 인계 `환경·재현` | §1·§3·§5·§9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `§미해결 질문`(없음)·인계 `범위 밖·전제`·`환경·재현` | §1·§3·§7·§9·§10 | §2·§5 | 기록 |
| ⑪ 다음 단계·인계 지시 | 인계 `인계 지시` | §1·§2·§9 | §2·§3·§6 | 기록 |

**원문 보존 대조:** `pnpm test:e2e`, `git worktree add`, `d46f39f`, `macOS(darwin)`, `31 pass/4 fail`, `2회 연속`, `30 passed + 1 expected failure`, `2026-12-05`, `2026-12-06` 및 아래 인용된 경로·라인 표기를 연구/intent 보고 문자열 그대로 유지했다. 확정되지 않은 원인은 추정 사실로 쓰지 않았다.

**인용 경로·라인 대조:** `package.json:19-23,28`; `e2e/playwright.config.ts:14-26,27-74`; `e2e/support/extension.ts:53-91,112-137`; `e2e/tests/ui/hover-portal.spec.ts:23-70,72-86`; `e2e/tests/ui/token-batch.spec.ts:16-35,37-83,85-95`; `e2e/playwright.core.config.ts:4-17`; `e2e/tests/core/domirror-gaps.spec.ts:188-218,220-260`; `e2e/tests/core/driver.resolution.spec.ts:15-26,28-61`; `e2e/README.md:6-21,32-38`; `e2e/fixtures/browser.ts:27-36,38-61`; `e2e/fixtures/stack.ts:145-179,195-227,275-287`; `e2e/global-setup.ts:5-22,24-49`; `e2e/fixtures/fixture-registry.ts:22-39,41-69`; `e2e/fixtures/fixture-server.ts:22-28,30-60`; `pnpm-lock.yaml:17-19,2814-2818`; `e2e/cross-os-matrix.md:3-4,16-24`; `docs/intent/done/INT-20261206-185956-note-first-edit-panel-ux/result.md:26,31-37`. 이는 위임된 연구자의 ±0행 확인 결과를 인용했으며, spec 작성 중 코드 본문을 추가 확인하거나 실행하지 않았다.

**모의 독해 판정:** 새 세션은 이 spec과 연결된 plan만으로 두 worktree에서 동일 명령을 실행하고 네 실패를 독립 비교할 수 있으며, 제품 코드 변경 필요 시 멈춰 별도 승인 요청을 할 수 있다.

## 10. 미해결 질문 (Open questions)
없음 (intent에 미해결 질문 없음; §10 질문 수 0)
