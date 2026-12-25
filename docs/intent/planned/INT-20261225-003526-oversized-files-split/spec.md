# Spec: 1,000줄 초과 파일 5개 책임별 모듈 분리
- Intent: [INT-20261225-003526](intent.md) | Status: planned | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:26+09:00

## 1. 개요
- **원 요구**: `[P2] 1,000줄 초과 초대형 God 파일 5개(mcp-config.ts, parse-style-request.ts, code-anchor-verifier.ts, InspectorPanel.tsx, schemas.ts) 책임별 모듈 분리 — packages/cli, embed, daemon (2026-12-24 종합 진단)` (출처: `IDEA-20261224-114800`).
- **배경 및 문제**: `packages/cli`, `packages/daemon`, `packages/embed`의 소스 파일 5개가 각각 1,000줄을 초과하고 다수의 책임을 단일 파일에 혼재하고 있어, 개발자와 에이전트가 변경 위치를 찾기 어렵고 서로 다른 작업이 동일 파일에서 병합 충돌을 일으키기 쉽다.
- **목표**: 5개 대형 파일을 동작 변경 없이 책임별 하위 모듈로 분리해 파일명만으로 역할을 식별할 수 있게 하며, 기존 5개 진입점의 공개 계약(public export)과 테스트 결과를 100% 유지한다.
- **실행 순서 원칙(D-01)**: `packages/cli`(`mcp-config.ts`)와 `packages/daemon`(`code-anchor-verifier.ts`)을 Phase 1로 선행 분리하고, `packages/embed` 3개 파일은 선행 `active` intent(`INT-20261224-130822`) 완료 및 `INT-20261225-003524` 순서 확인 후 Phase 2로 분리한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 아래 5개 1,000줄 초과 소스 파일의 책임별 하위 모듈 분리 및 기존 진입점 파사드(re-export) 유지:
  1. `packages/cli/src/mcp-config.ts` (1,515줄)
  2. `packages/daemon/src/anchor/code-anchor-verifier.ts` (1,096줄)
  3. `packages/embed/lib/style-request/parse-style-request.ts` (1,343줄)
  4. `packages/embed/lib/messages/schemas.ts` (1,071줄)
  5. `packages/embed/embed/InspectorPanel.tsx` (1,198줄 — `intent.md` 기재 1,069줄 대비 +129줄 드리프트 반영)
- 분리된 하위 모듈의 타입·import 정리(`NodeNext` `.js` 확장자, `import type`, 순환 의존성 제거).
- 패키지별 기존 단위 테스트·타입체크·`@csspicker/embed` 빌드 및 번들 크기 상한 검증.

### Out-of-scope
- 기능 추가, 버그 수정, 리팩토링을 빙자한 동작 변경.
- 공개 계약(public export 심볼명·시그니처·반환값·에러 형식) 변경.
- 테스트 파일(`*.test.ts(x)`) 및 lock 파일의 분리("5개"는 테스트와 lock 파일을 제외한 소스 기준).
- `schemas.ts`의 미사용 export 자체 삭제 작업(`INT-20261225-003524` 소관; 본 intent에서는 순서만 조율).
- 신규 외부 의존성 또는 번들러/린터 도구 도입.

## 3. 영향 시스템 · 모듈 · 데이터
- **영향 사용자**: 개발자 및 코딩 에이전트(최종 사용자 관점의 동작 변화 없음).
- **대상 5개 파일 및 실측 책임 경계(2026-12-25 실측 ±0행)**:
  1. `packages/cli/src/mcp-config.ts` (1,515줄, Public export 11개: 타입 3 + 함수 8)
     - 내부 구간: 공유 타입 `:1-16`, JSON AST/편집 타입 `:18-56`, JSON(C) 파서 `:58-223`, 변환/동등성 `:225-272`, 포맷팅/편집 `:274-381`, JSON 경로 API `:383-664`, TOML 구분선/타입 `:666-689`, TOML 스캐너/파서 `:691-1201`, TOML 값/배열 파서 `:1203-1348`, TOML MCP 서버 API `:1350-1515` (`intent.md` 참조 요약: JSON(C) 파서·편집기 `1-665`, TOML 파서·편집기 `666-1515`).
     - 외부 사용처: `mcp-clients.ts:5-16`, `mcp-clients.test.ts:13`, `mcp-config.test.ts:2-12`.
  2. `packages/daemon/src/anchor/code-anchor-verifier.ts` (1,096줄, Public export 7개: 타입 2 + 함수 5)
     - 내부 구간: import/계약 `:1-33`, 타입/상수 `:35-66`, 문자열 유틸 `:68-74`, `maskCode` `:76-155`, JSX 표현식/텍스트 마스킹 `:157-349`, 소유자/지문 `:351-395`, `attributeValue` `:397-441`, `maskRegexLiterals` `:443-545`, JSX 태그/className/텍스트 추출 `:547-668`, `ElementView`/좌표 `:670-733`, 매칭 `:735-842`, `scanFile`/`toRelativeFile` `:844-890`, `verifyAnchor` `:892-1048`, `createCodeAnchorVerifier` `:1050-1073`, `syncLocationWithVerification` `:1075-1096`.
     - 외부 사용처: `definition-location-resolver.ts:9`, `workspace-isolation-filter.ts:11`, `change-pipeline.ts:18-21`, `server.ts:17`, 테스트 3파일.
  3. `packages/embed/lib/style-request/parse-style-request.ts` (1,343줄, Public export 12개: 상수 2 + 타입 8 + 함수 2)
     - 내부 구간: import `:1-26`, 한국어 사전/어미 `:28-58`, 공개 상수·타입 `:60-119`, 내부 래퍼/ASCII `:121-154`, 위험 구문/분할/조사 `:156-279`, 색상/길이 `:281-347`, 토큰화/경계/상태 수식어 `:349-617`, 값형 토큰/속성 경계 분리 `:619-787`, 속성별 값 파서 `:789-1101`, CSS 표기/암시적/폴백 `:1103-1176`, 단일 구절 평가 `:1178-1288`, 진입점 `parseStyleRequest` `:1290-1343`.
     - 외부 사용처: `use-style-request-preview.ts:21-31`, `StyleRequestInput.tsx:3-8,17`, `EditPanel.tsx:7`, 테스트 4파일.
  4. `packages/embed/lib/messages/schemas.ts` (1,071줄, Public export 39개: 타입 1 + 상수 2 + 함수 36)
     - 내부 구간: import `:1-74`, 공통 `ParseResult`/헬퍼 `:76-89`, Pick `:91-118`, 편집 컨텍스트 `:120-291`, 프리뷰 `:293-413`, 인라인·LLM `:415-565`, 에이전트 프리뷰 `:567-654`, 탭/Hover Pin `:656-718`, 에뮬레이션 `:720-770`, 2D 하이라이트 `:772-788`, 레이어 스택 `:790-838`, DOM 이동 `:840-1071`.
     - 외부 사용처: `InspectorPanel.tsx:27-37`, `main-world/install.ts:20-25`, `background-router.ts:5`, `install-content.ts:37-62`, `use-style-request-preview.ts:11-14`, `schemas.test.ts:2-30`.
     - 프로덕션 미사용 export 3종: `MAX_COMPONENT_NAME_LENGTH`, `parsePreviewEmulationResult`, `parseTabNavigated` (`INT-20261225-003524`와 순서 확인 필요).
  5. `packages/embed/embed/InspectorPanel.tsx` (1,198줄 — `intent.md` 기재 1,069줄 대비 +129줄 증가, Public export 2개: `InspectorPanelProps`, `InspectorPanel`)
     - 내부 구간: import `:1-55`, 타입/순수 헬퍼 `:57-133`, `InspectorPanel` `:135-1198` (상태/ref `:136-173`, 훅 연결 `:175-232`, hover-pin/ref/키보드 effect `:234-350`, 런타임/데몬 연결 effect `:352-642`, 핸들러 `:644-864`, 파생값 `:866-874`, JSX 렌더링 `:876-1197`).
     - 외부 사용처: `embed-app.tsx:7`, `InspectorPanel.test.tsx:26`.
- **선행 intent 현황(드리프트 반영)**: `intent.md`에 열거된 `INT-20261224-125448`, `INT-20261224-125449`, `INT-20261224-130819`, `INT-20261224-130820`, `INT-20261224-130821`은 `done` 완료되었으며, `INT-20261224-130822`만 현재 `active` 상태다.
- **데이터·스키마 영향**: 영속 데이터 및 `@csspicker/shared` 계약 변경 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (`mcp-config.ts` 분리)**: `packages/cli/src/mcp-config.ts`(1,515줄)를 공유 타입, JSON(C) 파서·편집기·경로 API(`:18-664`), TOML 스캐너·파서·값/배열 파서·MCP 서버 API(`:666-1515`) 책임별 하위 모듈로 분리하고, 기존 `mcp-config.ts`에서 Public export 11개(타입 3 + 함수 8)를 그대로 re-export한다.
- **FR-2 (`code-anchor-verifier.ts` 분리)**: `packages/daemon/src/anchor/code-anchor-verifier.ts`(1,096줄)를 타입·상수·문자열 유틸(`:35-74`), 코드·JSX·정규식 마스킹(`:76-349`, `:443-545`), 소유자·지문·속성·JSX 추출(`:351-441`, `:547-668`), `ElementView`·좌표·매칭(`:670-842`), 파일 스캔·`verifyAnchor`·팩토리·위치 동기화(`:844-1096`) 책임별 하위 모듈로 분리하고, 기존 `code-anchor-verifier.ts`에서 Public export 7개(타입 2 + 함수 5)를 그대로 re-export한다.
- **FR-3 (`parse-style-request.ts` 분리)**: `packages/embed/lib/style-request/parse-style-request.ts`(1,343줄)를 한국어 사전·어미·공개 상수/타입(`:28-119`), 위험 구문·분할·조사·ASCII 래퍼(`:121-279`), 색상·길이·토큰화·경계·상태 수식어·속성 경계 분리(`:281-787`), 속성별 값 파서(`:789-1101`), CSS 표기·폴백·구절 평가·`parseStyleRequest` 진입점(`:1103-1343`) 책임별 하위 모듈로 분리하고, 기존 `parse-style-request.ts`에서 Public export 12개(상수 2 + 타입 8 + 함수 2)를 그대로 re-export한다.
- **FR-4 (`schemas.ts` 분리)**: `packages/embed/lib/messages/schemas.ts`(1,071줄)를 공통 `ParseResult`/헬퍼(`:76-89`)와 도메인별 메시지 파서 모듈(Pick·편집 컨텍스트 `:91-291`, 프리뷰·에이전트 프리뷰 `:293-413`/`567-654`, 인라인·LLM `:415-565`, 탭/Hover Pin·에뮬레이션·2D 하이라이트·레이어 스택 `:656-838`, DOM 이동 `:840-1071`)로 분리하고, 기존 `schemas.ts`에서 Public export 39개(타입 1 + 상수 2 + 함수 36; 단, `INT-20261225-003524`가 선행 완료되어 3개 미사용 export가 제거된 경우 36개)를 그대로 re-export한다.
- **FR-5 (`InspectorPanel.tsx` 분리)**: `packages/embed/embed/InspectorPanel.tsx`(1,198줄)를 순수 헬퍼·타입(`:57-133`), effect/연결 커스텀 훅(`:234-642`), 핸들러·액션 모듈(`:644-864`), 하위 프리젠테이션 섹션 컴포넌트(`:876-1197`)로 책임별 분리하고, 기존 `InspectorPanel.tsx`에서 `InspectorPanelProps`와 `InspectorPanel` Public export 2개를 그대로 유지한다.
- **FR-6 (2단계 분리 순서 준수 — D-01)**: Phase 1(`packages/cli`, `packages/daemon`)을 먼저 수행하고, Phase 2(`packages/embed` 3개 파일)는 `INT-20261224-130822`(`active`) 완료(`done`) 및 `INT-20261225-003524` 순서 확정 이후에만 착수한다.
- **FR-7 (호출부 무변경 및 단방향 의존)**: 외부 사용처의 import 경로를 변경하지 않으며(기존 5개 파일이 파사드/배럴 유지), 각 파일에서 분리된 하위 모듈 간 순환 의존성(circular dependency)이 0건이어야 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (동작 무변경)**: 모든 분리 전후로 외부 관찰 가능 동작, 반환값, 에러 메시지, React 렌더링 및 이벤트 흐름이 100% 동일해야 한다.
- **NFR-2 (번들 크기 상한)**: `@csspicker/embed` 빌드 산출물은 번들 상한 `583,680B` 이하를 유지해야 한다(기준 실측 `565,211B`, 여유 `18,469B`). 배럴 파일 분리로 인한 불필요한 번들 오버헤드(동적 import·중복 헬퍼 복사 등)를 금지한다.
- **NFR-3 (코드 컨벤션·TS 제약)**:
  - `packages/cli`, `packages/daemon`의 상대 경로 import에는 `.js` 확장자를 명시한다(`NodeNext`).
  - `packages/embed`는 Node 내장 모듈을 import하지 않는다.
  - 타입 전용 import는 `import type`을 사용하고(`verbatimModuleSyntax`), `enum`·`namespace`를 사용하지 않으며(`erasableSyntaxOnly`), named export를 기본으로 한다.
  - 파일 명명은 React 컴포넌트 `PascalCase.tsx`, 그 외 `kebab-case.ts`를 따르며 파일명만으로 단일 책임을 식별할 수 있어야 한다.
  - 모든 텍스트 파일은 UTF-8(No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 준수한다.
- **NFR-4 (환경·검증 기준)**: HEAD `06d96d3` 기준 pnpm 모노레포 환경에서 아래 명령이 모두 종료 코드 0으로 통과해야 한다.
  - `pnpm --filter csspicker test`
  - `pnpm --filter @csspicker/daemon test`
  - `pnpm --filter @csspicker/embed test`
  - `pnpm --filter @csspicker/embed build`
  - `pnpm typecheck`

## 6. 인터페이스 · 데이터 스키마
- **확정(불변) 공개 계약**: 아래 5개 기존 파일의 Public export 시그니처와 반환 계약은 분리 전과 100% 동일하게 유지한다(신규 공개 API 추가 없음).
  - `packages/cli/src/mcp-config.ts`: Public export 11개(타입 3 + 함수 8) — 외부 사용처 `mcp-clients.ts:5-16`, `mcp-clients.test.ts:13`, `mcp-config.test.ts:2-12`.
  - `packages/daemon/src/anchor/code-anchor-verifier.ts`: Public export 7개(타입 2 + 함수 5) — 외부 사용처 `definition-location-resolver.ts:9`, `workspace-isolation-filter.ts:11`, `change-pipeline.ts:18-21`, `server.ts:17`, 테스트 3파일.
  - `packages/embed/lib/style-request/parse-style-request.ts`: Public export 12개(상수 2 + 타입 8 + 함수 2) — 외부 사용처 `use-style-request-preview.ts:21-31`, `StyleRequestInput.tsx:3-8,17`, `EditPanel.tsx:7`, 테스트 4파일.
  - `packages/embed/lib/messages/schemas.ts`: Public export 39개(타입 1 + 상수 2 + 함수 36) — 외부 사용처 `InspectorPanel.tsx:27-37`, `main-world/install.ts:20-25`, `background-router.ts:5`, `install-content.ts:37-62`, `use-style-request-preview.ts:11-14`, `schemas.test.ts:2-30`.
  - `packages/embed/embed/InspectorPanel.tsx`: Public export 2개(`InspectorPanelProps`, `InspectorPanel`) — 외부 사용처 `embed-app.tsx:7`, `InspectorPanel.test.tsx:26`.
- **초안(구현 단계 확정) 내부 모듈 배치**: 각 대상 파일 옆에 하위 폴더 또는 형제 모듈(`mcp-config/*`, `anchor/verifier/*`, `style-request/*`, `messages/schemas/*`, `embed/inspector-panel/*` 등)을 배치하되, 구체 파일명·내부 시그니처는 `zAgent-code-planner` 설계 단계에서 확정한다.
- **기각 접근(D-01 폐기 대안)**: 5개 파일 동시 일괄 분리 — `active` embed intent(`INT-20261224-130822`)의 인용 라인 드리프트 및 병합 충돌을 유발하므로 폐기.

## 7. 예외 · 엣지 케이스
- **순환 의존성(Circular Dependency)**: `mcp-config.ts`(공유 타입 ↔ JSON/TOML 파서), `code-anchor-verifier.ts`(마스킹 ↔ JSX 추출 ↔ 매칭), `parse-style-request.ts`(토큰화 ↔ 값 파서 ↔ 폴백) 분리 시 상호 참조로 인한 런타임 `undefined` 초기화 오류가 발생할 수 있으므로, 공통 타입·상수·유틸을 최하위 리프(leaf) 모듈로 먼저 분리해 단방향 DAG를 유지한다.
- **`InspectorPanel.tsx` React 훅 규칙 및 ref/effect 타이밍**: effect(`:234-642`)와 핸들러(`:644-864`)를 커스텀 훅으로 추출할 때 의존성 배열, `useRef` 공유 객체, cleanup 실행 순서가 변경되면 데몬 재연결·hover-pin·키보드 단축키 회귀가 발생할 수 있으므로 훅 호출 순서와 cleanup 시맨틱을 동일하게 보존한다.
- **`schemas.ts` 미사용 프로덕션 export 3종 처리**: `MAX_COMPONENT_NAME_LENGTH`, `parsePreviewEmulationResult`, `parseTabNavigated`는 프로덕션 import가 없으나 `schemas.test.ts` 등에서 참조할 수 있으므로, `INT-20261225-003524`와의 순서 확정 전 임의 삭제를 금지한다.
- **`embed` 번들 크기 미세 증가**: 모듈 분리 후 롤업/Vite 트리셰이킹·청크 래퍼로 번들 크기가 증가해 `583,680B` 상한(여유 `18,469B`)에 근접하거나 초과할 수 있으므로, Phase 2의 각 파일 분리 직후마다 `pnpm --filter @csspicker/embed build`로 실측 바이트를 확인한다.
- **NodeNext ESM 확장자 누락**: `cli`·`daemon`에서 내부 상대 import에 `.js`를 누락하면 `tsc`/런타임 ESM 로더가 실패하므로 모든 상대 import에 `.js` 확장자를 강제한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: 5개 대상 파일 및 분리 생성된 모든 하위 모듈이 파일명만으로 단일 책임을 식별할 수 있으며, 5개 대상 영역 내 1,000줄 초과 파일이 0개다.
- **AC-2**: 기존 5개 진입점 파일의 Public export(총 71개: `11 + 7 + 12 + 39 + 2`, 단 `INT-20261225-003524` 선행 시 `schemas.ts` 36개) 및 타입 시그니처가 분리 전과 100% 일치하고, 외부 사용처 파일의 import 경로 변경이 0건이다.
- **AC-3**: Phase 1 완료 후 `pnpm --filter csspicker test`, `pnpm --filter @csspicker/daemon test`, `pnpm typecheck`가 모두 종료 코드 0으로 통과한다.
- **AC-4**: Phase 2는 `INT-20261224-130822` `done` 전이 확인 후 착수하며, 완료 후 `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`, `pnpm typecheck`가 모두 종료 코드 0으로 통과한다.
- **AC-5**: `@csspicker/embed` 빌드 산출물 번들 크기가 상한 `583,680B` 이하를 유지한다(기준 `565,211B`, 여유 `18,469B`).
- **AC-6**: 컨벤션 위반 0건 — `cli`·`daemon` 상대 import `.js` 확장자 100% 준수, `embed` 내 Node 내장 모듈 import 0건, `import type` 준수, `enum`/`namespace` 0건, 하위 모듈 간 순환 의존성 0건.
- **AC-7**: 기존 테스트 파일의 기대값 수정 없이 모든 패키지 테스트가 통과하며(동작 무변경), `InspectorPanel.tsx` 분리 후 브라우저/UI 회귀가 0건이다.

## 9. 가정과 리스크
- **가정**:
  - `INT-20261224-125448`·`125449`·`130819`·`130820`·`130821`은 이미 `done` 완료되었으므로, Phase 2 차단 선행 조건은 `INT-20261224-130822`(`active`) 완료와 `INT-20261225-003524` 순서 확정이다.
  - `InspectorPanel.tsx`는 `intent.md` 작성 시점(`1,069줄`) 대비 선행 embed intent 반영으로 `1,198줄`(+129줄)로 증가했으며, `INT-20261224-130822` 완료 시 추가 라인 변동이 있을 수 있으므로 Phase 2 착수 직전 최신 라인 구조를 재확인한다.
- **리스크 및 대응**:
  - **라인 드리프트·병합 충돌**: Phase 1과 Phase 2를 분리(D-01)하여 `active` embed 작업과의 충돌을 원천 차단한다.
  - **번들 상한 초과**: 여유분이 `18,469B`로 제한적이므로 Phase 2 파일별 분리 직후마다 `pnpm --filter @csspicker/embed build`로 바이트 증감을 계측하고, 증가 시 배럴 구조·불필요한 클로저 래핑을 즉시 축소한다.
  - **`INT-20261225-003524` 중복 변경**: `schemas.ts`의 미사용 프로덕션 export 3종(`MAX_COMPONENT_NAME_LENGTH`, `parsePreviewEmulationResult`, `parseTabNavigated`) 처리 순서를 §10에서 사전 확정한다.
- **인계 충실성 대조표 (11범주)**:

| 범주 | intent.md 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261224-114800`, 2026-12-24 종합 진단) | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` (5개 파일 >1,000줄, 변경 위치 탐색·충돌, cli·embed·daemon 개발자·에이전트) | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` (파일명 역할 식별, 외부 동작·기존 테스트 불변) | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (5개 파일 경로·구간, `InspectorPanel.tsx` 1,069→1,198줄 실측 드리프트 반영) | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (동작 무변경, 번들 `565,211B` / `583,680B` / 여유 `18,469B`, 선행 embed intent) | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (embed 3파일 후행 분리, 폐기 대안: 5개 동시 분리) | §1·§6·§9 | §2·§5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (기능 추가·버그 수정·공개 계약 변경 제외, 테스트·lock 제외 소스 기준) | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` 폐기 대안 + `AGENTS.md §4` 컨벤션 | §5·§6·§7 | §4·§5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`, pnpm 모노레포, 2026-12-25 실측, 패키지별 검증 명령 5종) | §3·§5·§8 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문` + `- 인계 지시:` (`INT-20261225-003524` 순서, Phase 1/2 실행 경계) | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (Phase 1 cli·daemon 선행 → Phase 2 embed 3파일, `003524` 순서 확인) | §1·§4·§9 | §2·§3·§6 | 기록 |

- **모의 독해 판정**: 통과 — 새 세션이 `spec.md`와 `plan.md`만으로 5개 파일의 정확한 실측 구간(±0행, `InspectorPanel.tsx` 1,198줄 드리프트 포함), Public export 71개 보존 계약, Phase 1→Phase 2 실행 순서, 번들 상한(`583,680B`) 및 5개 검증 명령을 추가 조사 없이 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- [x] `schemas.ts`의 프로덕션 미사용 export 3종(`MAX_COMPONENT_NAME_LENGTH`, `parsePreviewEmulationResult`, `parseTabNavigated`)과 관련해 `INT-20261225-003524`를 먼저 완료한 뒤 Phase 2(`schemas.ts` 분리)를 진행할지, 아니면 3개 export를 그대로 re-export 유지한 채 Phase 2를 먼저 진행할지 확정 필요. → 답변: INT-20261225-003524 완료 후 Phase 2 진행 (2026-12-25)
- [x] `INT-20261224-130822`가 현재 `active` 상태이므로, Phase 1(`cli`·`daemon` 2개 파일)을 먼저 구현·검증·커밋하고 `130822` 완료 후 Phase 2(`embed` 3개 파일)를 이어서 진행할지, 아니면 `130822` 완료를 기다려 전체를 한 번에 착수할지 실행 전략 확정 필요. → 답변: Phase 1(cli·daemon) 먼저 구현·검증·커밋 후, 130822·003524 완료 뒤 Phase 2(embed 3파일) 진행 (2026-12-25)
