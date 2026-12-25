# Plan: 1,000줄 초과 파일 5개 책임별 모듈 분리
- Intent: [INT-20261225-003526](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:26+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier**: **Tier 3 (Strict)**
- **근거**:
  1. 다중 패키지(`packages/cli`, `packages/daemon`, `packages/embed`)에 걸친 5개 핵심 대형 모듈(실측 합계 6,223줄: `1,515 + 1,096 + 1,343 + 1,071 + 1,198`)의 대규모 구조 분리 작업이다.
  2. `packages/embed`는 번들 크기 상한(`583,680B`, 현재 `565,211B`, 여유 `18,469B`) 제약과 React UI(`InspectorPanel.tsx`) 브라우저 회귀 리스크를 동반한다.
  3. 선행 `active` intent(`INT-20261224-130822`) 및 관련 intent(`INT-20261225-003524`)와의 의존·순서 조율이 필수적이다.

## 2. 실행 순서 (Steps)
> 기준 환경: HEAD `06d96d3`, pnpm 모노레포 (2026-12-25 실측). 원 요구 출처: `IDEA-20261224-114800`.

### Phase 1 — `cli` · `daemon` 선행 분리 (D-01)
1. **Step 1 (`packages/cli/src/mcp-config.ts`, 1,515줄 분리)**
   - **작업**: 공유 타입(`:1-16`), JSON AST·파서·변환·편집·경로 API(`:18-664`), TOML 타입·스캐너·파서·값/배열 파서·MCP 서버 API(`:666-1515`)를 `packages/cli/src/mcp-config/` 하위 모듈로 추출하고, `mcp-config.ts`에서 Public export 11개(타입 3 + 함수 8)를 re-export한다. 모든 내부 상대 import에 `.js` 확장자를 명시한다.
   - **검증**: `pnpm --filter csspicker test && pnpm typecheck` (종료 코드 0, 외부 사용처 `mcp-clients.ts:5-16` 등 무변경).
   - **롤백**: `git checkout -- packages/cli/src/mcp-config.ts` 및 신규 `packages/cli/src/mcp-config/` 디렉토리 삭제.
2. **Step 2 (`packages/daemon/src/anchor/code-anchor-verifier.ts`, 1,096줄 분리)**
   - **작업**: 타입·상수·문자열 유틸(`:35-74`), 코드·JSX·정규식 마스킹(`:76-349`, `:443-545`), 소유자·지문·속성·JSX 추출(`:351-441`, `:547-668`), `ElementView`·좌표·매칭(`:670-842`), 파일 스캔·`verifyAnchor`·팩토리·위치 동기화(`:844-1096`)를 하위 모듈로 분리하고, `code-anchor-verifier.ts`에서 Public export 7개(타입 2 + 함수 5)를 re-export한다. 모든 내부 상대 import에 `.js` 확장자를 명시한다.
   - **검증**: `pnpm --filter @csspicker/daemon test && pnpm typecheck` (종료 코드 0, 외부 사용처 `definition-location-resolver.ts:9`, `workspace-isolation-filter.ts:11`, `change-pipeline.ts:18-21`, `server.ts:17` 무변경).
   - **롤백**: `git checkout -- packages/daemon/src/anchor/code-anchor-verifier.ts` 및 신규 하위 파일 삭제.

### Phase 2 — 선행 게이트 확인 후 `embed` 3개 파일 분리 (D-01)
3. **Step 3 (Phase 2 착수 게이트 확인)**
   - **작업**: `INT-20261224-130822`(`active`)의 `done` 전이 완료 여부와 `INT-20261225-003524` 실행 순서 확정(spec §10 Q1)을 확인하고, `InspectorPanel.tsx`(현재 1,198줄) 및 `schemas.ts`(1,071줄)의 최신 라인 구조를 재확인한다.
   - **검증**: `docs/intent/INDEX.md` 상 `INT-20261224-130822` 상태가 `done`임이 확인됨.
   - **롤백**: 해당 없음(읽기 전용 게이트).
4. **Step 4 (`packages/embed/lib/style-request/parse-style-request.ts`, 1,343줄 분리)**
   - **작업**: 한국어 사전·어미·공개 상수/타입(`:28-119`), 내부 래퍼·위험 구문·분할·조사(`:121-279`), 색상·길이·토큰화·경계·상태 수식어·속성 경계 분리(`:281-787`), 속성별 값 파서(`:789-1101`), CSS 표기·폴백·구절 평가·진입점(`:1103-1343`)을 책임별 하위 모듈로 분리하고, `parse-style-request.ts`에서 Public export 12개(상수 2 + 타입 8 + 함수 2)를 re-export한다.
   - **검증**: `pnpm --filter @csspicker/embed test && pnpm --filter @csspicker/embed build && pnpm typecheck` + 번들 크기 `≤ 583,680B` 확인.
   - **롤백**: `git checkout -- packages/embed/lib/style-request/parse-style-request.ts` 및 신규 하위 파일 삭제.
5. **Step 5 (`packages/embed/lib/messages/schemas.ts`, 1,071줄 분리)**
   - **작업**: 공통 `ParseResult`/헬퍼(`:76-89`) 및 도메인별 메시지 파서(Pick·편집 컨텍스트 `:91-291`, 프리뷰·에이전트 프리뷰 `:293-413`/`567-654`, 인라인·LLM `:415-565`, 탭/Hover Pin·에뮬레이션·2D 하이라이트·레이어 스택 `:656-838`, DOM 이동 `:840-1071`)를 하위 모듈로 분리하고, `schemas.ts`에서 Public export 39개(`INT-20261225-003524` 선행 시 36개)를 re-export한다.
   - **검증**: `pnpm --filter @csspicker/embed test && pnpm --filter @csspicker/embed build && pnpm typecheck` + 번들 크기 `≤ 583,680B` 확인.
   - **롤백**: `git checkout -- packages/embed/lib/messages/schemas.ts` 및 신규 하위 파일 삭제.
6. **Step 6 (`packages/embed/embed/InspectorPanel.tsx`, 1,198줄 분리)**
   - **작업**: 순수 헬퍼·타입(`:57-133`), hover-pin/ref/키보드·런타임/데몬 연결 effect 커스텀 훅(`:234-642`), 핸들러 모듈(`:644-864`), 하위 프리젠테이션 섹션 컴포넌트(`:876-1197`)를 분리하고, `InspectorPanel.tsx`에서 `InspectorPanelProps`와 `InspectorPanel` Public export 2개를 유지한다.
   - **검증**: `pnpm --filter @csspicker/embed test && pnpm --filter @csspicker/embed build && pnpm typecheck` + 번들 크기 `≤ 583,680B` + F-E 브라우저 검증.
   - **롤백**: `git checkout -- packages/embed/embed/InspectorPanel.tsx` 및 신규 하위 파일 삭제.
7. **Step 7 (통합 회귀·컨벤션·정합성 최종 검증)**
   - **작업**: 전체 대상 패키지 테스트·빌드·타입체크, 1,000줄 초과 파일 0건 확인, Public export 71개(또는 68개) 무손실 확인, 순환 의존성 0건 및 `AGENTS.md §4` 컨벤션 점검, `zAgent-conformance-reviewer` 2-pass 정합성 검증을 수행한다.
   - **검증**: §4 DoD 전체 명령 통과 및 정합성 `PASS`(또는 비차단 근거 기재 `PASS_WITH_NOTES`).
   - **롤백**: 결함 발견 Step 단위로 `git revert` 또는 해당 Phase 변경분 복원 후 수정 루프 재실행.

## 3. Intent 태스크 매핑
- 현재 `intent.md` 태스크: `- [ ] T-01 [P2] (착수 시 분해 예정)` (미분해 상태).
- `planned → active` 전이 시 `T-01`을 아래 Step 매핑에 따라 원자적 태스크로 분해한다:
  - `T-01` → Phase 1: Step 1(`mcp-config.ts`), Step 2(`code-anchor-verifier.ts`)
  - `T-02` (분해 예정) → Phase 2 선행 게이트: Step 3(`INT-20261224-130822` 완료 및 `INT-20261225-003524` 순서 확인)
  - `T-03`~`T-05` (분해 예정) → Phase 2: Step 4(`parse-style-request.ts`), Step 5(`schemas.ts`), Step 6(`InspectorPanel.tsx`)
  - `T-06` (분해 예정) → 통합 검증: Step 7(전체 테스트·번들·브라우저·2-pass 정합성 검증)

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
  - 기존 5개 진입점 Public export(총 71개; `INT-20261225-003524` 선행 시 68개) 시그니처 보존 및 외부 사용처 import 경로 무변경 확인.
  - `@csspicker/embed` 빌드 번들 크기 `≤ 583,680B` 실측 확인(기준 `565,211B`, 여유 `18,469B`).
  - `AGENTS.md §4` 준수(`cli`·`daemon` `.js` 확장자, `embed` Node 내장 모듈 import 0건, `import type`, `enum`/`namespace` 0건, 순환 의존성 0건, UTF-8 No BOM·순수 LF).
- **F-E 브라우저 검증 (Tier 3 — `InspectorPanel.tsx` 분리 후)**:
  - 도구 우선순위 `ego-browser → Aside MCP → 프로젝트 E2E(Playwright)` 순으로 실행해 콘솔 에러 0건 및 인스펙터 패널 정상 렌더링을 확인한다(모두 미가용 시 미수행 사유 보고).

## 5. 리스크 · 파급
| 리스크 | 영향 | 완화 · 대응 |
| :--- | :--- | :--- |
| `INT-20261224-130822`(`active`)와의 라인 드리프트·병합 충돌 | `InspectorPanel.tsx`가 이미 `1,069줄 → 1,198줄`(+129줄) 증가했으며 추가 변경 가능 | D-01 준수: Phase 1(`cli`·`daemon`) 선행, Phase 2는 `130822` `done` 이후 착수(Step 3 게이트) |
| `INT-20261225-003524`와의 `schemas.ts` 중복 수정 | 미사용 export 3종(`MAX_COMPONENT_NAME_LENGTH`, `parsePreviewEmulationResult`, `parseTabNavigated`) 충돌 | `spec.md §10` Q1에서 순서 확정 후 Step 5 진행 |
| `@csspicker/embed` 번들 크기 상한 초과 | 현재 `565,211B` / 상한 `583,680B`로 여유 `18,469B`에 불과 | Step 4·5·6 직후마다 `pnpm --filter @csspicker/embed build`로 바이트 증감 실측, 과다 래핑 즉시 제거 |
| 하위 모듈 간 순환 의존성 발생 | ESM 초기화 시점 `undefined` 참조 오류 | 공통 타입·상수·유틸을 리프(leaf) 모듈로 먼저 분리해 단방향 DAG 유지 |
| `InspectorPanel.tsx` 훅 추출 시 React effect/ref 타이밍 변질 | 데몬 연결·hover-pin·키보드 단축키 회귀 | 기존 effect 의존성·cleanup 순서 1:1 보존 + 단위 테스트 및 브라우저 검증 |
| `cli`·`daemon` 상대 import `.js` 확장자 누락 | `NodeNext` 타입체크·런타임 로드 실패 | Step 1·2 완료 시 `pnpm typecheck` 및 패키지 테스트 즉시 실행 |

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Spec/Plan Gate 통과 및 §10 미해결 질문 확정"] --> P1A["Step 1: cli/mcp-config.ts 분리 (1,515줄)"]
  P1A --> V1A["검증: csspicker test + typecheck"]
  V1A --> P1B["Step 2: daemon/code-anchor-verifier.ts 분리 (1,096줄)"]
  P1B --> V1B["검증: daemon test + typecheck"]
  V1B --> G2{"Step 3: INT-20261224-130822 done 및 003524 순서 확정?"}
  G2 -- "미완료 (대기)" --> HOLD["Phase 2 대기 (Phase 1 결과 보존)"]
  G2 -- "완료" --> P2A["Step 4: embed/parse-style-request.ts 분리 (1,343줄)"]
  P2A --> P2B["Step 5: embed/schemas.ts 분리 (1,071줄)"]
  P2B --> P2C["Step 6: embed/InspectorPanel.tsx 분리 (1,198줄)"]
  P2C --> V2["Step 7: 전체 test + embed build(<=583,680B) + typecheck + 브라우저 검증"]
  V2 --> REV["zAgent-conformance-reviewer 2-pass 정합성 검증"]
  REV --> DONE["구현 완료 보고 (done 전이는 사용자 확인 후)"]
```
