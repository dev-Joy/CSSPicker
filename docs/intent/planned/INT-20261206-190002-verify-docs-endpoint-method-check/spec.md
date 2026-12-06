# Spec: verify-docs 규칙 5(endpoint-registry) METHOD /path 비교 보강
- Intent: [INT-20261206-190002](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:00:02+09:00

## 1. 개요
- **배경 및 원 요구**: `[IDEA-20261206-184009]`(`docs/intent/_ideas/INBOX.md` 승격, 2026-12-06)에서 제기된 `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`)의 결함을 보강한다. 현재 규칙 5는 기준 레지스트리 등록(`scripts/verify-docs.mjs:256-259`)과 대조(`scripts/verify-docs.mjs:276-286`) 모두 `/path`만 비교하고 HTTP 메서드(`match[1]`)를 무시해, 동일 경로에 대한 메서드 불일치(예: `DELETE /changes`, `PUT /changes`, `PATCH /project-roots`, `POST /health`)를 검출하지 못한다.
- **실제 동작 경계 사실 기록 (원문 표현 보정)**: `intent.md` `## 문제`는 규칙 5를 "문서·코드 간 메서드 불일치"·"문서↔코드 엔드포인트 정합성 가드레일"로 표현했으나, 실제 구현(`scripts/verify-docs.mjs:244-291`) 및 원 설계(`INT-20261204-120552` `spec.md` §6.10, `D-15`) 기준 규칙 5(`endpoint-registry`)는 **문서↔문서** 검증이다. 즉 ① `INT-20261204-014556` `spec.md` §6.4.4 HTTP 엔드포인트 표(기준 레지스트리)와 ② `INT-20261204-014557`·③ `INT-20261204-014558`의 `spec.md`·`plan.md`를 대조한다. `intent.md` 원본은 수정하지 않고 본 명세에서 실제 검증 경계를 명확히 고정한다.
- **목표**: 규칙 5(`endpoint-registry`)가 `METHOD /path` 단위로 등록·대조하도록 보강하고, 메서드 불일치 검출을 입증하는 자동 회귀 테스트(`scripts/verify-docs.test.mjs`)를 추가한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  - `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`)의 기준 레지스트리 등록 키 및 대조 키를 `/path`에서 `METHOD /path`로 변경(`scripts/verify-docs.mjs:244-291`).
  - 규칙 5 순수 헬퍼(`normalizePath`, `normalizeEndpoint`, `extractRegisteredEndpoints`, `findEndpointViolations`) named export 및 CLI 직접 실행 진입 가드(`main()` + `import.meta.url` 판별) 도입으로 테스트 가능 구조화.
  - Node 내장 `node:test` 기반 회귀 테스트 `scripts/verify-docs.test.mjs` 신설(동일 경로 다중 메서드, 미등재 메서드 조합, 쿼리스트링 정규화, 경로 파라미터, 한 줄 다중 엔드포인트, `WS /ws` 제외, 끝 구두점 제거 검증).
- **Out-of-scope**:
  - `scripts/verify-docs.mjs` 규칙 1(`updated-at-sync`)·규칙 2(`forbidden-pattern`)·규칙 3(`xref-exists`)·규칙 4(`no-line-ref`)·규칙 6(`draft-count`) 및 CLI 옵션(`--include-done`, `--warn-only`, `CSSPICKER_VERIFY_DOCS_WARN=1`, `--help`/`-h`)의 동작 변경.
  - `scripts/verify-invariants.mjs` 수정.
  - 문서↔실제 데몬 라우트 코드(`packages/daemon`) 간 엔드포인트 자동 대조 기능 신설(규칙 5는 문서↔문서 검증에 한정).
  - 루트 `package.json` 스크립트 체계 변경 또는 신규 외부 의존성 도입.

## 3. 영향 시스템 · 모듈 · 데이터
- **수정 대상**:
  - `scripts/verify-docs.mjs:8-10` — `node:url` import에 `pathToFileURL` 추가(CLI 진입 가드용).
  - `scripts/verify-docs.mjs:17` — `REGISTRY_IDS` (`['INT-20261204-014556', 'INT-20261204-014557', 'INT-20261204-014558']`, 유지).
  - `scripts/verify-docs.mjs:65-66` — `REGISTRY_ENTRY_RE`, `ENDPOINT_REF_RE` (유지, 헬퍼에서 공용 참조).
  - `scripts/verify-docs.mjs:108-112` — `normalizePath(rawPath)` (named export 전환).
  - `scripts/verify-docs.mjs:244-291` — 규칙 5(`endpoint-registry`) 등록(`scripts/verify-docs.mjs:256-259`) 및 대조(`scripts/verify-docs.mjs:276-286`) 로직을 `METHOD /path` 기반 순수 헬퍼 호출로 교체.
  - `scripts/verify-docs.mjs:44-47`, `scripts/verify-docs.mjs:114-338` — 최상위 즉시 실행·`process.exit(...)` 구간을 `main()` 함수와 직접 실행 진입 가드로 감싸 import 시 부작용 제거.
- **신규 생성**:
  - `scripts/verify-docs.test.mjs` — Node 내장 `node:test` + `node:assert/strict` 단위·회귀 테스트.
- **참조·검증 대상(수정 없음)**:
  - 기준 레지스트리(①): `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4 (`REGISTRY_ENTRY_RE` 매칭 15개 `METHOD /path`, 12개 고유 `/path`, `WS /ws` 의도적 제외).
  - 대조 문서(②③): `INT-20261204-014557` `spec.md`(17건)·`plan.md`(4건), `INT-20261204-014558` `spec.md`(12건)·`plan.md`(0건) — 총 33건 실측 모두 `METHOD /path` 단위로 100% 일치.
  - 관련 선행 intent: `INT-20261204-120552` (`done`, `D-15`, `AC-15`, `scripts/verify-docs.mjs` 도입).
  - 검증 스크립트 연동: `package.json:8` (`"node": ">=22.12"`), `package.json:11` (`"lint": "oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs"`), `package.json:13` (`"lint:docs": "node scripts/verify-docs.mjs"`), `package.json:15` (`"format:check": "oxfmt --check packages scripts"`).
  - 공통 자산 인덱스: `docs/code-asset-index/COMPONENTS.md` (`packages/extension/lib/**`·`packages/shared/**` 대상, `scripts/` 미포함).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (`METHOD /path` 키 정규화)**: `normalizeEndpoint(method, rawPath)`는 HTTP 메서드(`GET|POST|PUT|PATCH|DELETE`)와 `normalizePath(rawPath)` 결과를 단일 공백 1개로 결합한 문자열 `${method} ${normalizePath(rawPath)}`를 반환해야 한다.
- **FR-2 (기준 레지스트리 `METHOD /path` 등록)**: `extractRegisteredEndpoints(lines)`는 ① `spec.md`의 `#### 6.4.4` 헤딩 이후 다음 `^#{1,4}\s` 헤딩 전까지 구간에서 `REGISTRY_ENTRY_RE`에 매칭되는 모든 항목을 `normalizeEndpoint(match[1], match[2])` 형태로 `Set<string>`에 등록해야 한다.
- **FR-3 (대조 문서 `METHOD /path` 검증)**: `findEndpointViolations(lines, registered, rel)`는 ②③ `spec.md`·`plan.md` 각 줄에서 `ENDPOINT_REF_RE`에 매칭되는 모든 `(method, rawPath)`에 대해 `const key = normalizeEndpoint(match[1], match[2])`를 생성하고, `!registered.has(key)`이면 `{ rule: 'endpoint-registry', rel, line: index + 1, detail: "'${key}' 미등재(① §6.4.4)" }` 위반 항목을 반환해야 한다.
- **FR-4 (CLI 무회귀 및 진입 가드)**: `scripts/verify-docs.mjs`는 `node scripts/verify-docs.mjs`로 직접 실행될 때 기존과 동일한 출력 형식(`${rel}:${line} [${rule}] ${detail}`, `summary: r1=... r2=... r3=... r4=... r5=... draft=...`), 옵션(`--help`/`-h`, `--warn-only`, `CSSPICKER_VERIFY_DOCS_WARN=1`, `--include-done`), 종료 코드(`violations.length > 0 && !WARN_ONLY ? 1 : 0`)를 유지하고, 다른 모듈에서 `import`될 때는 `main()`과 `process.exit()`를 실행하지 않아야 한다.
- **FR-5 (메서드 불일치 회귀 테스트)**: `scripts/verify-docs.test.mjs`는 Node 내장 `node:test`와 `node:assert/strict`만으로 구현되며, 동일 경로 다중 메서드 허용·미등재 메서드 검출·쿼리스트링 제거·경로 파라미터·한 줄 다중 엔드포인트·`WS /ws` 제외·끝 구두점 제거를 자동 검증해야 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (무의존성)**: `scripts/verify-docs.mjs` 및 `scripts/verify-docs.test.mjs`는 Node 내장 모듈(`node:fs`, `node:path`, `node:url`, `node:test`, `node:assert/strict`)만 사용한다(외부 패키지 추가 금지, `package.json:8` `"node": ">=22.12"` 기준).
- **NFR-2 (최소 변경 — Surgical Changes)**: 규칙 5와 직접 무관한 규칙 1~4·6 로직, 기존 메시지 포맷, 출력 정렬 규칙을 변경하지 않는다.
- **NFR-3 (인코딩·포맷·린트 규약)**: 수정·신규 파일 모두 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 준수하며 `pnpm lint` 및 `pnpm format:check`를 Exit 0으로 통과해야 한다.
- **NFR-4 (Export 규약)**: `AGENTS.md` §4.4에 따라 헬퍼 함수는 named export만 사용한다(default export 금지).

## 6. 인터페이스 · 데이터 스키마
- **Export 시그니처 [확정]** (`scripts/verify-docs.mjs`):
  - `export function normalizePath(rawPath)` → `string`
    - `?` 이후 쿼리스트링 절단 → `trim()` → 끝 `[.,)]+` 제거(기존 `scripts/verify-docs.mjs:108-112` 동작 불변).
  - `export function normalizeEndpoint(method, rawPath)` → `string`
    - 반환: `` `${method} ${normalizePath(rawPath)}` ``
  - `export function extractRegisteredEndpoints(lines)` → `Set<string>`
    - 입력: `string[]` (① `spec.md` 전체 줄 배열)
    - 출력: `#### 6.4.4` 섹션 내 `REGISTRY_ENTRY_RE` 매칭 항목의 `METHOD /path` 집합(섹션 부재 시 빈 `Set`).
  - `export function findEndpointViolations(lines, registered, rel)` → `Array<{ rule: 'endpoint-registry', rel: string, line: number, detail: string }>`
    - 입력: `lines: string[]`, `registered: Set<string>`, `rel: string`
    - 출력: 미등재 `METHOD /path`별 위반 객체 배열(`line`은 1-based).
- **CLI 진입 가드 [확정]** (`scripts/verify-docs.mjs`):
  - `if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) { main(); }`
- **위반 출력 포맷 [확정 — 현행 불변]**:
  - 표준출력: `${violation.rel}:${violation.line} [endpoint-registry] '${method} ${normalizedPath}' 미등재(① §6.4.4)\n`
  - 요약행: `summary: r1=... r2=... r3=... r4=... r5=... draft=... (scope=...; 우회: node scripts/verify-docs.mjs --warn-only)\n`

## 7. 예외 · 엣지 케이스
- **E-1 (동일 경로 다중 메서드)**: 기준 표에 `POST /changes`·`GET /changes`와 `GET /project-roots`·`PUT /project-roots`·`DELETE /project-roots`가 등재된 상태에서, `DELETE /changes`, `PUT /changes`, `PATCH /project-roots`, `GET /changes/claim`, `POST /health`는 경로가 존재하더라도 메서드 불일치로 반드시 위반 검출되어야 한다.
- **E-2 (쿼리스트링 정규화)**: 기준 표 `GET /pair?code=<one-time>`은 `GET /pair`로 정규화 등록되며, 대조 문서의 `GET /pair` 및 `GET /pair?code=abc`는 모두 일치로 통과하고 `POST /pair`는 위반 검출되어야 한다.
- **E-3 (경로 파라미터)**: `DELETE /changes/:id`, `GET /screenshots/:id`는 `:id`를 포함한 경로 그대로 비교하며, `GET /changes/:id`나 `DELETE /screenshots/:id`는 위반 검출되어야 한다.
- **E-4 (한 줄 다중 엔드포인트)**: 기준 표의 `` `POST /screenshots` · `GET /screenshots/:id` ``처럼 한 줄에 여러 엔드포인트가 있으면 `REGISTRY_ENTRY_RE`·`ENDPOINT_REF_RE` 전역 루프로 누락 없이 모두 처리해야 한다.
- **E-5 (메서드·공백 정규화 및 비HTTP 제외)**: 메서드와 경로 사이 공백이 2칸 이상이어도 `normalizeEndpoint`로 단일 공백 `${method} ${endpoint}`로 정규화한다. 대문자 5종(`GET|POST|PUT|PATCH|DELETE`)만 매칭하고 `WS /ws` 등 비HTTP 프로토콜은 기존대로 의도적 제외한다.
- **E-6 (끝 구두점·중복 선언)**: 문장 끝 마침표·쉼표·닫는 괄호(`GET /health.`, `(POST /changes)`)는 `normalizePath`의 `[.,)]+$` 제거로 오탐을 방지하고, 기준 표 중복 항목은 `Set`으로 중복 제거한다.
- **E-7 (기준 섹션 부재·빈 레지스트리)**: ① `spec.md` 또는 `#### 6.4.4` 섹션이 없어 `registered.size === 0`이면 기존 가드(`scripts/verify-docs.mjs:265`)대로 대조를 생략해 전량 오탐을 방지한다.
- **E-8 (모듈 import 시 부작용 방지)**: `scripts/verify-docs.test.mjs`가 `scripts/verify-docs.mjs`를 import할 때 `process.argv`에 `--help` 등이 없더라도 CLI 실행이나 `process.exit()`가 호출되지 않아야 한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: `extractRegisteredEndpoints`가 실제 ① `spec.md` §6.4.4에서 15개 `METHOD /path` 키를 추출하며, `GET /pair?code=<one-time>`이 `GET /pair`로 정규화되고 `WS /ws`는 포함되지 않는다.
- **AC-2**: `findEndpointViolations`에 동일 경로의 미등재 메서드 조합(`DELETE /changes`, `PUT /changes`, `PATCH /project-roots`, `GET /changes/claim`, `POST /health`)을 입력하면 각각 `[endpoint-registry]` 위반(`'METHOD /path' 미등재(① §6.4.4)`)을 1-based 줄 번호와 함께 검출한다.
- **AC-3**: 기준 레지스트리에 등재된 15개 `METHOD /path`(쿼리스트링·끝 구두점·한 줄 다중 엔드포인트 포함)는 `findEndpointViolations`에서 위반 0건을 반환한다.
- **AC-4**: `node --test scripts/verify-docs.test.mjs`가 전 테스트 Pass(Exit 0)로 통과한다.
- **AC-5**: 현행 저장소에서 `node scripts/verify-docs.mjs` 실행 시 `r5=0` 및 Exit 0을 유지하고, `pnpm lint`와 `pnpm format:check`가 모두 Exit 0으로 통과한다.
- **AC-6**: `node scripts/verify-docs.mjs --help`와 `--warn-only` 동작이 기존과 동일하게 유지된다(규칙 1~4·6 무회귀).

## 9. 가정과 리스크
- **가정**:
  - ① `INT-20261204-014556` `spec.md` §6.4.4의 표 형식(백틱으로 감싼 `` `METHOD /path` ``)과 ②③ 문서의 엔드포인트 표기 형식은 현행 `REGISTRY_ENTRY_RE`/`ENDPOINT_REF_RE`와 호환된다.
  - 실행 환경 Node 버전은 `package.json:8` `"node": ">=22.12"` 이상이며 `node:test`를 기본 제공한다.
- **결정 및 사실 보정 기록**:
  - **D-01 (`intent.md` 승격 원칙)**: `IDEA-20261206-184009` 1건 = 1 intent 승격(폐기 대안 없음).
  - **문서↔문서 경계 사실 확인**: `intent.md` `## 문제`의 "문서·코드 간" 표현과 달리 실제 `scripts/verify-docs.mjs:244-291` 및 `INT-20261204-120552` `spec.md` §6.10은 ① `spec.md` §6.4.4 ↔ ②③ `spec.md`/`plan.md` 간 문서↔문서 검증이다. 본 명세는 실제 코드·원 설계 기준으로 범위를 고정한다.
- **리스크**:
  - `scripts/verify-docs.mjs` 최상위 실행 코드를 `main()`으로 이동할 때 스코프 변수(`violations`, `draftCounts`, `WARN_ONLY`, `INCLUDE_DONE` 등)가 누락되거나 `import.meta.url` 비교가 심볼릭 링크·상대 경로 인자에서 오동작할 위험 → `pathToFileURL(path.resolve(process.argv[1])).href`로 정규화하고 `pnpm lint`·`--help`·`--warn-only` 직접 실행으로 검증한다.
  - `scripts/verify-docs.test.mjs`가 `oxlint` 또는 `oxfmt --check packages scripts` 규칙에 걸릴 위험 → 구현 후 `pnpm lint` 및 `pnpm format:check`로 즉시 검증한다.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261206-184009`, `docs/intent/_ideas/INBOX.md`, 승격 `2026-12-06`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (`scripts/verify-docs.mjs` 규칙 5 `/path`만 비교·메서드 미대조, 개발자·에이전트 영향) | §1·§2 (문서↔문서 경계 보정 병기) | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (`METHOD /path` 단위 비교로 동일 경로 메서드 불일치 검출) | §4 (FR-1~FR-5)·§8 (AC-1~AC-6) | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (`scripts/verify-docs.mjs` 규칙 5, 관련 `INT-20261204-120552`) | §3 (`scripts/verify-docs.mjs` ±0행 실존 확인) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`AGENTS.md` §3 Surgical Changes, 규칙 5 외 변경 금지, UTF-8 No BOM·LF) | §5 (NFR-1~NFR-4)·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (INBOX 승격 1건 = 1 intent, 폐기 대안 없음) | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (규칙 5 외 규칙 및 `verify-invariants` 제외) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` 폐기 대안 없음 + `METHOD /path` 표기·`endpoint-registry` 규칙명 | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` `(해당 사항 없음)` — 출처 `docs/intent/done/` 검증(2026-12-06), `package.json:8` `"node": ">=22.12"` | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` `- 없음` + `## 제약` | §9·§10 (`- 없음`) | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (규칙 5 위치 확인 → spec/plan 산출 → `METHOD /path` 보강 및 테스트 추가) | §1·§9 (모의 독해) | §3·§6 | 통과 |

- **모의 독해 판정**: 통과 — 새 세션이 `spec.md`와 `plan.md`만으로 추가 질문 없이 `scripts/verify-docs.mjs` 규칙 5 보강, 순수 헬퍼 export·진입 가드 적용, `scripts/verify-docs.test.mjs` 작성 및 `node --test`·`pnpm lint`·`pnpm format:check` 검증까지 즉시 실행 가능하다.

## 10. 미해결 질문 (Open questions)
- 없음
