# Spec: pnpm format:check 기존 위반 23개 파일 일괄 정리
- Intent: [INT-20261216-231234](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T23:12:34+09:00

## 1. 개요
- 기존 포맷 위반 때문에 루트 `pnpm format:check`가 exit 1로 실패해, 매 작업 DoD에 포맷 예외를 기록해야 한다. 출처: `docs/intent/done/INT-20261216-151400-dom-move-send-lock-counter/result.md:26` ("`pnpm format:check` exit 1 — 위반 12개 파일 모두 이번 변경 무관, `InspectorPanel.tsx`는 HEAD(`66d6200`/`018b602`)에서도 exit 1 … Surgical Changes 원칙으로 미정리(INBOX 후속)").
- 원 요구: [IDEA-20261216-160710] `pnpm format:check` 기존 위반 12개 파일 일괄 정리(oxfmt, 별도 커밋, `embed/InspectorPanel.tsx`는 HEAD에서도 위반). D-01에 따라 범위는 현재 위반 23개 전체.
- 목표: `pnpm format` 적용 후 `pnpm format:check` exit 0, 동작 변경 0(포맷만), 기존 테스트·typecheck 통과, 포맷 전용 별도 커밋.
- 진행 순서(인계 지시): 착수 시 `pnpm format:check`로 목록 재측정 → `pnpm format` 적용 → `pnpm format:check`·`pnpm typecheck`·`pnpm test` 등 검증 → 포맷 전용 커밋.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - 착수 시점 `pnpm format:check`가 보고하는 위반 파일 전체(2026-12-16 측정 23개: cli 7, daemon 1, embed 14, scripts 1)에 `pnpm format`(= `oxfmt packages scripts`) 적용.
  - 포맷 결과 검증(§8) 및 포맷 전용 별도 커밋 1건.
- **Out-of-scope** (intent `범위 밖·전제` 원문 유지)
  - oxfmt 설정(`.oxfmtrc.json`) 변경·버전(`"oxfmt": "^0.81.0"`) 업그레이드.
  - 린트 규칙 변경(`oxlint` 설정 등).
  - CI 훅 추가(재발 방지 장치) — §9 R-03 리스크로만 기록.
  - 포맷 외 로직·네이밍 변경, `.oxfmtignore` 신설 등 위반 회피 수단.

## 3. 영향 시스템 · 모듈 · 데이터
- 포맷 명령(zAgent-researcher 재확인, ±0행):
  - `package.json:17` `"format": "oxfmt packages scripts",`
  - `package.json:18` `"format:check": "oxfmt --check packages scripts",`
  - `package.json:36` `"oxfmt": "^0.81.0",`
  - `.oxfmtrc.json` = `{ "singleQuote": true }`; `.oxfmtignore`/`.prettierignore` 없음.
- 검증 명령:
  - `package.json:14` `"lint": "oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs",`
  - `package.json:15` `"lint:invariants": "node --test scripts/verify-invariants.test.mjs && node scripts/verify-invariants.mjs",`
  - `package.json:19` `"typecheck": "pnpm -r typecheck",`
  - `package.json:20` `"test": "pnpm -r test",`
  - `package.json:21` `"test:scripts": "node --test scripts/verify-invariants.test.mjs && node --test scripts/verify-docs.test.mjs && node --test scripts/release.test.mjs",`
  - 패키지 test: `packages/cli/package.json:17` `"test": "vitest run"`, `packages/daemon/package.json:22` `"test": "vitest run",`, `packages/embed/package.json:9` `"test": "vitest run"`.
- 대상 파일 23개(2026-12-16 측정, HEAD `bf6d914`):
  - packages/cli(7): `packages/cli/src/cli.test.ts`, `packages/cli/src/cli.ts`, `packages/cli/src/daemon.ts`, `packages/cli/src/environment.test.ts`, `packages/cli/src/environment.ts`, `packages/cli/src/init.test.ts`, `packages/cli/src/uninstall.test.ts`
  - packages/daemon(1): `packages/daemon/src/ws-hub.test.ts`
  - packages/embed(14): `packages/embed/components/HoverPinToggle.test.tsx`, `packages/embed/components/PreviewEmulationToggle.tsx`, `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/embed/auth-client.test.ts`, `packages/embed/embed/auth-client.ts`, `packages/embed/embed/config.test.ts`, `packages/embed/embed/config.ts`, `packages/embed/embed/connection.test.ts`, `packages/embed/embed/connection.ts`, `packages/embed/embed/constants.ts`, `packages/embed/embed/direct-runtime.test.ts`, `packages/embed/embed/direct-runtime.ts`, `packages/embed/embed/styles.css`, `packages/embed/scripts/build-embed.mjs`
  - scripts(1): `scripts/verify-invariants.test.mjs` (`pnpm test:scripts`/`pnpm lint:invariants`로 실행)
- `packages/shared`·`packages/mcp-server`는 위반 목록에 없음(공유 계약 변경 0). 데이터·스키마 영향 없음.
- 재발 방지 장치 부재: CI·git 훅에서 format:check 강제 없음(.github/.husky/lefthook 부재, hooksPath 비어 있음). 문서 언급: `README.md:304`, `CHANGELOG.md:787`.

## 4. 기능 요구사항 (FR-n)
- **FR-01**: 착수 시 루트에서 `pnpm format:check`를 재실행해 위반 목록을 기준 목록(baseline)으로 기록하고, intent 기록 23개와의 증감을 보고한다.
- **FR-02**: 루트에서 `pnpm format`을 실행해 기준 목록 파일을 정리하고, 이후 `pnpm format:check`가 exit 0이어야 한다.
- **FR-03**: 변경 파일 집합은 기준 목록과 정확히 일치해야 한다(목록 외 파일 변경 0, 수동 편집 0 — 모든 diff는 `pnpm format` 산출물).
- **FR-04**: 포맷 외 동작 변경 0 — 기존 `pnpm typecheck`·`pnpm test`·`pnpm test:scripts`가 착수 전과 동일하게 통과하고, `pnpm lint`는 착수 전 baseline 실패 2건(무관 기존 실패, diff 밖·범위 외) 외 포맷 기인 신규 실패 0을 유지한다.
- **FR-05**: 변경분은 포맷 전용 별도 커밋 1건으로 분리한다(다른 변경과 혼합 금지).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (포맷 불변 규약)**: 포맷 외 로직·네이밍 변경 금지. oxfmt 설정·버전·린트 규칙 무변경.
- **NFR-02 (인코딩)**: AGENTS.md: UTF-8 No BOM·LF(파일 끝 개행, 2-space) 유지 — `.editorconfig`·`.gitattributes` SSOT.
- **NFR-03 (멱등성)**: `pnpm format` 2회 실행 시 2회차 추가 diff 0.
- **NFR-04 (환경·재현)**: 2026-12-16, HEAD `bf6d914`, main, 작업 트리 clean — `pnpm format:check` (루트) → exit 1, "Format issues found in above 23 files." "Finished in 30ms on 546 files using 14 threads."

## 6. 인터페이스 · 데이터 스키마
- (해당 사항 없음) — 공개 API·공유 계약(`@csspicker/shared`)·스키마 변경 0. [확정]
- 기준 목록 추출 형식 [확정 — 2026-12-16 실측 출력 형식 `<경로> (<n>ms)` 기준]:
  - `pnpm -s format:check 2>&1 | grep -E '^(packages|scripts)/' | sed 's/ (.*$//' | sort`
- 기각 접근: 원래 12개 기준 유지(D-01 폐기 대안), intent 없이 즉시 수행·HOLD(D-02 폐기 대안), 위반 파일 ignore 처리(범위 밖).

## 7. 예외 · 엣지 케이스
- **E-01 (목록 변동)**: 다른 브랜치 작업으로 재측정 목록이 23개와 다를 수 있음 → D-01("현재 위반 전체")에 따라 재측정 목록을 기준으로 처리하고 증감 파일을 보고에 기록.
- **E-02 (작업 트리 오염)**: 착수 시 `packages`·`scripts` 하위에 미커밋 변경이 있으면 포맷 커밋에 섞임 → `git status --short -- packages scripts` 출력이 비어 있어야 착수(비어 있지 않으면 중단·보고).
- **E-03 (텍스트 기반 검증 회귀)**: `scripts/verify-invariants.mjs`·`scripts/verify-docs.mjs` 등이 소스 텍스트 패턴을 검사하는 경우 줄바꿈·따옴표 변경으로 실패 가능 → `pnpm lint`(lint:invariants 포함)·`pnpm test:scripts`로 확인, 실패 시 포맷 커밋 보류 후 원인 보고(수동 로직 수정 금지).
- **E-04 (CSS·빌드 스크립트)**: `packages/embed/embed/styles.css`·`packages/embed/scripts/build-embed.mjs`는 typecheck 대상 밖 → `pnpm --filter @csspicker/embed build`(embed `"build": "node scripts/build-embed.mjs"`)로 빌드 정상 확인.
- **E-05 (테스트 스냅샷·문자열 비교)**: 테스트 파일 내 문자열 리터럴 따옴표 변경(`singleQuote`)은 런타임 값 동일 → 실패 시 원인 보고(포맷 외 수정 금지).
- **E-06 (oxfmt 버전 드리프트)**: lockfile 기준 oxfmt 버전이 바뀌면 결과가 달라질 수 있음 → 착수 시 설치 상태 그대로 사용, 버전 변경 금지(범위 밖).

## 8. 수용 기준 (AC-n)
- **AC-01** (FR-01): 착수 시 기준 목록 파일 수와 23개 대비 증감이 보고에 기록됨.
- **AC-02** (FR-02): `pnpm format:check` exit 0 ("Format issues found" 문구 없음).
- **AC-03** (FR-03): `git diff --name-only -- packages scripts | sort` 결과가 기준 목록과 완전 일치(`diff` exit 0), 그 외 경로 변경 0(`git status --short` 확인).
- **AC-04** (FR-04): `pnpm typecheck`·`pnpm test`·`pnpm test:scripts` 모두 exit 0, `pnpm --filter @csspicker/embed build` exit 0. `pnpm lint`는 착수 전 baseline 실패 2건을 예외로 한다: ① `oxlint` warning 1건 — `packages/embed/components/RangeInput.test.tsx:98:18` `no-setter-return`(변경 diff 밖), ② `verify-docs.mjs` 실패 4건 — `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/spec.md` 97·105·113·139행 `[no-line-ref]`(HEAD와 SHA-256 동일·diff 밖). 예외 2건 외 신규 실패 0(`pnpm lint:invariants` 18/18 통과·`verify-invariants` 위반 0·`pnpm test:scripts` 전건 pass로 포맷 기인 신규 실패 0 확인).
- **AC-05** (NFR-03): `pnpm format` 재실행 후 `git diff --stat` 변화 없음.
- **AC-06** (FR-05·NFR-01): 포맷 커밋 1건이 기준 목록 파일만 포함(`git show --stat HEAD`), `git diff -w --ignore-blank-lines` 잔여 hunk가 따옴표·쉼표·괄호·세미콜론·줄 결합/분리 등 포맷 토큰뿐임을 확인.

## 9. 가정과 리스크
- **A-01**: oxfmt는 포맷 전용 도구로 AST 의미를 바꾸지 않는다고 가정 → FR-04 검증 명령 통과로 확인.
- **A-02**: `pnpm format`은 이미 통과한 파일을 변경하지 않으므로 변경 집합 = 위반 집합(AC-03으로 확인).
- **R-01 (목록 변동)**: 다른 브랜치 병합 시 위반 목록 증감 → E-01 처리, 다른 브랜치와 포맷 충돌 가능(포맷 커밋 분리로 리베이스 영향 최소화).
- **R-02 (텍스트 검증 회귀)**: E-03 — invariants/docs 검증 스크립트의 텍스트 매칭 실패 가능.
- **R-03 (재발)**: CI·git 훅에서 format:check 강제 없음(.github/.husky/lefthook 부재, hooksPath 비어 있음) → 정리 후에도 재발 가능. 재발 방지 장치는 intent 범위 밖(별도 아이디어 후보).
- **R-04 (출처 불일치)**: 원 요구의 "12개" 목록은 파일명 미기록·복원 불가 → D-01로 23개 전체 확정.
- **D-01 (intent)**: 범위를 원래 12개가 아닌 현재 위반 23개 전체로 확정(사용자 결정 2026-12-16) — 근거: 원 12개 목록은 파일명 미기록·복원 불가, 23개 전체 정리해야 format:check 통과 / 폐기 대안: 원래 12개 기준 유지.
- **D-02 (intent)**: intent로 승격(사용자 결정 2026-12-16) — 근거: 사용자 결정 / 폐기 대안: intent 없이 즉시 수행·HOLD.
- **D-03 (intent)**: 정합성 2-pass FAIL 원인인 AC-04 `pnpm lint` 선행 결함에 대해 AC-04 baseline 예외 정정 후 재판정 확정(사용자 결정 2026-12-16) — 근거: 착수 전 HEAD `bf6d914`부터 존재하는 무관한 기존 실패 2건(`oxlint` warning 1건 `packages/embed/components/RangeInput.test.tsx:98:18` `no-setter-return`·`verify-docs.mjs` 실패 4건 `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/spec.md` 97·105·113·139행 `[no-line-ref]`, 모두 diff 밖)이며 `lint:invariants` 18/18·`verify-invariants` 위반 0·`test:scripts` 전건 pass로 포맷 기인 신규 실패 0 확인 / 폐기 대안: 기존 lint 실패를 범위 내 수정(범위 밖). FR-04·AC-04에 반영.
- **관련**: INT-20261216-151400 (done, 출처 intent).

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-160710 | §1 | §2 | 일치 |
| ② 문제·영향 | `## 문제`(result.md:26 출처) | §1·§2 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과`(exit 0·동작 변경 0·별도 커밋) | §4 FR-02~05·§8 AC-02~06 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:`(package.json:17/18/36, 23개 목록) | §3 | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(포맷 외 변경 금지·별도 커밋·재측정·UTF-8/LF) | §5 NFR-01·02·§7 E-01·E-02 | §5 | 일치 |
| ⑥ 결정 `D-n` | `- D-01:`·`- D-02:`·`- D-03:` | §9 D-01·D-02·D-03 | §5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·기각 접근 | D-01·D-02 폐기 대안 | §6 기각 접근 | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-04·§9 R-01 | §2 Step 1·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` 없음·`## 제약` 목록 변동 | §9 A-01·A-02·R-01~R-04·§10 | §5 | 일치 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`·`- 관련:` | §1 진행 순서·§9 관련 | §2·§3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환(HEAD `bf6d914`, ±0행) 사실 인용 + 작성 전 `package.json:14`·`:15`·`:17`~`:21`·`:36`, `result.md:26`, 패키지 test 라인, `README.md:304`·`CHANGELOG.md:787` 재확인 완료.
- **원문 보존**: `"oxfmt packages scripts"`, `"oxfmt --check packages scripts"`, `"^0.81.0"`, `{ "singleQuote": true }`, "Format issues found in above 23 files.", "Finished in 30ms on 546 files using 14 threads.", `bf6d914`, `66d6200`/`018b602`, IDEA-20261216-160710, 23개 경로 원문 보존. (참고: intent `- 참조:`의 `"oxfmt": "^0.81.0"`은 쉼표 생략 표기, spec §3은 researcher 반환 원문 `"oxfmt": "^0.81.0",` 사용 — 값 동일.)
- **새 세션 모의 독해 판정**: 통과 — spec/plan만으로 재측정·포맷 적용·목록 대조·검증 명령·커밋 분리까지 실행 가능.

## 10. 미해결 질문 (Open questions)
- 없음
