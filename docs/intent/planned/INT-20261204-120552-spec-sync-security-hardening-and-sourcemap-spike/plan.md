# Plan: 통합 Spec 동기화·보안/계약 보완·도구 채택 및 역매핑 스파이크
- Intent: [INT-20261204-120552](intent.md) | Tier: 2 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-05T01:05:29+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급: Tier 2 (Standard)** — 변경은 ①②③ 문서군 동기화(`docs/intent/`), 루트 가드레일(`.oxlintrc.json`·신규 `scripts/verify-invariants.mjs`·신규 `scripts/verify-docs.mjs`(D-15)·`package.json` 스크립트), 격리 스파이크로 국한되며 프로덕션 코드 동작 변경·아키텍처 개편(Step 2~5)은 범위 밖이다. 다중 문서·다중 경로이므로 Tier 1 불가, 전역 빌드 구조 변경이 없으므로 Tier 3 미해당.
- **정합성 게이트는 Tier보다 우선(§A)**: ② `scripts/` 실행 스크립트(`verify-invariants.mjs`·`verify-docs.mjs`) 신규·설정(`.oxlintrc.json`) 변경 및 공개 계약(① spec §6 HTTP·WS·`runtime.json`·`ComponentNode`) 변경, ④ 보안·인증(영속 토큰·`/pair` 1회용 코드·`X-CSSPicker-Token`)이 포함되어 `필수(하드)` 2-pass로 확정한다.
- **하드 게이트 후보 경로**: 루트 `scripts/`(신규 디렉터리) — 실행 스크립트 성격이므로 하드 게이트 후보로 보고한다.

## 2. 실행 순서 (Steps)
> 각 Step은 사용자 명시 착수 지시 후 진행한다. 문서 Step(1~3)은 `docs/intent/` 한정·코드 변경 0건. ① 선행(`AGENTS.md §4-2`).
> 현행(D-14, 2026-12-05): Step 1~3(T-03~T-05)은 완료(2026-12-04), Step 4~6(T-06~T-08)은 완료(2026-12-05)다. 결정 변경은 ①→②③ 순서로 같은 라운드에서 일괄 갱신하고 마지막에 `verify-docs`를 실행한다(D-15 운영 원칙).

### Step 0: 본 intent spec/plan 재작성 (T-02) — 완료(2026-12-04), D-13·D-14·D-15 반영 재생성
- **검증**: 헤더 `Intent updated_at: 2026-12-04T22:39:56+09:00` 일치, spec 10섹션·plan 6섹션, UTF-8 No BOM·CR 0건.

### Step 1: ① `014556` 계약 선갱신 (T-03 · FR-01·02·03·04·05·06·08·09·10) — 완료(2026-12-04)
- **대상**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/{intent.md,spec.md,plan.md}`, (신규 의존성 확정 시에만) `THIRD_PARTY_NOTICES.md`.
- **작업**:
  1. `zAgent-intent-manager`로 ① `intent.md` 요구 변경 반영(MCP 4종·`A-06~A-11`·D-18 debugger 필수·G1/G3/G4/G5·A2) + `updated_at` 갱신. 상태 `planned`·T-08 `[ ]` 유지(D-09).
  2. `z_skill_intent_to_specplan` 재실행으로 ① spec/plan 재작성: §2·§3.2 도구 매트릭스(spec §6.7, `node:http + ws`), §3.1 현황(spec §3.1~§3.5), §6.1 `runtime-file` `{ pid, port, version }`·§6.1.2 `definitionLocation`, §6.1.9 scope(spec §6.5), §6.3 상태 다이어그램/표 단일화(`transitions.ts:8-14`), §6.4.3 영속 토큰·`--rotate-token`·`/pair?code=<one-time>`·`csspicker-daemon pair`, §6.4.4 `POST /changes/claim`·GET 읽기 전용·`X-CSSPicker-Token`·`/health` `service`·타임아웃 `7200000`, §6.4.5 WS 기충족 명시, §6.4.6 포트 프로브, §6.5-5 `bin`·`icacls`(두 파일)·`https://localhost`, §7 E-19 정정·domirror 접두, "3단 확정" 우선순위.
- **검증**: ① 3파일 `updated_at` 일치; 엄격 `grep -rniF -e 'claim=true' -e '{ pid, port, token }' -e 'Authorization: Bearer' -e 'chrome.permissions.request' docs/intent/done/INT-20261204-014556-*/spec.md docs/intent/done/INT-20261204-014556-*/plan.md` → 출력 0줄(exit 1); 문맥 `grep -rniF -e 'optional_permissions' -e 'Hono'` 동일 대상 → 계약 서술 잔존 0건(폐기 대안·미채택·현행 코드 인용·0건 검사 명령 문맥 라인 허용, 잔존 라인 열거·문맥 판정 기록 — AC-13); `grep -c '7200000\|definitionLocation\|X-CSSPicker-Token\|POST /changes/claim\|pairing-token' <① spec>` 각 ≥1.
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/ THIRD_PARTY_NOTICES.md`

### Step 2: ② `014557` 정합화 (T-04 · FR-01·03·04·07, depends: Step 1) — 완료(2026-12-04)
- **대상**: `docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/{intent.md,spec.md,plan.md}`.
- **작업**: debugger 필수 `permissions` 단일화(선택 권한·런타임 요청 서술 제거), scope UI 위치(spec §6.5, G2 `.map()` 안내), §6.3 프리뷰 `!important`, E-08 입력 거부 경계(spec §6.6), §3.1 현황(페어링 UI·포트 프로브·② 모듈 미구현), intent `updated_at` 갱신 후 specplan 재실행.
- **검증**: ② 3파일 `updated_at` 일치; Step 1 엄격 grep을 ② spec/plan 대상 0줄, 문맥 grep은 잔존 라인 열거·문맥 판정 기록(AC-13); ② intent.md 매칭은 D-n 폐기 대안·변경 주석 문맥만.
- **롤백**: `git checkout -- docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/`

### Step 3: ③ `014558` 정합화 + INDEX (T-05 · FR-03·04·05·06·07·08, depends: Step 1) — 완료(2026-12-04)
- **대상**: `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/{intent.md,spec.md,plan.md}`, `docs/intent/INDEX.md`.
- **작업**: §6.3 `PendingChange` 문자열(`note`·`rawCss`·`textSnippet`) 순수 데이터 취급, §6.3.4 scope(`component`=`definitionLocation` 기준)·`rawCss` 변환 허용/불가만 skipped, `POST /changes/claim`·MCP 4종·`X-CSSPicker-Token`, NFR-05 토큰 출처 `pairing-token`(임시 홈)·E2E SW `chrome.storage.local` 직접 주입(G3), §6.4 `mcp-servers.json` 경로·온보딩, §3.1 현황. intent `updated_at` 갱신 후 specplan 재실행, `INDEX.md` 폴더 스캔 전체 재작성.
- **검증**: ③ 3파일 `updated_at` 일치; Step 1 엄격 grep을 ③ spec/plan 대상 0줄, 문맥 grep은 잔존 라인 열거·문맥 판정 기록(AC-13); `INDEX.md` 드리프트 0건.
- **롤백**: `git checkout -- docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/ docs/intent/INDEX.md`

### Step 4: 가드레일 + 문서 정합성 검사 (T-06 · FR-11·FR-13, depends: Step 1) — 완료(2026-12-05)
- **대상**: `.oxlintrc.json`, `scripts/verify-invariants.mjs`(신규), `scripts/verify-docs.mjs`(신규, D-15), 루트 `package.json`(스크립트 연동 — `lint:docs` 추가 또는 `pnpm lint` 체인 편입).
- **작업**:
  1. `no-restricted-imports`(shared `zod` 외 런타임 import 금지·extension Node 내장 금지·역방향 의존 금지), `verify-invariants.mjs` 2규칙(spec §6.8), Node 내장만 사용.
  2. `verify-docs.mjs` 규칙 1~6(spec §6.10: `updated-at-sync`·`forbidden-pattern`·`xref-exists`·`no-line-ref`·`endpoint-registry`·`draft-count` 경고), 대상 `docs/intent/{planned,active,hold}/**`, Node 내장만 사용, 위반 시 `파일:라인 규칙명` + Exit 1.
  3. 현 문서군 대상 실행 → 위반 잔존 시 경고 모드(`--warn-only`)로 도입, 위반 목록·`[초안]` 수를 본 intent 리포트에 기록, D-14 라운드(T-03~T-05) 완료 후 차단 모드 전환(spec §6.10·E-14).
- **검증**: `pnpm lint` Exit 0; `node scripts/verify-invariants.mjs` Exit 0; 임시 위반 주입 → Exit 1 + `파일:라인` → 주입 제거; `node scripts/verify-docs.mjs`(또는 `pnpm lint:docs`) 현 문서군 결과 기록(차단 모드 Exit 0 또는 경고 모드 사용 사유 기록); 규칙 1~5 각각 의도적 위반 주입(임시 사본 또는 주입 후 `git checkout`) → Exit 1 + `파일:라인 규칙명`(AC-15); `pnpm format:check` Exit 0.
- **롤백**: `git checkout -- .oxlintrc.json package.json && rm -f scripts/verify-invariants.mjs scripts/verify-docs.mjs`(위반 주입 문서는 `git checkout -- docs/intent/`로 원복)

### Step 5: 역매핑 스파이크 (T-07 · FR-12, depends: Step 1, 타임박스 1일 — 6매트릭스 기준) — 완료(2026-12-05)
- **대상**: 격리 하네스(저장소 밖 또는 커밋 제외) + 결과 기록 `docs/intent/planned/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/` 내 리포트.
- **타임박스 근거**: 기존 반나절~1일은 4매트릭스 기준이며, D-13으로 Next 16 2종(Turbopack 기본·`--webpack`)이 추가되었으나 Next 15 하네스를 버전만 바꿔 재사용하므로 상한을 1일로 고정한다. 초과 시 중단·미실증 매트릭스 명시(R-02).
- **작업**: 6매트릭스(spec §6.9 — Vite + React 19 / Next 15 Webpack `webpack-internal://` / Next 15 Turbopack `[project]/` / Next 15 RSC `rsc://React/Server/` / Next 16 Turbopack(기본 `next dev`·`next build`) / Next 16 Webpack(`next dev --webpack`·`next build --webpack`)) `_debugStack` 샘플·역매핑 결과, 기준 버전 next `15.5.29`·`16.5.0`, react `19.3.1`, vite `8.4.1`(D-13 npm 실측, 상이 시 실측값 고정 기록 — E-15), `stacktrace-parser` vs 자체 파서 비교, `css-tree` content script gzip 번들 증분 실측.
- **검증**: 6매트릭스 각각 고정 설치 버전·번들러 모드·원시 샘플·`mapped`/`fallback`/`unmapped` 결과·번들 수치 기록; `git status`에 하네스 잔여물 0건.
- **롤백**: 하네스 디렉터리 삭제·임시 의존성 제거.

### Step 6: 스파이크 결과 확정 (T-08 · FR-09·12, depends: Step 5) — 완료(2026-12-05)
- **대상**: ① `spec.md` §2·§6.6.2(① intent 경유 specplan 재실행), `THIRD_PARTY_NOTICES.md`(채택 시).
- **작업**: §6.6.2 경로 정규화 확정, `stacktrace-parser`·`css-tree` 채택/폴백 반영 및 고지.
- **검증**: ① 3파일 `updated_at` 일치; 채택 의존성 = 고지 항목 1:1; 전체 DoD(§4).
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/ THIRD_PARTY_NOTICES.md`

## 3. Intent 태스크 매핑
| 태스크 | Step | FR | 우선순위 | 의존 |
| :--- | :--- | :--- | :--- | :--- |
| T-01 분해 | — (완료) | — | P2 | — |
| T-02 본 spec/plan 재작성 (완료) | Step 0 | 전체 | P1 | — |
| T-03 ① 정합화(§4-2 선갱신) | Step 1 | FR-01·02·03·04·05·06·08·09·10 | P1 | T-02 |
| T-04 ② 정합화 | Step 2 | FR-01·03·04·07 | P1 | T-03 |
| T-05 ③ 정합화 + `INDEX.md` | Step 3 | FR-03·04·05·06·07·08 | P1 | T-03 |
| T-06 가드레일 + `verify-docs.mjs`(D-15) | Step 4 | FR-11·FR-13 | P1 | T-03 |
| T-07 6매트릭스 역매핑 스파이크(D-13) + `css-tree` 실측 | Step 5 | FR-12 | P1 | T-03 |
| T-08 ① §6.6.2·`stacktrace-parser`·`css-tree` 확정 | Step 6 | FR-09·12 | P2 | T-07 |
- T-03~T-05는 D-14 문서 정합화 라운드 2로 완료(2026-12-04), T-06~T-08은 완료(2026-12-05).
- G1~G5 반영 범위: G1 → T-03(① §6.1.2)·T-04(② scope UI)·T-05(③ §6.3.4) / G2 → T-04·T-05 / G3 → T-03(`pair` CLI)·T-05(E2E 주입) / G4 → T-03 / G5 → T-03·T-05.

## 4. 검증 계획 (DoD)
- **정합성 게이트(§A 기록 4필드)**: 게이트: 필수(하드) / 근거: ② `scripts/verify-invariants.mjs`·`scripts/verify-docs.mjs` 신규·`.oxlintrc.json` 설정 및 공개 계약(① spec §6) 변경, ④ 보안·인증(영속 토큰·`/pair` 1회용 코드·`X-CSSPicker-Token`) / 방식: 2-pass / 미검증: 해당 없음
- **자동 검증**(저장소 루트 `/Users/dev-juhee/dev-Joy/CSSPicker`, macOS zsh):
  1. `pnpm lint` Exit 0
  2. `pnpm format:check` Exit 0
  3. `pnpm typecheck` Exit 0
  4. `pnpm test` Exit 0
  5. `node scripts/verify-invariants.mjs` Exit 0 + 의도적 위반 주입 Exit 1
  6. `node scripts/verify-docs.mjs`(또는 `pnpm lint:docs`) 현 문서군 결과 기록(D-14 라운드 완료 후 차단 모드 Exit 0) + 규칙 1~5 의도적 위반 주입 Exit 1·`파일:라인 규칙명`(AC-15)
- **문서 grep(AC-13)**:
  1. 엄격: `grep -rniF -e 'claim=true' -e '{ pid, port, token }' -e 'Authorization: Bearer' -e 'chrome.permissions.request' docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/{spec.md,plan.md} docs/intent/planned/INT-20261204-01455{7,8}-*/{spec.md,plan.md} THIRD_PARTY_NOTICES.md` → 출력 0줄(exit 1 = 통과). 문맥 판정: 동일 대상 `grep -rniF -e 'optional_permissions' -e 'Hono'` → 계약 서술로서의 잔존 0건(`D-n` 폐기 대안·미채택·현행 코드 인용·0건 검사 명령 문맥 라인 허용, 각 잔존 라인 `파일:라인` 열거·문맥 판정 기록).
  2. 동일 패턴을 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/intent.md` + `docs/intent/planned/INT-20261204-01455{7,8}-*/intent.md` 대상 실행 → 매칭 라인은 `D-n` 폐기 대안·변경 주석 문맥만 허용(수동 확인 기록).
- **문서 무결성**:
  1. ①②③ 각 `intent.md` `updated_at` = `spec.md`·`plan.md` `Intent updated_at`(문자열 완전 일치).
  2. 변경 파일 UTF-8 No BOM·CR 0건(`grep -c $'\r'` = 0)·파일 끝 개행, `.bak` 0건(`find docs/intent -name '*.bak'` 0줄).
  3. `docs/intent/INDEX.md` 폴더 스캔 드리프트 0건, ①②③ 폴더 상태 변경 0건.
- **스파이크**: 6매트릭스 리포트(매트릭스별 고정 설치 버전)·`css-tree` 번들 수치 존재(AC-12).
- **게이트 판정**: `zAgent-conformance-reviewer` 2-pass `PASS` 또는 비차단 근거 1줄 `PASS_WITH_NOTES`.
- **실행 결과 기록(AC-15(b), 2026-12-05)**:
  - `node scripts/verify-docs.mjs` → Exit 0, `summary: r1=0 r2=0 r3=0 r4=0 r5=0 draft=32`(차단 모드)
  - `node scripts/verify-docs.mjs --include-done` → Exit 0
  - 규칙 1~5 의도적 위반 주입 각각 → Exit 1 + `파일:라인 규칙명`, `--warn-only` → Exit 0
  - `pnpm lint` 체인 편입(`lint:docs`), oxlint `no-restricted-imports` 의도적 주입 3종 → Exit 1
  - allowlist: `INT-20261204-120552` ID 1건(메타 인용)

## 5. 리스크 · 파급
- **선갱신 역전(D-04·§4-2)**: Step 4·5가 Step 1 이전에 계약을 전제하면 위반 → depends 준수.
- **연쇄 스테일**: ①②③ intent 수정 후 spec/plan 미동기화 시 Gate 차단 → 각 Step 종료 시 3파일 일치 확인.
- **현행↔목표 혼동(R-05)**: GET claim·`runtime.json` token·`600_000`은 현행이며 목표 계약 구현은 ① Step 2 소관 → 문서에 "구현 완료" 기재 금지.
- **스파이크 비대화(D-03·D-13)**: 1일 타임박스(6매트릭스) 초과 시 중단·부분 결과 기록(미실증 매트릭스 명시), 코어 본구현으로 확장 금지.
- **번들(`css-tree`)·포맷 변동(Next 15·16)**: 실측 전 채택 금지, 버전·샘플 동반 기록.
- **`verify-docs` 과차단(R-06)**: D-14 라운드 중 기존 위반으로 `pnpm lint` 전체 차단 → 초기 경고 모드·ID 단위 allowlist, 라운드 완료 후 차단 모드 전환.
- **범위 밖·전제**: Step 2~5(코어·UI·E2E·배포)는 ①②③ 소관, 기존 intent 상태 전이 금지, 데몬 HTTP 교체 없음(D-05), debugger 소스 권한 변경 없음(D-08), WS 신규 구현 없음(D-07).
- **결정 기반 폐기 대안 재유입**: GET query claim·`runtime.json` token 병행·선택 권한 debugger·프레임워크 교체가 문서에 재유입되지 않도록 AC-13 grep을 각 Step 검증에 포함.

## 6. 실행 흐름
```mermaid
flowchart TD
    S0["Step 0 (T-02): 본 spec/plan 재작성 — Spec/Plan Gate"]
    U["사용자 명시 착수 지시"]
    S1["Step 1 (T-03): ① 014556 계약 선갱신"]
    S2["Step 2 (T-04): ② 014557 정합화"]
    S3["Step 3 (T-05): ③ 014558 정합화 + INDEX"]
    S4["Step 4 (T-06): oxlint + verify-invariants.mjs + verify-docs.mjs"]
    S5["Step 5 (T-07): 6매트릭스 역매핑 스파이크 + css-tree 실측"]
    S6["Step 6 (T-08): ① §6.6.2·stacktrace-parser·css-tree 확정"]
    G["§A 필수(하드) 2-pass + DoD"]
    NEXT["인계: ① Step 2 코어 · ② Step 3~4 UI · ③ Step 5 E2E/배포"]

    S0 --> U --> S1
    S1 --> S2
    S1 --> S3
    S1 --> S4
    S1 --> S5
    S5 --> S6
    S2 --> G
    S3 --> G
    S4 --> G
    S6 --> G
    G --> NEXT
```
