# Plan: 글자 내용 변경 요청
- Intent: [INT-20261225-011038](intent.md) | Tier: 3 | 작성일: 2026-12-25 | 개정일: 2026-12-29
- Intent updated_at: 2026-12-29T22:57:14+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3**. 공유 계약에 새 종류를 더하고 네 패키지의 분기를 모두 고친다. 잘못 넣으면 이전 MCP 서버의 목록 전체가 실패한다.
- 선행 조건: INT-20261229-215442와 INT-20261225-011042 완료. 이 intent 다음은 INT-20261225-003526 Phase 2다.

## 2. 실행 순서 (Steps)
각 단계는 실패하는 테스트를 먼저 쓴다. **받는 쪽(Step 2~4)을 끝낸 뒤 보내는 쪽(Step 5~7)을 켠다.**

이전 구현 patch는 `~/.claude/projects/-mnt-d-dev-Joy-CSSPicker/wip-20261225/011038-main.patch`(최종 `633c5d6`)다. 옛 구조 기준이라 통째로 적용하지 않고 아래처럼 나눠 쓴다. 표의 `lib/`·`components/`는 `packages/embed/` 기준이다.

| 부분 | 쓰는 방법 |
| :--- | :--- |
| `packages/shared`·`packages/daemon`·`packages/mcp-server`, CORE spec | 재사용. 없어진 실패 문장 목록과 겹친 줄만 확인 |
| `lib/messages/install-content.ts`, 재동기화 두 경로 | 재사용 |
| `lib/preview/text-preview.ts`, `lib/main-world/install.ts` | 재사용하되 요소 기록(`rememberTextTarget`·`textTargetOf`)은 뺀다. 011042의 `pickedElementOf`를 쓴다 |
| `lib/edit-store/`, `lib/diff/draft.ts`, `components/QueueItemRow.tsx` | 재사용. 구조화 요청을 지키던 예외 코드는 뺀다 |
| `lib/text-request/parse-text-request.ts` | 다시 쓴다. 따옴표 모양과 조건 판정만 두고 사전·스타일 판정·이어받기를 뺀다 |
| `lib/text-request/use-text-request.ts` | 고쳐 쓴다. 이어받기와 고르기를 빼고 새 스타일 훅에 맞춘다 |
| `follow-up.ts`·`loggable-text.ts`와 관련 테스트의 변경 | 버린다. 파일이 없어진다 |

### Step 1. 착수 확인
- 작업: 앞의 두 intent가 끝났는지 본다. spec §3의 파일·심볼과 "새 구조에서 확인한 사실"을 최신 코드에서 다시 확인한다. `packages/embed/lib/pick/picked-element.ts`가 011042 spec §6.3대로 있는지 본다. `structuredRequests`를 만드는 코드가 다시 생겼는지 찾는다. 다르면 코드를 고치기 전에 문서를 먼저 고친다.
- **착수 조건**: 앞의 두 intent가 끝나 있어야 한다. 최신 코드를 빌드해 남은 여유(786,432 − 현재 크기)를 잰다. 이전 구현의 증가량 18,059 bytes보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다.
- 검증: `pnpm test`, `pnpm --filter @csspicker/embed build`. 롤백: 변경 없음.

### Step 2. 공유 계약
- 파일: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 **먼저** 갱신(새 종류, 조회·선점 조건, MCP 결과), 그다음 `packages/shared/src/schemas/pending-change.ts`·`http.ts`·`mcp.ts`와 테스트.
- 작업: 200자·201자·빈칸·같은 글자·모르는 키 테스트 → 구현(patch 재사용).
- 검증: `pnpm test`, `pnpm typecheck`(빠진 분기를 찾는다), `pnpm lint:docs`. 롤백: 이 단계만 되돌린다.

### Step 3. 데몬
- 파일: `packages/daemon/src/pipeline/change-pipeline.ts`, `change-store.ts`, `isolation/workspace-isolation-filter.ts`, `routes/changes.ts`, 테스트.
- 작업: 조건 없는 선점이 글자 항목을 잡지 않는 테스트를 가장 먼저 쓴다 → 저장·위치 변환·격리·FR-21(patch 재사용).
- 검증: `pnpm --filter @csspicker/daemon test`. 롤백: Step 2와 함께 되돌린다. 충족: AC-18.

### Step 4. MCP와 실행기
- 파일: `packages/mcp-server/src/daemon-client.ts`·`tools.ts`·`pending-view.ts`, `packages/daemon/src/runner/prompt-builder.ts`, 테스트.
- 작업: `acceptKinds` 전송, 설명 문구, 프롬프트 분기와 이스케이프(patch 재사용). 스타일만 있을 때 프롬프트가 전과 같은지 고정한다. 로그에 글자가 없는지 단언한다.
- 검증: `pnpm --filter @csspicker/mcp-server test`, `pnpm --filter @csspicker/daemon test`. 롤백: 이 단계만 되돌리면 글자 항목은 대기에 남는다. 충족: AC-17.

### Step 5. 문장 해석과 AI 차단
- 파일(`packages/embed/` 기준): `embed/connection.ts`·`lib/daemon-client/connection.ts`(재동기화), `lib/text-request/parse-text-request.ts`(신규), `lib/style-request/parse-style-request.ts`, 테스트.
- 작업: 재동기화 두 경로에 `acceptKinds=text_change`를 먼저 넣는다 → 따옴표가 있으면 `aiText`가 없다는 테스트와 구현(FR-29) → FR-1·FR-5·FR-6·FR-7·FR-10·FR-11·FR-28·FR-31. `038-refute/`의 문장을 표 테스트로 옮긴다. `DANGEROUS_CHAR_RE`는 고치지 않는다.
- 검증: `pnpm --filter @csspicker/embed test`. 롤백: 새 파일과 `aiText` 조건 제거. 충족: AC-1·AC-5·AC-6·AC-7·AC-10·AC-11·AC-22·AC-39·AC-40(화면 연결은 Step 7에서 확인).

### Step 6. 글자 미리보기
- 파일(`packages/embed/` 기준): `lib/preview/text-preview.ts`(신규), `lib/main-world/install.ts`(읽기 전에 되돌리기), `lib/messages/install-content.ts`(되돌리기), 테스트. `lib/pick/picked-element.ts`는 고치지 않는다. 새 런타임 메시지는 만들지 않는다.
- 작업: `pickedElementOf`로 고른 요소 읽기, 노드 하나 찾기, 내용만 바꾸기, 조건부 되돌리기, 다시 그려짐 감지, 입력란 제외. 끝나면 번들 크기를 잰다.
- 검증: embed 테스트. 롤백: 새 파일과 연결부 제거. 충족: AC-8·AC-9·AC-12·AC-13·AC-14·AC-21.

### Step 7. 저장·전송·화면
- 파일(`packages/embed/` 기준): `lib/edit-store/types.ts`·`reducer.ts`·`state-items.ts`·`confirmed-patch.ts`·`selectors.ts`·`provider.tsx`, `lib/edit-store/resend-item.ts`(신규), `lib/diff/draft.ts`, `lib/text-request/use-text-request.ts`(신규), `lib/style-request/use-style-request-preview.ts`(`confirm` 반환값), `embed/InspectorPanel.tsx`, `components/StyleRequestInput.tsx`, `components/QueueItemRow.tsx`, `components/EditPanel.tsx`, `embed/testing/state-panel.tsx`, 테스트. `effects.ts`는 고치지 않는다.
- 작업: 저장소 → 훅 → 화면 순서로 한다.
  - `InspectorPanel`의 다섯 콜백을 글자 훅으로 바꾸고, 스타일 훅에 원문이 가는 곳이 없는지 확인한다.
  - 700ms·Enter·취소·요소 전환·늦은 응답·만드는 중 확정(FR-17·FR-30)을 가짜 타이머와 모킹한 `LanguageModel`로 확인한다.
  - 확정 때만 항목 생성, 구절 제거, 보이는 글자 한 곳에서 정하기, 항목별 전송 차단, 출처 표시를 넣는다.
  - 시작 상태 × 동작 × 시점을 조합한 패널 표 테스트로 화면·저장·전송 값이 같은지 본다. 입력은 한 번에 넣기와 **한 글자씩 넣기** 둘 다 돌린다.
  - 훅까지 끝나면 번들 크기를 잰다. 버튼 순서가 그대로인지 단언한다.
- 검증: embed 테스트, `pnpm typecheck`. 롤백: 이 단계만 되돌리면 글자 항목이 만들어지지 않는다. 충족: AC-4·AC-15·AC-16·AC-19·AC-24~AC-30·AC-32·AC-33·AC-35·AC-41·AC-42·AC-43.

### Step 8. 대비 경고·브라우저 검증과 크기
- 파일: `e2e/tests/ui/text-change.spec.ts`(신규), 필요하면 `examples/vite-react19-shadcn-tw4/src/components/TextCases.tsx`(신규, patch 재사용).
- 작업: 아이콘 버튼·층 선택 뒤 글자·React 재렌더·React key 목록·취소·전송·MCP 수신·재연결, 조건 없는 조회, 모킹한 Chrome AI와 섞인 문장, 대비 경고와 겹치는 경우(FR-32)를 확인한다. `docs/code-asset-index/COMPONENTS.md`에 새 함수·훅을 적는다.
- 검증: `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e`, `pnpm lint:invariants`, `wc -c packages/embed/dist/inspector.iife.js`. 롤백: 상한을 넘으면 멈추고 보고한다. 충족: AC-44. 브라우저로 다시 확인할 것: AC-14·AC-15·AC-32.

## 3. Intent 태스크 매핑
| 태스크 | Step |
| :--- | :--- |
| T-01 [P2] 공유 계약과 데몬·MCP·실행기의 글자 변경 받기 | Step 1~4 |
| T-02 [P2] 따옴표 글자 구절 해석과 AI 차단 | Step 5 |
| T-03 [P2] 글자 미리보기와 되돌리기 | Step 6 |
| T-04 [P2] 저장·전송·화면 연결 | Step 7 |
| T-05 [P2] 대비 경고 겹침·브라우저 검증과 번들 크기 확인 | Step 8 |

## 4. 검증 계획 (DoD)
| 시나리오 | 확인 | 시나리오 | 확인 | 시나리오 | 확인 |
| :---: | :--- | :---: | :--- | :---: | :--- |
| 1 | AC-1·AC-17 | 12 | AC-39 | 23 | AC-13 |
| 2 | AC-39 | 13 | AC-5 | 24 | AC-19 |
| 3 | AC-1 | 14 | AC-12 | 25 | AC-40 |
| 4 | AC-39 | 15 | AC-11 | 26 | AC-40 |
| 5 | AC-1 | 16 | AC-11 | 27 | AC-39 |
| 6 | AC-39 | 17 | AC-8 | 28 | AC-41 |
| 7 | AC-39 | 18 | AC-15 | 29 | AC-33 |
| 8 | AC-1 | 19 | AC-15 | 30 | AC-42 |
| 9 | AC-4 | 20 | AC-9 | 31 | AC-43 |
| 10 | AC-7 | 21 | AC-16 | 32 | AC-44 |
| 11 | AC-7 | 22 | AC-14 | 33 | AC-10 |
- 시나리오 밖 추가 확인: AC-6(안전), AC-18(이전 버전 호환), AC-21(고른 요소), AC-22(구절 둘·글자 아님), AC-24~AC-30(보이는 글자·확정·전송·보존), AC-32(재연결), AC-35(취소 뒤 전송).
- 완료 조건: 전체 테스트·타입 검사·빌드·E2E 통과, 콘솔 오류 0건, 번들 상한 이하. 이전 MCP 서버 상황은 `acceptKinds` 없는 요청으로 대신 확인한다.
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass

## 5. 리스크 · 파급
- 앞의 두 intent가 끝나지 않아 심볼이 바뀔 수 있다. Step 1에서 다시 확인한다.
- 스타일 훅에 원문을 넘기는 곳이 하나라도 남으면 글자가 AI로 갈 수 있다. `parseStyleRequest`에서 한 번 더 막고 세 길을 모두 테스트한다.
- 새 종류를 빠뜨린 곳은 스타일로 처리될 수 있다. `isDomMovePendingChange`와 `kind === 'dom_move'` 문자열 비교는 타입 검사로 다 드러나지 않으므로 직접 찾아 세 갈래로 확인한다.
- 번들 크기는 새 구조가 끝난 뒤 Step 1·6·7·8에서 잰다. 상한은 786,432 bytes다.
- 반영 확인(INT-20261225-011035)은 스타일 항목만 센다. 글자 항목이 건수에 섞이지 않는지 테스트한다.
- `picked-element.ts`는 011042가 소유한다. 바꿔야 하면 멈추고 보고한다.
- D-03~D-06: 요소를 더하거나 지우지 않고, 스타일 안전 규칙을 약하게 하지 않으며, 글자 해석에 AI와 사전을 쓰지 않는다.
- 범위 밖: 따옴표 없는 글자 변경, HTML 넣기, 번역 파일 수정, 일괄 변경.
- 멈추고 보고할 때: 앞의 두 intent가 끝나지 않음, 조건 없는 소비자도 글자 항목을 받아야 함, 안전 규칙 완화가 필요함, 번들 초과.

## 6. 실행 흐름
```mermaid
flowchart TD
  P["INT-20261229-215442, 011042 완료"] --> A["Step 1 착수 확인"]
  A --> B["Step 2 CORE 명세와 공유 계약"]
  B --> C["Step 3 데몬과 받을 종류"]
  C --> D["Step 4 MCP와 실행기"]
  D --> E["Step 5 문장 해석과 AI 차단"]
  E --> F["Step 6 글자 미리보기"]
  F --> G["Step 7 저장·전송·화면"]
  G --> H["Step 8 대비 경고, E2E와 크기"]
  H --> I["정합성 검증 2-pass"]
  I -- "FAIL" --> J["수정, 합산 최대 3회"]
  J --> I
  I -- "PASS" --> K["사용자 확인"]
  K --> N["003526 Phase 2"]
```
