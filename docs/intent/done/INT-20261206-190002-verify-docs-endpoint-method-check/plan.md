# Plan: verify-docs 규칙 5(endpoint-registry) METHOD /path 비교 보강
- Intent: [INT-20261206-190002](intent.md) | Status: done | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T23:59:50+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **판정: Tier 2 (Standard)**
- **근거**:
  - 변경 대상이 `scripts/verify-docs.mjs` 1개 스크립트(규칙 5 로직 보강 + 순수 헬퍼 export + CLI 진입 가드)와 신규 단위 테스트 `scripts/verify-docs.test.mjs` 1개 파일로 국소적이며, 워크스페이스 패키지(`packages/*`)·스키마·런타임 의존성 변경이 없다.
  - 단, `scripts/verify-docs.mjs`는 `pnpm lint`에 통합된 가드레일 실행 스크립트(`[배포·계약 자산 경로]`)이고 테스트 구조화(진입 가드)와 단위 테스트 검증이 수반되므로 Tier 1(Fast-path) 대신 **Tier 2**로 산정하고, 정합성 게이트는 §A 3호(②) `필수(하드)` `2-pass`를 적용한다.

## 2. 실행 순서 (Steps)
1. **Step 1 — `scripts/verify-docs.mjs` 규칙 5 순수 헬퍼 추출 및 `METHOD /path` 보강**
   - `scripts/verify-docs.mjs:8-10`: `node:url`에서 `pathToFileURL`을 함께 import한다.
   - `scripts/verify-docs.mjs:108-112`: `normalizePath(rawPath)`를 `export function normalizePath(rawPath)`로 전환한다.
   - `normalizeEndpoint(method, rawPath)`, `extractRegisteredEndpoints(lines)`, `findEndpointViolations(lines, registered, rel)`를 named export로 추가한다(FR-1~FR-3).
   - `scripts/verify-docs.mjs:244-291`: 규칙 5 본문이 `extractRegisteredEndpoints`와 `findEndpointViolations`를 호출하도록 교체해 `METHOD /path` 단위로 등록·대조한다.
   - **검증**: `node scripts/verify-docs.mjs` 실행 시 `r5=0` 및 Exit 0 확인.
   - **롤백**: `git checkout -- scripts/verify-docs.mjs`.
2. **Step 2 — `scripts/verify-docs.mjs` CLI 직접 실행 진입 가드 적용**
   - `scripts/verify-docs.mjs:44-47` 및 `scripts/verify-docs.mjs:114-338`의 최상위 실행·`process.exit(...)` 구간을 `main()` 함수로 감싸고, `if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) { main(); }` 가드로 직접 실행 시에만 동작하도록 한다(FR-4).
   - **검증**: `node scripts/verify-docs.mjs`, `node scripts/verify-docs.mjs --help`, `node scripts/verify-docs.mjs --warn-only` 실행 결과·종료 코드 기존과 동일 확인.
   - **롤백**: `git checkout -- scripts/verify-docs.mjs`.
3. **Step 3 — `scripts/verify-docs.test.mjs` 회귀 테스트 작성**
   - Node 내장 `node:test`와 `node:assert/strict`만으로 `scripts/verify-docs.test.mjs`를 작성한다(FR-5, NFR-1).
   - 케이스 구성:
     1. `normalizePath` / `normalizeEndpoint` — 쿼리스트링 제거, 끝 구두점(`[.,)]+`) 제거, 단일 공백 결합.
     2. `extractRegisteredEndpoints` — 실제 ① `spec.md` §6.4.4에서 15개 `METHOD /path` 추출, `GET /pair?code=<one-time>` → `GET /pair` 정규화, `WS /ws` 제외, 한 줄 다중 엔드포인트(`POST /screenshots` · `GET /screenshots/:id`) 모두 추출, 섹션 부재 시 빈 `Set`.
     3. `findEndpointViolations` — 동일 경로 미등재 메서드(`DELETE /changes`, `PUT /changes`, `PATCH /project-roots`, `GET /changes/claim`, `POST /health`) 검출 및 1-based 줄 번호·메시지(`'METHOD /path' 미등재(① §6.4.4)`) 검증, 등재 15개 조합(쿼리스트링·구두점·다중 엔드포인트 포함) 위반 0건, 경로 파라미터(`DELETE /changes/:id`, `GET /screenshots/:id`) 메서드 불일치 검출.
   - **검증**: `node --test scripts/verify-docs.test.mjs` 전 케이스 Pass(Exit 0).
   - **롤백**: `rm scripts/verify-docs.test.mjs`.
4. **Step 4 — 전체 린트·포맷·인코딩 최종 검증 및 2-pass 정합성 리뷰**
   - `node --test scripts/verify-docs.test.mjs`, `pnpm lint`, `pnpm format:check` 실행(Exit 0).
   - 변경·신규 파일 UTF-8 No BOM·순수 LF 확인.
   - `zAgent-conformance-reviewer` `2-pass` 정합성 검증 통과.
   - **롤백**: `git checkout -- scripts/verify-docs.mjs && rm -f scripts/verify-docs.test.mjs`.

## 3. Intent 태스크 매핑
- `(intent.md에 태스크 미분해 — 현재 - [ ] T-01 [P2] (착수 시 분해 예정) 1건만 존재)`
- 구현 착수(`planned` → `active`) 시 아래 분해를 권장한다:
  - `T-01` → Step 1·Step 2: `scripts/verify-docs.mjs` 규칙 5 `METHOD /path` 비교 보강 및 순수 헬퍼 export·진입 가드 적용
  - `T-02` → Step 3: `scripts/verify-docs.test.mjs` 메서드 불일치 회귀 테스트 작성
  - `T-03` → Step 4: `node --test`·`pnpm lint`·`pnpm format:check` 검증 및 정합성 리뷰 통과

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**:
  - 게이트: 필수(하드) / 근거: ② [배포·계약 자산 경로](scripts/verify-docs.mjs) 실질 스크립트 변경 / 방식: 2-pass
- **실행 명령 및 합격 기준**:
  - 단위·회귀 테스트: `node --test scripts/verify-docs.test.mjs` — 전 테스트 Pass, Exit 0 (AC-1~AC-4).
  - 문서 정합성 가드레일: `node scripts/verify-docs.mjs` — `r5=0`, Exit 0 (AC-5).
  - CLI 옵션 무회귀: `node scripts/verify-docs.mjs --help` (Exit 0), `node scripts/verify-docs.mjs --warn-only` (Exit 0) (AC-6).
  - 정적 분석·가드레일 통합: `pnpm lint` (`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`) — Exit 0 (AC-5, NFR-3).
  - 포맷 검사: `pnpm format:check` (`oxfmt --check packages scripts`) — Exit 0 (NFR-3).
  - 인코딩·줄바꿈: `scripts/verify-docs.mjs`, `scripts/verify-docs.test.mjs` UTF-8 No BOM·순수 LF(CR 0건) 확인 (NFR-3).

## 5. 리스크 · 파급
- **규칙 1~4·6 회귀 리스크**: `main()` 래핑 시 최상위 상태 배열(`violations`, `draftCounts`) 초기화나 `--help` 조기 종료가 누락될 수 있음 → `main()` 내부에서 상태·옵션을 지역화하고 `pnpm lint`·`--help`·`--warn-only`로 회귀 확인.
- **경로·OS 진입 가드 호환성**: 상대 경로(`node scripts/verify-docs.mjs`)와 절대 경로 실행 모두에서 `import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href`가 참이 되어야 함 → CLI 직접 실행 및 `node --test` import 두 경로 모두 검증.
- **범위 이탈 방지**: `intent.md`의 "문서·코드 간" 표현을 확대 해석해 `packages/daemon` 코드 스캔을 추가하지 않는다(범위 밖·Surgical Changes 준수, 결정 `D-01` 및 `INT-20261204-120552` `spec.md` §6.10 기준 유지).
- **포맷/린트 충돌**: `scripts/`는 `oxlint`와 `oxfmt --check packages scripts` 대상이므로 신규 `scripts/verify-docs.test.mjs`도 동일 린트·포맷 규칙을 만족해야 함.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["시작 (Spec/Plan Gate 통과)"] --> S1["Step 1: 규칙 5 헬퍼 추출 및 METHOD /path 보강"]
  S1 --> S2["Step 2: main() 래핑 및 CLI 진입 가드 적용"]
  S2 --> S3["Step 3: scripts/verify-docs.test.mjs 작성"]
  S3 --> S4["Step 4: node --test, pnpm lint, pnpm format:check"]
  S4 --> G{"검증 통과?"}
  G -- "실패" --> S1
  G -- "통과" --> R["zAgent-conformance-reviewer (2-pass)"]
  R --> D["완료 보고"]
```
