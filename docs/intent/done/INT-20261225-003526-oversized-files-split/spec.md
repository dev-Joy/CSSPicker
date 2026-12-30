# Spec: 1,000줄 초과 파일 5개 책임별 모듈 분리
- Intent: [INT-20261225-003526](intent.md) | Status: active | 작성일: 2026-12-25
- Intent updated_at: 2026-12-29T22:48:27+09:00

## 1. 개요
- **원 요구**: `[P2] 1,000줄 초과 초대형 God 파일 5개(mcp-config.ts, parse-style-request.ts, code-anchor-verifier.ts, InspectorPanel.tsx, schemas.ts) 책임별 모듈 분리 — packages/cli, embed, daemon (2026-12-24 종합 진단)` (출처: `IDEA-20261224-114800`).
- **배경 및 문제**: `packages/cli`, `packages/daemon`, `packages/embed`의 소스 파일 5개가 각각 1,000줄을 초과하고 다수의 책임을 단일 파일에 혼재하고 있어, 개발자와 에이전트가 변경 위치를 찾기 어렵고 서로 다른 작업이 동일 파일에서 병합 충돌을 일으키기 쉽다.
- **현황(2026-12-29)**: 제목의 5개 중 2개(`mcp-config.ts`·`code-anchor-verifier.ts`)는 나눴다. 1개(`parse-style-request.ts`)는 INT-20261229-215442에서 1,000줄 아래로 줄어 대상에서 뺐다(D-02). 남은 대상은 `schemas.ts`와 `InspectorPanel.tsx` 2개다.
- **목표**: 대상 4개 대형 파일을 동작 변경 없이 책임별 하위 모듈로 분리해 파일명만으로 역할을 식별할 수 있게 하며, 기존 4개 진입점의 공개 계약(public export)과 테스트 결과를 100% 유지한다.
- **실행 순서 원칙(D-01)**: `packages/cli`(`mcp-config.ts`)와 `packages/daemon`(`code-anchor-verifier.ts`)을 Phase 1로 선행 분리하고, `packages/embed` 2개 파일은 선행 intent가 모두 끝난 뒤 Phase 2로 분리한다. 순서는 INT-20261229-215442 → INT-20261225-011042 → INT-20261225-011038 → 이 intent다(2026-12-29 변경).

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 아래 4개 1,000줄 초과 소스 파일의 책임별 하위 모듈 분리 및 기존 진입점 파사드(re-export) 유지:
  1. `packages/cli/src/mcp-config.ts` (1,515줄)
  2. `packages/daemon/src/anchor/code-anchor-verifier.ts` (1,096줄)
  3. `packages/embed/lib/messages/schemas.ts` (1,246줄)
  4. `packages/embed/embed/InspectorPanel.tsx` (1,321줄)
  - 1·2번 줄 수는 Phase 1 분리 전 커밋 `93ea0c1` 기준이다(2026-12-27). 3·4번은 INT-20261229-215442 구현 중인 미커밋 작업 트리에서 쟀다(2026-12-29). Phase 2 착수 때 다시 재고, 1,000줄 이하로 줄어든 파일은 나누지 않고 사유만 결과에 적는다.
- 분리된 하위 모듈의 타입·import 정리(`NodeNext` `.js` 확장자, `import type`, 순환 의존성 제거).
- 패키지별 기존 단위 테스트·타입체크·`@csspicker/embed` 빌드 및 번들 크기 상한 검증.

### Out-of-scope
- `packages/embed/lib/style-request/parse-style-request.ts` 분리(2026-12-29 제외, D-02). INT-20261229-215442가 자연어 규칙 파서를 지워 2,030줄에서 259줄로 줄었다.
- 원래 대상이 아니던 `packages/embed/lib/preview/inline-style.ts`(1,520줄)와 `packages/embed/lib/style-request/use-style-request-preview.ts`(1,237줄) 분리. 별도 아이디어 후보로만 남긴다(줄 수는 2026-12-29 실측).
- 기능 추가, 버그 수정, 리팩토링을 빙자한 동작 변경.
- 공개 계약(public export 심볼명·시그니처·반환값·에러 형식) 변경.
- 테스트 파일(`*.test.ts(x)`) 및 lock 파일의 분리("5개"는 테스트와 lock 파일을 제외한 소스 기준).
- `schemas.ts`의 미사용 export 삭제. INT-20261225-003524가 3종 중 2종을 지웠고, 남은 `MAX_COMPONENT_NAME_LENGTH`는 그대로 유지한다.
- 신규 외부 의존성 또는 번들러/린터 도구 도입.

## 3. 영향 시스템 · 모듈 · 데이터
- **영향 사용자**: 개발자 및 코딩 에이전트(최종 사용자 관점의 동작 변화 없음).
- **대상 4개 파일과 책임 경계**: 줄 번호는 계속 밀리므로 심볼 이름을 기준으로 한다.
  1. `packages/cli/src/mcp-config.ts` (public export 11개: 타입 3 + 함수 8)
     - export: `JsonValue` `EditResult` `TomlMcpServer` / `upsertJsonPath` `removeJsonPath` `hasJsonPath` `buildNewJsonConfig` `upsertTomlMcpServer` `removeTomlMcpServer` `hasTomlMcpServer` `buildNewTomlConfig`
     - 책임: 공유 타입, JSON(C) 파서(`parseJsonDocument`), JSON 편집기(`insertIntoJsonObject`), JSON 경로 API, TOML 파서(`parseTomlDocument`), TOML 서버 API
     - 외부 사용처: `mcp-clients.ts`, `mcp-clients.test.ts`, `mcp-config.test.ts`
  2. `packages/daemon/src/anchor/code-anchor-verifier.ts` (public export 7개: 타입 2 + 함수 5)
     - export: `AnchorFs` `VerifyAnchorInput` / `escapeRegExp` `maskCode` `verifyAnchor` `createCodeAnchorVerifier` `syncLocationWithVerification`
     - 책임: 코드·정규식 마스킹(`maskCode`·`maskRegexLiterals`), JSX 태그(`jsxTagSpans`·`elementView`), JSX 속성·텍스트(`classNameValues`·`jsxTextNodes`), 지문 매칭(`buildCriteria`·`findMatches`), 판정(`verifyAnchor`)
     - 외부 사용처: `definition-location-resolver.ts`, `workspace-isolation-filter.ts`, `change-pipeline.ts`, `server.ts`, 테스트 3개
  3. `packages/embed/lib/messages/schemas.ts` (public export 43개: 타입 1 + 상수 2 + 함수 40, 2026-12-29 실측)
     - 책임: 공통 `ParseResult`와 헬퍼, Pick·편집 컨텍스트, 프리뷰·에이전트 프리뷰, 인라인·AI 미리보기, 배치 상태, 화면(hover-pin·에뮬레이션·2D 하이라이트·레이어), DOM 이동
     - 외부 사용처: `InspectorPanel.tsx`, `main-world/install.ts`, `install-content.ts`, `use-style-request-preview.ts`, `style-copy/use-style-reference.ts`, `layout/use-layout-state.ts`, 테스트 2개(`schemas.test.ts`, `install.test.ts`)
  4. `packages/embed/embed/InspectorPanel.tsx` (public export 2개: `InspectorPanelProps`, `InspectorPanel`)
     - 책임: 순수 헬퍼·타입, 런타임 구독 effect, 핸들러, 렌더링. `InspectorPanel` 컴포넌트 하나가 상태와 ref를 모두 가진다.
     - 외부 사용처: `embed-app.tsx`, `embed/testing/state-panel.tsx`, 테스트 2개(`InspectorPanel.test.tsx`, `layout-confirm.test.tsx`)
- **선행 intent 현황(2026-12-29)**: 처음 선행 조건이던 INT-20261224-130822와 INT-20261225-003524는 모두 `done`이다. 남은 선행 조건은 `active`인 INT-20261229-215442 → INT-20261225-011042 → INT-20261225-011038 3건이다. INT-20261225-011031·011032·011033·011034·011039·011040·011041 7건은 폴더로 확인한 결과 모두 `done`이다. 남은 건들이 `schemas.ts` export 등을 더 늘릴 수 있으므로 Phase 2 착수 때 다시 집계한다.
- **데이터·스키마 영향**: 영속 데이터 및 `@csspicker/shared` 계약 변경 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (`mcp-config.ts` 분리)**: `packages/cli/src/mcp-config/`의 `types.ts`·`json-parser.ts`·`json-editor.ts`·`json-config.ts`·`toml-parser.ts`·`toml-config.ts`로 나누고, `mcp-config.ts`는 public export 11개를 이름으로 re-export한다.
- **FR-2 (`code-anchor-verifier.ts` 분리)**: `packages/daemon/src/anchor/verifier/`의 `code-mask.ts`·`jsx-tags.ts`·`jsx-content.ts`·`fingerprint-match.ts`·`verify-anchor.ts`로 나누고, `code-anchor-verifier.ts`는 public export 7개를 이름으로 re-export한다. 타입·문자열 유틸만 담은 파일은 따로 만들지 않고 쓰는 모듈에 붙인다.
- **FR-3 (제외, 2026-12-29)**: `parse-style-request.ts`는 나누지 않는다. INT-20261229-215442에서 259줄로 줄었다(D-02). 번호는 다시 쓰지 않는다.
- **FR-4 (`schemas.ts` 분리)**: 공통 헬퍼와 도메인별 메시지 파서로 나누고 public export 43개(착수 때 재집계)를 유지한다. 도메인 파일끼리는 import하지 않는다.
- **FR-5 (`InspectorPanel.tsx` 분리)**: 순수 헬퍼, 런타임 구독 훅, 핸들러 훅, 필요한 화면 컴포넌트로 나누고 public export 2개를 유지한다. 상태와 ref의 소유자는 `InspectorPanel` 하나로 둔다.
- **FR-6 (2단계 분리 순서 — D-01)**: Phase 1(cli·daemon)을 먼저 하고, Phase 2(embed 2개)는 INT-20261229-215442 → INT-20261225-011042 → INT-20261225-011038이 모두 `done`이 된 뒤에만 착수한다.
- **FR-7 (호출부 무변경 및 단방향 의존)**: 외부 사용처의 import 경로를 바꾸지 않는다. 분리로 새로 생긴 순환 의존성이 0건이어야 한다. 기존 cli 순환 3건(`approval.ts`·`environment.ts`·`init.ts`)은 고치지 않으며 기준에서 뺀다. embed에도 옛 설계 조사 때 기존 순환 2건(`lib/preview/inline-style.ts`·`lib/main-world/install.ts`)이 있었다. 착수 때 다시 재서 그때 있던 순환은 똑같이 뺀다. `export *`는 내부 심볼이 새므로 쓰지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (동작 무변경)**: 모든 분리 전후로 외부 관찰 가능 동작, 반환값, 에러 메시지, React 렌더링 및 이벤트 흐름이 100% 동일해야 한다.
- **NFR-2 (번들 크기 상한)**: `@csspicker/embed` 번들은 768KiB(`786,432B`) 이하를 유지한다. 상한은 737,280(720 KiB)에서 올렸다(사용자 지시, 2026-12-29). 착수 시점의 크기를 다시 재서 기준으로 삼는다(참고: Phase 1 검증 빌드 603,118B). 동적 import나 중복 헬퍼 복사로 크기를 늘리지 않는다.
- **NFR-3 (코드 컨벤션·TS 제약)**:
  - `packages/cli`, `packages/daemon`의 상대 경로 import에는 `.js` 확장자를 명시한다(`NodeNext`).
  - `packages/embed`는 Node 내장 모듈을 import하지 않는다.
  - 타입 전용 import는 `import type`을 사용하고(`verbatimModuleSyntax`), `enum`·`namespace`를 사용하지 않으며(`erasableSyntaxOnly`), named export를 기본으로 한다.
  - 파일 명명은 React 컴포넌트 `PascalCase.tsx`, 그 외 `kebab-case.ts`를 따르며 파일명만으로 단일 책임을 식별할 수 있어야 한다.
  - 모든 텍스트 파일은 UTF-8(No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 준수한다.
- **NFR-4 (환경·검증 기준)**: 각 Phase의 커밋 기준 pnpm 모노레포 환경에서 아래 명령이 모두 종료 코드 0으로 통과해야 한다.
  - `pnpm --filter csspicker test`
  - `pnpm --filter @csspicker/daemon test`
  - `pnpm --filter @csspicker/embed test`
  - `pnpm --filter @csspicker/embed build`
  - `pnpm typecheck`

## 6. 인터페이스 · 데이터 스키마
- **확정(불변) 공개 계약**: 아래 4개 기존 파일의 Public export 시그니처와 반환 계약은 분리 전과 100% 동일하게 유지한다(신규 공개 API 추가 없음).
  - `mcp-config.ts` 11개, `code-anchor-verifier.ts` 7개, `schemas.ts` 43개, `InspectorPanel.tsx` 2개, 합계 **63개**다(2026-12-29 실측). 이름과 사용처는 §3에 있다. embed 2개 파일은 Phase 2 착수 때 다시 집계한다.
- **내부 모듈 배치**:
  - Phase 1(확정): `types ← json-parser ← json-editor ← json-config`, `toml-parser ← toml-config → types`. JSON과 TOML은 서로 import하지 않는다. daemon은 `code-mask`·`jsx-tags` ← `jsx-content` ← `fingerprint-match` ← `verify-anchor`다. `change-pipeline.ts`의 타입은 `import type`으로만 가져와 런타임 순환을 막는다.
  - Phase 2(원칙, 착수 때 확정)
    - `messages/schemas/`: `parse-result.ts`, `preview-targets.ts`, `pick-schemas.ts`, `preview-schemas.ts`, `inline-style-schemas.ts`, `view-schemas.ts`, `dom-move-schemas.ts`. 의존 방향은 `parse-result ← preview-targets ← 도메인 5개`다.
    - `embed/inspector-panel/`: `panel-helpers.ts`, `use-panel-messages.ts`, `use-panel-actions.ts`. `PanelHeader.tsx`·`PanelQueue.tsx`는 이 3개로 1,000줄 아래가 되지 않을 때만 만든다.
- **기각 접근(D-01 폐기 대안)**: 5개 파일 동시 일괄 분리 — 진행 예정인 embed intent의 근거 위치 밀림 및 병합 충돌을 유발하므로 폐기.

## 7. 예외 · 엣지 케이스
- **순환 의존성(Circular Dependency)**: `mcp-config.ts`(공유 타입 ↔ JSON/TOML 파서), `code-anchor-verifier.ts`(마스킹 ↔ JSX 추출 ↔ 매칭), `schemas.ts`(공통 헬퍼 ↔ 도메인 파서) 분리 시 상호 참조로 인한 런타임 `undefined` 초기화 오류가 발생할 수 있으므로, 공통 타입·상수·유틸을 최하위 리프(leaf) 모듈로 먼저 분리해 단방향 DAG를 유지한다.
- **`InspectorPanel.tsx` React 훅 규칙 및 ref/effect 타이밍**: effect와 핸들러를 커스텀 훅으로 추출할 때 의존성 배열, `useRef` 공유 객체, cleanup 실행 순서가 변경되면 데몬 재연결·hover-pin·키보드 단축키 회귀가 발생할 수 있으므로 훅 호출 순서와 cleanup 시맨틱을 동일하게 보존한다.
- **`schemas.ts` 미사용 export**: `MAX_COMPONENT_NAME_LENGTH`는 프로덕션 import가 없지만 이번에도 유지한다. 나머지 2종(`parsePreviewEmulationResult`, `parseTabNavigated`)은 INT-20261225-003524에서 이미 지웠다.
- **`embed` 번들 크기 미세 증가**: 모듈 분리 후 롤업/Vite 트리셰이킹·청크 래퍼로 번들 크기가 증가해 `786,432B` 상한에 근접하거나 초과할 수 있으므로, Phase 2의 각 파일 분리 직후마다 `pnpm --filter @csspicker/embed build`로 실측 바이트를 확인한다.
- **NodeNext ESM 확장자 누락**: `cli`·`daemon`에서 내부 상대 import에 `.js`를 누락하면 `tsc`/런타임 ESM 로더가 실패하므로 모든 상대 import에 `.js` 확장자를 강제한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: 4개 대상 파일 및 분리 생성된 모든 하위 모듈이 파일명만으로 단일 책임을 식별할 수 있으며, 그중 1,000줄 초과 파일이 0개다. 제외한 `parse-style-request.ts`도 착수 때 1,000줄 이하인지 확인한다.
- **AC-2**: 기존 4개 진입점의 public export(합계 63개: `11 + 7 + 43 + 2`, embed는 Phase 2 착수 때 재집계)와 타입 시그니처가 분리 전과 같고, 외부 사용처의 import 경로 변경이 0건이다.
- **AC-3**: Phase 1 완료 후 `pnpm --filter csspicker test`, `pnpm --filter @csspicker/daemon test`, `pnpm typecheck`가 모두 종료 코드 0으로 통과한다.
- **AC-4**: Phase 2는 FR-6의 선행 3건이 모두 `done`임을 확인한 뒤 착수하며, 완료 후 `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`, `pnpm typecheck`가 모두 종료 코드 0으로 통과한다.
- **AC-5**: `@csspicker/embed` 번들 크기가 상한 `786,432B` 이하다. 파일별 증감을 기록한다.
- **AC-6**: 컨벤션 위반 0건 — `cli`·`daemon` 상대 import `.js` 확장자 100% 준수, `embed` 내 Node 내장 모듈 import 0건, `import type` 준수, `enum`/`namespace` 0건, 새 순환 의존성 0건(FR-7의 기존 순환 제외).
- **AC-7**: 기존 테스트 파일의 기대값 수정 없이 모든 패키지 테스트가 통과하며(동작 무변경), `InspectorPanel.tsx` 분리 후 브라우저/UI 회귀가 0건이다.

## 9. 가정과 리스크
- **가정**:
  - Phase 2의 선행 조건은 INT-20261229-215442 → INT-20261225-011042 → INT-20261225-011038 완료다. 그때 줄 수·export 목록·사용처를 다시 뽑는다.
  - INT-20261229-215442는 아직 구현 중이고 커밋 전이다(2026-12-29). 이 문서의 embed 줄 수·export 수·사용처는 참고 값이다.
  - 훅 추출은 순수한 이동이 아니어서 선언 비교만으로 동작이 같다고 증명되지 않는다. 기존 테스트와 브라우저 확인으로 보완한다.
- **리스크 및 대응**:
  - **라인 드리프트·병합 충돌**: Phase 1과 Phase 2를 분리(D-01)하여 진행 예정인 embed 작업과의 충돌을 막는다.
  - **번들 상한 초과**: Phase 2 파일별 분리 직후마다 `pnpm --filter @csspicker/embed build`로 바이트 증감을 계측하고, 증가 시 배럴 구조·불필요한 클로저 래핑을 즉시 축소한다.
  - **내부 심볼 노출**: 분리하면서 `export`가 붙은 내부 심볼을 다른 곳에서 직접 쓰지 않는다. 외부는 진입점만 import한다.
- **인계 충실성 대조표 (11범주)**:

| 범주 | intent.md 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261224-114800`, 2026-12-24 종합 진단) | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` (5개 파일 >1,000줄, 변경 위치 탐색·충돌, cli·embed·daemon 개발자·에이전트) | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` (파일명 역할 식별, 외부 동작·기존 테스트 불변) | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·위치 | `## 영향` + `- 참조:` (5개 파일 경로·책임) | §3(심볼 기준으로 교정) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (동작 무변경, 번들 상한 `786,432B`, 선행 embed intent) | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (embed 후행 분리, 폐기 대안: 5개 동시 분리), `- D-02` (`parse-style-request.ts` 제외) | §1·§2·§6·§9 | §2·§5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (기능 추가·버그 수정·공개 계약 변경 제외, 테스트·lock 제외 소스 기준, `inline-style.ts`·`use-style-request-preview.ts` 제외) | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` 폐기 대안 + `AGENTS.md §4` 컨벤션 | §5·§6·§7 | §4·§5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`, pnpm 모노레포, 2026-12-25 실측, 패키지별 검증 명령 5종) | §3·§5·§8 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문` + `- 인계 지시:` (Phase 1/2 실행 경계) | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (Phase 1 cli·daemon 선행 → 선행 3건 → Phase 2 embed 2파일, `003524` 순서 확인) | §1·§4·§9 | §2·§3·§6 | 기록 |

- **모의 독해 판정**: 통과. 새 세션이 `spec.md`와 `plan.md`만으로 책임 경계, export 63개 보존, Phase 순서와 선행 조건, 번들 상한(`786,432B`), 검증 명령을 알 수 있다. embed 2개 파일의 세부 배치는 Phase 2 착수 때 다시 확정한다.

## 10. 미해결 질문 (Open questions)
- [x] `schemas.ts`의 프로덕션 미사용 export 3종(`MAX_COMPONENT_NAME_LENGTH`, `parsePreviewEmulationResult`, `parseTabNavigated`)과 관련해 `INT-20261225-003524`를 먼저 완료한 뒤 Phase 2(`schemas.ts` 분리)를 진행할지, 아니면 3개 export를 그대로 re-export 유지한 채 Phase 2를 먼저 진행할지 확정 필요. → 답변: INT-20261225-003524 완료 후 Phase 2 진행 (2026-12-25)
- [x] `INT-20261224-130822`가 현재 `active` 상태이므로, Phase 1(`cli`·`daemon` 2개 파일)을 먼저 구현·검증·커밋하고 `130822` 완료 후 Phase 2(`embed` 3개 파일)를 이어서 진행할지, 아니면 `130822` 완료를 기다려 전체를 한 번에 착수할지 실행 전략 확정 필요. → 답변: Phase 1(cli·daemon) 먼저 구현·검증·커밋 후, 130822·003524 완료 뒤 Phase 2(embed 3파일) 진행 (2026-12-25)
- 후속 변경(2026-12-27): 위 두 답변의 선행 조건(130822·003524)은 모두 끝났다. Phase 2의 선행 조건은 INT-20261225-011031·011032·011033·011034·011038·011039·011040·011041·011042으로 바뀌었다.
- 후속 변경(2026-12-29): 위 9건 중 7건은 `done`이다. 새 구조를 만드는 INT-20261229-215442가 더해져 남은 선행 조건은 INT-20261229-215442 → INT-20261225-011042 → INT-20261225-011038 3건이다. `parse-style-request.ts`는 대상에서 뺐다(D-02).
