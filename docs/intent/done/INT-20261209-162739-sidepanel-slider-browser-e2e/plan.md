# Plan: SidePanel 슬라이더·세그먼트 브라우저 실측 E2E 검증
- Intent: [INT-20261209-162739](intent.md) | Tier: 2 | 작성일: 2026-12-10
- Intent updated_at: 2026-12-09T16:27:39+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard) — 자동 판정.** 근거 3축:
  1. **변경 범위**: `e2e/tests/ui/` 신규 spec 1파일(+조건부 `e2e/support/ui.ts` 헬퍼 1개). 파일 ≤ 3, 단일 최상위 디렉터리(`e2e/`).
  2. **계약·배포 영향**: `packages/**` 제품 코드 0건, `@csspicker/shared` 계약 0건, DB 스키마 0건. `[배포·계약 자산 경로]`(`src/prompts/`·`src/roles/`·`src/skills/`·`src/mcp/`·`config/`·루트 `scripts/`·루트 래퍼) 변경 0건 — 이 저장소에는 해당 경로가 없고 `e2e/`만 변경된다.
  3. **리스크**: 실행 코드(테스트) 신규이지만 제품 동작·데이터를 바꾸지 않는다. 다만 관측 로직(SW fetch 래핑·MCP claim)이 픽스처 상태를 오염시킬 수 있어 `try/finally` 격리를 필수 조건으로 둔다.
- **교차 검증 포인트(테스터 재산정 트리거)**: `packages/**` 수정 필요 발견, `e2e/playwright*.config.ts`·fixture 레지스트리 수정 필요, 신규 project 추가 필요, 3파일 초과 → 즉시 Tier 상향 후 `zAgent-code-planner` 회귀.
- **설계 생략 불가**: Tier 2이므로 `zAgent-code-planner` 설계를 생략하지 않는다(단, 본 plan이 설계 산출물의 뼈대이며 착수 시 S-01 실측 결과로 보정).

## 2. 실행 순서 (Steps)
| Step | 작업 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- |
| **S-01** | **실측 사전 확인(코드 아님)**: `pnpm build` exit 0 → `pnpm test:e2e --project=ui-shadcn`으로 기존 ui 스위트 1회 실행해 baseline(통과/실패 목록·소요) 기록. 이어서 임시 확인용으로 pick 대상 요소에서 `[data-property]`·enabled 슬라이더 존재를 눈으로 확인(브라우저 headed 1회, 커밋 없음) | 빌드 exit 0, baseline 결과 요약 1줄, 슬라이더 후보 ≥ 1 | 없음(파일 미변경) |
| **S-02** | 대상 fixture 요소·슬라이더 후보를 spec §3 근거로 확정. 후보 0개면 여기서 중단하고 `(대기)` + 사유 보고(E-1, A-1) | spec §9 A-1 충족 여부 명시 | 없음 |
| **S-03** | 신규 spec 작성: 시나리오 A = pick → 패널 → `openAdvancedOptions` → enabled 슬라이더 특정 → 3회 순차 주입 + 5회 동기 burst → 단계별 computed style·`#__csspicker_preview__` 단언 → 큐 행 수 불변 → SW fetch `/changes` 카운터 0 → `finally` 원복 → `sendPending` → `/\d+건을 전송했습니다\./` → MCP claim 1건·최종값. 시나리오 B = (조건부) 세그먼트 `aria-pressed` 전환·computed style(그룹 0개면 annotation 기록) | `pnpm typecheck:e2e` exit 0 | `git checkout -- e2e/tests/ui/` (신규 파일이면 삭제) |
| **S-04** | 신규 spec 단독 실행 3회: `pnpm test:e2e <파일> --project=ui-shadcn`(파일 인자를 앞에, project는 `--project=ui-shadcn` 등호 형태 — Playwright 1.65에서 `--project ui-shadcn <파일>` 표기는 `--project` 값을 다중 인자로 탐욕 파싱해 `Error: Project(s) "<파일>" not found`로 즉시 실패한다): 회차별 결과·소요 기록 | 3회 연속 pass, retries 0, timeout 상향 0 | S-03 diff 폐기 |
| **S-05** | `ui-shadcn` project 전체 1회 실행(`pnpm test:e2e --project=ui-shadcn`, 신규 spec 포함 회귀) + (선택) `pnpm test:e2e:core`로 코어 회귀 무영향 확인 | 신규 spec pass + 기존 실패 수 baseline 대비 증가 0 | `e2e/support/ui.ts` 변경분 revert |
| **S-06** | 정적·범위 검증: `pnpm typecheck:e2e`·`pnpm lint`·`pnpm format:check`(대상 포함 여부 확인) exit 0, `git diff --stat -- packages/` 0행, 인코딩(UTF-8 No BOM·CR 0·EOF 개행) | AC-11~AC-13 | 해당 없음 |
- **원자성**: S-01~S-02는 **읽기/실행 전용**(파일 쓰기 0), S-03이 유일한 쓰기 단계, S-04~S-06은 검증 전용. 실패 시 되돌림 지점은 항상 S-03 이전 상태(`git checkout -- e2e/`).
- **금지**: `--retries`·`timeout`/`expect.timeout` 상향, `test.skip`/`test.fixme`로 실패 은폐, `page.route`·`waitForRequest` 도입(선례 0건), fixture 레지스트리·project 추가.

## 3. Intent 태스크 매핑
- `intent.md` `T-01 [P2] (착수 시 분해 예정)` → **본 plan §2 S-01~S-06으로 분해**(1 태스크 → 6 원자 Step, 신규 태스크 추가 없음).
  - T-01 = 검증 목표 ①~⑥(intent §제안 결과) 전체.
  - 매핑: ① pick → S-01·S-03, ② AdvancedOptions → S-03, ③ 슬라이더 연속 조작 → S-03, ④ 미리보기 실시간 → S-03, ⑤ 큐 미기록·`POST /changes` 0건 → S-03, ⑥ 전송 후 최종값 1건 → S-03. 실행·회귀·정적 검증은 S-04~S-06.
- **세그먼트(제목 범위)**: 제안 결과 ①~⑥에 명시되지 않았으므로 **조건부**(spec FR-10·AC-9)로만 다룬다. 강제 시나리오로 승격하지 않는다.
- 태스크 완료 표기 시 `intent.md` `[x] T-01 (YYYY-MM-DD)` + `updated` 갱신은 `z_skill_intent_run`/메인 소관(본 plan은 매핑만 정의).

## 4. 검증 계획 (DoD)
- **게이트: 조건부-실행 / 근거: `~/.zAgentSet/prompts/AGENTS.md §A` 4호(Tier 2) — 저위험 3조건 중 ③ 미충족(요구 문서 연계 + FR 11건·AC 13건 = 24건 > 3), ①·②는 충족 예상(파일 ≤3·단일 모듈, 테스터 Pass) / 방식: 1-pass**
- **Tier 2 완료 조건(DoD)**:
  1. spec AC-1~AC-13 충족(조건부 AC-9는 `(해당 없음 — 기록)` 허용).
  2. **정정된 검증 명령**: 단독 `pnpm test:e2e <파일> --project=ui-shadcn`, project 전체 `pnpm test:e2e --project=ui-shadcn` — 신규 spec 포함 실행. **표기 주의(실측)**: Playwright 1.65는 `pnpm test:e2e --project ui-shadcn <파일>`에서 `--project` 값을 다중 인자로 탐욕 파싱해 `Error: Project(s) "<파일>" not found`로 즉시 실패한다. 파일 인자를 앞에 두고 `--project=ui-shadcn` 등호 형태를 쓴다. `pnpm test:e2e:core`는 `ui-shadcn` 미포함(`e2e/playwright.core.config.ts:4-10`)이므로 **단독으로는 완료 근거가 될 수 없다**. 전체 회귀가 필요하면 `pnpm test:e2e`.
  3. `pnpm typecheck:e2e` exit 0. `pnpm lint`(= `oxlint` + `lint:invariants` + `verify-docs`)는 **본 intent 신규 위반 0(`verify-docs` r4=0 달성)** 을 조건으로 한다. `verify-docs`의 `draft=7`은 미수정 타 intent `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/`(spec 6 + plan 1)에서 발생하는 **기존 baseline**으로 본 intent 귀책이 아니며(별건 처리 — R-9), `draft`는 경고 전용이라 종료 코드에 영향이 없다.
  4. `git diff --stat -- packages/` 0행(제품 코드 무변경), 변경 파일 `e2e/` 하위 한정.
  5. 인코딩: UTF-8 No BOM·순수 LF(CR 0건)·EOF 개행·2-space.
  6. `zAgent-code-tester` Pass + `zAgent-conformance-reviewer` 1-pass `PASS` 또는 비차단 근거 1줄이 붙은 `PASS_WITH_NOTES`.
- **관측 증거(원시 출력 보존)**: 실행 명령 원문, `N passed`·`failed 0` 요약 줄, 신규 spec 행(`✓ … spec.ts:<line>`), 소요 시간. 실패 시 `e2e/.artifacts/` 아티팩트 보존(`e2e/README.md:134-143`).
- **브라우저 검증 우선순위**: 본 회차의 대상 자체가 Playwright E2E이므로 `ego-browser`→`Aside MCP`→Playwright 체인의 **Playwright 경로로 확정**(D-01). headed Chromium 로드 불가 환경은 `미수행(사유: MV3 확장 로드 불가 — 헤드리스)`으로 기록(`e2e/README.md:112`).
- **환경 전제 체크**: `pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build` 순서(`e2e/README.md:35-41`), 산출물 mtime 최신성 preflight 통과(`e2e/global-setup.ts:7-13`,`:67-98`).

## 5. 리스크 · 파급
| # | 리스크 | 영향 | 완화 |
| :--- | :--- | :--- | :--- |
| R-1 | **`pnpm test:e2e:core`로는 신규 spec이 실행되지 않음**(`CORE_PROJECTS`에 `ui-shadcn` 미포함) | core 통과를 근거로 완료 선언 시 **거짓 통과** | 검증 명령을 `pnpm test:e2e --project=ui-shadcn`으로 정정(§4-2), 결과 요약 줄에 신규 spec 행 존재를 확인 |
| R-2 | 행 목록이 pick 결과에 따라 동적(`baseline.ts:22-46`, `App.tsx:219`) | property 하드코딩 시 fixture 변경에 즉시 취약 | `[data-property]`·`input[aria-label$=" 슬라이더"]` 패턴 탐색, enabled 후보 선택 |
| R-3 | authored 수치 선언 부재 시 슬라이더 0개 | 시나리오 착수 불가 | S-01·S-02에서 사전 실측, 0개면 `(대기)` 보고(대상 교체 우회 금지) |
| R-4 | 세그먼트 그룹 부재 | AC-9 공백 | 조건부 처리 + annotation 기록, 회차 보고에 남기고 후속 후보로 이관 |
| R-5 | rAF 1프레임 지연·UI 타이밍 | flaky | `expect.poll` 기본 timeout 사용, 고정 sleep 금지, timeout 상향 금지 |
| R-6 | SW fetch 래핑 원복 누락 | 이후 테스트 오염 | `try/finally` + 원복 후 `__csspickerOrigFetch` 미존재 단언 |
| R-7 | 빌드 stale로 preflight 실패 | 회차 무효 | 실행 전 `pnpm build` exit 0, 회차 `무효(stale)` 기록 |
| R-8 | E2E 중 제품 결함 발견 | 범위 표류 | `packages/**` 수정 금지, 후속 intent로 분리하고 테스트는 은폐 없이 실패/기록 |
| R-9 | **`verify-docs` `draft` 기존 baseline 7건**(미수정 타 intent `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/` — spec 6 + plan 1) | `pnpm lint` **전체 exit 1** 지속 — 본 회차 범위 밖, 본 intent 귀책 아님 | 본 intent 신규 위반 0(`r4=0`)만 확인·기록하고 baseline 7건은 별건으로 분리 보고(해당 intent 소관에서 수정) |
- **파급**: `e2e/` 테스트 자산에 한정. 제품 런타임·데이터·API 계약 파급 0. `ui-shadcn` project 실행 시간이 신규 2 시나리오만큼 증가(개별 spec ≤ 180_000 내).
- **롤백**: `git checkout -- e2e/`(수정 파일) + 신규 파일 삭제. 픽스처 상태는 종료 시 큐 정리로 원복되므로 별도 조치 불필요.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[S-01 빌드 exit 0 + baseline 1회] --> B{슬라이더 후보 ≥ 1?}
  B -- 아니오 --> Z[중단: 대기 + 사유 보고 E-1/A-1]
  B -- 예 --> C[S-03 신규 spec 작성<br/>pick→AdvancedOptions→슬라이더 3회+burst]
  C --> D[미리보기 computed style 관측<br/>큐 행 수 불변 / POST changes = 0]
  D --> E[sendPending 1회<br/>N건을 전송했습니다. + MCP claim 1건·최종값]
  E --> F[S-04 단독 3회 pass]
  F --> G[S-05 ui-shadcn 전체 회귀]
  G --> H[S-06 typecheck:e2e·lint·packages diff 0행·인코딩]
  H --> I{테스터 Pass + 정합성 1-pass}
  I -- PASS / PASS_WITH_NOTES --> J[완료 보고]
  I -- FAIL --> C
```
