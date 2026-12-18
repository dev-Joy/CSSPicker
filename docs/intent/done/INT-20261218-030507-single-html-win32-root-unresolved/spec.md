# Spec: Windows 네이티브 single-html 정적 서버(node_modules 없음) 프로젝트 루트 해석 불가 처리
- Intent: [INT-20261218-030507](intent.md) | Status: planned | 작성일: 2026-12-18
- Intent updated_at: 2026-12-18T16:05:33+09:00

## 1. 개요
- **원 요구**: 모 intent INT-20261217-193005 재실측에서 분류된 잔여 원인 ③(single-html: node_modules 없는 정적 서버 → derive null, 제품 한계 R-04)을 별도 후속 intent로 분리(출처: 사용자 결정 D-B=B2, 2026-12-18).
- **문제**: Windows 네이티브에서 `single-html-static` fixture(`e2e/scripts/serve-static.mjs`, node_modules 없음)의 리스닝 프로세스 CommandLine에 `\node_modules\` 절대경로가 없어 `deriveRootFromCommandLine`이 null → 루트 `unresolved`(Win32_Process에 cwd 없음). Windows 네이티브 E2E 2026-12-18 실측 58 passed + 2 failed 중 1건(`e2e/tests/single-html/document-target.spec.ts:15`, 실제 실패 줄 `:36`).
- **확정 방침(미해결 질문 답변, 2026-12-18)**: (b) Windows 제약 문서화 + E2E win32 조건부 처리(사유 명시 skip·결과표 표기). 실사용은 수동 바인딩으로 우회. **제품 코드 보강 없음**(오도출·INT-20261217-182318 가드 충돌 위험 없음).
- **산출**: ① single-html 테스트 1건을 Windows 네이티브(실제 플랫폼)에서 사유 명시 skip ② `e2e/cross-os-matrix.md` 범례·windows single-html 행·실행 기록·AC-07 문구 갱신 ③ `e2e/README.md` 알려진 제약 항목 추가.
- **인계 지시(새 세션 첫 행동)**: intent T-01(실패 원인 재확인)은 모 intent 실패 기록(`single-html/document-target.spec.ts:36`)과 본 spec §3 코드 사실로 충족된 것으로 보고, plan Step 1(skip 추가)부터 착수 → Windows clone 실측 → WSL 회귀 → 결과표 수치 기입 순으로 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `e2e/tests/single-html/document-target.spec.ts` — `:15` 테스트 전체에 `isWindows()` 조건 skip 추가(사유 문자열에 intent ID 포함), `isWindows` import 추가.
  - `e2e/cross-os-matrix.md` — `:4` 범례에 조건부 skip 표기 추가, `:27` windows single-html 행 결과 변경, windows 실행 기록에 skip 반영 수치(실측 후) 추가, `:57` AC-07 문구 갱신.
  - `e2e/README.md` — `:121` `### 알려진 제약` 형식으로 Windows 네이티브 single-html 루트 자동 해석 불가 항목 추가.
- **Out-of-scope**
  - 제품 코드(`packages/**`) 변경 일체 — 타 프로세스 cwd 대체 수단·serve 스크립트 경로 기반 루트 도출 등 (a) 제품 보강 미수행.
  - 루트 `README.md` 수정 — 사용자의 미커밋 편집 진행 중이므로 이번 범위에서 수정하지 않는다(후속 후보는 §9 F-01).
  - 원인 ①②(INT-20261217-193005 소관, 완료), 원인 ④ `e2e/tests/ui/project-root-candidates.spec.ts:24`(INT-20261218-030506 소관).
  - `npx serve` 등 npx 캐시 정적 서버 루트 오도출 가능성(IDEA-20261218-030506) — 미실측 아이디어로 별도 캡처됨.
  - 다른 플랫폼(macOS·WSL·Linux)의 single-html 동작 변경 — skip 미적용, 기존 Pass 유지.

## 3. 영향 시스템 · 모듈 · 데이터
> 코드 사실은 `zAgent-researcher` 반환(HEAD 35da9be, ±0행) 및 작성 시 재확인 기준. intent 인용 `e2e/fixtures/fixture-registry.ts:80-85`·`packages/daemon/src/root/os-adapters/win32.ts:4-6,61,64-75,120`은 HEAD e875c38/71a3a07 기준으로 현 HEAD와 드리프트 — 아래 현행 줄번호를 사용한다.

**변경 대상(3파일, e2e 단일 모듈)**
- `e2e/tests/single-html/document-target.spec.ts`(53행, 테스트 1건): `:1` `node:assert/strict`, `:3` `import { test, expect } from '../../fixtures/stack'`, `:15` 테스트 선언, `:32-35` `list_pending_changes`(workspaceRoot, claim:false), `:36` `assert.equal(listed.changes.length, 1)`(Windows 실제 실패 줄 — 모 intent `INT-20261217-193005` 문제 섹션 실패 목록 기록), `:39` reactTarget source `'unresolved'`(루트 해석과 별개), `:40-52` documentTarget 단언. 같은 디렉터리 다른 spec 없음.
- `e2e/cross-os-matrix.md`: `:4` 범례, `:27` windows single-html `Fail (→ INT-20261218-030507)`, `:37` wsl-hybrid single-html Pass, `:49` windows 2026-12-18 기록(58+2), `:50` single-html 0/1, `:51` 잔여 Fail, `:57` AC-07 미주장 문구.
- `e2e/README.md`: `:97` WSL 경로 검증 절, `:99-100` 라벨(`CSSPICKER_E2E_OS`/`detectOS()`)·실제 분기(`process.platform`/`isWindowsPlatform()`) 분리 관례, `:114` 실행 메모, `:121` `### 알려진 제약 — Vite dev 서버 command-lock`.

**참조(무변경)**
- 플랫폼 판정: `e2e/support/paths.ts:17-30` detectOS, `:33-34` isWindowsPlatform, `:36` `isWindows`(process.platform). 사용처 `e2e/fixtures/fixture-server.ts:37`, `e2e/fixtures/process-group.ts:17,55`, `e2e/fixtures/daemon.ts:36`. `e2e/fixtures/stack.ts:46` os, `:158` detectOS().
- skip 전례 0건(`rg "test\.skip\(|test\.fixme\(|skipIf" e2e`) — 본 변경이 저장소 첫 skip.
- `e2e/playwright.config.ts:80-85` project single-html(fixture single-html-static, `**/single-html/**/*.spec.ts`, timeout 180_000), `:20` reporter list.
- `e2e/fixtures/fixture-registry.ts:87` 주석, `:88-95` single-html-static 엔트리, `:93` `join(repoRoot, 'e2e/scripts/serve-static.mjs')`(절대경로, node_modules 없음). `e2e/scripts/serve-static.mjs` 존재.
- 제품 동작(원인 근거): `packages/daemon/src/root/os-adapters/win32.ts:4-5` 주석(Win32_Process에 cwd 없음·CommandLine `\node_modules\` 기반), `:71` ABSOLUTE_WINDOWS_PATH, `:74-86` deriveRootFromCommandLine(`:80` node_modules 탐색, `:85` null), `:118-127` createWin32CwdQuery. `packages/daemon/src/root/project-root-resolver.ts:72` UNRESOLVED, `:325` 수동 바인딩 우선, `:327-330` non-local-origin, `:332-336` fromPortQuery, `:338-343` hints, `:344` `fromWorkspaceCrossCheck(...) ?? UNRESOLVED`, inspect `:363,:388`.
- 수동 바인딩 경로(우회 수단): `packages/daemon/src/routes/project-roots.ts:156` POST bind(`:170` loopback, `:174` 디렉터리 실재), `:43,51,80` GET/PUT/DELETE, `:99` candidates; UI `packages/embed/lib/edit-store/provider.tsx:305` → `packages/embed/lib/edit-store/daemon-adapter.ts:468-469`; CLI `packages/cli/src/project-root-bind.ts:18,27`, `packages/cli/src/cli.ts:179,417,425,430`; 문서 `docs/intent/done/INT-20261217-230445-cli-dev-auto-pin-project-root/`.
- 루트 `README.md`(무변경): Windows single-html 제약·수동 바인딩 안내 없음, `:267-269` `/project-roots` GET/PUT/DELETE 표(bind·candidates 누락), `:417`, `:3`·`:314` 구 planned 기술.
- 검증 명령: `package.json:14` lint, `:24` test:e2e, `:25` typecheck:e2e; 단일 `pnpm test:e2e --project=single-html`(`e2e/cross-os-matrix.md:14-16` 관례).
- 데이터·계약: 공유 계약(`packages/shared`)·런타임 파일·스키마 변경 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (조건부 skip)**: `document-target.spec.ts:15` 테스트 **전체**를 실제 플랫폼이 Windows(`isWindows()`, `e2e/support/paths.ts:36`)일 때 skip한다. `CSSPICKER_E2E_OS` 라벨 기준 금지(`e2e/README.md:99-100` 관례). skip 사유 문자열은 원인(Windows는 프로세스 cwd 조회 불가 + node_modules 없는 정적 서버는 CommandLine으로 루트 도출 불가, `deriveRootFromCommandLine` null)·intent ID `INT-20261218-030507`·우회 수단(수동 바인딩)을 포함한다. POSIX(macOS·WSL·Linux)에서는 기존과 동일하게 실행된다.
- **FR-2 (결과표 갱신)**: `e2e/cross-os-matrix.md` — `:4` 범례에 조건부 skip 표기(예: `Skip(제약 → INT-…)` = 문서화된 플랫폼 제약으로 사유 명시 skip, Pass 미주장) 정의 추가; `:27` windows single-html 행 결과를 해당 표기로 변경; windows 실행 기록에 skip 반영 실측 수치(passed/skipped/failed·Exit·소요·HEAD) 추가; `:57` AC-07 문구를 "windows single-html은 문서화된 제약(skip)"을 반영하도록 갱신(전 project Pass 주장 여부는 INT-20261218-030506 결과에 따름).
- **FR-3 (제약 문서화)**: `e2e/README.md` `## 실행 메모` 절의 `:121` `### 알려진 제약` 형식으로 "Windows 네이티브 — node_modules 없는 정적 서버의 프로젝트 루트 자동 해석 불가" 항목을 추가하고, 원인 1줄과 우회 수단 3종(UI 후보 고정 / `POST /project-roots/bind` / CLI `csspicker <path>` 자동 고정)·E2E skip 사실(intent ID)을 기재한다.
- **FR-4 (무변경 보장)**: 제품 코드(`packages/**`)·루트 `README.md`·다른 e2e 스펙·fixture·config는 변경하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (회귀 금지)**: WSL(Ubuntu-24.04) `pnpm test:e2e` 60/60 Pass 유지, single-html은 POSIX에서 skip되지 않고 1 passed.
- **NFR-2 (정적 검증)**: `pnpm typecheck:e2e`·`pnpm lint`(oxlint + lint:invariants + `scripts/verify-docs.mjs`) Exit 0.
- **NFR-3 (투명성)**: skip은 사유 문자열로 원인·intent ID를 노출해 reporter(list)에서 식별 가능해야 하며, 실패를 숨기는 retry·timeout 상향을 쓰지 않는다.
- **NFR-4 (컨벤션)**: UTF-8 No BOM·LF·2-space, `import type`/named import 규칙(AGENTS.md §4-3·4) 준수. 신규 외부 도구·의존성 도입 금지(handle.exe 등).
- **NFR-5 (가드 준수)**: INT-20261217-182318 가드(데몬 `process.cwd()` 금지, 홈·파일시스템 루트·홈 조상 확정 금지, 모호 후보 자동 선택 금지) — 제품 무변경이므로 자동 충족.
- **환경**: Windows 검증 clone `D:\e2e\csp-win`(=`/mnt/d/e2e/csp-win`, Win11 10.0.26300, Node v24.20.0, pnpm 10.26.1; HEAD 갱신 필요) 패치 적용→실행→원복. WSL 회귀 `/home/e2e/e2e/csp-wsl`(user e2e, Ubuntu-24.04). 모 기록: 2026-12-18 HEAD e875c38 Windows 44 passed/16 failed → 193005 반영 후 58 passed + 2 failed, WSL 60/60.

## 6. 인터페이스 · 데이터 스키마
- **[확정] skip 형식**: 테스트 본문 첫 줄 `test.skip(isWindows(), '<사유>')` (Playwright 런타임 조건 skip). 예: `test.skip(isWindows(), 'Windows는 프로세스 cwd 조회 불가 + node_modules 없는 정적 서버는 CommandLine으로 루트 도출 불가(deriveRootFromCommandLine null) — INT-20261218-030507, 수동 바인딩으로 우회')`. 사유 문구 세부는 구현 재량이나 원인·intent ID·우회 3요소 필수.
- **[확정] skip 범위**: 테스트 전체(부분 skip 금지) — `:36` 이후 단언이 모두 루트 해석된 pending 목록에 의존.
- **[확정] 조건 기준**: 실제 플랫폼 `isWindows()`(`e2e/support/paths.ts:36`), import 경로는 스펙 파일 기준 `../../support/paths`(기존 `../../support/ui` import 관례와 동일 계층).
- **[확정] 결과표 표기**: 범례 `Skip(제약 → INT-…)`(예시 표기, 최종 문구는 구현 재량이되 "Pass 미주장"을 명시), windows single-html 행 `Skip(제약 → INT-20261218-030507)`.
- **[확정] AC-07 주장 조건**: windows 전 project Pass 주장은 INT-20261218-030506 완료(ui-shadcn project-root-candidates Pass) 시에만, 그 외에는 "030506 잔여 Fail로 미주장 + single-html은 문서화된 제약(skip)"으로 기술.
- **[확정] 제약 문서 위치**: `e2e/README.md` `### 알려진 제약 — Windows 네이티브 정적 서버 프로젝트 루트` (제목 문구는 구현 재량, `### 알려진 제약 — ` 접두 유지).
- API·공유 스키마·런타임 파일 변경 없음.

## 7. 예외 · 엣지 케이스
- **E-1 라벨/플랫폼 불일치**: POSIX에서 `CSSPICKER_E2E_OS=windows` 라벨로 실행 시 skip하지 않음(실제 플랫폼 기준). Windows 네이티브에서 라벨 미지정이어도 skip.
- **E-2 WSL**: WSL은 `process.platform === 'linux'` → skip 미적용, 기존 Pass 유지(NFR-1).
- **E-3 skip 위치**: `test.skip(condition, reason)`은 테스트 본문 내부에서 호출되므로 fixture(`stack`) 기동 이후 평가된다 — 기동 비용이 남는 대신 fixture 기동 실패 시 Fail로 드러남. 기동 전 skip이 필요하면 `test.skip(({}) => ...)` 선언형으로 대체 가능(구현 재량, 결과 skipped 1 동일해야 함).
- **E-4 030506 미완료**: AC-07 문구는 windows 잔여 Fail(030506)로 전 project Pass 미주장 유지(§6).
- **E-5 verify-docs**: `pnpm lint`가 `scripts/verify-docs.mjs`(docs/intent planned 문서 r1~r6)를 포함 — 본 spec/plan 및 030506 문서 상태가 lint 결과에 영향 가능.
- **E-6 제품 한계 재발**: 사용자가 Windows 네이티브에서 node_modules 없는 정적 서버 사용 시 루트 `unresolved` — 수동 바인딩(UI/`POST /project-roots/bind`/CLI)으로 해소(문서화로 대응).

## 8. 수용 기준 (AC-n)
- **AC-1**: Windows 네이티브 clone에서 `pnpm test:e2e --project=single-html` 결과 skipped 1, failed 0, Exit 0.
- **AC-2**: Windows 네이티브 전체 `CSSPICKER_E2E_OS=windows pnpm test:e2e`에서 single-html Fail 0(잔여 Fail은 030506 소관 건만 허용), 수치를 결과표에 기록.
- **AC-3**: WSL(Ubuntu-24.04) `pnpm test:e2e` 60/60 passed(single-html 1 passed, skipped 0), Exit 0.
- **AC-4**: skip 사유 문자열에 `INT-20261218-030507`이 포함되고 조건은 `isWindows()`(라벨 아님) — 코드 diff로 확인.
- **AC-5**: `pnpm typecheck:e2e`·`pnpm lint` Exit 0.
- **AC-6**: `e2e/cross-os-matrix.md` 범례·windows single-html 행·windows 실행 기록(skip 반영 수치)·AC-07 문구 갱신, `e2e/README.md`에 Windows 네이티브 알려진 제약 항목(우회 3종 포함) 추가 — diff로 확인.
- **AC-7**: `git diff --stat`에서 `packages/**`·루트 `README.md` 변경 0건(변경 파일은 e2e 3파일 한정).

## 9. 가정과 리스크
**결정 기록**
- D-01(intent): 원인 ④(테스트 선택자 결함)와 분리해 독립 intent — 근거: ③은 처리 방침 결정 필요, ④는 테스트 코드만 수정 / 폐기 대안: ③④ 1건 묶음.
- 미해결 질문 답변(2026-12-18): (b) 채택 — 폐기 대안: (a) 제품 보강(타 프로세스 cwd 대체·serve 스크립트 경로 기반 도출 — 182318 가드·npx 캐시 오도출 위험), (c) 수동 바인딩 검증만으로 대체.
- 오케스트레이터 설계 확정: 전체 skip(부분 skip 기각), `isWindows()` 기준(`CSSPICKER_E2E_OS` 기각), 루트 README 미수정.

**가정**
- A-1: Windows 실패 원인은 루트 도출 null(R-04)이며 페이지 힌트로도 해소되지 않음 — 모 intent 재실측(`:36` 실패) 및 resolver 흐름(`:332-344`) 근거. Windows 실측 시 skip 외 다른 Fail이 없음을 확인.
- A-2: Windows clone `D:\e2e\csp-win`·WSL clone이 HEAD 갱신 후 사용 가능.

**리스크**
- R-1: 저장소 첫 skip — 향후 skip 남용 선례. 완화: 사유에 intent ID 필수·결과표 범례로 Pass 미주장 명시.
- R-2: 제품 한계가 테스트에서 가려짐. 완화: README 알려진 제약 + 수동 바인딩 안내.
- R-3: verify-docs가 030506 동시 작업 문서 상태로 실패할 수 있음 — 본 intent 원인과 분리 보고.
- R-4: Windows clone 패치 적용 후 원복 누락. 완화: plan Step 4 원복 확인.

**후속 후보**
- F-01: 루트 `README.md`에 Windows 네이티브 정적 서버 제약·수동 바인딩 안내 추가, `:267-269` 엔드포인트 표에 `POST /project-roots/bind`·`GET /project-roots/candidates` 누락 보완(사용자 편집 완료 후).

**인계 충실성 11범주 대조표**
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 머리 | 반영 |
| ② 문제·영향 | `## 문제`(원인 ③, 16건 중 1건) | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과`((b) 확정·Fail 미잔류·WSL 60/60) | §4 FR-1~4·§8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:`(드리프트 → 현행 줄번호) | §3 | §2 | 반영 |
| ⑤ 제약·불변 계약 | `## 제약`(182318 가드·신규 도구 금지·§4-2·WSL 60/60) | §5 NFR-1·4·5·§7 | §1·§5 | 반영 |
| ⑥ 결정 D-n·근거·폐기 대안 | `- D-01`·미해결 질문 답변 | §9 결정 기록 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`(①②·④·IDEA) | §2 Out-of-scope | §5 | 반영 |
| ⑧ 용어·기각 접근 | (a)/(c) 기각·라벨 기준 기각 | §6·§7 E-1·§9 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:`(HEAD e875c38, 44/16, WSL 60/60) | §5 환경·§1 | §2 Step 3~4·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`(2건 답변) | §9 가정·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`(①→②→③) | §1 인계 지시·§9 모의 독해 | §3·§6 | 반영 |

- **모의 독해 판정**: 새 세션이 spec/plan만으로 변경 3파일·skip 형식·조건 기준·검증 환경·명령·AC를 복원해 실행 가능 — 통과.

## 10. 미해결 질문 (Open questions)
- 없음
