# Spec: driver.resolution.spec.ts next-webpack stale test.fail(X-14) 표식 제거
- Intent: [INT-20261208-014828](intent.md) | Status: planned | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T01:48:28+09:00

## 1. 개요
- 원 요구(intent `- 원 요구:`): `e2e/tests/core/driver.resolution.spec.ts:17` next-webpack 프로젝트 `test.fail`(X-14, :18-21) 표기가 `edb2307`(Next Webpack eval 역매핑 구현) 이후 낡아 최신 빌드에서 "Expected to fail, but passed"로 `pnpm test:e2e:core` 실패 — `test.fail`·`x14` annotation 제거로 테스트 계약 갱신(`e2e/README.md:14-16`·`e2e/cross-os-matrix.md:21` 기대 실패 서술 동반 정정). 출처: `IDEA-20261208-011216` 승격, `INT-20261207-213139` 회귀 `test:e2e:core` 20 passed/1 failed, `INT-20261207-213138` result.md 「기존 실패 분리」, 사용자 결정 2026-12-08.
- 문제: ① F-1(Next Webpack webpack-internal eval 소스맵 역매핑)은 `edb2307 feat: Next Webpack eval·RSC 서버 소스맵 로컬 자동 역매핑 (INT-20261206-190005)`로 구현 완료됐으나, `driver.resolution.spec.ts:18-21`의 `test.fail(testInfo.project.name === 'next-webpack', 'X-14: ① F-1 webpack-internal eval map (① spec §6.6.2)',)`가 남아 있다. 테스트가 실제로 통과하므로 Playwright가 "Expected to fail, but passed."로 판정해 `pnpm test:e2e`·`pnpm test:e2e:core`가 매 실행 1 failed(Exit 1)로 끝나고, E2E 결과를 릴리스 판단에 쓰는 개발자·후속 세션이 실제 회귀와 구분해야 하는 노이즈가 된다.
- 목표: 기대 실패 표식(`test.fail`)·`x14` annotation을 제거해 next-webpack 해석 테스트를 일반 단언으로 승격하고, `e2e/README.md`·`e2e/cross-os-matrix.md`의 X-14 기대 실패 서술을 현재 상태(F-1 구현 완료·기대 실패 제거)로 정정한다.
- 인계 지시(intent `- 인계 지시:`): `z_skill_intent_to_specplan`으로 spec/plan 작성 후 `test.fail`·annotation 제거 → `pnpm test:e2e:core`(`--project next-webpack` 포함)에서 해당 테스트 일반 pass 확인 → README·cross-os-matrix 서술 정정 순으로 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
- In-scope
  - `e2e/tests/core/driver.resolution.spec.ts`: `:18-21` `test.fail(...)` 호출, `:22-26` `testInfo.annotations.push({ type: 'x14', ... })` 블록 제거, 그에 따른 `:17` 콜백 매개변수 `, testInfo` 제거(D-S1), `:15-16` 낡은 주석 정정(D-S2).
  - `e2e/README.md`: 「## 알려진 X-14 — Next Webpack 소스 역매핑 (① F-1)」 절 실질 범위 `:6-21`(제목 `:6`, 인코딩 서술 `:13-15`, 제거 조건 `:16-17`, 후속 문단 `:19-21`의 "Webpack 외에는 X-14가 없으며," 문장 포함) 정정.
  - `e2e/cross-os-matrix.md`: 기대 실패 집계 서술 `:21`·`:22` 정정 + 같은 낡은 서술인 범례 `:4`(`` `X-14` = ① F-1 의존 미충족 기대 실패``)와 표 행 `:10`(`Pass / **X-14 expected fail**`) 정정. 근거: `:4`·`:10`은 intent 문면(`:21-22`) 밖이지만 intent `## 영향` 시스템 범위 "`e2e/cross-os-matrix.md`(기대 실패 집계 서술)"에 속하는 동일 X-14 기대 실패 서술이므로 남기면 정정 목표(intent `## 제안 결과` 2번째 항목)를 충족하지 못한다(D-S3). `:3` 기준일 갱신 여부는 plan S-07에서 실행 결과 반영 시 판단.
- Out-of-scope
  - `INT-20261204-014558`(planned) 문서 정정(intent T-07 문구 "Next Webpack X-14(① F-1) 잔여", 같은 intent plan Step 8·§3 T-07 행·§6 흐름의 X-14 잔여 서술) — intent `- 범위 밖·전제:`, 처리 방식은 §10 Q1.
  - Windows/WSL 크로스 검증(`cross-os-matrix.md:18-19` Not run 행), 제품 소스맵 역매핑 로직(`packages/**`) 변경 — intent `- 범위 밖·전제:`.
  - `CHANGELOG.md:15`의 X-14 언급(INT-20261208-014828 등록 이력) — 릴리스 이력이므로 무수정.
  - Playwright 설정(`e2e/playwright.config.ts`·`e2e/playwright.core.config.ts`)의 retry·timeout·project 구성 변경.
- 전제: F-1은 `edb2307`로 구현 완료(intent `- 범위 밖·전제:`).

## 3. 영향 시스템 · 모듈 · 데이터
- `e2e/tests/core/driver.resolution.spec.ts`(62행)
  - `:15-16` 주석 `// ③ FR-04 소스 해석 계약. next-webpack은 ① F-1(webpack-internal eval map) 미구현으로` / `// 기대 실패를 명시한다 — 단언 텍스트는 그대로 유지하고 제거 조건은 e2e/README.md 참조.` — 제거 후 사실과 불일치.
  - `:17` `test('reactTarget 위치·앵커·정의 위치가 Fixture 소스로 해석된다', async ({ stack }, testInfo) => {`
  - `:18-21` `test.fail(testInfo.project.name === 'next-webpack', 'X-14: ① F-1 webpack-internal eval map (① spec §6.6.2)',)`
  - `:22-26` `testInfo.annotations.push({ type: 'x14', description: 'next-webpack: webpack-internal eval source map auto reverse mapping is deferred in ① (F-1, ① spec §6.6.2)' })`
  - `:28-61` 단언 본문(예: `:45` `expect(['exact', 'anchored']).toContain(verification.confidence);`, `:47` `expect(pending.reactTarget.location.source).not.toBe('unresolved');`) — 무변경 대상.
  - `testInfo`는 `:19`·`:22`에서만 사용 → 제거 후 미사용 매개변수.
- 타입 검사 설정: `tsconfig.base.json:8` `"noUnusedLocals": true`, `:9` `"noUnusedParameters": true`; `e2e/tsconfig.json:2` `"extends": "../tsconfig.base.json"`; `package.json:21` `"typecheck:e2e": "tsc -p e2e/tsconfig.json --noEmit"`.
- Playwright 실행 구성: `e2e/playwright.config.ts:17` `workers: 1`, `:46` `name: 'next-webpack'`, `:48` testMatch에 `'**/driver.resolution.spec.ts'`, `:49` `timeout: 180_000`, retries 키 없음(기본 0). `e2e/playwright.core.config.ts:4-10` `CORE_PROJECTS`에 `'next-webpack'` 포함. `driver.resolution.spec.ts`는 shadcn·next-turbopack·next-webpack 3개 프로젝트에서 실행되며 `test.fail` 조건은 next-webpack 한정.
- `e2e/README.md`(165행): `:6-17` 「## 알려진 X-14 — Next Webpack 소스 역매핑 (① F-1)」, `:14` `` `test.fail(testInfo.project.name === 'next-webpack', 'X-14: ① F-1 …')` + `x14` annotation으로 기대 실패 처리한다.``, `:16` `- 제거 조건: ① F-1 구현 후 \`test.fail(...)\` 호출과 annotation을 삭제한다. 그러면 Webpack 해석 단언이`, `:17` `일반 단언으로 승격되고, 통과하지 못하면 스위트가 실패한다(기대 실패로 숨지 않음).`, `:19-21` `Next dev는 ... fixture devtool 우회는 사용하지 않는다. Webpack 외에는 X-14가 없으며,` / `② hover \`@layer\` clone은 수정되어 전체 스위트가 통과한다.` retry 금지 원칙 `:84`·`:126`, 빌드 최신성 preflight `:54-75`.
- `e2e/cross-os-matrix.md`(26행): `:3` `기준: 2026-12-05, macOS(zsh), Chromium headed, \`pnpm test:e2e\` 1회 실행 + 프로젝트 단위 재확인.`, `:4` 범례, `:10` `| \`macos\` | \`next16-react19-antd5\` (next-webpack) | driver.pipeline / driver.resolution | Pass / **X-14 expected fail** | \`pnpm test:e2e:core\` |`, `:21` `(20 passed + 1 expected failure = 21 tests)`, `:22` `**30 passed + 1 expected failure = 31 tests**, Exit 0. Webpack X-14는 기대 실패로 통과 집계됐다.`
- 명령: `package.json:11` `"lint": "oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs"`(oxlint는 `e2e/` 포함 — `.oxlintrc.json:8-20` ignore에 e2e 소스 없음), `:14-15` `oxfmt packages scripts`(e2e 미대상), `:19` `"test:e2e:core": "playwright test --config=e2e/playwright.core.config.ts"`, `:20` `"test:e2e": "playwright test --config=e2e/playwright.config.ts"`, `:28` `"@playwright/test": "1.65.2"`.
- 데이터: 없음(테스트 리포트의 annotation `type: 'x14'` 항목이 사라짐).

## 4. 기능 요구사항 (FR-n)
- **FR-1** `driver.resolution.spec.ts`에서 `:18-21` `test.fail(...)` 호출과 `:22-26` `testInfo.annotations.push({ type: 'x14', ... })` 블록을 삭제한다. `:28-61` 단언 본문 텍스트는 1자도 변경하지 않는다(블록 삭제에 따른 빈 줄 정리만 허용).
- **FR-2** `:17` 테스트 콜백 시그니처를 `async ({ stack }) => {`로 바꿔 미사용이 된 `testInfo` 매개변수를 제거한다(D-S1). 테스트 제목 문자열 `'reactTarget 위치·앵커·정의 위치가 Fixture 소스로 해석된다'`는 유지한다.
- **FR-3** `:15-16` 주석에서 "F-1 미구현으로 기대 실패" 및 "제거 조건은 e2e/README.md 참조" 서술을 삭제하고, 3개 프로젝트(shadcn·next-turbopack·next-webpack) 공통 ③ FR-04 소스 해석 계약 단언임을 밝히는 주석으로 정정한다(D-S2).
- **FR-4** `e2e/README.md:6-21` X-14 절을 해소 상태로 정정한다: F-1이 `edb2307`(INT-20261206-190005)로 구현되어 `test.fail`·`x14` annotation이 제거됐고 next-webpack 해석 단언이 일반 단언으로 실행되며, 실패 시 기대 실패로 숨지 않고 스위트가 실패함을 기술한다. `:13-17`의 `test.fail` 인코딩·제거 조건 서술과 `:20` "Webpack 외에는 X-14가 없으며," 문장은 현재형으로 남기지 않는다. `:19-20` Next dev `improper-devtool` 가드·fixture devtool 우회 미사용 사실과 `:21` ② hover `@layer` clone 수정 사실은 보존한다.
- **FR-5** `e2e/cross-os-matrix.md`의 X-14 기대 실패 서술을 실측 결과로 정정한다: `:4` 범례의 `X-14` 항목 제거, `:10` 결과 열 `Pass / **X-14 expected fail**` → `Pass`(실측 기준), `:21`·`:22` 집계를 plan S-04·S-05 실측 passed/failed/total·Exit 코드로 교체(기대 실패 서술 제거). `:3` 기준일은 plan S-07 판단 규칙을 따른다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (실패 은폐 금지)** retry·타임아웃을 변경하지 않는다: `e2e/playwright.config.ts` retries 미설정(기본 0)·`:49` `timeout: 180_000`·`:17` `workers: 1` 유지, 실행 시 `--retries`·timeout 상향 금지(`e2e/README.md:84`·`:126` 원칙).
- **NFR-2 (제품 코드 무영향)** `packages/**` 변경 0건(intent `## 제약`). 변경 파일은 `e2e/` 하위 3개로 한정.
- **NFR-3 (인코딩)** 수정 파일은 UTF-8(No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기 유지(AGENTS.md §2).
- **NFR-4 (재현 환경)** 검증은 intent `- 환경·재현:` 기준 환경(macOS 26.7.3, headed Chromium, Playwright 1.65.2)에서 수행하고 실행 시 HEAD SHA를 기록한다.
- **NFR-5 (정적 검증)** `pnpm typecheck:e2e` Exit 0, `pnpm lint`(oxlint && verify-invariants && verify-docs) 신규 오류 0건. oxfmt는 e2e 미대상이므로 해당 없음.

## 6. 인터페이스 · 데이터 스키마
- 확정: 테스트 공개 식별자(파일 경로 `e2e/tests/core/driver.resolution.spec.ts`, 테스트 제목, 실행 프로젝트 3종)는 무변경. 제품 API·`@csspicker/shared` 스키마 변경 없음.
- 확정: 테스트 콜백 시그니처 `async ({ stack }, testInfo) => {` → `async ({ stack }) => {`(D-S1, Playwright fixture 인자만 사용).
- 확정: 리포트 영향 — next-webpack 결과가 `expected: failed`에서 일반 `expected: passed`로 바뀌고 annotation `x14`가 사라진다. "Expected to fail, but passed." 판정 0건.
- 초안: `:15-16` 정정 주석 문구 예 — `// ③ FR-04 소스 해석 계약(shadcn·next-turbopack·next-webpack 공통 단언).` (문구는 구현 재량, FR-3 조건 충족 필수).
- 초안: README 절 제목 예 — `## X-14 — Next Webpack 소스 역매핑 (① F-1, 해소)` 또는 절 축약 후 해소 기록 1~3줄(구현 재량, FR-4 조건 충족 필수).
- 초안: cross-os-matrix `:21` 예 — `` `pnpm test:e2e:core`: **21 passed**, Exit 0.``, `:22` 예 — `` `pnpm test:e2e` 전체 1회: **36 passed**, Exit 0.`` (수치는 plan S-04·S-05 실측값으로 확정).

## 7. 예외 · 엣지 케이스
- E-1 제거 후 next-webpack 해석 단언이 실제로 실패(F-1 회귀·환경 차이): 일반 실패로 노출되는 것이 의도된 동작(`e2e/README.md:16-17` "통과하지 못하면 스위트가 실패한다(기대 실패로 숨지 않음)"). `test.fail` 재도입·retry·timeout 상향 금지(NFR-1) — 중단 후 원인 진단을 보고하고 제품 수정은 별도 intent로 분리.
- E-2 `testInfo` 매개변수 잔존: `noUnusedParameters`(`tsconfig.base.json:9`)로 `pnpm typecheck:e2e` 실패 → FR-2로 차단.
- E-3 shadcn·next-turbopack 프로젝트: `test.fail` 조건이 `testInfo.project.name === 'next-webpack'` 한정이었으므로 제거 후 동작 동일(기존과 같은 일반 pass 기대).
- E-4 빌드 최신성 preflight(`e2e/README.md:54-75`) stale 판정으로 E2E 시작 전 실패: 안내대로 `pnpm build`(extension만 stale이면 `pnpm --filter @csspicker/extension build`) 후 재실행하며, 이는 테스트 결과 판정에 포함하지 않는다.
- E-5 전체 스위트(`pnpm test:e2e`)에서 본 intent 무관 flaky(예: `e2e/tests/ui/token-batch.spec.ts:17`, INT-20261207-213140 관측 대상) 발생: 본 intent 판정과 분리해 실패 지점·명령을 기록하고, 같은 명령 재실행 여부는 retry 금지 원칙 범위에서 사용자 보고로 결정한다. cross-os-matrix 집계에는 실측값 그대로(은폐 없이) 반영하거나 재실행 결과임을 병기한다.
- E-6 집계 수치가 예상(core 21 passed / 0 failed, full 36 passed / 0 failed)과 다른 경우(테스트 추가·삭제 등): 문서에는 실측값을 기록하고 차이를 보고에 명시한다.

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1·FR-2·FR-3)** `grep -nE "test\.fail|x14|testInfo|X-14" e2e/tests/core/driver.resolution.spec.ts` 0건, `:17` 시그니처가 `async ({ stack }) => {`이고, `git diff -- e2e/tests/core/driver.resolution.spec.ts`의 삭제·변경 줄이 원본 `:15-26` 범위로 한정된다(단언 본문 원본 `:28-61` 변경 0줄).
- **AC-2 (NFR-5)** `pnpm typecheck:e2e` Exit 0, `pnpm lint` 신규 오류 0건(`node scripts/verify-docs.mjs` Exit 0 포함).
- **AC-3 (FR-1)** `pnpm test:e2e:core --project=next-webpack` Exit 0, `[next-webpack] e2e/tests/core/driver.resolution.spec.ts` 테스트가 일반 passed로 집계되고 "Expected to fail, but passed." 0건.
- **AC-4** `pnpm test:e2e:core` Exit 0, 기대 21 passed / 0 failed(기존 20 passed / 1 failed, intent `- 환경·재현:` `INT-20261207-213139` 회귀 수치).
- **AC-5** `pnpm test:e2e` Exit 0, 기대 36 passed / 0 failed(기존 HEAD `dadaa21`·작업트리 수정분(`7e15bf5`) 기준 3회 각 35 passed / 1 failed). 본 intent 무관 실패는 E-5에 따라 분리 기록.
- **AC-6 (FR-4·FR-5)** `grep -nE "test\.fail|expected fail|expected failure|기대 실패" e2e/README.md e2e/cross-os-matrix.md` 결과가 해소 이력 서술(FR-4) 외 0건이고, `e2e/cross-os-matrix.md:21`·`:22` 대응 줄의 수치가 AC-4·AC-5 실측값과 일치한다.
- **AC-7 (NFR-1·NFR-2)** `git diff --stat` 변경 파일이 `e2e/tests/core/driver.resolution.spec.ts`·`e2e/README.md`·`e2e/cross-os-matrix.md` 3개뿐이고 `git diff --stat -- packages/ e2e/playwright.config.ts e2e/playwright.core.config.ts` 0줄.

## 9. 가정과 리스크
- 결정(intent): D-01 우선순위 P3 — 근거: 기능 결함이 아닌 테스트 표식 노후화이며 실패 원인이 명확 / 폐기 대안: `INT-20261204-014558` 잔여 작업에 흡수(해당 intent는 OS 크로스 검증 중심으로 착수 시점이 불확정).
- 결정(spec):
  - D-S1 `:17` `, testInfo` 매개변수 제거 — 근거: `testInfo`가 `:19`·`:22`에서만 쓰이므로 FR-1 후 미사용이 되어 `noUnusedParameters`(`tsconfig.base.json:9`)로 `pnpm typecheck:e2e` 실패. intent 제약("단언 텍스트 유지, `test.fail`·annotation만 제거")의 필연적 부수 변경이며 단언 텍스트와 무관 / 폐기 대안: `_testInfo` 리네임(미사용 인자 잔존으로 의도 불명확), tsconfig 완화(전역 설정 변경으로 범위 초과).
  - D-S2 `:15-16` 주석 정정 — 근거: "F-1 미구현으로 기대 실패" 서술이 제거 후 사실과 불일치하며 README 제거 조건 참조도 무의미해짐 / 폐기 대안: 주석 유지(낡은 정보 잔존).
  - D-S3 `cross-os-matrix.md:4`·`:10` In-scope 포함 — 근거: intent `## 영향`의 "기대 실패 집계 서술" 범위에 속하는 동일 X-14 서술 / 폐기 대안: intent 문면 `:21-22`만 정정(범례·표에 X-14 expected fail 잔존).
- 라인 드리프트 정정: intent `- 참조:`는 주석을 `e2e/tests/core/driver.resolution.spec.ts:14-15`로 기록했으나 실측은 `:15-16`(`:14`는 빈 줄) — 1행 드리프트이며 본 spec은 실측 `:15-16`을 사용한다. 그 외 intent 인용(`:17`·`:18-21`·`:22-26`, `e2e/README.md:6-17`·`:16`, `e2e/cross-os-matrix.md:21-22`)은 ±0행 일치.
- 환경·재현(intent 원문): macOS 26.7.3, headed Chromium, Playwright 1.65.2, HEAD `dadaa21`·작업트리 수정분(`7e15bf5`) 기준 `pnpm test:e2e` 3회 각 35 passed / 1 failed — 실패 1건 `[next-webpack] e2e/tests/core/driver.resolution.spec.ts:17` "Expected to fail, but passed."; `INT-20261207-213139` 회귀 `pnpm test:e2e:core` 20 passed / 1 failed 동일. 현재 HEAD는 `9327ab2`(spec 작성 시점).
- 가정: A-1 F-1(`edb2307`)이 현재 HEAD에서도 유지되어 next-webpack 해석 단언이 통과한다(intent 재현 근거). A-2 `pnpm test:e2e` 총 테스트 수는 36(35+1), `pnpm test:e2e:core`는 21(20+1)로 변동 없다.
- 리스크
  - R-1 F-1 회귀 또는 환경 차이로 제거 후 실제 실패(E-1) — 일반 실패로 노출되는 것이 목적, 재은폐 금지.
  - R-2 본 intent 무관 flaky가 전체 스위트 결과를 오염(E-5) — 실패 분리 기록.
  - R-3 `INT-20261204-014558` 문서의 X-14 잔여 서술이 본 intent 완료 후 낡은 상태로 남음 — §10 Q1에서 처리 방식 확정.
  - R-4 cross-os-matrix `:3` 기준일과 갱신 수치 불일치 — plan S-07 판단 규칙으로 차단.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 기록(주석 `:14-15` → 실측 `:15-16` 1행 드리프트 정정, 본 §9 기록) |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` | §9 | §5 | 기록(spec 결정 D-S1~D-S3 추가) |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` 폐기 대안, `## 제약`(retry·타임아웃 변경 금지) | §6·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(1건) | §9·§10 | §5 | 기록(Q1 이관) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 기록 |

- 재실존(±0행): `e2e/tests/core/driver.resolution.spec.ts:15-16`·`:17`·`:18-21`·`:22-26`·`:28-61`·`:45`·`:47`, `e2e/README.md:6-21`·`:13-17`·`:54-75`·`:84`·`:126`, `e2e/cross-os-matrix.md:3`·`:4`·`:10`·`:18-19`·`:21`·`:22`, `tsconfig.base.json:8`·`:9`, `e2e/tsconfig.json:2`, `package.json:11`·`:14-15`·`:19`·`:20`·`:21`·`:28`, `e2e/playwright.config.ts:17`·`:46`·`:48`·`:49`, `e2e/playwright.core.config.ts:4-10`, `CHANGELOG.md:15` 작업트리 직접 재확인. 통과.
- 원문 보존: 수치(`35 passed / 1 failed`·`20 passed / 1 failed`·`20 passed + 1 expected failure = 21 tests`·`30 passed + 1 expected failure = 31 tests`·`180_000`·`workers: 1`)·명령(`pnpm test:e2e`·`pnpm test:e2e:core`·`pnpm typecheck:e2e`·`pnpm lint`)·버전(macOS 26.7.3·Playwright 1.65.2·`@playwright/test` 1.65.2)·SHA(`edb2307`·`dadaa21`·`7e15bf5`·`9327ab2`) 원문 유지. 통과.
- 모의 독해: 새 세션이 spec/plan만으로 `test.fail`·annotation·`testInfo` 제거 → next-webpack 단독·core·전체 E2E 실측 → README·cross-os-matrix 정정 → 정적·범위 검증을 실행할 수 있음(§10 Q1은 `INT-20261204-014558` 문서 처리 방식만 좌우하며 본 변경 3파일의 착수를 막지 않음). 통과.

## 10. 미해결 질문 (Open questions)
- [x] Q1. `INT-20261204-014558` T-07 문구의 "Next Webpack X-14(① F-1) 잔여"를 이번 intent 완료 시 함께 정정할지, 014558 착수 시 반영하도록 인계만 할지 — 선택지: (a) 본 intent 완료 시 `zAgent-intent-manager`로 014558 문서(intent T-07·plan Step 8·§3 T-07 행·§6 흐름) 정정(intent 범위 밖·전제 변경 필요) (b) 014558 착수 시 반영하도록 본 intent result.md에 인계만 기록(권장: intent `- 범위 밖·전제:` 유지, 본 변경 3파일과 독립). → 답변: (b) 인계만 기록 (자동승인: 권장안 — 근거: intent `- 범위 밖·전제:`와 일치하고 FR/AC·범위 변경 없음, 되돌릴 수 있는 문서 기록) (2026-12-08)
