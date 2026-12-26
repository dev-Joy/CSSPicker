# Plan: 다른 요소 스타일 복사
- Intent: [INT-20261225-011037](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:37+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3**. 공유 계약에 필드를 더하고 데몬의 위치 변환·격리, MCP 설명, embed를 함께 고친다.

## 2. 실행 순서 (Steps)
각 단계는 실패하는 테스트를 먼저 쓴다.

### Step 1. 착수 확인
- 작업: INT-20261224-223232(`93aa0ee`)와 INT-20261224-125447이 고친 `overlay/controller.ts`에서 Escape와 패널 클릭 동작을 읽는다. 011028·011035의 편집 저장 변경을 확인한다. `경로:라인`과 시작 크기를 다시 확인한다.
- **착수 조건(순서)**: 011036까지 구현하고 잰 실제 번들 크기를 보고 사용자가 진행 방법을 정한 뒤 착수한다(2026-12-25 결정).
- **착수 조건**: 최신 코드를 빌드해 남은 여유(655,360 − 현재 크기)를 잰다. 이 건의 처음 추정 증가량 3,500 bytes보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다(583,680에서 655,360으로 올린 것은 2026-12-25 사용자 승인).
- 검증: `pnpm test`, `pnpm --filter @csspicker/embed build`. 롤백: 변경 없음.

### Step 2. 공유 계약
- 파일: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 **먼저** 갱신, 그다음 `packages/shared/src/schemas/style-reference.ts`(신규)·`pending-change.ts`와 테스트.
- 작업: 있음·없음·상한·위치 `null` 테스트 → 구현.
- 검증: `pnpm test`, `pnpm typecheck`, `pnpm lint:docs`. 롤백: 선택 필드 제거. 충족: AC-15.

### Step 3. 데몬 위치 변환과 격리
- 파일: `packages/daemon/src/pipeline/change-pipeline.ts`, `packages/daemon/src/isolation/workspace-isolation-filter.ts`, `packages/daemon/src/change-store.ts`·`packages/daemon/src/root/project-root-revalidator.ts`(재검증 저장), 테스트.
- 작업: 번들 주소가 소스로 바뀜, 프로젝트 밖은 `null`, 항목은 유지, 재검증 뒤에도 유지되는 테스트 → FR-14.
- 검증: `pnpm --filter @csspicker/daemon test`. 롤백: 이 단계만 되돌리면 기준 위치는 원본 그대로 남으므로 Step 5와 함께 되돌린다. 충족: AC-10.

### Step 4. 스타일 비교 함수
- 파일: `packages/embed/lib/style-copy/collect-style-diff.ts`(신규)와 테스트.
- 작업: 묶음별 속성, 같은 값 제외, `none` 테두리, 투명 배경, 토큰 수집.
- 검증: `pnpm --filter @csspicker/embed test`. 롤백: 새 파일 삭제. 충족: AC-1·AC-2·AC-4·AC-12.

### Step 5. 기준 고르기와 전달
- 파일: `lib/style-copy/reference-pick.ts`·`compose-reference-edits.ts`·`use-style-reference.ts`(신규), `lib/messages/types.ts`·`schemas.ts`·`install-content.ts`, `embed/InspectorPanel.tsx`, `lib/edit-store/types.ts`·`reducer.ts`·`provider.tsx`, `lib/diff/baseline.ts`, 테스트. `embed/session.ts`는 바꾸지 않는다.
- 작업: 일반 선택 결과가 가지 않음, Escape·일반 Pick에서 용도 초기화, 마우스가 벗어난 뒤 읽기 → FR-1~FR-4·FR-9·FR-10·FR-13.
- 검증: embed 테스트, `pnpm typecheck`. 롤백: 이 단계 되돌림. 충족: AC-5·AC-8·AC-11·AC-13.

### Step 6. 묶음 화면과 에이전트 안내
- 파일: `components/StyleReferencePicker.tsx`(신규), `components/EditPanel.tsx`, `lib/plain-controls/generate-edit-prompt.ts`, `packages/daemon/src/runner/prompt-builder.ts`, `packages/mcp-server/src/tools.ts`, 테스트.
- 작업: 묶음 켜고 끄기, 취소, 직접 편집 우선, 프롬프트 세 곳.
- 검증: embed·daemon·mcp-server 테스트. 롤백: 화면과 문구만 제거. 충족: AC-3·AC-6·AC-7·AC-9·AC-14.

### Step 7. 브라우저 검증과 크기
- 파일: `e2e/tests/ui/style-copy.spec.ts`(신규).
- 작업: hover 색이 있는 버튼 두 개로 복사·취소·전송·MCP 수신을 확인한다. 키보드와 320px도 본다.
- 검증: `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e`, `pnpm lint:invariants`, `wc -c packages/embed/dist/inspector.iife.js`. 롤백: 상한을 넘으면 멈추고 보고한다.

## 3. Intent 태스크 매핑
| 태스크 | Step |
| :--- | :--- |
| T-01 계약과 데몬 | Step 1~3 |
| T-02 스타일 비교 | Step 4 |
| T-03 기준 고르기와 전달 | Step 5 |
| T-04 묶음 화면과 안내 | Step 6 |
| T-05 E2E와 번들 | Step 7 |
- 모두 완료(2026-12-27, [result.md](result.md)).

## 4. 검증 계획 (DoD)
| 시나리오 | 확인 | 시나리오 | 확인 |
| :---: | :--- | :---: | :--- |
| 1 | AC-1 | 9 | AC-8 |
| 2 | AC-2 | 10 | AC-9 |
| 3 | AC-3 | 11 | AC-10 |
| 4 | AC-4 | 12 | AC-11 |
| 5 | AC-4 | 13 | AC-12 |
| 6 | AC-5 | 14 | AC-14 |
| 7 | AC-6 | 15 | AC-14 |
| 8 | AC-7 | 16 | AC-5 |
- 완료 조건: 전체 테스트·타입 검사·빌드·E2E 통과, 콘솔 오류 0건, 번들 상한 이하.
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass

## 5. 리스크 · 파급
- 번들은 8,994 bytes 늘었다(처음 추정 3,500). 상한은 655,360 bytes다.
- 선택 필드가 데몬의 재검증·격리에서 빠지면 위치가 브라우저 주소로 남는다. Step 3에서 세 경로를 모두 테스트한다.
- D-04에 따라 크기·위치·배치 속성을 묶음에 더하지 않는다.
- 범위 밖: 상태별 스타일, 글자 내용, 다른 사이트.
- 멈추고 보고할 때: `overlay/controller.ts`를 고쳐야 함, 필수 필드가 필요함, 번들 초과.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Step 1 착수 확인"] --> B["Step 2 CORE 명세와 공유 계약"]
  B --> C["Step 3 데몬 위치 변환"]
  B --> D["Step 4 스타일 비교"]
  C --> E["Step 5 기준 고르기와 전달"]
  D --> E
  E --> F["Step 6 묶음 화면과 안내"]
  F --> G["Step 7 E2E와 크기"]
  G --> H["정합성 검증 2-pass"]
  H -- "FAIL" --> I["수정, 합산 최대 3회"]
  I --> H
  H -- "PASS" --> J["사용자 확인"]
```
