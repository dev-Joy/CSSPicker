# Plan: 통합 Spec 동기화·보안/계약 보완·도구 채택 및 역매핑 스파이크
- Intent: [INT-20261204-120552](intent.md) | Tier: 2 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T12:26:36+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 2 (Standard)** — 기존 3개 문서군 동기화, 루트 린트/불변식 가드레일(`.oxlintrc.json`, `scripts/verify-invariants.mjs`), 반나절~1일 역매핑 스파이크(`#9`)로 구성되며 프로덕션 코어 아키텍처 전면 개편(Step 2~5)은 범위 밖이므로 Tier 2로 산정한다.
- **정합성 게이트 상향(§A 계약·보안 신호 우선)**: 공유 계약(`014556/spec.md §6`), 영속 토큰(`~/.csspicker/pairing-token` `0600`), `/pair` 1회용 코드 보호, WS `handleProtocols` `'csspicker'` 단독 에코, `SKILL.md` 프롬프트 인젝션 방어 등 **계약·보안 신호**가 포함되므로 Tier와 무관하게 `§A` **필수(하드) 2-pass**를 적용한다.

## 2. 실행 순서 (Steps)
### Step 1: `014556` 공유 계약·도구 스택·보안/프로토콜 선갱신 및 라이선스 고지 (`FR-01, FR-02, FR-03, FR-04, FR-05, FR-06, FR-08`)
- **대상 파일**:
  - `docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/{intent.md,spec.md,plan.md}`
  - `THIRD_PARTY_NOTICES.md`
- **작업 내용**:
  - `AGENTS.md §4-2` 순서에 따라 `014556/spec.md` §2(도구 스택 5종 매트릭스)·§3.1(스캐폴딩 현황)·§3.2(신규 구축 대상)·§6.1.9(`scope` 매핑)·§6.4.3(영속 토큰 `0600`+`--rotate-token`+60초 1회용 코드 `/pair?code=...`)·§6.4.4(`POST /changes/claim` 분리)·§6.4.5(WS `handleProtocols` `'csspicker'` 단독 에코)·§6.4.6(Extension `19520~19529` `/health` 프로브)·§6.5-5(`bin`·`icacls`·`https://localhost`)를 선갱신한다.
  - `014556/intent.md`의 MCP 4종·`A-06~A-11`·D-18(`debugger` 필수 권한) 소급 반영 및 `updated_at` 갱신 후 `spec.md`·`plan.md` 헤더 `Intent updated_at`을 동기화한다.
  - 신규 채택 외부 오픈소스(`hono`, `@hono/node-server`, `ws`, 조건부 `css-tree`) 라이선스를 `THIRD_PARTY_NOTICES.md`에 고지한다.
- **검증**: `014556` 내 `updated_at` 3파일 문자열 일치 확인, `claim=true`·`optional_permissions` 잔존 0건 확인, UTF-8 No BOM·LF 검증.
- **롤백**: `git checkout -- docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/ THIRD_PARTY_NOTICES.md`

### Step 2: `014557` `A-11` 드리프트 제거·`rawCss` 프리뷰 `!important`·§3.1 동기화 (`FR-01, FR-03, FR-07`)
- **대상 파일**:
  - `docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/{intent.md,spec.md,plan.md}`
- **작업 내용**:
  - `intent.md:37,46,74`, `spec.md:69,83,91-106,201`, `plan.md:9,35-36,72,80`의 `optional_permissions: ['debugger']`·`chrome.permissions.request`를 `A-11` 필수 권한으로 통일한다.
  - `spec.md:36-37`(§3.1)을 스캐폴딩 실측 현황으로 현행화하고, `spec.md:64,129-134`(FR-04·§6.3 `:131`)에 `rawCss` 프리뷰 `!important` 적용 규칙을 반영한다.
  - `014557/intent.md` `updated_at` 갱신 및 `spec.md`·`plan.md` 헤더 `Intent updated_at` 동기화.
- **검증**: `014557` 내 `optional_permissions`·`chrome.permissions.request` 0건, `updated_at` 3파일 일치, LF 검증.
- **롤백**: `git checkout -- docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/`

### Step 3: `014558` `SKILL.md` 인젝션 방어·`scope`·`rawCss` JSX·온보딩·§3.1 동기화 및 `INDEX.md` 재작성 (`FR-03, FR-04, FR-06, FR-07`)
- **대상 파일**:
  - `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/{spec.md,plan.md}`
  - `docs/intent/INDEX.md`
- **작업 내용**:
  - `spec.md:30-31`(§3.1) 현행화, `spec.md:122-196`(§6.3)에 `PendingChange` 문자열(`note`·`rawCss`·`textSnippet`) 순수 데이터 취급(프롬프트 인젝션 방어) 명시.
  - `spec.md:148-156`(§6.3.4)에 확정 `scope` 매핑(`instance`/`component`/`slot`)과 `rawCss` JSX 변환(MUI `sx` camelCase·Tailwind `[prop:val]` 허용, 불가 구문만 `skipped`) 반영.
  - `spec.md:198-210`(§6.4 `:209`) `mcp-servers.json` 경로 전제 및 온보딩 정리.
  - 폴더 스캔 기반으로 `docs/intent/INDEX.md` 정합성 재작성.
- **검증**: `014558` 내 `scope`·`rawCss`·프롬프트 인젝션 방어 항목 존재 확인, `INDEX.md` 드리프트 0건.
- **롤백**: `git checkout -- docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/ docs/intent/INDEX.md`

### Step 4: 아키텍처 불변식 가드레일 구축 (`.oxlintrc.json` + `scripts/verify-invariants.mjs`) (`FR-09`)
- **대상 파일**:
  - `.oxlintrc.json`
  - `scripts/verify-invariants.mjs` (신규)
  - `package.json` (검증 스크립트 연동 시)
- **작업 내용**:
  - `.oxlintrc.json`에 `no-restricted-imports` 규칙을 추가해 `packages/shared` 의존 경계 및 `packages/extension`의 Node 내장 모듈 import를 차단한다.
  - `scripts/verify-invariants.mjs`를 작성해 `process.cwd()` 오용(allowlist 외)과 `@csspicker/shared` 계약 스키마 동명 재선언을 검출한다.
- **검증**: `pnpm lint` (Exit 0), `node scripts/verify-invariants.mjs` (Exit 0), 임시 위반 케이스로 Exit 1 + `파일:라인` 출력 확인 후 임시 파일 정리.
- **롤백**: `git checkout -- .oxlintrc.json package.json && rm -f scripts/verify-invariants.mjs`

### Step 5: Vite 19 + Next 15 `_debugStack` 역매핑 스파이크 실행 (`FR-10`)
- **대상 파일**:
  - 스파이크 검증용 임시/격리 하네스(커밋 제외 또는 `docs/intent/planned/INT-20261204-120552-.../` 결과 기록)
- **작업 내용**:
  - Vite 19 및 Next 15(Webpack `webpack-internal://`, Turbopack `[project]/`, RSC `rsc://React/Server/`)에서 실제 `_debugStack` 샘플을 수집한다.
  - 자체 정규화/파서 대비 `stacktrace-parser` 정확도·유지보수성·경로 역매핑(`_debugStack → file:line:column`) 성공률과 한계를 실측한다.
  - `css-tree`를 `packages/extension` content script 번들에 시험 적용해 번들 크기 상한 충족 여부(NFR-03)를 실측한다.
- **검증**: 4개 매트릭스(Vite 19, Next 15 Webpack, Turbopack, RSC)별 원시 스택 샘플 + 역매핑 출력 로그 + `css-tree` 번들 크기 실측치 확보.
- **롤백**: 스파이크 임시 픽스처·의존성 정리(`git status` 청결 유지).

### Step 6: 스파이크 실측 결과 반영 및 최종 계약 확정 (`FR-08, FR-10`)
- **대상 파일**:
  - `docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (`§2`, `§6.6.2`)
  - `THIRD_PARTY_NOTICES.md` (확정 채택 도구 기준 최종 정리)
- **작업 내용**:
  - Step 5 실측 결과를 바탕으로 `014556/spec.md:398-399`(§6.6.2 경로 정규화 규칙)를 확정 기재한다.
  - `stacktrace-parser` 채택 여부 및 `css-tree` 조건부 채택/경량 파서 폴백 결과를 `014556/spec.md §2`와 `THIRD_PARTY_NOTICES.md`에 최종 반영한다.
- **검증**: `pnpm lint && pnpm typecheck && pnpm test && node scripts/verify-invariants.mjs` 전부 Exit 0, 3개 문서군 + 본 intent `updated_at`·인코딩·LF 최종 무결성 검증.
- **롤백**: `git checkout -- docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/spec.md THIRD_PARTY_NOTICES.md`

## 3. Intent 태스크 매핑
> `intent.md` 현재 상태: `- [ ] T-01 [P2] (착수 시 분해 예정)`. `active` 전이 시 아래 6개 원자적 태스크로 분해한다.

| 착수 시 분해 태스크 | 대응 Step | 대응 FR | 우선순위 |
| :--- | :--- | :--- | :--- |
| `T-01`: `014556` 공유 계약·도구 스택·보안/프로토콜 선갱신 및 `THIRD_PARTY_NOTICES.md` 고지 | Step 1 | FR-01, FR-02, FR-03, FR-04, FR-05, FR-06, FR-08 | P1 |
| `T-02`: `014557` `A-11` 드리프트 제거·`rawCss` 프리뷰 `!important`·§3.1 현행화 | Step 2 | FR-01, FR-03, FR-07 | P1 |
| `T-03`: `014558` `SKILL.md` 인젝션 방어·`scope`·`rawCss` JSX·온보딩·§3.1 현행화 및 `INDEX.md` 재작성 | Step 3 | FR-03, FR-04, FR-06, FR-07 | P1 |
| `T-04`: `.oxlintrc.json` `no-restricted-imports` + `scripts/verify-invariants.mjs` 가드레일 구축 | Step 4 | FR-09 | P1 |
| `T-05`: Vite 19 + Next 15(Webpack·Turbopack·RSC) `_debugStack` 역매핑 및 `css-tree` 번들 스파이크 실증 | Step 5 | FR-10, NFR-03 | P1 |
| `T-06`: 스파이크 결과 기반 `014556/spec.md §6.6.2`·`stacktrace-parser`·`css-tree` 최종 확정 | Step 6 | FR-08, FR-10 | P2 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT 필수 기록)**:
  게이트: 필수(하드) / 근거: 계약·보안 신호(공유 계약 014556 §6·영속 토큰·/pair 1회용 코드·WS 인증·SKILL.md 프롬프트 인젝션 방어 변경) / 방식: 2-pass / 미검증: 해당 없음
- **자동 검증 명령** (저장소 루트 `/Users/dev-juhee/dev-Joy/CSSPicker`, macOS `zsh`):
  1. `pnpm lint` — `.oxlintrc.json` (`no-restricted-imports` 포함) Exit 0.
  2. `pnpm format:check` — 포맷 규칙 위반 0건.
  3. `pnpm typecheck` — 모노레포 타입 체크 Exit 0.
  4. `pnpm test` — 단위 테스트 Exit 0.
  5. `node scripts/verify-invariants.mjs` — 불변식 위반 0건(Exit 0) + 의도적 위반 주입 테스트 Exit 1 확인.
- **문서·보안 무결성 검증**:
  1. `014556`·`014557`·`014558` 각 문서군의 `intent.md` `updated_at`과 `spec.md`/`plan.md` `Intent updated_at` 문자열 완전 일치.
  2. `014557` 및 `014556/intent.md`에 `optional_permissions`·`chrome.permissions.request` 잔존 0건.
  3. 변경 파일 전체 UTF-8(No BOM)·순수 LF(CR 0건)·`.bak` 파일 0건 확인.
  4. `zAgent-conformance-reviewer` 2-pass 정합성 검증 `PASS` (또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`).

## 5. 리스크 · 파급
- **공유 계약 선갱신 순서 위반 리스크**: Step 4~5에서 코드를 먼저 수정하고 `014556/spec.md`를 나중에 갱신하면 `AGENTS.md §4-2` 위반이 되므로 반드시 Step 1 선행 후 Step 4~5를 수행한다.
- **문서군 연쇄 스테일 리스크**: `014556`·`014557` `intent.md` 수정 시 `updated_at`을 갱신하지 않거나 `spec.md`/`plan.md` 헤더를 누락하면 다음 세션 Spec/Plan Gate에서 차단된다. Step 1~3 각 단계 종료 시 3파일 문자열 일치를 검증한다.
- **스파이크 범위 비대화 리스크**: Step 5 스파이크가 코어 본구현(Step 2)으로 번지지 않도록 반나절~1일 타임박스를 준수하며, 목표 산출물은 "4매트릭스 역매핑 실증 + `§6.6.2`·`stacktrace-parser`·`css-tree` 확정"으로 한정한다.
- **범위 경계 유지**: 본 계획은 Step 0~1(문서 동기화·가드레일·스파이크)까지만 완료하며, 코어 본구현(`014556`), 2D/3D UI(`014557`), 전체 E2E·스킬 배포(`014558`)는 각 기존 intent의 착수 절차로 인계한다.

## 6. 실행 흐름
```mermaid
flowchart TD
    S0["Step 0 착수: INT-20261204-120552 게이트 개방"]
    S1["Step 1: 014556 공유 계약·도구·보안 선갱신 + THIRD_PARTY_NOTICES"]
    S2["Step 2: 014557 A-11 드리프트·rawCss 프리뷰·§3.1 동기화"]
    S3["Step 3: 014558 SKILL 인젝션 방어·scope·rawCss JSX·INDEX 재작성"]
    S4["Step 4: oxlint no-restricted-imports + verify-invariants.mjs"]
    S5["Step 5: Vite 19 + Next 15 역매핑 및 css-tree 번들 스파이크"]
    S6["Step 6: 014556 §6.6.2·stacktrace-parser·css-tree 최종 확정"]
    G["§A 정합성 게이트 2-pass 검증 + 전체 DoD 통과"]
    NEXT["후속 인계: Step 2~5 코어·UI·E2E 본구현 (014556·014557·014558)"]

    S0 --> S1
    S1 --> S2
    S2 --> S3
    S3 --> S4
    S4 --> S5
    S5 --> S6
    S6 --> G
    G --> NEXT
```
