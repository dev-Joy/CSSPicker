# Plan: pnpm format:check 기존 위반 23개 파일 일괄 정리
- Intent: [INT-20261216-231234](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T23:12:34+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 기계적 포맷 변경(로직 영향 0 기대)이나 23개 파일·4개 모듈(cli/daemon/embed/scripts)에 걸침.
- 교차 검증: zAgent-code-planner가 설계 시 재산정 가능(실제 diff 기준 zAgent-code-tester 교차 검증 포함).
- 하드 게이트 후보: `scripts/verify-invariants.test.mjs`가 `[배포·계약 자산 경로]` `scripts/` 하위 실행 스크립트에 해당 → §4 `필수(하드)`.

## 2. 실행 순서 (Steps)
- **Step 1 — 사전 점검·재측정** (FR-01, E-01·E-02)
  - `git status --short -- packages scripts` 출력이 비어 있는지 확인(비어 있지 않으면 중단·보고).
  - 기준 목록 기록: `pnpm -s format:check 2>&1 | grep -E '^(packages|scripts)/' | sed 's/ (.*$//' | sort > "${TMPDIR:-/tmp}/fmt-baseline.txt"` (저장소 외부 경로).
  - 파일 수·23개(spec §3 목록) 대비 증감 기록. 2026-12-16 기준값: HEAD `bf6d914`, "Format issues found in above 23 files."
  - 검증: 기준 목록 파일 수 ≥ 1. 롤백: 해당 없음(쓰기 0).
- **Step 2 — 포맷 적용** (FR-02)
  - 루트에서 `pnpm format` (= `oxfmt packages scripts`) 실행. 수동 편집 금지.
  - 검증: `pnpm format:check` exit 0. 롤백: `git checkout -- <files>` (또는 `git checkout -- packages scripts`).
- **Step 3 — 변경 파일 목록 대조** (FR-03, AC-03·AC-05·AC-06)
  - `git diff --name-only -- packages scripts | sort | diff - "${TMPDIR:-/tmp}/fmt-baseline.txt"` → exit 0(완전 일치).
  - `git status --short`로 그 외 경로 변경 0 확인(사전 존재하던 `docs/intent/` 변경은 커밋 대상 제외).
  - `git diff --stat -- packages scripts` 기록.
  - 포맷 외 변경 점검: `git diff -w --ignore-blank-lines --stat -- packages scripts`로 공백 외 변경 파일을 추린 뒤 `git diff -w --ignore-blank-lines -- packages scripts` hunk가 따옴표·쉼표·괄호·세미콜론·줄 결합/분리 등 포맷 토큰뿐인지 확인.
  - 멱등성: `pnpm format` 재실행 후 `git diff --stat` 변화 없음.
  - 롤백: 목록 외 파일 변경 시 해당 파일 `git checkout -- <file>` 후 원인 보고.
- **Step 4 — 검증 명령** (FR-04, AC-02·AC-04)
  - `pnpm format:check` / `pnpm typecheck` / `pnpm test` / `pnpm test:scripts` / `pnpm --filter @csspicker/embed build` — 모두 exit 0.
  - `pnpm lint` — 착수 전 baseline 실패 2건(승인 예외: ① `oxlint` warning 1건 `packages/embed/components/RangeInput.test.tsx:98:18` `no-setter-return`·② `verify-docs.mjs` 실패 4건 `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/spec.md` 97·105·113·139행 `[no-line-ref]`, 모두 diff 밖) 외 포맷 기인 신규 실패 0, `lint:invariants` 18/18·`verify-invariants` 위반 0 통과.
  - 실패 시: 포맷 커밋 보류, 실패 명령·원인 보고(포맷 외 로직 수정 금지 — spec §7 E-03·E-05). 단 `pnpm lint`의 승인된 baseline 예외 2건은 제외하고 신규 실패 기준으로 판정. 롤백: `git checkout -- <files>`.
- **Step 5 — 포맷 전용 별도 커밋** (FR-05, AC-06)
  - 기준 목록 파일만 스테이징(`git add -- $(cat "${TMPDIR:-/tmp}/fmt-baseline.txt")`) 후 포맷 전용 커밋 1건(다른 변경 혼합 금지). 커밋은 사용자 지시 시 수행.
  - 검증: `git show --stat HEAD` 파일 목록 = 기준 목록. 롤백: 미푸시 상태에서 `git reset --soft HEAD~1` 후 재확인, 또는 `git revert <hash>`.

## 3. Intent 태스크 매핑
- `T-01`~`T-05` [P2]로 분해 완료(현행 상태: `T-01`~`T-04` `[x]`, `T-05` `[ ]` — 사용자 커밋 지시 대기):
  - `T-01 [x]` → Step 1(사전 점검·재측정) / `T-02 [x]` → Step 2(포맷 적용) / `T-03 [x]` → Step 3(목록 대조·멱등성) / `T-04 [x]` → Step 4(검증 — 기존 lint 실패 2건은 승인된 baseline 예외) / `T-05 [ ]` → Step 5(포맷 전용 별도 커밋).

## 4. 검증 계획 (DoD)
- `pnpm format:check` exit 0 (`package.json:18`).
- `pnpm typecheck` exit 0 (`package.json:19` `"typecheck": "pnpm -r typecheck",`).
- `pnpm test` exit 0 (`package.json:20` `"test": "pnpm -r test",` — cli/daemon/embed `vitest run`).
- `pnpm test:scripts` exit 0 (`package.json:21`, `scripts/verify-invariants.test.mjs` 포함).
- `pnpm lint`는 착수 전 baseline 실패 2건(승인 예외: ① `oxlint` warning 1건 `packages/embed/components/RangeInput.test.tsx:98:18` `no-setter-return`·② `verify-docs.mjs` 실패 4건 `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/spec.md` 97·105·113·139행 `[no-line-ref]`, 모두 변경 diff 밖) 외 포맷 기인 신규 실패 0 (`package.json:14`, `lint:invariants` 18/18·`verify-invariants` 위반 0 통과).
- (보조) `pnpm --filter @csspicker/embed build` exit 0 — `styles.css`·`build-embed.mjs` 변경분 확인.
- `git diff --name-only -- packages scripts | sort` = 기준 목록(23개 또는 재측정 목록), 포맷 외 변경 0(`git diff -w --ignore-blank-lines` hunk 점검), `pnpm format` 재실행 추가 diff 0.
- `packages/shared` 변경 없음 → AGENTS.md §4-7 전체 검증 강제 사유는 아니나 다중 패키지 변경이므로 전체 `pnpm test`·`pnpm typecheck` 실행.
- **정합성 게이트 (§A)**: `게이트: 필수(하드) / 근거: ② scripts/ 하위 실행 스크립트(scripts/verify-invariants.test.mjs) 변경 — 비시맨틱 예외는 마크다운 한정이라 적용 불가(모호 시 상위) / 방식: 2-pass`
  - 판정 경로: 1호 ✗(코드 diff) → 2호 ✗(Tier 2, 배포 경로 비마크다운) → 3호 ② 해당 → `필수(하드)` 확정. zAgent-code-planner 교차 검증 시 재산정 가능.

## 5. 리스크 · 파급
- **R-01 목록 변동·브랜치 충돌**: 착수 시점 재측정(Step 1), 포맷 커밋 분리로 리베이스 영향 최소화(spec §9 R-01).
- **R-02 텍스트 기반 검증 회귀**: `verify-invariants`·`verify-docs` 텍스트 매칭 → Step 4 `pnpm lint`·`pnpm test:scripts`로 확인(spec §7 E-03; 기존 baseline 실패 2건(승인 예외·diff 밖)은 제외하고 포맷 기인 신규 실패 0 기준).
- **R-03 재발**: CI·git 훅 format:check 강제 없음 → 범위 밖(별도 아이디어 후보), spec §9 R-03.
- **R-04 출처 12개 불일치**: D-01로 23개 전체 확정(spec §9).
- **제약·결정 준수**: 포맷 외 로직·네이밍 변경 금지, oxfmt 설정·버전·린트 규칙·CI 훅 변경 금지(범위 밖), UTF-8 No BOM·LF. D-01(23개 전체), D-02(intent 승격), D-03(`pnpm lint` 착수 전 baseline 실패 2건을 범위 외 baseline 예외로 명문화·FR-04·AC-04 반영) 유지 — 기각 대안: 12개 기준 유지·intent 없이 즉시 수행·HOLD·기존 lint 실패 범위 내 수정.
- **파급**: 동작 영향 0 기대, 공유 계약 무변경. 동시 진행 intent(planned `INT-20261216-151403`·`151404`·`151406`)가 `packages/embed/embed/InspectorPanel.tsx` 등 embed 파일을 수정할 경우 포맷 커밋과 병합 충돌 가능 → 선후 조정 권장.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1: git status 점검 + pnpm format:check 재측정 → baseline] --> B{packages/scripts clean?}
  B -- 아니오 --> X[중단·보고]
  B -- 예 --> C[Step 2: pnpm format]
  C --> D[Step 3: diff --name-only = baseline? / -w hunk 포맷 토큰뿐? / 멱등성]
  D -- 불일치 --> R[git checkout -- files · 원인 보고]
  D -- 일치 --> E[Step 4: format:check · typecheck · test · test:scripts · lint · embed build]
  E -- 실패 --> R
  E -- 통과 --> F[Step 5: 포맷 전용 별도 커밋]
  F --> G["§A 필수(하드) 2-pass 정합성 검증"]
```
