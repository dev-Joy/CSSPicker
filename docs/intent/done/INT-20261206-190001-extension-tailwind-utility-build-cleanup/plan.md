# Plan: Extension 빌드 CSS Tailwind v4 유틸리티 미생성 점검·수정 및 구버전 output 정리
- Intent: [INT-20261206-190001](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:00:01+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 2 (Standard)**
- **산정 근거**:
  - 저장소 추적 파일 8개 삭제(`packages/extension/output/chrome-mv3/**`) + 빌드 검증 스크립트 수정(`packages/extension/scripts/verify-manifest.mjs`) + 단위 테스트/검증 보강으로 변경 파일 수가 3개를 초과한다.
  - FR 4건 + AC 5건(합계 9건)으로 Tier 1 단순 수정 범위를 초과하지만, 아키텍처 변경·공유 계약(`@csspicker/shared`) 변경·런타임 UI 로직 변경이 없는 단일 패키지(`@csspicker/extension`) 및 루트 린트 정합성 범위이므로 Tier 3에는 해당하지 않는다.
  - 만약 Step 2의 clean build에서 Tailwind v4 유틸리티 미생성이 재현되어 빌드 설정(`wxt.config.ts`·`style.css`) 수정이 필요해지면 `zAgent-code-planner`로 회귀해 계획을 갱신한다.

## 2. 실행 순서 (Steps)

### Step 1: 구버전 `packages/extension/output/chrome-mv3/` 삭제 및 로컬 잔여 정리 (FR-2)
- **작업**:
  - 커밋 `af1c0a6`에 추적된 `packages/extension/output/chrome-mv3/` 하위 8개 파일을 git에서 제거한다(`git rm -r packages/extension/output/chrome-mv3`).
  - 로컬 미추적 잔여(`packages/extension/output/.DS_Store`, `packages/extension/output/chrome-mv3/.DS_Store`)와 빈 `packages/extension/output/` 디렉터리를 제거한다.
- **검증**: `git ls-files packages/extension/output` 결과 0건, 작업 트리에 `packages/extension/output` 부재 확인.
- **롤백**: `git checkout HEAD -- packages/extension/output/chrome-mv3`

### Step 2: Clean 빌드 기준 Tailwind v4 유틸리티 생성 재확인 (FR-1)
- **작업**:
  - 기존 캐시 영향을 배제하기 위해 `packages/extension/.output`을 정리한 뒤 `pnpm --filter @csspicker/extension build`를 실행한다.
  - 생성된 `packages/extension/.output/chrome-mv3/assets/sidepanel-*.css`에서 `.min-w-0{min-width:0}` 및 `.\[overflow-wrap\:anywhere\]{overflow-wrap:anywhere}` 존재를 확인한다.
  - 정상 생성 시 `wxt.config.ts`·`entrypoints/sidepanel/style.css`·사이드패널 컴포넌트 소스는 무변경으로 유지한다(만약 누락 발견 시 즉시 중단하고 `zAgent-code-planner`로 회귀).
- **검증**: `pnpm --filter @csspicker/extension build` exit 0 및 built sidepanel CSS 내 두 유틸리티 매칭 확인.
- **롤백**: 변경 파일 없음(산출물 `.output/`은 `.gitignore:17` 대상).

### Step 3: `packages/extension/scripts/verify-manifest.mjs` 회귀 가드 추가 (FR-3)
- **작업**:
  - `packages/extension/scripts/verify-manifest.mjs:1-69`에 다음 검증을 추가한다(Node 내장 모듈만 사용, UTF-8 No BOM·LF·2-space 준수):
    1. `packages/extension/output` 디렉터리(구버전 비점 출력) 미존재 검증 — 존재 시 `failures`에 기록.
    2. `packages/extension/.output/chrome-mv3/sidepanel.html` 존재 및 stylesheet `<link>` `href` 추출(속성 순서·선행 `/` 허용) → 대상 `assets/sidepanel-*.css` 존재·비어 있지 않음 검증.
    3. 대상 CSS 본문에 `.min-w-0`(`min-width:0`)과 `.\[overflow-wrap\:anywhere\]`(`overflow-wrap:anywhere`) 규칙 존재 검증(공백 허용 정규식).
  - 필요 시 검증 로직을 테스트 가능한 순수 헬퍼로 분리하거나 스크립트 네거티브 케이스(유틸리티 누락/`output/` 존재)로 실패 시 exit 1 동작을 입증한다.
- **검증**: `pnpm --filter @csspicker/extension build` 실행 시 `[verify-manifest] ok`(exit 0) 확인 + 네거티브 케이스 exit 1 확인.
- **롤백**: `git checkout HEAD -- packages/extension/scripts/verify-manifest.mjs`

### Step 4: `.oxlintrc.json` 정합성 확인 및 전체 검증 게이트 실행 (FR-4, AC-1~AC-5)
- **작업**:
  - `.oxlintrc.json:8-19`에 `".output/**"`가 유지되고 불필요한 `"output/**"`가 없는지 확인한다(수정 불필요 확인).
  - 아래 검증 명령을 순차 실행해 모두 exit 0 및 무결성 통과를 확인한다:
    - `pnpm lint` (`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs` — `oxlint` 0 errors, 구버전 `output/chrome-mv3` 기인 2,494 warnings 0건 해소)
    - `pnpm format:check` (`oxfmt --check packages scripts`)
    - `pnpm typecheck` (`pnpm -r typecheck`)
    - `pnpm --filter @csspicker/extension test` (87+ test files 통과)
    - `pnpm build` (`pnpm -r build` — `verify-manifest.mjs` 포함)
  - `git diff --stat`으로 `packages/extension/components/{QueueItemRow,EditPanel,ScopeSelector}.tsx` 및 `packages/shared/` diff 0건을 확인한다.
- **검증**: 모든 명령 exit 0, `git ls-files packages/extension/output` 0건, 범위 외 diff 0건.
- **롤백**: 개별 Step 롤백 적용.

## 3. Intent 태스크 매핑
- `intent.md` 현재 상태: `T-01 [P2] (착수 시 분해 예정)` (아직 세부 태스크 미분해).
- 착수(`planned` → `active`) 시 권장 태스크 매핑:
  - `T-01` → Step 1 (구버전 `packages/extension/output/chrome-mv3/` 추적 파일 8개 삭제 및 로컬 잔여 정리)
  - `T-02` → Step 2 (clean build 기준 `sidepanel-*.css` Tailwind v4 유틸리티 생성 재확인)
  - `T-03` → Step 3 (`packages/extension/scripts/verify-manifest.mjs` CSS 유틸리티 및 `output/` 부재 회귀 가드 추가·네거티브 검증)
  - `T-04` → Step 4 (`.oxlintrc.json` 정합성 확인 및 `pnpm lint`·`format:check`·`typecheck`·`test`·`build` 전체 검증)

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 미충족 저위험 조건 ①(변경 파일 >3개)·③(FR+AC >3건) / 방식: 1-pass
- **필수 통과 명령 (`zAgent-code-tester` 실행)**:
  1. `git ls-files packages/extension/output` → 출력 0건 및 디렉터리 미존재 확인
  2. `pnpm --filter @csspicker/extension build` → exit 0 (`[verify-manifest] ok` 포함) + built `sidepanel-*.css` 내 `.min-w-0{min-width:0}`·`.\[overflow-wrap\:anywhere\]{overflow-wrap:anywhere}` 확인
  3. `verify-manifest.mjs` 네거티브 검증(유틸리티 누락 및 `output/` 존재 시 exit 1)
  4. `pnpm lint` → exit 0 (`oxlint` 0 errors, 구버전 `output/chrome-mv3` 기인 2,494 warnings 0건, `verify-invariants` OK, `verify-docs` exit 0)
  5. `pnpm format:check` → exit 0
  6. `pnpm typecheck` → exit 0
  7. `pnpm --filter @csspicker/extension test` → exit 0 (87+ files)
  8. `pnpm build` → exit 0
- **브라우저 검증**: 런타임 UI 컴포넌트·스타일 로직 변경이 없으므로 생략 가능(단, Step 2에서 유틸리티 누락이 재현되어 설정/스타일 수정으로 전환될 경우 F-E 브라우저 검증 추가).
- **정합성 검증**: `zAgent-conformance-reviewer` 1-pass 실행 후 `PASS` 또는 비차단 근거 1줄 포함 `PASS_WITH_NOTES` 획득.

## 5. 리스크 · 파급
- **구버전 파일 삭제 파급**: `packages/extension/output/chrome-mv3/`는 코드·문서·E2E 참조 0건(`e2e/support/paths.ts:12`, `packages/extension/scripts/verify-manifest.mjs:5`, `README.md:44,133` 모두 `.output/chrome-mv3` 참조)이므로 삭제 파급 없음.
- **Clean build 반전 리스크**: 사전 조사에서 `.output/chrome-mv3/assets/sidepanel-CbAFC_lt.css`에 두 유틸리티가 정상 생성됨을 확인했으나, Step 2에서 clean rebuild로 최종 확정한다. 만약 누락 시 `wxt.config.ts`·`style.css` 원인 분석으로 즉시 피벗(`zAgent-code-planner` 회귀).
- **`.oxlintrc.json` / `.gitignore` 과잉 수정 리스크**: 구버전 `output/` 디렉터리를 제거하면 `.oxlintrc.json:12` `".output/**"`와 `.gitignore:17` `.output`만으로 완전 정합하므로, 불필요한 `"output/**"` 예외를 추가하지 않아 향후 잘못된 비점 출력 디렉터리 커밋을 오히려 조기 탐지할 수 있다.
- **인코딩·포맷 제약**: `AGENTS.md §2`·`§3`에 따라 수정 파일은 UTF-8 No BOM·순수 LF·2-space 유지, `INT-20261206-005537` 완료 컴포넌트 및 `packages/shared` 무변경 유지.

## 6. 실행 흐름
```mermaid
flowchart TD
    S1["Step 1: 구버전 packages/extension/output/chrome-mv3/ 8개 파일 삭제 및 로컬 잔여 정리"] --> S2["Step 2: Clean 빌드 후 .output/chrome-mv3/assets/sidepanel-*.css 유틸리티 생성 확인"]
    S2 --> C1{"min-w-0 및 overflow-wrap:anywhere 생성?"}
    C1 -- "예 (정상)" --> S3["Step 3: verify-manifest.mjs에 CSS 유틸리티 및 output/ 부재 회귀 가드 추가"]
    C1 -- "아니오 (누락 재현)" --> R1["zAgent-code-planner 회귀: Tailwind v4 스캔/설정 원인 수정"]
    R1 --> S3
    S3 --> S4["Step 4: .oxlintrc.json 정합성 확인 및 lint / format:check / typecheck / test / build 실행"]
    S4 --> V1["zAgent-conformance-reviewer 1-pass 정합성 검증 (조건부-실행)"]
    V1 --> DONE["완료 보고"]
```
