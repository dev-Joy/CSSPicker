# Spec: Extension 빌드 CSS Tailwind v4 유틸리티 미생성 점검·수정 및 구버전 output 정리
- Intent: [INT-20261206-190001](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:00:01+09:00

## 1. 개요
- **배경 및 원 요구**: `docs/intent/_ideas/INBOX.md` `IDEA-20261206-184008`(승격 2026-12-06, 출처: `docs/intent/done/` 검증(2026-12-06) / 관련: `INT-20261206-005537`)에서 제기된 두 가지 과제를 해결한다.
  1. Extension 빌드 CSS에 Tailwind v4 유틸리티(`overflow-wrap:anywhere`, `min-w-0` 등)가 생성되지 않는 문제 점검·수정
  2. 저장소에 커밋된 구버전 `packages/extension/output/chrome-mv3/` 정리 및 `.oxlintrc.json` `ignorePatterns` 정합화
- **사전 조사로 확인된 근본 원인(전제 검증)**:
  - 현재 WXT(`^0.21.5`) + `@tailwindcss/vite`(`^4.3.5`) + `tailwindcss`(`^4.3.5`) 실제 빌드 산출물(`packages/extension/.output/chrome-mv3/assets/sidepanel-CbAFC_lt.css`, 18,327 bytes, mtime `2026-12-06 19:41:23`)에는 `.min-w-0{min-width:0}` 및 `.\[overflow-wrap\:anywhere\]{overflow-wrap:anywhere}`가 **모두 정상 생성**되어 있다.
  - `packages/extension/components/`·`entrypoints/`의 정적 `className="..."` 토큰 92개 전수 대조 결과 누락은 **0건**이다(동적 `className={...}` 21건).
  - 유틸리티 미생성으로 오인된 실제 원인은 커밋 `af1c0a6`(`2026-12-06 17:44:25`)에 실수로 포함된 구버전 비점(`.`) 디렉터리 `packages/extension/output/chrome-mv3/`(추적 파일 8개, mtime `2026-12-06 00:09:36`)이다. 구버전 `packages/extension/output/chrome-mv3/assets/sidepanel-McudfBn0.css`(16,756 bytes)는 `INT-20261206-005537` 적용 이전 산출물이라 `.min-w-0{min-width:0}`만 포함하고 `.\[overflow-wrap\:anywhere\]{overflow-wrap:anywhere}`가 없으며, `packages/extension/output/chrome-mv3/chunks/sidepanel-DQkWe8oU.js`에도 `overflow-wrap:anywhere`가 0건이다(최신 `.output/chrome-mv3/chunks/sidepanel-DIZ1UghM.js`에는 3건).
  - 또한 `INT-20261206-005537` 완료 검증(`docs/intent/done/INT-20261206-005537-sidepanel-long-path-wrap/result.md:24-26`)에 `pnpm build`가 포함되지 않았고, `packages/extension/scripts/verify-manifest.mjs:1-69`는 `../.output/chrome-mv3/manifest.json`(`:5`)만 검증하고 빌드된 sidepanel CSS 유틸리티나 구버전 `output/` 잔존 여부를 검증하지 않아 회귀 가드 공백이 존재한다.
- **목표**: 커밋된 구버전 `packages/extension/output/chrome-mv3/` 8개 파일 및 로컬 잔여를 제거해 `.oxlintrc.json` 정합성(2,494 warnings 해소)을 복원하고, `packages/extension/scripts/verify-manifest.mjs`에 빌드 CSS 유틸리티 검증을 추가해 fresh 빌드에서 Tailwind v4 유틸리티 생성을 상시 보장한다. 현행 빌드·검증 기준은 `outDir: 'output'` 및 `output/chrome-mv3`이며, 구버전 비점 `output/` 미존재 가드는 커밋 `1e006da`에서 제거되어 이 문서의 구현 대상이 아니다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  1. `pnpm --filter @csspicker/extension build`(및 `pnpm build`) fresh 빌드 기준 `packages/extension/.output/chrome-mv3/assets/sidepanel-*.css` 내 `.min-w-0` 및 `overflow-wrap:anywhere` 유틸리티 생성 확인.
  2. 커밋된 구버전 `packages/extension/output/chrome-mv3/` 추적 파일 8개 삭제 및 로컬 미추적 잔여(`packages/extension/output/.DS_Store`, `packages/extension/output/chrome-mv3/.DS_Store`, 빈 디렉터리) 정리.
  3. `packages/extension/scripts/verify-manifest.mjs`에 built sidepanel CSS 유틸리티(`.min-w-0`, `overflow-wrap:anywhere`) 존재 검증을 추가하고 해당 스크립트 실행으로 검증한다(검증 대상 경로는 `output/chrome-mv3`; 구버전 `output/` 미존재 가드는 `1e006da`에서 제거되어 추가하지 않는다).
  4. `.oxlintrc.json:8-19` `ignorePatterns` 정합성 확인(`".output/**"` 유지, 구버전 `output/` 삭제에 따른 `oxlint` 2,494 warnings 해소 검증).
- **Out-of-scope**:
  - `INT-20261206-005537`(done)에서 완료된 사이드패널 컴포넌트(`QueueItemRow.tsx`, `EditPanel.tsx`, `ScopeSelector.tsx`)의 Tailwind 클래스 적용 재작업.
  - 정상 동작이 확인된 `packages/extension/wxt.config.ts`, `packages/extension/entrypoints/sidepanel/style.css`의 불필요한 설정 변경.
  - `packages/shared`, `packages/daemon`, `packages/mcp-server` 소스 코드 및 공유 계약 스키마 변경.
  - 루트 `.gitignore`의 범용 `output` 패턴 추가(WXT 공식 출력은 `.output`이며 `.gitignore:17`에 이미 등록됨).
  - 신규 외부 오픈소스 라이브러리·도구 도입.

## 3. 영향 시스템 · 모듈 · 데이터
- **삭제 대상 (커밋 `af1c0a6` 추적 파일 8개 + 로컬 잔여)**:
  - `packages/extension/output/chrome-mv3/assets/sidepanel-McudfBn0.css`
  - `packages/extension/output/chrome-mv3/background.js`
  - `packages/extension/output/chrome-mv3/chunks/sidepanel-DQkWe8oU.js`
  - `packages/extension/output/chrome-mv3/content-scripts/content.js`
  - `packages/extension/output/chrome-mv3/content-scripts/main-world.js`
  - `packages/extension/output/chrome-mv3/content-scripts/pair.js`
  - `packages/extension/output/chrome-mv3/manifest.json`
  - `packages/extension/output/chrome-mv3/sidepanel.html`
  - 로컬 미추적 잔여: `packages/extension/output/.DS_Store`, `packages/extension/output/chrome-mv3/.DS_Store` (`.gitignore:27`)
- **수정 대상 (회귀 가드)**:
  - `packages/extension/scripts/verify-manifest.mjs:1-69` — 현재 `../.output/chrome-mv3/manifest.json`(`:5`)과 수동 `../manifest.json`(`:9-11`)만 검증. built sidepanel CSS 유틸리티 검증 및 `../output` 미존재 검증 추가 대상.
- **검증·참조 대상 (수정 없음, 현행 기준 확인)**:
  - `packages/extension/package.json:1-27` — `"@csspicker/extension"`(`:2`), `"0.1.0"`(`:3`), `"build": "wxt build && node scripts/verify-manifest.mjs"`(`:8`), `"typecheck": "wxt prepare && tsc --noEmit"`(`:9`), `"test": "vitest run"`(`:10`), `"@tailwindcss/vite": "^4.3.5"`(`:19`), `"tailwindcss": "^4.3.5"`(`:24`), `"wxt": "^0.21.5"`(`:25`).
  - `packages/extension/wxt.config.ts:1-17` — `import tailwindcss from '@tailwindcss/vite';`(`:1`), `modules: ['@wxt-dev/module-react']`(`:8`), `vite: () => ({ plugins: [tailwindcss()], })`(`:14-16`), `outDir` 미지정(WXT 기본 `.output`).
  - `packages/extension/entrypoints/sidepanel/style.css:1` (`@import 'tailwindcss';`), `packages/extension/entrypoints/sidepanel/main.tsx:4` (`import './style.css';`).
  - Tailwind 유틸리티 사용처(무변경 확인 대상):
    - `packages/extension/components/QueueItemRow.tsx:56` (`min-w-0`), `:77` (`[overflow-wrap:anywhere]`)
    - `packages/extension/components/EditPanel.tsx:75` (`[overflow-wrap:anywhere]`)
    - `packages/extension/components/ScopeSelector.tsx:69` (`min-w-0`), `:88` (`min-w-0`), `:93` (`[overflow-wrap:anywhere]`)
    - `packages/extension/components/DeclarationRow.tsx:59` (`min-w-0`)
  - `.oxlintrc.json:8-19` — `ignorePatterns`: `"dist/**"`(`:9`), `"build/**"`(`:10`), `".wxt/**"`(`:11`), `".output/**"`(`:12`), `"coverage/**"`(`:13`), `"node_modules/**"`(`:14`), `"examples/**"`(`:15`), `"e2e/.artifacts/**"`(`:16`), `"test-results/**"`(`:17`), `"playwright-report/**"`(`:18`).
  - `.gitignore:16-17` — `.wxt`(`:16`), `.output`(`:17`) 등록 확인.
  - `.output/chrome-mv3` 참조처(영향 없음 확인): `packages/extension/scripts/verify-manifest.mjs:5`, `e2e/support/paths.ts:12`, `README.md:44,133` (`packages/extension/output/chrome-mv3` 코드·문서 참조 0건).
  - 루트 `package.json:1-37` — `"csspicker"`(`:2`), `"0.1.34"`(`:3`), `"packageManager": "pnpm@10.26.1"`(`:6`), `"node": ">=22.12"`(`:8`), `"lint": "oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs"`(`:11`), `"format:check": "oxfmt --check packages scripts"`(`:15`), `"typecheck": "pnpm -r typecheck"`(`:16`), `"test": "pnpm -r test"`(`:17`), `"build": "pnpm -r build"`(`:18`), `"oxfmt": "^0.81.0"`(`:31`), `"oxlint": "^1.96.0"`(`:32`), `"typescript": "^6.0.3"`(`:33`), `"vitest": "^5.1.2"`(`:34`).
  - `packages/extension/vitest.config.ts:13-20` — `environment: 'happy-dom'`, 87개 테스트 파일.
  - 관련 선행 완료 문서: `docs/intent/done/INT-20261206-005537-sidepanel-long-path-wrap/result.md:4-18,24-26`.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (Fresh 빌드 Tailwind v4 유틸리티 생성 확인)**: `pnpm --filter @csspicker/extension build`(또는 `pnpm build`) 실행 시 생성되는 `packages/extension/.output/chrome-mv3/assets/sidepanel-*.css`에 `.min-w-0{min-width:0}` 및 `.\[overflow-wrap\:anywhere\]{overflow-wrap:anywhere}` 유틸리티가 정상 생성됨을 확인한다. 결함이 없으므로 `wxt.config.ts`·`entrypoints/sidepanel/style.css`·사이드패널 컴포넌트 소스는 변경하지 않는다.
- **FR-2 (구버전 `packages/extension/output/chrome-mv3/` 완전 정리)**: git에 추적된 `packages/extension/output/chrome-mv3/` 하위 8개 파일을 저장소에서 삭제하고, 로컬 미추적 `.DS_Store` 파일 및 빈 `packages/extension/output/` 디렉터리를 정리한다.
- **FR-3 (`verify-manifest.mjs` 회귀 가드 확장)**: `packages/extension/scripts/verify-manifest.mjs`의 검증 항목에 아래 3가지를 추가한다.
  1. 구버전 비점 디렉터리 `packages/extension/output` 미존재 확인(존재 시 실패 목록에 기록).
  2. `packages/extension/.output/chrome-mv3/sidepanel.html`에서 참조하는 `assets/sidepanel-*.css` 파일의 존재 및 비어 있지 않음 확인.
  3. 해당 built sidepanel CSS에 필수 Tailwind v4 유틸리티 규칙(`.min-w-0` → `min-width:0`, `.\[overflow-wrap\:anywhere\]` → `overflow-wrap:anywhere`)이 포함되어 있는지 확인(누락 시 실패 목록에 기록하고 `process.exit(1)` 종료).
- **FR-4 (`.oxlintrc.json` 정합성 확인 및 린트 경고 해소)**: `packages/extension/output/chrome-mv3/` 삭제 후 `.oxlintrc.json:8-19` `ignorePatterns`의 `".output/**"`(`:12`)가 WXT 실제 출력 경로와 정합함을 확인하고(불필요한 `"output/**"` 추가 금지), `pnpm exec oxlint` 및 `pnpm lint` 실행 시 구버전 minified JS 기인 경고 2,494건이 0건으로 해소되고 exit 0으로 통과함을 확인한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (최소 변경 · Surgical Changes)**: `AGENTS.md §3`에 따라 요청 범위 외 기존 컴포넌트·설정·타 패키지(`shared`·`daemon`·`mcp-server`)를 수정하지 않으며, 신규 외부 의존성을 도입하지 않는다(`THIRD_PARTY_NOTICES.md` 변경 불필요).
- **NFR-2 (인코딩 · 줄바꿈 · 포맷)**: `AGENTS.md §2`에 따라 수정·신규 텍스트 파일은 UTF-8(No BOM), 순수 LF, 파일 끝 개행, 2-space 들여쓰기를 준수하고 `pnpm format:check`를 통과한다.
- **NFR-3 (검증 스크립트 실행 환경·성능)**: `packages/extension/scripts/verify-manifest.mjs`는 Node `>=22.12` 내장 모듈(`node:fs`, `node:path`, `node:url`)만 사용하며 외부 패키지 의존 없이 기존 `pnpm --filter @csspicker/extension build` 파이프라인 내에서 수십 ms 이내에 결정적으로 완료되어야 한다.
- **NFR-4 (환경 기준선 호환)**: 루트 `package.json` 기준 `pnpm@10.26.1`, `node >=22.12`, `oxlint ^1.96.0`, `oxfmt ^0.81.0`, `vitest ^5.1.2`, `wxt ^0.21.5`, `tailwindcss ^4.3.5` 환경에서 추가 설치 없이 동작한다.

## 6. 인터페이스 · 데이터 스키마
- **외부 API / 공유 계약 변경**: `(해당 사항 없음)` — `@csspicker/shared` 스키마 및 데몬·MCP·Extension 간 프로토콜 변경 없음.
- **확정 CLI 검증 스크립트 계약 (`packages/extension/scripts/verify-manifest.mjs`)**:
  - **입력**: `packages/extension/.output/chrome-mv3/manifest.json`, `packages/extension/.output/chrome-mv3/sidepanel.html`, `sidepanel.html` 내 `<link ... href="...">`가 가리키는 `assets/sidepanel-*.css`, 패키지 루트 `packages/extension/output` 존재 여부.
  - **성공 출력**: 표준출력 `[verify-manifest] ok`, 종료 코드 `0`.
  - **실패 출력**: 실패 항목별 표준에러 `[verify-manifest] <사유>`, 종료 코드 `1`.
  - **CSS 유틸리티 판정 규칙(확정)**: built sidepanel CSS 본문에 `.min-w-0{min-width:0}`(또는 공백 허용 정규식 `/\.min-w-0\s*\{\s*min-width:\s*0\b/`)과 `.\[overflow-wrap\:anywhere\]{overflow-wrap:anywhere}`(또는 공백 허용 정규식 `/\.\\\[overflow-wrap\\:anywhere\\\]\s*\{\s*overflow-wrap:\s*anywhere\b/`)가 모두 존재해야 통과한다.

## 7. 예외 · 엣지 케이스
- **E-1 (CSS 해시 파일명 변동)**: WXT/Vite 빌드 시 `sidepanel-<hash>.css`의 해시는 변경될 수 있으므로 특정 해시(`sidepanel-CbAFC_lt.css`)를 하드코딩하지 않고 `sidepanel.html`의 stylesheet `<link>` `href`를 파싱해 실제 경로를 해석한다.
- **E-2 (`sidepanel.html` 부재 또는 CSS `<link>` 미발견)**: `sidepanel.html`이 없거나 `<link rel="stylesheet" ... href="...">`가 추출되지 않거나 참조 대상 CSS 파일이 존재하지 않으면 즉시 `failures`에 명확한 사유를 추가하고 exit 1로 종료한다.
- **E-3 (CSS 포맷/미니파이 공백 차이)**: Tailwind v4 / Vite 빌드 출력의 공백 유무 변화에 견고하도록 고정 문자열 완전 일치 대신 공백 허용 정규식으로 셀렉터+선언을 검증한다.
- **E-4 (로컬 미추적 `.DS_Store` 잔존)**: macOS 환경에서 `git rm -r packages/extension/output/chrome-mv3` 수행 후에도 미추적 `.DS_Store` 때문에 `packages/extension/output/` 빈 디렉터리가 남을 수 있으므로, 잔여 `.DS_Store`와 `packages/extension/output/` 디렉터리를 함께 제거해 `verify-manifest.mjs`의 `output/` 부재 검증이 실패하지 않도록 한다.
- **E-5 (신규 `verify-docs` / `verify-invariants` 영향)**: `pnpm lint`는 `oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`를 순차 실행한다. 기준선(`verify-invariants.mjs` → `OK (위반 0건)`, `verify-docs.mjs` → `r1=0 r2=0 r3=0 r4=0 r5=0 draft=15`, exit 0)이 깨지지 않도록 `packages/extension/scripts/verify-manifest.mjs` 수정 시 `oxlint`·`oxfmt` 규칙을 준수한다.

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1)**: `pnpm --filter @csspicker/extension build`가 exit 0으로 통과하고, 생성된 `packages/extension/.output/chrome-mv3/assets/sidepanel-*.css`에 `.min-w-0{min-width:0}` 및 `.\[overflow-wrap\:anywhere\]{overflow-wrap:anywhere}`가 모두 존재한다.
- **AC-2 (FR-2)**: `git ls-files packages/extension/output` 출력이 0건이며, 작업 트리에 `packages/extension/output` 디렉터리가 존재하지 않는다.
- **AC-3 (FR-3)**: `packages/extension/scripts/verify-manifest.mjs`가 ① `packages/extension/output` 미존재 ② `sidepanel.html` 참조 CSS 존재 ③ `.min-w-0` 및 `overflow-wrap:anywhere` 유틸리티 존재를 검증하며, 정상 빌드 시 `[verify-manifest] ok`(exit 0)를 출력하고 누락/잔존 결함 조건(단위 테스트 또는 임시 네거티브 검증)에서는 실패 메시지 출력 후 exit 1로 종료한다.
- **AC-4 (FR-4)**: `.oxlintrc.json:8-19`에 `".output/**"`가 유지되고 불필요한 `"output/**"` 예외가 추가되지 않으며, `pnpm lint`(`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`) 실행 시 `oxlint` 0 errors·구버전 `output/chrome-mv3` 기인 2,494 warnings가 0건으로 해소되고 전체 exit 0으로 통과한다.
- **AC-5 (회귀·최소 변경)**: `pnpm --filter @csspicker/extension test`(87+ files), `pnpm typecheck`, `pnpm format:check`, `pnpm build`가 모두 exit 0으로 통과하고, `packages/extension/components/{QueueItemRow,EditPanel,ScopeSelector}.tsx` 및 `packages/shared/`에 diff가 0건이다.

## 9. 가정과 리스크
- **가정**:
  - `zAgent-researcher`가 확인한 대로 `packages/extension/.output/chrome-mv3/assets/sidepanel-CbAFC_lt.css`(18,327 bytes)의 유틸리티 생성 정상 동작은 clean rebuild에서도 재현된다.
  - `packages/extension/output/chrome-mv3/`는 커밋 `af1c0a6`에 실수 포함된 구버전 산출물이며 코드·문서 어디에서도 참조하지 않으므로(참조 0건) 삭제해도 기능·E2E(`e2e/support/paths.ts:12`는 `.output/chrome-mv3` 사용)에 영향이 없다.
  - `D-01`(INBOX 승격 — IDEA 1건 = 1 intent, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` 원칙, 폐기 대안: 없음)에 따라 본 intent 단독으로 완결한다.
- **리스크 및 대응**:
  - **R-1 (clean build 시 Tailwind v4 스캔 누락 가능성)**: 현재 `.output`이 캐시 상태일 가능성을 배제하기 위해 구현 단계에서 `.output` 제거 후 clean `pnpm --filter @csspicker/extension build`를 실행해 유틸리티 생성을 재확인한다. 만약 clean build에서 누락이 재현되면 즉시 원인(`@source` 경로 등)을 추가 수정하도록 `zAgent-code-planner`로 회귀한다.
  - **R-2 (`verify-manifest.mjs`의 `sidepanel.html` 파싱 취약성)**: WXT가 `<link rel="stylesheet" crossorigin href="/assets/sidepanel-xxx.css">`처럼 속성 순서나 선행 `/`를 달리 생성할 수 있으므로, `sidepanel.html` 내 `.css` `<link>` href 추출 시 속성 순서와 선행 `/`를 모두 허용한다.
  - **R-3 (`verify-manifest.mjs` 변경이 `oxlint`/`oxfmt`에 걸릴 가능성)**: `packages/extension/scripts/`는 `oxlint`·`oxfmt packages scripts` 검사 대상이므로 구현 후 `pnpm lint`와 `pnpm format:check`로 확인한다.

### 11범주 인계 대조표 (`intent.md` → `spec.md` · `plan.md`)
| 범주 | intent.md 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (`IDEA-20261206-184008`, `INBOX.md`, 승격 `2026-12-06`, `docs/intent/done/` 검증, 관련 `INT-20261206-005537`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (Tailwind v4 유틸리티 미생성 의심, 구버전 `packages/extension/output/chrome-mv3/` 커밋, `.oxlintrc.json` 연관, 사이드패널 사용자·유지보수자 영향) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (유틸리티 생성 보장, 구버전 `output/chrome-mv3/` 정리, `.oxlintrc.json` 정합) | §4(FR-1~4)·§8(AC-1~5) | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` (`INT-20261206-005537`, `packages/extension/output/chrome-mv3/`, `.oxlintrc.json` + researcher 검증 `경로:라인`) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`AGENTS.md §1` `pnpm lint`/`pnpm build`, `§3` Surgical Changes/`THIRD_PARTY_NOTICES.md`, UTF-8 No BOM·LF) | §5(NFR-1~4)·§7(E-5) | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (INBOX 승격 1건=1 intent, 근거·폐기 대안 없음) | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`INT-20261206-005537` 완료·재작업 제외, 유틸리티 미생성 원인 미확정 → 사전 조사로 확정) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` 폐기 대안 없음 + `.output` vs 비점 `output` 구분, `"output/**"` ignorePatterns 추가 기각 | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (intent 원문 `(해당 사항 없음)` — 출처 `docs/intent/done/` 검증(2026-12-06) + researcher 실측 환경·수치 보강) | §5(NFR-4)·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`- 없음`)·`## 제약` + 사전 조사 기반 가정(clean rebuild 재확인 등) | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`pnpm build` 후 CSS 확인 → 원인 점검 → specplan → 수정 및 `output/chrome-mv3/`·`.oxlintrc.json` 정리) | §1·§9(모의 독해) | §3·§6 | 통과 |

### 인계 충실성 3종 검증
- **① `경로:라인` ±0행 재실존**: 본 명세에 인용한 모든 파일·라인(`packages/extension/package.json:1-27`, `packages/extension/wxt.config.ts:1-17`, `packages/extension/entrypoints/sidepanel/style.css:1`, `packages/extension/entrypoints/sidepanel/main.tsx:4`, `packages/extension/scripts/verify-manifest.mjs:1-69`, `packages/extension/components/QueueItemRow.tsx:56,77`, `packages/extension/components/EditPanel.tsx:75`, `packages/extension/components/ScopeSelector.tsx:69,88,93`, `packages/extension/components/DeclarationRow.tsx:59`, `packages/extension/vitest.config.ts:13-20`, `.oxlintrc.json:8-19`, `.gitignore:16-17,27`, `package.json:1-37`, `e2e/support/paths.ts:12`, `docs/intent/done/INT-20261206-005537-sidepanel-long-path-wrap/result.md:4-18,24-26`)을 실제 파일에서 ±0행 재확인 완료.
- **② 원문 보존**: `IDEA-20261206-184008`, `INT-20261206-005537`, 커밋 `af1c0a6`, 추적 파일 8개, 18,327 bytes / 16,756 bytes, 정적 토큰 92개(누락 0건)·동적 21건, `oxlint` 2,494 warnings / 0 errors, `pnpm@10.26.1`, `node >=22.12`, `@tailwindcss/vite ^4.3.5`, `tailwindcss ^4.3.5`, `wxt ^0.21.5`, `oxlint ^1.96.0`, `oxfmt ^0.81.0`, `vitest ^5.1.2`, 명령(`pnpm lint`, `pnpm build`, `pnpm format:check`, `pnpm typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm --filter @csspicker/extension test`)을 변형 없이 원문 보존 완료.
- **③ 새 세션 모의 독해 판정**: 통과 — 새 세션이 본 `spec.md`와 `plan.md`만으로 구버전 `packages/extension/output/chrome-mv3/` 삭제, `verify-manifest.mjs` 회귀 가드 추가, clean build·`pnpm lint`·테스트 검증까지 추가 질문 없이 즉시 실행 가능함.

## 10. 미해결 질문 (Open questions)
- 없음

## 개정 이력
- 2026-12-07: §1 목표·§2 In-scope 3번째 항목 정정 — 커밋 `1e006da`에서 빌드 출력 경로가 `.output` → `output`으로 바뀌고 `verify-manifest`의 구버전 `output/` 미존재 가드가 제거된 의도된 변경을 반영(근거: `1e006da`).
