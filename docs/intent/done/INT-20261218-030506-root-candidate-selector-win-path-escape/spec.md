# Spec: project-root-candidates E2E 선택자 Windows 경로 무이스케이프로 Windows 네이티브 실패
- Intent: [INT-20261218-030506](intent.md) | Status: planned | 작성일: 2026-12-18
- Intent updated_at: 2026-12-18T16:05:32+09:00

## 1. 개요
- 원 요구: 모 intent INT-20261217-193005 재실측에서 분류된 잔여 원인 ④(신규 `project-root-candidates.spec.ts` CSS 속성 선택자 Windows 경로 무이스케이프)를 별도 후속 intent로 분리(출처: 사용자 결정 D-B=B2, 2026-12-18).
- 문제: `e2e/tests/ui/project-root-candidates.spec.ts`가 `stack.workspaceRoot`(Windows `D:\...`)를 CSS 속성 선택자 `[data-project-root-candidate="${stack.workspaceRoot}"]`에 이스케이프 없이 삽입한다. CSS 문자열 안에서 `\`는 이스케이프 문자로 해석되므로 Windows 네이티브에서 후보 요소를 찾지 못해 테스트가 실패한다(제품 결함 아님, 테스트 결함).
- 해결 방향(확정 답변, 2026-12-18): `CSS.escape` 상당의 순수 TS 속성 값 이스케이프 헬퍼를 `e2e/support/`에 두고 선택자 값 이스케이프를 표준으로 삼는다. 다른 E2E 스펙의 동일 패턴(경로 등 백슬래시 포함 값을 CSS 속성 선택자에 직접 삽입)도 점검·보정 범위에 포함한다.
- 인계 지시(intent 원문 순서): ① 실패 원인(백슬래시 CSS 이스케이프 해석) 재현 확인 → ② 수정 방식 결정(→ 확정: 헬퍼 이스케이프) → ③ `z_skill_intent_to_specplan`(본 문서). 다음 행동은 `plan.md` §2 Step 1(Windows 재현)부터.

## 2. 범위 (In-scope / Out-of-scope)
- In-scope
  - 신규 헬퍼 파일 `e2e/support/selector.ts`(순수 TS 속성 값 이스케이프, named export).
  - `e2e/tests/ui/project-root-candidates.spec.ts`의 경로 삽입 4곳(`:129`, `:138`, `:164`, `:172`)에 헬퍼 적용.
  - `e2e/` 전수 점검 결과(경로 값 삽입은 위 4곳뿐) 확인 근거 기록.
  - `e2e/cross-os-matrix.md` windows ui-shadcn 행·실행 기록 갱신.
- Out-of-scope
  - 제품 코드(`packages/*`)·공유 계약 변경(intent 제약). `packages/embed`의 기존 escape 구현은 참고만 하고 import·수정하지 않는다.
  - 비경로 값 삽입 5곳 — `e2e/tests/ui/agent-preview-ui.spec.ts:88`(previewId UUID), `e2e/tests/ui/force-release.spec.ts:46`(item.id UUID), `e2e/tests/ui/preview-release.spec.ts:68`(item.id), `e2e/tests/ui/edit-plain-controls.spec.ts:64`, `:71`(activeGroup 그룹 키). 근거: 값이 UUID·그룹 키로 백슬래시·따옴표를 포함할 수 없어 확정 답변 범위("경로 등 백슬래시 포함 값") 밖이며 OS 무관하게 동일 결과. 선택적 후속이 아닌 범위 제외로 확정하며 무변경 유지.
  - `:162` `toContainText(stack.workspaceRoot)`(텍스트 비교, CSS 선택자 아님 — 비대상).
  - 원인 ①②(fixture 상대경로·PowerShell 지연)는 INT-20261217-193005, 원인 ③(single-html)은 INT-20261218-030507 소관.
  - INT-20261217-182318(done) 문서 수정.

## 3. 영향 시스템 · 모듈 · 데이터
- `e2e/tests/ui/project-root-candidates.spec.ts`
  - `:21` `const CONTROLS = '[data-root-controls="project-root"]';` / `:22` `const CANDIDATE = '[data-project-root-candidate]';` (상수, 값 없음 — 무변경)
  - `:24` 실패 테스트 시작(cross-os-matrix 기록 위치).
  - `:126-127` `toHaveCount(2)`(값 없음 — 무변경).
  - `:128-131` `row.locator(\`${CANDIDATE}[data-project-root-candidate="${stack.workspaceRoot}"]\`)` → `toHaveCount(1)`(경로 삽입 `:129` — Windows 첫 실패 추정 지점).
  - `:137-139` `domClickSelector(sidePanel, \`${CONTROLS} ${CANDIDATE}[data-project-root-candidate="${stack.workspaceRoot}"] [data-action="bind-root-candidate"]\`)`(경로 삽입 `:138`).
  - `:162` `toContainText(stack.workspaceRoot)`(텍스트, 비대상).
  - `:163-165` `bindings.locator(\`[data-project-root-binding="${stack.workspaceRoot}"]\`)` → `toHaveCount(1)`(경로 삽입 `:164`).
  - `:171-173` 동일 선택자 → `toHaveCount(0)`(경로 삽입 `:172` — Windows 미이스케이프 시 항상 0건이라 거짓 통과 가능).
  - intent 원문 참조 표기 `e2e/tests/ui/project-root-candidates.spec.ts:128-129,138`은 위 `:128-131`·`:137-139` 블록과 동일 지점.
- 값 출처: `e2e/fixtures/stack.ts:42` `readonly workspaceRoot: string;`, `:135` `realpathSync(fixtureRoot(...))`(Windows `D:\...`).
- 선택자 실행 경로: `e2e/support/ui.ts:45-46` `domClickSelector` → `e2e/support/inspector.ts:242-246` `clickPanelSelector`가 Node에서 조립한 선택자 문자열을 `page.evaluate` 안 shadowRoot `querySelector`로 실행 → 이스케이프는 Node 측 문자열 조립 단계에서 수행해야 한다(Playwright `locator()` 경로도 동일하게 Node 측 문자열).
- 헬퍼 배치 근거: `e2e/support/`(build-freshness, csspicker-policy, draft, driver-flow, env, inspector, paths, ui `.ts`) — kebab-case·`export const` named export 관례. OS 판별 유틸 `e2e/support/paths.ts:33-34` `isWindowsPlatform`, `:36` `isWindows`, `:42` `isPosixLike`(헬퍼는 OS 분기 없이 항상 이스케이프하므로 사용 불필요).
- 제품 참고 구현(import 불가·변경 금지): `packages/embed/lib/selector/slot-selector.ts:11` `escapeAttr`(따옴표 안 속성 값 `"`·`\` 이스케이프), `packages/embed/lib/document-target/build-unique-selector.ts:22-30`(CSS.escape 우선+폴백), `packages/embed/lib/preview/controller.ts:68-70` `escapeAttributeSelectorToken`.
- 문서: `e2e/cross-os-matrix.md:26`(windows/ui-shadcn `Fail (→ INT-20261218-030506, project-root-candidates)`), `:36`(wsl-hybrid ui-shadcn Pass), `:49`~`:51`(windows 실행 기록·잔여 Fail), `:56`(wsl-hybrid 60/60), `:57`(AC-07 미달 사유).
- 데이터·스키마: 해당 없음(테스트 문자열 조립만 변경).

## 4. 기능 요구사항 (FR-n)
- FR-01: `e2e/support/selector.ts`에 순수 TS 헬퍼 `escapeCssAttrValue(value: string): string`를 `export const`로 추가한다. 큰따옴표로 감싼 CSS 속성 값 안에서 안전하도록 최소 `\` → `\\`, `"` → `\"`를 이스케이프하며, 전역 `CSS`/`CSS.escape`를 참조하지 않는다(Node 런타임에 `CSS` 부재).
- FR-02: `project-root-candidates.spec.ts`의 경로 삽입 4곳(`:129`, `:138`, `:164`, `:172`)이 `stack.workspaceRoot` 대신 `escapeCssAttrValue(stack.workspaceRoot)` 결과를 삽입한다(선택자 문자열 구조·단언 종류·순서는 유지).
- FR-03: `:172`의 `toHaveCount(0)` 단언이 `:164`와 동일한 이스케이프 선택자를 사용해, 해제 후 "존재하던 바인딩 요소가 사라짐"을 실제로 검증한다(미이스케이프로 인한 거짓 통과 해소).
- FR-04: `e2e/` 전수 점검에서 경로 등 백슬래시 포함 가능 값의 CSS 속성 선택자 직접 삽입이 FR-02 4곳 외 0건임을 확인·기록하고, 비경로 5곳은 §2 근거로 무변경 유지한다.
- FR-05: `e2e/cross-os-matrix.md`의 windows ui-shadcn 행(`:26`)과 windows 실행 기록(`:49`~`:51`)을 실측 결과로 갱신한다. single-html은 INT-20261218-030507 소관이므로 AC-07 비주장 문구(`:57`)는 030507 완료 전까지 유지하고 본 intent 항목만 잔여 목록에서 제거한다.

## 5. 비기능 요구사항 (NFR-n)
- NFR-01 (무회귀): WSL 대조군 60/60 Pass 유지, macOS 결과 영향 없음(헬퍼는 POSIX 경로에서 항등 변환).
- NFR-02 (제품 무변경): `packages/*` diff 0건.
- NFR-03 (컨벤션): AGENTS.md §4-3·§4-4·§4-5 — named export, kebab-case 파일명, `e2e` 내 import 관례 준수(기존 `e2e/support/*.ts` import 형태를 따름). UTF-8 No BOM·LF·2-space.
- NFR-04 (정적 검사): `pnpm typecheck:e2e`·`pnpm lint` exit 0.
- 환경·재현(intent 원문): 2026-12-18, HEAD e875c38, Windows 네이티브 E2E 44 passed/16 failed(결정적), WSL 60/60 (공통 — INT-20261217-193005). 최신 실측(INT-20261217-193005 변경 반영 후, `e2e/cross-os-matrix.md:49`): windows 58 passed + 2 failed Exit 1, `--last-failed` 결정적, ui-shadcn 14/15, 잔여 Fail `project-root-candidates.spec.ts:24`·`single-html/document-target.spec.ts:15`. 44/16은 193005 이전 수치, 58/2가 현행 기준선.

## 6. 인터페이스 · 데이터 스키마
- 확정: `export const escapeCssAttrValue = (value: string): string => ...` (`e2e/support/selector.ts`, named export). 계약: 반환값을 `[attr="<여기>"]` 큰따옴표 안에 넣으면 원래 `value`와 정확히 일치하는 속성을 선택한다.
- 확정: 사용처 형태 예 `` `[data-project-root-binding="${escapeCssAttrValue(stack.workspaceRoot)}"]` ``. 동일 선택자가 반복되는 `:164`/`:172`는 지역 상수로 공유할 수 있다(구현 재량, 동작 동일).
- 기각 접근(intent 미해결 질문 답변): 속성 값 필터 기반 locator(`locator(CANDIDATE).filter(...)`/`getAttribute` 비교)는 표준으로 채택하지 않음 — `domClickSelector`가 문자열 선택자만 받는 구조(`e2e/support/inspector.ts:242-246`)라 일관 적용이 어렵다.
- 기각 접근: `CSS.escape` 직접 호출 — `e2e/tsconfig.json` lib에 DOM이 있어 타입은 통과하나 Node 런타임에 `CSS` 없음.

## 7. 예외 · 엣지 케이스
- Windows 경로 `D:\...`: `\`가 모두 `\\`로 변환되어야 한다(누락 시 기존 실패 재발).
- POSIX 경로(WSL·macOS): `\`·`"` 미포함 → 입력과 동일 문자열(항등).
- 값에 `"` 포함: `\"`로 변환(경로에 드물지만 헬퍼 계약상 처리).
- 개행 등 제어 문자: Windows 경로 불가·fixture 경로 미포함 → 처리 대상 아님(최소 범위, 헬퍼 주석에 한정 명시 가능).
- 제품이 속성 값을 경로 원문과 다르게 정규화(구분자 `/` 변환·드라이브 문자 대소문자 등)하는 경우: 이스케이프 후에도 불일치 가능 → Step 1 재현·Step 6 실측에서 확인하고, 발견 시 제품 코드는 변경하지 않고 중단·보고(§9 R-01).
- `:172` 단언: 이스케이프 후에도 `:164`의 `toHaveCount(1)`이 먼저 Pass해야 선택자 유효성이 입증된다(거짓 통과 판정 근거).

## 8. 수용 기준 (AC-n)
- AC-01 (FR-01): `e2e/support/selector.ts`가 `escapeCssAttrValue`를 named export하고 `rg -n "CSS\." e2e/support/selector.ts` 0건(전역 `CSS` 비참조).
- AC-02 (FR-02): `rg -n '="\$\{stack\.workspaceRoot\}"' e2e` 0건이고 `rg -n "escapeCssAttrValue\(stack\.workspaceRoot\)" e2e/tests/ui/project-root-candidates.spec.ts`가 4곳(`:129`·`:138`·`:164`·`:172` 대응 위치, 지역 상수 공유 시 상수 정의 기준)에서 확인된다.
- AC-03 (FR-02·FR-03): Windows 네이티브 `CSSPICKER_E2E_OS=windows`로 ui-shadcn project 15/15 Pass(`project-root-candidates.spec.ts:24` Pass), `:164` `toHaveCount(1)` 통과 후 `:172` `toHaveCount(0)` 통과.
- AC-04 (FR-04): `rg -n '\[[a-z-]+="\$\{' e2e -g '*.ts' -g '!.artifacts/**'` 결과에서 경로 값 삽입이 0건(남는 항목은 §2의 비경로 5곳뿐)임을 기록한다.
- AC-05 (NFR-01): WSL(wsl-hybrid) `pnpm test:e2e` 60 passed / Exit 0.
- AC-06 (NFR-04): `pnpm typecheck:e2e`·`pnpm lint` exit 0.
- AC-07 (NFR-02): `git diff --stat -- packages` 0건, 변경 파일은 `e2e/support/selector.ts`·`e2e/tests/ui/project-root-candidates.spec.ts`·`e2e/cross-os-matrix.md`로 한정.
- AC-08 (FR-05): `e2e/cross-os-matrix.md` windows ui-shadcn 행이 Pass로 갱신되고 실행 기록에 날짜·HEAD·실측 수치가 기재되며, AC-07(3 OS) 비주장 문구는 single-html(→ INT-20261218-030507) 사유로 유지된다.

## 9. 가정과 리스크
- 결정 D-01(intent): 원인 ③(single-html)과 분리해 독립 intent로 등록 — 근거: ④는 테스트 결함, ③은 제품 한계(R-04)로 성격·수정 경계·검증 방식이 다름 / 폐기 대안: ③④를 1건으로 묶음.
- 결정(미해결 질문 답변 2026-12-18): 선택자 값 이스케이프 헬퍼 표준화 + 타 스펙 동일 패턴 점검 포함 / 폐기 대안: 속성 값 필터 기반 locator.
- 가정 A-01: 제품이 `data-project-root-candidate`·`data-project-root-binding` 속성에 `stack.workspaceRoot`와 동일한 경로 문자열을 기록한다(WSL Pass가 POSIX에서의 일치를 방증).
- 가정 A-02: Windows 실패의 첫 지점은 `:131` `toHaveCount(1)`(수신 0)로 추정 — Step 1 재현으로 확인.
- R-01: A-01이 Windows에서 성립하지 않으면(정규화 차이) 이스케이프만으로 해결 불가 → 제품 코드 변경 금지 제약상 중단·보고 후 범위 재판정.
- R-02: Windows clone `D:\e2e\csp-win` HEAD가 e875c38 이후 미갱신일 수 있음 → ff 후 실행, 실측 후 원복.
- R-03: `pnpm lint`의 `node scripts/verify-docs.mjs`가 `cross-os-matrix.md` 형식을 검사할 수 있음 → AC-06에서 함께 확인.
- 환경·재현: §5 환경·재현 줄 참조(원문 수치 44/16·58/2 구분 기재). Windows 검증 환경: clone `D:\e2e\csp-win`(=/mnt/d/e2e/csp-win, Win11 10.0.26300, Node v24.20.0, pnpm 10.26.1) 패치 적용→실행→원복, WSL Ubuntu-24.04 `/home/e2e/e2e/csp-wsl`(user e2e) 회귀.
- 모의 독해: 새 세션은 spec §2·§3(4곳 `경로:라인`·헬퍼 위치)·§6(시그니처)과 plan §2 Step 1~8만으로 재현→구현→검증→문서 갱신을 추가 질문 없이 수행 가능 — 판정: 실행 가능.

| 11범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 반영 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(±0행 재실존 확인) | §2 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 반영 |
| ⑥ 결정 `D-n` | `- D-01:` | §9 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 반영 |
| ⑧ 용어·기각 접근 | `- D-01: … 폐기 대안`·미해결 질문 답변 | §6·§7 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`([x] 1건)·`## 제약` | §9·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 반영 |

## 10. 미해결 질문 (Open questions)
- 없음
