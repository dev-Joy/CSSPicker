# Spec: token-batch E2E flaky 재분류(재발 관측 기반)
- Intent: [INT-20261207-213140](intent.md) | Status: planned | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T21:31:40+09:00

## 1. 개요
- **원 요구**: 2026-12-07 기준선 대조에서 남은 E2E 후속 3건 중 ③ "token-batch 재발 관측 기반 재분류"를 수정 또는 재개 조건으로 남긴다(출처: `docs/intent/done/INT-20261207-165904-e2e-flaky-tracking-token-batch-hover-portal/result.md:37` 판정 "flaky/미재현(원인 미확정) … 재개 조건: 재발 시 그 시점 로그로 재분류", `:68-70` 잔여 리스크 "token-batch 원인 미확정").
- **성격**: 착수 트리거가 "재발"인 **관측 대기형** intent(D-01). 두 단계로 나뉜다.
  - **T-01(즉시 수행 가능, 문서 작업)**: 재발 시점에 수집할 로그·아티팩트·환경 항목과 관측 절차·기록 형식·관측 종료 조건을 고정한다.
  - **T-02(조건부, 재발 트리거)**: 재발이 관측되면 T-01 절차로 수집한 데이터만으로 원인을 분류하고 수정 또는 quarantine 근거를 기록한다. 재발 없이 종료 조건을 충족하면 "미재현 종료"를 기록한다.
- **원인 가설 비확정 원칙**: 본 spec은 실패 원인을 서술하거나 가정하지 않는다(intent 제약 "관측 없는 원인 추정 금지"). §3의 제품 코드 위치는 **관측 시 대조 지점**일 뿐 원인 후보가 아니다.
- **인계 지시(intent 원문)**: "재발 시점 로그·아티팩트 확보 → 원인 분류 → 수정 또는 quarantine 근거 기록 순서."

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - T-01: `e2e/README.md`에 token-batch flaky 재발 관측 절차 섹션 추가(수집 항목·명령·아티팩트 즉시 복사·기록 형식·종료 조건) — 위치는 §10 Q2 권장안(초안).
  - T-01: 관측 기록 문서(권장 초안: intent 디렉터리 `observation-log.md`)에 기존 2026-12-07 실패 로그 2건을 "회차 0(사전 기록, 미분류)"으로 등재.
  - T-02(재발 시): 원인 분류 기록, 처리 결정(테스트 수정 / quarantine / 제품 수정 승인 요청 / 미확정 유지) 근거 기록.
  - 종료: 재발 없이 종료 조건 충족 시 `result.md`에 미재현 종료 근거 기록.
- **Out-of-scope**
  - retry 도입·타임아웃 상향(`e2e/playwright.config.ts:18`·`:19`·`:73` 값 및 retries 키 부재 유지) — intent 제약.
  - 관측 없이 원인을 단정하거나 사전 수정·사전 quarantine(intent "범위 밖·전제": "재발 전에는 수정·quarantine 결정을 확정하지 않는다").
  - 사용자 승인 없는 제품 코드(`packages/*`) 수정.
  - hover-portal flake(INT-20261207-213138)·E2E 빌드 최신성 preflight(INT-20261207-213139) — 형제 intent 범위. 단, 관측 회차의 빌드 최신성 기록은 본 intent 수집 항목에 포함(§4 FR-2 ⑤).
  - CI 도입, Playwright reporter·trace 설정 변경(`e2e/playwright.config.ts:22` `reporter: [['list']]`, `:24` `trace: 'off'` 유지 — `:13` X-13 사유).

## 3. 영향 시스템 · 모듈 · 데이터
- **대상 테스트**: `e2e/tests/ui/token-batch.spec.ts`(95행, 테스트 1개)
  - `:16` `// ③ FR-08 — authored/resolved 토큰 힌트와 2건 배치 전송.`, `:17` `test('토큰 힌트와 2건 배치 전송이 동작한다', async ({ stack }) => {`
  - `:18` `openSidePanel`, `:20-24` `pickFromSidePanel`(`getByRole('button', { name: '토큰 버튼' })`), `:25` `openAdvancedOptions`
  - `:26` `[data-authored-token-hint]` `toBeVisible()`, `:27` `toContainText('var(--primary)')`
  - `:29-32` `--primary` computed 읽기, `:33-35` `[data-token-match-hint]`에 `'var(--primary)'` 단언
  - `:49-57`·`:68-76` `expect.poll` `{ timeout: 10_000 }`, `:79-83` `timeout: 15_000`, `:85-94` MCP `list_pending_changes` claim 2건·WS `change:claimed` ids 단언
- **하네스**: `e2e/support/extension.ts`(286행) — `:53-87` `CAPTURE_SOURCE`(SW 주입 스파이; `PICK_RESULT` `:61`, `EDIT_CONTEXT_RESULT` `:67`, `SNAPSHOT_3D_RESULT` `:73`), `:89-91` `installSwCapture`(호출 `e2e/fixtures/stack.ts:170`, import `stack.ts:19`), `:93-102` `activateTab`, `:104-107` `sleep`, `:109-110` `listPickRequestIds`, `:114-119` `listSnapshots`, `:122-137` `waitForSnapshot`(`timeoutMs = 20_000`, 50ms 폴링). token-batch.spec.ts는 extension.ts를 직접 import하지 않고 fixture(`stack.ts`) 경유. 확장 로드 `e2e/fixtures/browser.ts:45-57`(`launchPersistentContext`, `headless: false` `:46`, `--disable-extensions-except` `:56`, `--load-extension` `:57`).
- **설정**: `e2e/playwright.config.ts`(76행) — `fullyParallel: false` `:16`, `workers: 1` `:17`, `timeout: 120_000` `:18`, `expect: { timeout: 10_000 }` `:19`, outputDir `./.artifacts` `:20`(→ `e2e/.artifacts/`), globalSetup `:21`, `reporter: [['list']]` `:22`, `trace: 'off'` `:24`, `screenshot: 'only-on-failure'` `:25`. retries·video 키 없음. 프로젝트 `ui-shadcn` `:69-74`(fixtureName `'vite-react19-shadcn-tw4'`, pairingMode `'code'`, testMatch `**/ui/**/*.spec.ts`, `timeout: 180_000`). `.gitignore:40-42`에 `e2e/.artifacts/`, `test-results/`.
- **실행 명령**: 루트 `package.json:20` `"test:e2e": "playwright test --config=e2e/playwright.config.ts"`, `:18` `"build": "pnpm -r build"`, `:19` `test:e2e:core`, `:21` `typecheck:e2e`. 빌드 선행 훅 없음. `e2e/global-setup.ts:6-10`은 산출물 존재만 검사, `:48` 안내 `'Setup order: pnpm install → pnpm e2e:setup → pnpm e2e:install → pnpm build'`(최신성 미검사 — INT-20261207-213139 범위).
- **문서**: `e2e/README.md`(74행) — `:6` X-14, `:23` Tailwind hover clone, `:32` UI 하네스 제약, `:40` 초기 설정, `:53` WSL, `:62` 페어링 모드, `:69` `## 실행 메모`, `:74` 산출물 `e2e/.artifacts/`·trace off. flaky/quarantine 섹션 없음. `e2e/**/*.ts`에 `test.fixme`/`test.skip`/`@flaky`/quarantine/`grepInvert`/retries 0건(quarantine 관례 부재).
- **제품 코드 관측 대조 지점(원인 후보 아님, 수정 금지 — 승인 필요)**: 렌더 `packages/extension/components/EditPanel.tsx:142-151`(`:143` `data-authored-token-hint`, `:144` "기존 토큰 유지 권장:", `:147` `token (resolved)` 포맷, `:149` `join(', ')`), 데이터 `EditPanel.tsx:69-74` authoredTokens(baseline 중 `matchedToken` 있는 모든 property), `[data-token-match-hint]` `EditPanel.tsx:68`·`:136-140`, baseline `packages/extension/lib/diff/baseline.ts:33-43`, authored 토큰 부착 `packages/extension/lib/main-world/edit-context.ts:172-184`(`:173` `authoredTokenOf`), variables `:193-199` `collectCssVariables`, 판정 `packages/extension/lib/main-world/css-variables.ts:273` `VAR_REFERENCE_RE`, `:276-289` `authoredTokenOf`, `:292-308` `matchDesignToken`, `:311-312` `tokenHintOf`. 단위 테스트 `packages/extension/components/EditPanel.test.tsx:255-256` 기대 `'기존 토큰 유지 권장: var(--primary) (#2563eb)'`.
- **기존 실패 로그(임시 디렉터리, 영속 미보장)**: `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/verify-e2e-full.log`(Dec 7 20:54)·`verify-e2e-full-run2.log`(Dec 7 21:03) — 상세 §9.
- **데이터**: 신규 영속 데이터·스키마 없음. 관측 기록은 문서(§6).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (T-01) 관측 절차 문서화**: `e2e/README.md`에 "token-batch flaky 재발 관측" 섹션을 추가한다(권장 위치: `:69` `## 실행 메모` 다음, 초안 — §10 Q2). 섹션은 FR-2 수집 항목, FR-3 재발 즉시 절차, FR-4 기록 형식, FR-5 종료 조건, "retry·타임아웃 상향 금지·관측 없는 원인 추정 금지" 원칙 1줄을 포함한다.
- **FR-2 (T-01) 수집 항목 고정**: 관측 회차마다 아래 7종을 기록한다.
  - ① 실행 명령 원문과 전체 stdout(list reporter) 파일: 예 `pnpm test:e2e 2>&1 | tee <보관 경로>/e2e-<YYYYMMDD-HHMMSS>.log`
  - ② 결과 요약 줄(`N passed`/`N failed`/소요) 및 token-batch 행(`✘|✓ … token-batch.spec.ts:17:1 … (소요)`)과 실행 번호
  - ③ 실패 시 실패 지점 `token-batch.spec.ts:<line>:<col>`, `Error:` 줄, `Received string:` 원문(있을 때), `locator resolved to` 원문(있을 때)
  - ④ 아티팩트 디렉터리 `e2e/.artifacts/ui-token-batch-토큰-힌트와-2건-배치-전송이-동작한다-ui-shadcn/`(`test-failed-*.png`, `error-context.md`) 사본
  - ⑤ 코드·빌드 상태: `git rev-parse --short HEAD`, `git status --porcelain` 변경 파일 수(경로 요약), 산출물 mtime(`packages/extension/output/chrome-mv3/manifest.json`·`background.js`, `packages/shared/dist/index.js`, `packages/daemon/dist/bin.js`, `packages/mcp-server/dist/index.js`)
  - ⑥ 실행 맥락: 전체 스위트/단독 구분, 직전에 실행된 테스트(list 출력상 이전 번호 행), 실행 일시
  - ⑦ 환경: OS(`uname -sr`), Playwright 버전(`pnpm exec playwright --version`), headed Chromium(`e2e/fixtures/browser.ts:46`)
- **FR-3 (T-01) 재발 즉시 보존 절차**: token-batch 실패(✘)가 관측되면 **다음 Playwright 실행 전에** FR-2 ④ 디렉터리 전체와 ① 로그를 저장소 밖 보관 경로(예: `${TMPDIR}csspicker-flaky/<YYYYMMDD-HHMMSS>/`, 초안)로 복사한다. 근거: 현재 `e2e/.artifacts/ui-token-batch-…-ui-shadcn/` 4파일 mtime이 모두 Dec 7 21:03으로 run2 로그 시각과 같아, 20:54 실행(1차 로그)의 아티팩트는 남아 있지 않다(작성 시점 실측).
- **FR-4 (T-01) 관측 기록 형식**: 관측 기록 문서(권장 초안 `<intent_dir>/observation-log.md`, §10 Q2)에 회차별 1행 표 `| 회차 | 일시 | 명령(전체/단독) | HEAD·dirty | 빌드 최신성 | token-batch 결과(소요) | 실패 지점·Received | 증거 보관 경로 | 카운트 |`로 기록한다. 원시 로그·스크린샷은 커밋하지 않고(보관 경로만 기록), 문서에는 FR-2 ②③ 발췌만 옮긴다. 기존 2026-12-07 로그 2건은 회차 0(사전 기록)으로 등재하고 원인 열은 "미분류"로 둔다.
- **FR-5 (T-01) 관측 종료 조건**: 카운트 대상 회차(D-S2·D-S3)에서 token-batch가 **연속 N회** 통과하면 관측을 종료하고 `result.md`에 "flaky 미재현 종료(N회 연속 통과, 회차 범위·증거)"를 기록한다. N 값은 §10 Q1(권장 초안 N=5). 연속 카운트 도중 재발 시 카운트는 0으로 초기화하고 FR-6으로 진입한다.
- **FR-6 (T-02, 재발 트리거) 원인 분류**: 재발 회차의 FR-2 데이터만으로 아래를 기록한다.
  - 실패 단계 분류(관측 사실): `:26` 요소 부재 / `:27` 텍스트 불일치 / `:35` 토큰 매치 힌트 / `:49-94` 배치·MCP 단계 / 기타 — 로그 원문 인용.
  - 원인 분류: `테스트 결함` / `하네스·환경` / `제품 결함` / `미확정` 중 1개 + 근거(FR-2 항목 번호와 증거 경로). 증거가 단정에 부족하면 `미확정`으로 기록한다(추정 서술 금지).
- **FR-7 (T-02) 처리 결정 및 근거 기록**: FR-6 분류에 따라 아래 중 1개를 선택해 근거와 함께 기록한다.
  - `테스트 수정`(e2e 코드) — 변경 전 Tier·§A 재산정(plan §1·§4).
  - `quarantine` — 방식(예: `test.fixme`+annotation, 별도 project, `grepInvert` 등)은 이 시점에 결정하며(현재 관례 부재), 재개 조건·근거 회차 링크를 필수 기재.
  - `제품 수정` — 사용자 승인 요청만 수행(승인 전 `packages/*` 수정 0건), 승인 시 별도 intent 또는 본 intent 범위 확장 판단.
  - `미확정 유지` — 관측 계속(FR-5 카운트 재시작), 추가 수집 항목 필요 시 FR-2 보강.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 은폐 금지**: retries 도입·`--retries` 옵션 사용·`timeout`/`expect.timeout`/`expect.poll` timeout 상향 금지(`e2e/playwright.config.ts:18`·`:19`·`:73`, `token-batch.spec.ts:55`·`:74`·`:81` 값 유지).
- **NFR-2 보안**: 관측 기록·커밋 발췌에 페어링 토큰을 남기지 않는다(AGENTS.md §4.6, `e2e/README.md:74`). 원시 로그는 저장소 밖 보관, 문서 발췌 전 토큰 유사 문자열 부재 확인.
- **NFR-3 비결정성 존중**: 관측 회차는 기존 설정 그대로(`workers: 1`, `fullyParallel: false`, headed) 실행하며 관측을 위해 실행 순서·설정을 바꾸지 않는다.
- **NFR-4 문서 규격**: UTF-8 No BOM·LF·파일 끝 개행(`.editorconfig`).
- **NFR-5 제품 코드 불변**: 승인 없는 `packages/*` 변경 0건(intent 제약).

## 6. 인터페이스 · 데이터 스키마
- 코드 인터페이스·API·스키마 변경 없음(확정).
- **[초안] `e2e/README.md` 섹션 골격**: `## token-batch flaky 재발 관측 (INT-20261207-213140)` → 원칙 1줄 → 수집 항목 7종(FR-2) → 재발 즉시 보존 명령(FR-3) → 기록 위치·형식(FR-4) → 종료 조건(FR-5).
- **[초안] 재발 즉시 보존 명령 예**:
  ```bash
  ts=$(date +%Y%m%d-%H%M%S); dst="${TMPDIR}csspicker-flaky/$ts"; mkdir -p "$dst"
  cp -R "e2e/.artifacts/ui-token-batch-토큰-힌트와-2건-배치-전송이-동작한다-ui-shadcn" "$dst/"
  ```
- **[초안] 관측 기록 표**: FR-4 열 정의. `카운트` 열 값 = `카운트 n/N` | `무효(stale)` | `참고(단독)` | `재발`.
- **[확정] 분류 값 집합**: FR-6 원인 분류 4값, FR-7 처리 결정 4값.

## 7. 예외 · 엣지 케이스
- **E-1 아티팩트 덮어쓰기**: 동일 테스트명 경로(`e2e/.artifacts/ui-token-batch-…-ui-shadcn/`)라 다음 실행에서 이전 실패 증거가 사라진다 — FR-3 즉시 복사로 대응. 이미 20:54 실행분은 유실(§9 실측).
- **E-2 실패 지점 상이**: 기존 2회 실패는 `:26`(요소 부재)과 `:27`(텍스트 불일치)로 단계가 다르다 — 동일 원인 여부를 단정하지 않고 회차별로 분리 기록.
- **E-3 stale 빌드 회차**: 산출물 mtime이 입력 소스보다 오래된 회차(INT-20261207-213139 preflight 도입 전 수동 판단)는 `무효(stale)`로 기록하고 카운트하지 않는다(D-S3).
- **E-4 다른 테스트 실패 동반**: 전체 스위트에서 다른 spec이 실패해도 token-batch가 ✓이면 통과 회차로 카운트한다. 단, 동반 실패 목록은 ⑥ 맥락으로 기록.
- **E-5 단독 실행**: `--project ui-shadcn` 또는 파일 지정 단독 실행은 `참고(단독)`로 기록하고 카운트하지 않는다(D-S2).
- **E-6 다른 active intent 변경분**: 작업 트리에 다른 intent의 미커밋 변경(작성 시점 `packages/daemon`·`packages/extension` 다수 수정 상태)이 있을 때 회차는 ⑤ dirty 기록과 함께 유효하나, 분류 시 해당 변경을 증거로 대조해야 한다.
- **E-7 intent 기록과 로그 불일치**: intent:15는 "전체 2회 중 1회 실패(:27)·1회 통과"로 기록하나, 보존 로그 2건은 둘 다 실패(1차 `:26`, 2차 `:27`)이며 선행 `result.md:16`·`:17`도 1차·2차 모두 token-batch 실패로 기록 — 관측 기록 회차 0 등재 시 로그 원문 기준으로 적고 불일치 사실을 1줄 병기(§9 R-3).
- **E-8 보관 경로 소실**: `${TMPDIR}`는 재부팅 시 정리될 수 있다 — 분류 완료 전까지 보관 경로를 유지하고, 소실 시 기록에 `증거 소실`을 표기.

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1·FR-2)**: `e2e/README.md`에 관측 섹션이 존재하고(`rg -n "token-batch flaky 재발 관측" e2e/README.md` 1건 이상), 수집 항목 ①~⑦이 모두 명시된다.
- **AC-2 (FR-3)**: 섹션에 "다음 Playwright 실행 전" 아티팩트·로그 복사 단계와 복사 명령이 있다.
- **AC-3 (FR-4)**: 관측 기록 문서가 FR-4 열 정의대로 생성되고, 회차 0에 2026-12-07 로그 2건(1차: `:26` `element(s) not found`, 31 passed/5 failed / 2차: `:27` `Received string:    "기존 토큰 유지 권장: var(--container-3xl) (48rem)"`, 34 passed/2 failed)이 "미분류"로 등재된다.
- **AC-4 (FR-5)**: 종료 조건 N 값이 문서에 확정 기재되고(§10 Q1 답변 반영), 종료 시 `result.md`에 회차 범위·증거 경로가 남는다.
- **AC-5 (FR-6)**: 재발 시 분류 기록의 모든 근거가 FR-2 항목 번호·증거 경로를 인용하며, 근거 부족 시 `미확정`으로 기록된다(추정 문장 0건).
- **AC-6 (FR-7·NFR-1)**: 처리 결정 이후에도 `rg -n "retries" e2e/` 0건이고 `e2e/playwright.config.ts:18`·`:19`·`:73`, `token-batch.spec.ts:55`·`:74`·`:81` timeout 값이 변경되지 않는다.
- **AC-7 (FR-7)**: quarantine 선택 시 방식·재개 조건·근거 회차 링크가 기록된다. 제품 수정 선택 시 승인 기록 전 본 intent 변경분에 `packages/*` 파일이 0건이다.
- **AC-8 (NFR-2·NFR-4)**: 신규·수정 문서가 UTF-8 No BOM·LF이며 페어링 토큰 문자열을 포함하지 않는다.

## 9. 가정과 리스크
- **결정(intent)**:
  - D-01: 착수 트리거가 재발인 관측 대기형 intent로 분리한다 — 근거: ⑤ 독립 검증·② 재발 시 단독 완료 가능 / 폐기 대안: hover-portal과 묶어 통합 flake intent.
  - D-02: 분해 — 그룹 3/3: token-batch 재분류, 근거: ① 독립 결과·② 재발 시 단독 성립 / 폐기 대안: 통합 "UI flake" intent.
- **결정(spec)**:
  - D-S1: 원시 로그·스크린샷은 저장소 밖에 보관하고 문서에는 발췌만 남긴다 — 근거: NFR-2 토큰 보안, `.gitignore:40-42` 산출물 비추적 관례 / 폐기 대안: intent 디렉터리에 로그 커밋.
  - D-S2: 종료 카운트는 전체 스위트(`pnpm test:e2e`) 회차만 인정, 단독 실행은 참고 — 근거: 기존 실패 2건 모두 전체 스위트(로그 `:45` 실행 번호 36)에서 발생, intent:14 단독 2회 통과 / 폐기 대안: 단독 포함 카운트.
  - D-S3: stale 빌드 회차는 무효 — 근거: 형제 INT-20261207-213139가 stale 산출물 측정을 FAIL 원인으로 다룸 / 폐기 대안: 빌드 상태 무시.
- **가정**:
  - A-1: 개발 중 다른 intent 검증에서 `pnpm test:e2e` 전체 실행이 주기적으로 발생해 관측 회차가 축적된다(전용 반복 실행 강제 아님).
  - A-2: token-batch 테스트명·프로젝트명이 바뀌지 않아 아티팩트 경로가 유지된다(바뀌면 FR-2 ④ 경로 갱신).
- **리스크**:
  - R-1: 재발 빈도가 낮으면 관측이 장기화 — 종료 조건 N으로 상한(§10 Q1).
  - R-2: 재발 데이터로도 원인이 `미확정`일 수 있음 — FR-7 `미확정 유지` 허용, quarantine은 근거 충분 시에만.
  - R-3: intent:15 기록과 보존 로그 불일치(E-7) — 두 로그가 intent가 말하는 실행과 동일한지 로그만으로 확인 불가. intent 수정은 본 작업 범위 밖이며 사실만 병기.
  - R-4: 기존 로그는 임시 디렉터리라 영속 미보장, 20:54 실행 아티팩트는 이미 유실(현 아티팩트 4파일 mtime Dec 7 21:03).
  - R-5: 작업 트리에 다른 active intent(INT-20261206-190005) 미커밋 변경이 있어 AC-7 `packages/*` 0건 확인은 "본 intent 변경분" 기준으로만 가능.
- **환경·재현 실측(작성 시점 2026-12-07)**:
  - `verify-e2e-full.log`(Dec 7 20:54): `:45` `✘  36 [ui-shadcn] › e2e/tests/ui/token-batch.spec.ts:17:1 › 토큰 힌트와 2건 배치 전송이 동작한다 (11.7s)`, `:174` `Error: expect(locator).toBeVisible() failed`, `:179` `Error: element(s) not found`, `:193` `token-batch.spec.ts:26:65`, `:209` `5 failed`, `:215` `31 passed (2.3m)`.
  - `verify-e2e-full-run2.log`(Dec 7 21:03): `:45` ✘ (11.6s), `:86` `Received string:    "기존 토큰 유지 권장: var(--container-3xl) (48rem)"`, `:92` locator resolved to `<p data-authored-token-hint="true" ...>`, `:103` `token-batch.spec.ts:27:65`, `:119` `2 failed`, `:122` `34 passed (1.5m)`.
  - 두 로그 모두 아티팩트 경로 `e2e/.artifacts/ui-token-batch-토큰-힌트와-2건-배치-전송이-동작한다-ui-shadcn/`(`test-failed-{1,2,3}.png`, `error-context.md`)를 출력. 현재 해당 디렉터리 4파일 mtime 전부 Dec 7 21:03.
  - intent 기록: macOS(darwin), headed Chromium, `pnpm test:e2e`; 수정 후 전체 1차 31 passed/5 failed·2차 34 passed/2 failed, baseline `d46f39f` 30 passed/5 failed·HEAD `9dacf57` 34 passed/2 failed(+기대 실패 1), token-batch 단독·전체 4회 통과(1.8~1.9s).
- **선행 근거(원문)**: `docs/intent/done/INT-20261206-185956-note-first-edit-panel-ux/result.md:26`("token-batch는 수정 후 재검증 2회 연속 실패해 기준선 재비교 미완"), `:32`(후속 후보 ④ "hover-portal 3D 타임아웃·token-batch flaky 추적"). `docs/intent/done/INT-20261207-165904-e2e-flaky-tracking-token-batch-hover-portal/result.md:16`(1차 31 passed / 5 failed), `:17`(2차 34 passed / 2 failed, token-batch:27), `:37`(flaky/미재현, 4회 전부 통과, quarantine 미적용, 재개 조건), `:68-70`(잔여 리스크). 형제 `INT-20261207-213138` `spec.md` §2 Out-of-scope·`INT-20261207-213139` `spec.md` §2 Out-of-scope가 token-batch 재분류를 본 intent 범위로 범위 밖 처리. token-batch.spec.ts 변경 커밋 `d46f39f`, `e735a98`.
- **인계 충실성 대조표 (11범주)**:

| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 S1 | 통과 |
| ② 문제·영향 | `## 문제`·`## 영향` | §1·§3·§7 E-7 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~7·§8 AC-1~8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(±0행 재확인) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2 Out-of-scope·§5 NFR-1·NFR-5·§8 AC-6·AC-7 | §1·§5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 결정(intent)·D-S1~S3 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·§1 원인 가설 비확정 원칙 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | D-01·D-02 폐기 대안, 제약(retry 기각) | §6 분류 값·§9 D-S1~S3 폐기 대안 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-3·§9 실측 | §2 S2·S5·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 문제`(실패 조건 미확정) | §9 A-1·A-2·R-3·§10 Q1·Q2 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 통과 |

- **원문 보존 확인**: 수치(`10_000`·`15_000`·`20_000`·`120_000`·`180_000`·11.7s·11.6s·31 passed/5 failed·34 passed/2 failed·1.8~1.9s)·명령(`pnpm test:e2e`, `pnpm -r build`, `playwright test --config=e2e/playwright.config.ts`)·`경로:라인`(작성 전 실제 파일·로그에서 ±0행 재확인)·커밋(`d46f39f`·`e735a98`·`9dacf57`)·로그 원문 문자열을 그대로 인용함.
- **모의 독해 판정**: 새 세션이 spec/plan만으로 README 관측 섹션·관측 기록 작성(S1~S3) → 관측 대기(S4) → 재발 시 보존·분류·처리 결정(S5~S6) 또는 N회 통과 종료 기록(S7)을 수행 가능하되, N 값과 기록 위치는 §10 Q1·Q2 답변 필요 — 통과(조건: §10 해소).

## 10. 미해결 질문 (Open questions)
- [x] Q1. 관측 종료 조건 N(재발 없이 연속 통과해야 하는 전체 스위트 회차 수)을 얼마로 할까요? — 권장(초안): N=5(기존 기록상 4회 연속 통과 후 실패 이력이 있어 4 초과로 설정). 영향: FR-5·AC-4, 관측 기간. → 답변: N=5 (자동승인: 권장안 — 근거: 기존 4회 연속 통과 후 실패 이력 대비 4 초과, 문서 수치로 되돌릴 수 있음) (2026-12-07)
- [x] Q2. 관측 절차와 회차 기록 위치를 어디로 할까요? — 권장(초안): 절차는 `e2e/README.md` `:69` `## 실행 메모` 다음 신규 섹션, 회차 기록은 `<intent_dir>/observation-log.md`(종료 시 `result.md`가 요약 인용). 대안: 둘 다 intent 디렉터리(README 무변경) / 둘 다 README. 영향: FR-1·FR-4·AC-1·AC-3, plan §4 게이트(README 무변경 시 1호 `생략(문서전용)` 후보). → 답변: 절차는 `e2e/README.md` `## 실행 메모` 다음 신규 섹션, 회차 기록은 `<intent_dir>/observation-log.md` (2026-12-07)
