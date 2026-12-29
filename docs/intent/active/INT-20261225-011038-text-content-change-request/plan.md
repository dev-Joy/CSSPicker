# Plan: 글자 내용 변경 요청
- Intent: [INT-20261225-011038](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:38+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3**. 공유 계약에 새 종류를 더하고 네 패키지의 분기를 모두 고친다. 잘못 넣으면 이전 MCP 서버의 목록 전체가 실패한다.

## 2. 실행 순서 (Steps)
각 단계는 실패하는 테스트를 먼저 쓴다. **받는 쪽(Step 2~4)을 끝낸 뒤 보내는 쪽(Step 5~7)을 켠다.**

### Step 1. 착수 확인
- 작업: 011028의 따옴표 처리, 011034의 상태·구조화 요청, 011036의 저장 후보 전달, 011040의 이어받기, 011039의 토큰 이름 결과를 읽는다. 문장 처리 순서를 `글자 구절 → 안전 검사 → 스타일`로 맞춘다. `경로:라인`과 시작 크기를 확인한다.
- **착수 조건**: 최신 코드를 빌드해 남은 여유(786,432 − 현재 크기)를 잰다. 이 건의 증가량(처음 추정 약 10,000 bytes, 실측 약 15,640)보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다.
- 검증: `pnpm test`, `pnpm --filter @csspicker/embed build`. 롤백: 변경 없음.

### Step 2. 공유 계약
- 파일: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 **먼저** 갱신(새 종류, 조회·선점 조건, MCP 결과), 그다음 `packages/shared/src/schemas/pending-change.ts`·`http.ts`·`mcp.ts`와 테스트.
- 작업: 200자·201자·빈칸·같은 글자·모르는 키 테스트 → 구현.
- 검증: `pnpm test`, `pnpm typecheck`(빠진 분기를 찾는다), `pnpm lint:docs`. 롤백: 이 단계만 되돌린다.

### Step 3. 데몬
- 파일: `packages/daemon/src/pipeline/change-pipeline.ts`, `change-store.ts`, `isolation/workspace-isolation-filter.ts`, `routes/changes.ts`, 테스트.
- 작업: 조건 없는 선점이 글자 항목을 잡지 않는 테스트를 가장 먼저 쓴다 → 저장·위치 변환·격리·FR-21.
- 검증: `pnpm --filter @csspicker/daemon test`. 롤백: Step 2와 함께 되돌린다. 충족: AC-18.

### Step 4. MCP와 실행기
- 파일: `packages/mcp-server/src/daemon-client.ts`·`tools.ts`·`pending-view.ts`, `packages/daemon/src/runner/prompt-builder.ts`, 테스트.
- 작업: `acceptKinds` 전송, 설명 문구, 프롬프트 분기와 이스케이프. 스타일만 있을 때 프롬프트가 전과 같은지 고정.
- 검증: `pnpm --filter @csspicker/mcp-server test`, `pnpm --filter @csspicker/daemon test`. 롤백: 이 단계만 되돌리면 글자 항목은 대기에 남는다. 충족: AC-17.

### Step 5. 문장 해석
- 파일: `packages/embed/embed/connection.ts`·`lib/daemon-client/connection.ts`(재동기화), `lib/text-request/parse-text-request.ts`(신규), `lib/style-request/loggable-text.ts`, 테스트.
- 작업: 재동기화 두 경로에 `acceptKinds=text_change`를 먼저 넣는다 → 저장 요청 0건 테스트(FR-22) → FR-1~FR-7·FR-10~FR-12. `parse-style-request.ts`의 안전 규칙은 고치지 않는다.
- 검증: `pnpm --filter @csspicker/embed test`. 롤백: 새 파일과 호출 제거. 충족: AC-1~AC-3·AC-5~AC-7·AC-10·AC-11·AC-20·AC-22·AC-23·AC-36(화면 연결은 Step 7에서 확인).

### Step 6. 글자 미리보기
- 파일: `packages/embed/lib/preview/text-preview.ts`(신규), `lib/main-world/install.ts`(고른 요소 기록), `lib/messages/install-content.ts`(되돌리기), 테스트. 새 런타임 메시지는 만들지 않는다.
- 작업: 고른 요소 기록과 층 위치 비교, 노드 하나 찾기, 내용만 바꾸기, 조건부 되돌리기, 다시 그려짐 감지, 입력란 제외. 끝나면 번들 크기를 잰다.
- 검증: embed 테스트. 롤백: 새 파일과 연결부 제거. 충족: AC-8·AC-9·AC-12~AC-14·AC-21.

### Step 7. 저장·전송·화면
- 파일(`packages/embed/` 기준): `lib/edit-store/types.ts`·`reducer.ts`·`state-items.ts`·`confirmed-patch.ts`·`selectors.ts`·`provider.tsx`, `lib/text-request/use-text-request.ts`(신규), `lib/style-request/use-style-request-preview.ts`, `embed/InspectorPanel.tsx`, `components/StyleRequestInput.tsx`, `components/QueueItemRow.tsx`, `components/EditPanel.tsx`, `embed/testing/state-panel.tsx`, 테스트. `effects.ts`는 고치지 않는다.
- 작업: 저장소 → 훅 → 화면 순서로 한다. 확정 때만 항목 생성, 구절 제거, 보이는 글자 한 곳에서 정하기, 항목별 전송 차단, 구조화 요청 유지, 출처 표시. 시작 상태 × 동작 × 시점을 조합한 패널 표 테스트로 화면·저장·전송 값이 같은지 확인한다. 훅까지 끝나면 번들 크기를 잰다. 화면은 NFR-5의 자리를 지키고 버튼 순서가 그대로인지 단언한다.
- 검증: embed 테스트, `pnpm typecheck`. 롤백: 이 단계만 되돌리면 글자 항목이 만들어지지 않는다. 충족: AC-4·AC-15·AC-16·AC-19·AC-24~AC-35.

### Step 8. 브라우저 검증과 크기
- 파일: `e2e/tests/ui/text-change.spec.ts`(신규).
- 작업: 아이콘 버튼·목록·층 선택 뒤 글자·React 재렌더·취소·전송·MCP 수신·재연결, 조건 없는 조회, 모으기를 켠 상태의 파일 내용을 확인한다.
- 검증: `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e`, `pnpm lint:invariants`, `wc -c packages/embed/dist/inspector.iife.js`. 롤백: 상한을 넘으면 멈추고 보고한다.

## 3. Intent 태스크 매핑
| 태스크 | Step |
| :--- | :--- |
| T-01 [P2] 공유 계약과 데몬·MCP·실행기의 글자 변경 받기 | Step 1~4 |
| T-02 [P2] 글자 변경 문장 해석 | Step 5 |
| T-03 [P2] 글자 미리보기와 되돌리기 | Step 6 |
| T-04 [P2] 저장·전송·화면 연결 | Step 7 |
| T-05 [P2] 브라우저 검증과 번들 크기 확인 | Step 8 |

## 4. 검증 계획 (DoD)
| 시나리오 | 확인 | 시나리오 | 확인 |
| :---: | :--- | :---: | :--- |
| 1 | AC-1·AC-17 | 13 | AC-5 |
| 2 | AC-2 | 14 | AC-12 |
| 3 | AC-1 | 15 | AC-11 |
| 4 | AC-1 | 16 | AC-11 |
| 5 | AC-1 | 17 | AC-8 |
| 6 | AC-10 | 18 | AC-15 |
| 7 | AC-3 | 19 | AC-15 |
| 8 | AC-3 | 20 | AC-9 |
| 9 | AC-4 | 21 | AC-16 |
| 10 | AC-7 | 22 | AC-14 |
| 11 | AC-7 | 23 | AC-13 |
| 12 | AC-10 | 24 | AC-19 |
- 시나리오 밖 추가 확인: AC-18(이전 버전 호환), AC-20(실패 문장 목록), AC-21~AC-36(고른 요소, 보이는 글자, 확정·전송, 다른 요청 보존, 재연결).
- 완료 조건: 전체 테스트·타입 검사·빌드·E2E 통과, 콘솔 오류 0건, 번들 상한 이하. 이전 MCP 서버 상황은 `acceptKinds` 없는 요청으로 대신 확인한다.
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass

## 5. 리스크 · 파급
- 새 종류를 빠뜨린 곳은 스타일로 처리될 수 있다. `isDomMovePendingChange`를 쓰는 곳을 모두 찾아 세 갈래로 확인한다.
- 번들 증가는 약 15,640 bytes로 처음 추정 범위(7,500~14,000)를 넘었다. 730,501이며 상한 786,432까지 약 55,900이 남는다. 011039 수정을 합친 뒤 Step 8에서 다시 잰다.
- 글자 항목의 `kind === 'dom_move'` 문자열 비교는 타입 검사가 빠진 곳을 알려 주지 않는다. 직접 찾아 확인한다.
- 011035의 반영 확인은 스타일 항목만 센다. 글자 항목이 건수에 섞이지 않는지 테스트한다.
- D-03·D-04: 요소를 더하거나 지우지 않고, 스타일 안전 규칙을 약하게 하지 않는다.
- 범위 밖: HTML 넣기, 번역 파일 수정, 일괄 변경.
- 멈추고 보고할 때: 조건 없는 소비자도 글자 항목을 받아야 함, 안전 규칙 변경이 필요함, 번들 초과.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Step 1 착수 확인"] --> B["Step 2 CORE 명세와 공유 계약"]
  B --> C["Step 3 데몬과 받을 종류"]
  C --> D["Step 4 MCP와 실행기"]
  D --> E["Step 5 문장 해석"]
  E --> F["Step 6 글자 미리보기"]
  F --> G["Step 7 저장·전송·화면"]
  G --> H["Step 8 E2E와 크기"]
  H --> I["정합성 검증 2-pass"]
  I -- "FAIL" --> J["수정, 합산 최대 3회"]
  J --> I
  I -- "PASS" --> K["사용자 확인"]
```
