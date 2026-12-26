# Plan: 배치 컨트롤과 로컬 배치 해석(flex·grid·gap)
- Intent: [INT-20261225-011031](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:31+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: Tier 3 (Strict)
- **근거**: 공유 계약을 바꾸고 `shared`·`daemon`·`mcp-server`·`embed` 4개 패키지를 함께 고친다. 페이지의 부모 요소를 바꾸고 되돌리므로 브라우저 검증도 필요하다.

## 2. 실행 순서 (Steps)
- **공통**: 원 요구는 토큰을 쓰지 않는 CSS 수정이다. 각 Step은 실패하는 테스트를 먼저 쓰고 구현한다. 검증이 Exit 0일 때 다음으로 간다. 되돌릴 때는 그 Step의 파일만 되돌린다. Step 2를 되돌리면 뒤 Step도 되돌린다.

### Step 0. 착수 확인
- INT-20261225-011027·011030·011029·011028·011035·011036·011037의 완료 여부와 바뀐 함수 이름을 확인한다. 특히 한 구절에서 선언 여러 개를 내는 구조와 `AI로 미리보기` 버튼을 확인한다.
- spec §3의 위치를 다시 확인하고 `packages/embed/dist/inspector.iife.js` 크기를 잰다. 011035의 `parentExpected`와 요소 묶음 목록이 있는지 확인한다.
- **착수 조건**: 최신 코드를 빌드해 남은 여유(737,280 − 현재 크기)를 잰다. 이 건의 처음 추정 증가량 5,000 bytes(실제 약 25,000)보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다(583,680에서 737,280으로 올린 것은 사용자 승인).
- **검증**: `pnpm --filter @csspicker/shared build && pnpm --filter @csspicker/embed build`
- **되돌리기**: 변경 없음

### Step 1. CORE 계약 갱신
- **파일**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`
- **작업**: §6.1.6에 `ParentChangeSchema`와 최소 1건 규칙, §6.1.8에 `parent-target-unresolved`, §6.1.9에 부모 위치 판정, §6.4.5에 `parentResolution`, §6.5에 부모 수정 허용 범위를 쓴다. 구조적 가드의 수정 가능 파일에 부모 JSX 위치를 더한다.
- **검증**: `pnpm lint:docs`, spec §6.1·§6.2와 대조
- **되돌리기**: 이 파일의 해당 변경만 되돌림
- **충족**: FR-15·16

### Step 2. `shared` 스키마
- **파일**: `packages/shared/src/schemas/pending-change.ts`, `mcp.ts`, `ws-events.ts`, `packages/shared/src/index.ts`와 테스트
- **먼저 실패할 테스트**: 부모 변경만 있는 초안 허용, 빈 부모 변경 거부, `parentChange`가 없는 기존 값 그대로 통과, `dom_move`에 넣으면 거부
- **검증**: `pnpm --filter @csspicker/shared build`, `pnpm test`, `pnpm typecheck`
- **되돌리기**: 해당 파일 되돌림
- **충족**: AC-13·17

### Step 3. 데몬과 MCP
- **파일**: `packages/daemon/src/pipeline/change-pipeline.ts`, `change-store.ts`, `root/project-root-revalidator.ts`, `isolation/workspace-isolation-filter.ts`, `runner/prompt-builder.ts`, `packages/mcp-server/src/tools.ts`와 테스트
- **먼저 실패할 테스트**: 부모 역매핑과 앵커 검증, 클라이언트 검증 값 제거, 재검증 갱신, 루트 밖 부모 제외, 프롬프트의 부모 출력과 건너뛰기 규칙, MCP 응답의 부모 노출
- **작업**: 앵커 검증 부분을 선택 요소와 부모가 함께 쓰는 함수로 뽑는다. 교차 확정에서는 부모도 확인하고, 부모만 불확실하면 항목은 남기고 부모 상태를 `ambiguous`로 둔다. 상대 경로 재계산과 보조 경로 정리도 부모에 적용한다.
- **검증**: `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/mcp-server test`, `pnpm typecheck`
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-15·16, AC-13·15·16

### Step 4. 배치 규칙 모듈
- **파일**: 신규 `packages/embed/lib/layout/`(`layout-intent.ts`, `resolve-layout.ts`, `layout-target.ts`)와 테스트
- **먼저 실패할 테스트**: spec §6.3과 §6.4 표의 모든 행, 의도 여러 개의 순차 계산, 개수 1·24·0·25, block에서 간격 거부
- **작업**: DOM을 읽지 않는 순수 함수로 만든다. INT-20261225-011033이 같은 모듈을 확장한다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`
- **되돌리기**: 신규 폴더 삭제
- **충족**: FR-1·3·7, AC-5·9

### Step 5. 임시 미리보기와 부모 정보
- **파일**: `packages/embed/lib/preview/inline-style.ts`, `lib/style-request/dictionary.ts`(속성 목록), `lib/style-request/collect-preview-context.ts`, `lib/messages/types.ts`·`schemas.ts`·`install-content.ts`, `lib/main-world/install.ts`와 테스트
- **먼저 실패할 테스트**: 로컬 부모 선언 적용과 원복, 부모 `body` 거부, 부모 분리, 편집 컨텍스트의 부모 위치, `layout`이 AI 요청에 없음
- **작업**: 로컬 속성을 17종에서 25종으로 늘린다. `collect-preview-context.test.ts`의 개수만 25로 바꾸고 공유 목록 포함 단언은 유지한다. 부모 선언은 AI 부모 → 로컬 부모 순으로 적용해 로컬 값이 이기게 한다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-5·9·10·12, AC-10·12

### Step 6. 저장·확정 미리보기·큐
- **파일**: `packages/embed/lib/edit-store/types.ts`·`reducer.ts`·`effects.ts`·`provider.tsx`, `lib/diff/draft.ts`, `lib/preview/rule.ts`·`controller.ts`, `components/QueueItemRow.tsx`, `lib/plain-controls/generate-edit-prompt.ts`, `lib/verify/verify-applied.ts`·`verify-storage.ts`와 테스트
- **먼저 실패할 테스트**: 부모 변경만 있는 전송, 재전송 때 필드 유지, 끄기·삭제·초기화·식별자 교체, 실행 취소, 재검증 반영, 큐 요약, 반영 결과 확인(부모만 다름·부모만 있는 항목·새로고침 뒤)
- **작업**: 부모 규칙의 정리를 `controller.ts`의 기존 동작 안에 넣어 호출부가 따로 챙기지 않게 한다. 부모 위치의 경로 힌트도 `sourcePathHintsOf`에 더한다. `parentChange.changes`를 011035의 `parentExpected`로 넘기고, 부모 미리보기를 지운 뒤 재는지 호출 순서로 확인한다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-11·13·14·18, AC-13·14·16·20

### Step 7. 컨트롤 화면
- **파일**: 신규 `packages/embed/components/LayoutControls.tsx`와 테스트, `components/EditPanel.tsx`, `components/StyleRequestInput.tsx`, `lib/style-request/use-style-request-preview.ts`, `embed/InspectorPanel.tsx`
- **먼저 실패할 테스트**: 누르면 미리보기, 대상 고르기, 영향 개수, 취소 원복, 확정 시 부모 저장, AI 부모 저장, 문구 갱신, 키보드 선택
- **작업**: 기존 `KeywordSegment`와 숫자 입력을 재사용한다. 컨트롤도 기존 훅의 미리보기 하나를 함께 쓴다. `use-style-request-preview.ts`의 `self`만 저장하는 규칙과 그 테스트를 바꾼다. 저장 안내는 자식만 가리키게 고치고, 011029의 쉼표 안내는 바꾸지 않는다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`, embed build로 크기 측정
- **되돌리기**: 해당 파일 되돌림, 신규 파일 삭제
- **충족**: FR-2·3·4·11·17, AC-1·11·12·18·19

### Step 8. 문장 해석
- **파일**: `packages/embed/lib/style-request/dictionary.ts`, `parse-style-request.ts`와 테스트, `components/StyleRequestInput.tsx`
- **먼저 실패할 테스트**: spec §6.5의 말, `줄간격`·`글자 간격` 제외, 애매한 말, 부모 분리와 숫자 경계
- **작업**: 범위 밖 검사와 너비·높이 키워드보다 먼저 배치 구절을 확인한다. `parse-style-request.test.ts`의 실패 단언은 유지한다.
- **예문 교체**: `3*3 배열`은 이제 로컬에서 해석되므로 AI가 필요한 `보기 좋게 배치해줘`로 바꾼다. 대상은 `InspectorPanel.test.tsx`(`배경색 토마토, …`, `테두리 색을 초록색으로, …`), `style-preview-flow.test.tsx`(`PARTIAL_REQUEST`, `안쪽 여백 10px, …`, `테두리 빨간색, …`, `4*4 배열`은 `더 보기 좋게 배치해줘`), `e2e/tests/ui/style-preview-llm.spec.ts`의 `MIXED_REQUEST`다. `버튼 왼쪽으로 3*3 배열로 해줘`를 쓰는 테스트·e2e·`README.md`는 유지한다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-6·7·8, AC-1~4·6~9·17

### Step 9. 브라우저 검증과 문서
- **파일**: 신규 `e2e/tests/ui/layout-controls.spec.ts`, `README.md`, `docs/code-asset-index/COMPONENTS.md`
- **작업**: 가로 배치 → 간격 → 확정 → 전송 → MCP 조회, 취소 원복, 부모 `body`, 좁은 폭을 확인한다. README에 부모 배치 저장과 데몬 재시작 안내를 쓴다.
- **검증**: §4 전체 명령
- **되돌리기**: 신규 파일 삭제, 문서 되돌림
- **충족**: AC-1·10·12·13·18

## 3. Intent 태스크 매핑
| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 (완료) | ⑥ 부모 변경 저장 | 1·2·3·6 |
| T-02 (완료) | ① 배치 컨트롤 | 4·5·7 |
| T-03 (완료) | ⑤ 대상 표시 | 4·7 |
| T-04 (완료) | ② 문장 해석, ③ 배치 안내, ④ 간격의 뜻 | 4·8 |
| T-05 (완료) | 전체 검증 | 0·9 |

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass
- **전체 명령(모두 Exit 0)**: `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build` → `pnpm typecheck:e2e` → `pnpm test:e2e`
- **브라우저**: `ego-browser` → `Aside MCP` → 프로젝트 E2E 순. 콘솔 오류 0건과 원복을 확인한다. intent와 같은 환경은 teraplan `http://localhost:5173/user/login`이다. 실행 중인 서버는 끄거나 다시 시작하지 않는다.
- **AI 호출**: 로컬 배치 과정에서 0건. AI 부모 저장은 가짜 서버로 확인한다.

| 시나리오 | AC | 테스트 위치(Step) |
| :---: | :--- | :--- |
| 1 | AC-1 | 7·8·9 |
| 2 | AC-1 | 4·8 |
| 3 | AC-2 | 4·8 |
| 4 | AC-2 | 8 |
| 5 | AC-3 | 4·8 |
| 6 | AC-3 | 8 |
| 7 | AC-3 | 8 |
| 8 | AC-4 | 4·8 |
| 9 | AC-8 | 8 |
| 10 | AC-5 | 4·8 |
| 11 | AC-5 | 4·8 |
| 12 | AC-7 | 7·8 |
| 13 | AC-6 | 8 |
| 14 | AC-4 | 4·8 |
| 15 | AC-4 | 8 |
| 16 | AC-2 | 8 |
| 17 | AC-7 | 8 |
| 18 | AC-7 | 8 |
| 19 | AC-10 | 5·9 |
| 20 | AC-11 | 4·7 |
| 21 | AC-9 | 4·8 |
| 22 | AC-11 | 4·7 |
| 23 | AC-5 | 4·7 |
| 24 | AC-12 | 5·7·9 |
| 25 | AC-12 | 5 |
| 26 | AC-13 | 2·3·6·9 |
| 27 | AC-17 | 8 |

- AC-14·15·16은 저장 구조에서 나온 기준이라 Step 3·6의 테스트로, AC-18은 Step 7·9로, AC-19는 Step 7로, AC-20은 Step 6으로 확인한다.

## 5. 리스크 · 파급
- **지켜야 할 것**: CORE를 먼저 고친다. `html`·`body` 부모를 바꾸지 않는다. 안전 검증을 약하게 하지 않는다. 요소를 추가·삭제하지 않는다. 데몬은 `127.0.0.1`에만 연다.
- **결정 유지**: D-01~D-06과 S-1~S-7을 따른다. 별도 항목 저장, AI로 실패 보완, 임의 기본값, 선택 요소만 저장으로 돌아가지 않는다.
- **범위 밖**: 줄바꿈·밀기·채우기·칸 병합(011033), 글자·줄간격(011032), 화면 크기·상태(011034), 자식 저장.
- **측정 값**: 번들은 628,405 bytes다(상한 737,280). Pick 시간 증가는 재지 않았다.
- **용어**: `간격`은 `gap`이다. 기존 `필드 간격`은 `margin-bottom`이므로 이름을 섞지 않는다.
- **파급**: 확정 저장을 바꾸므로 INT-20261224-123630의 FR-19 관련 테스트와 문구가 바뀐다. 011034·011035·011040은 `parentChange`를 함께 봐야 한다.
- **파일 분리**: INT-20261225-003526의 `parse-style-request.ts` 분리는 이 묶음 뒤에 한다. `schemas.ts`와 `InspectorPanel.tsx`도 더 길어지므로 새 로직은 새 파일에 둔다.
- **중단 조건**: 번들 상한 초과, 부모 위치 검증이 기존 항목 결과를 바꿈, 새 의존성 필요 시 멈추고 보고한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0 앞 작업·번들 확인"] --> S1["Step 1 CORE 계약"]
  S1 --> S2["Step 2 shared 스키마"]
  S2 --> S3["Step 3 데몬·MCP"]
  S3 --> S4["Step 4 배치 규칙"]
  S4 --> S5["Step 5 임시 미리보기"]
  S5 --> S6["Step 6 저장·큐"]
  S6 --> S7["Step 7 컨트롤"]
  S7 --> S8["Step 8 문장 해석"]
  S8 --> S9["Step 9 브라우저·문서"]
  S9 --> G["정합성 검증 2-pass"]
  G -- "FAIL" --> F["수정, 합산 최대 3회"]
  F --> G
  G -- "PASS" --> N["011032로 진행"]
```
