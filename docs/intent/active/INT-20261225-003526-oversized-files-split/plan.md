# Plan: 1,000줄 초과 파일 5개 책임별 모듈 분리
- Intent: [INT-20261225-003526](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:26+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier**: **Tier 3 (Strict)**
- **근거**:
  1. 다중 패키지(`packages/cli`, `packages/daemon`, `packages/embed`)에 걸친 5개 핵심 대형 모듈(분리 전 합계 6,581줄: `1,515 + 1,096 + 1,629 + 1,080 + 1,261`)의 대규모 구조 분리 작업이다.
  2. `packages/embed`는 번들 크기 상한(768KiB, `786,432B`) 제약과 React UI(`InspectorPanel.tsx`) 브라우저 회귀 리스크를 동반한다.
  3. Phase 2는 INT-20261225-011031·011032·011033·011034·011038·011039·011040·011041·011042 9건이 끝난 뒤에 해야 하므로 순서 조율이 필수다.

## 2. 실행 순서 (Steps)
> 기준: Phase 1은 커밋 `93ea0c1`에서 분리했다. 위치는 줄 번호가 아니라 심볼 이름으로 찾는다. 원 요구 출처: `IDEA-20261224-114800`.

### Phase 1 — `cli` · `daemon` 분리 (D-01) — 완료 (2026-12-27)
1. **Step 1 (`packages/cli/src/mcp-config.ts`)** — 완료
   - **작업**: `packages/cli/src/mcp-config/`의 `types.ts`·`json-parser.ts`·`json-editor.ts`·`json-config.ts`·`toml-parser.ts`·`toml-config.ts` 6개로 나누고, `mcp-config.ts`에서 public export 11개를 이름으로 re-export한다.
   - **롤백**: Phase 1 커밋을 `git revert`한다.
2. **Step 2 (`packages/daemon/src/anchor/code-anchor-verifier.ts`)** — 완료
   - **작업**: `packages/daemon/src/anchor/verifier/`의 `code-mask.ts`·`jsx-tags.ts`·`jsx-content.ts`·`fingerprint-match.ts`·`verify-anchor.ts` 5개로 나누고, `code-anchor-verifier.ts`에서 public export 7개를 이름으로 re-export한다.
   - **롤백**: Phase 1 커밋을 `git revert`한다.

**Phase 1 검증 결과**

| 항목 | 결과 |
| :--- | :--- |
| cli 테스트 | 298건 통과 |
| daemon 테스트 | 872건 통과, 2건 건너뜀 |
| 타입 검사·린트·빌드 | 통과 |
| 이동만 했는지 확인 | 분리 전후의 TypeScript 구문(AST) 비교 일치(선언·주석·export). 테스트 파일은 고치지 않음 |
| 정합성 리뷰 | 1-pass `PASS_WITH_NOTES`. §4의 2-pass는 아직 하지 않았으며 Step 7에서 한다 |
| `pnpm format:check` | **실패**. 이번에 건드리지 않은 embed 6개 파일(`embed/session.test.ts`, `embed/style-preview-flow.test.tsx`, `lib/preview/inline-style.test.ts`, `lib/style-request/dictionary.ts`, `lib/style-request/use-style-request-preview.test.tsx`, `lib/style-request/use-style-request-preview.ts`)의 포맷 때문이다. 새로 나눈 cli·daemon 파일은 걸리지 않았다 |

### Phase 2 — 선행 9건 완료 뒤 `embed` 3개 파일 분리 (D-01) — 대기
3. **Step 3 (착수 확인)**
   - **작업**: INT-20261225-011031·011032·011033·011034·011038·011039·011040·011041·011042이 모두 `done`인지 확인한다. 세 파일의 줄 수·export 목록·사용처와 번들 크기를 다시 재고, 세부 모듈 배치를 확정한다. 1,000줄 이하로 줄어든 파일은 나누지 않는다.
   - **검증**: `docs/intent/INDEX.md`에서 9건이 모두 `done`.
   - **롤백**: 해당 없음(읽기 전용).
4. **Step 4 (`packages/embed/lib/style-request/parse-style-request.ts`)**
   - **작업**: spec §6의 형제 모듈로 나눈다. `parseStyleRequest`는 진입점에 통째로 두고, 모듈 로드 때 계산하는 상수는 만드는 함수와 같은 파일에 둔다. public export 12개를 유지한다.
   - **검증**: `pnpm --filter @csspicker/embed test && pnpm --filter @csspicker/embed build && pnpm typecheck`, 번들 `≤ 786,432B`.
   - **롤백**: 이 Step의 커밋을 `git revert`한다.
5. **Step 5 (`packages/embed/lib/messages/schemas.ts`)**
   - **작업**: 공통 헬퍼와 도메인별 파서로 나눈다. 도메인 파일끼리는 import하지 않는다. public export 41개(재집계 값)를 유지한다.
   - **검증**: Step 4와 같다.
   - **롤백**: 이 Step의 커밋을 `git revert`한다.
6. **Step 6 (`packages/embed/embed/InspectorPanel.tsx`)**
   - **작업**: 순수 헬퍼, 런타임 구독 훅, 핸들러 훅, 필요한 화면 컴포넌트로 나눈다. 상태와 ref의 소유자는 `InspectorPanel`로 두고, 훅 호출·의존성·cleanup 순서를 유지한다. ref 동기화 effect가 구독 effect보다 먼저여야 한다.
   - **검증**: Step 4와 같고 브라우저 검증을 더한다.
   - **롤백**: 이 Step의 커밋을 `git revert`한다.
7. **Step 7 (통합 검증)**
   - **작업**: 전체 테스트·빌드·타입 검사, 1,000줄 초과 대상 파일 0건, public export 73개(재집계 값) 보존, 새 순환 의존성 0건, `AGENTS.md §4` 점검, Phase 1을 포함한 정합성 2-pass.
   - **검증**: §4 전체 통과와 정합성 `PASS`(또는 비차단 근거가 있는 `PASS_WITH_NOTES`).
   - **롤백**: 결함이 나온 Step의 커밋을 `git revert`하고 수정한다.

## 3. Intent 태스크 매핑
- `T-01` → Step 1·2(Phase 1) — 완료(2026-12-27)
- `T-02` → Step 3(Phase 2 착수 확인)
- `T-03`·`T-04`·`T-05` → Step 4·5·6
- `T-06` → Step 7(통합 검증)

## 4. 검증 계획 (DoD)
- **정합성 게이트**: `게이트: 필수(하드) / 근거: Tier 3 다중 패키지(cli·daemon·embed) 5개 대형 핵심 모듈 구조 분리 / 방식: 2-pass`
- **필수 검증 명령 (종료 코드 0)**:
  - `pnpm --filter csspicker test`
  - `pnpm --filter @csspicker/daemon test`
  - `pnpm --filter @csspicker/embed test`
  - `pnpm --filter @csspicker/embed build`
  - `pnpm typecheck`
- **구조·계약·제약 검증**:
  - 분리 대상 5개 파일 및 신규 하위 모듈 모두 1,000줄 이하 확인.
  - 기존 5개 진입점 Public export(총 73개, embed는 Phase 2 착수 때 재집계) 시그니처 보존 및 외부 사용처 import 경로 무변경 확인.
  - `@csspicker/embed` 빌드 번들 크기 `≤ 786,432B` 실측 확인.
  - `AGENTS.md §4` 준수(`cli`·`daemon` `.js` 확장자, `embed` Node 내장 모듈 import 0건, `import type`, `enum`/`namespace` 0건, 새 순환 의존성 0건, UTF-8 No BOM·순수 LF).
  - 순환 검사: `./node_modules/.bin/oxlint --import-plugin -D import/no-cycle <대상 src>`. 분리 전부터 있던 cli 3건(`approval.ts`·`environment.ts`·`init.ts`) 외에 추가가 없어야 한다.
  - 이동 확인: 분리 전후의 선언·주석·export를 구문(AST)으로 비교한다. 훅을 추출하는 `InspectorPanel.tsx`는 이 방법만으로 증명되지 않아 테스트와 브라우저로 보완한다.
  - `pnpm format:check`: 새로 만들거나 고친 파일에서 위반 0건.
- **F-E 브라우저 검증 (Tier 3 — `InspectorPanel.tsx` 분리 후)**:
  - 도구 우선순위 `ego-browser → Aside MCP → 프로젝트 E2E(Playwright)` 순으로 실행해 콘솔 에러 0건 및 인스펙터 패널 정상 렌더링을 확인한다(모두 미가용 시 미수행 사유 보고).

## 5. 리스크 · 파급
| 리스크 | 영향 | 완화 · 대응 |
| :--- | :--- | :--- |
| 선행 embed intent와의 위치 밀림·병합 충돌 | 세 파일이 계속 커지고 바뀐다 | Phase 2는 INT-20261225-011031·011032·011033·011034·011038·011039·011040·011041·011042 완료 뒤 착수(Step 3) |
| export 목록 변동 | 선행 intent가 `schemas.ts` export를 더 늘릴 수 있다 | Step 3에서 재집계하고 그 목록을 기준으로 비교 |
| `@csspicker/embed` 번들 크기 상한 초과 | 상한 `786,432B`. 선행 intent가 여유를 먼저 쓴다 | Step 3에서 다시 재고, Step 4·5·6 직후마다 증감을 기록 |
| 하위 모듈 간 순환 의존성 발생 | ESM 초기화 시점 `undefined` 참조 오류 | 공통 타입·상수·유틸을 리프(leaf) 모듈로 먼저 분리해 단방향 DAG 유지 |
| `InspectorPanel.tsx` 훅 추출 시 React effect/ref 타이밍 변질 | 데몬 연결·hover-pin·키보드 단축키 회귀 | 기존 effect 의존성·cleanup 순서 1:1 보존 + 단위 테스트 및 브라우저 검증 |
| `cli`·`daemon` 상대 import `.js` 확장자 누락 | `NodeNext` 타입체크·런타임 로드 실패 | Step 1·2 완료 시 `pnpm typecheck` 및 패키지 테스트 즉시 실행 |

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Spec/Plan Gate 통과"] --> P1A["Step 1: cli/mcp-config.ts 분리 (완료)"]
  P1A --> V1A["검증: csspicker test + typecheck"]
  V1A --> P1B["Step 2: daemon/code-anchor-verifier.ts 분리 (완료)"]
  P1B --> V1B["검증: daemon test + typecheck"]
  V1B --> G2{"Step 3: 011031~034·038~042 모두 done?"}
  G2 -- "미완료 (대기)" --> HOLD["Phase 2 대기 (Phase 1 결과 보존)"]
  G2 -- "완료" --> P2A["Step 4: embed/parse-style-request.ts 분리"]
  P2A --> P2B["Step 5: embed/schemas.ts 분리"]
  P2B --> P2C["Step 6: embed/InspectorPanel.tsx 분리"]
  P2C --> V2["Step 7: 전체 test + embed build(786,432B 이하) + typecheck + 브라우저 검증"]
  V2 --> REV["zAgent-conformance-reviewer 2-pass 정합성 검증"]
  REV --> DONE["구현 완료 보고 (done 전이는 사용자 확인 후)"]
```
