# Plan: 상태·화면 크기·위치 요청 처리
- Intent: [INT-20261225-011034](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:34+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3**. 공유 계약에 필드를 더하고 `shared`·`daemon`·`mcp-server`·`embed` 네 패키지를 고친다. 하드 게이트 ①②에 해당한다.

## 2. 실행 순서 (Steps)
각 단계는 실패하는 테스트를 먼저 쓰고 구현한다. 단계 단위로 되돌릴 수 있게 나눈다.

### Step 1. 착수 확인
- 작업: 011027(여러 선언 구조), 011031(배치 대상, `parentChange`, 부모 편집 컨텍스트, `parentResolution`), 011030 spec §6.4(입력란 순서), 011033의 결과를 읽고 이름을 맞춘다. spec의 `경로:라인`을 다시 확인한다. `git status`로 다른 작업의 변경을 구분한다.
- **착수 조건**: 최신 코드를 빌드해 남은 여유(737,280 − 현재 크기)를 잰다. 이 건의 추정 증가량 4,500 bytes보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다.
- 검증: `pnpm test`, `pnpm --filter @csspicker/embed build`로 시작 크기 기록.
- 롤백: 변경 없음.

### Step 2. 상태 정보 누락 수정 (단독 완료 가능)
- 파일: `packages/daemon/src/runner/prompt-builder.ts`, `packages/embed/lib/plain-controls/generate-edit-prompt.ts`, `packages/embed/components/EditPanel.tsx`, `packages/mcp-server/src/tools.ts`와 각 옆 테스트.
- 작업: hover 항목에 상태가 없다는 실패 테스트 → FR-1~FR-4 구현. 기본 상태 출력이 그대로인지 고정한다.
- 검증: `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/mcp-server test`.
- 롤백: 이 단계 파일만 되돌린다. 충족: AC-1~AC-3.

### Step 3. 공유 계약
- 파일: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 **먼저** 갱신, 그다음 `packages/shared/src/schemas/pending-change.ts`와 테스트.
- 작업: `target: parent`와 `structuredParent`가 짝이 맞는지, `responsive` 외 종류의 `parent` 거부, 필드 있음·없음, 상한, 안전하지 않은 값, 필드를 버린 항목의 통과 테스트 → 구현.
- 검증: `pnpm test`, `pnpm typecheck`, `pnpm lint:docs`.
- 롤백: 선택 필드라 되돌려도 기존 데이터에 영향이 없다. 충족: AC-15.

### Step 4. 데몬의 부모 위치
- 파일: `packages/daemon/src/pipeline/change-pipeline.ts`, `isolation/workspace-isolation-filter.ts`, `change-store.ts`, 테스트.
- 작업: 011031의 부모 해석·격리·재검증 함수를 `structuredParent`에도 적용한다. 같은 부모를 두 번 해석하지 않는다. FR-21.
- 검증: `pnpm --filter @csspicker/daemon test`. 롤백: Step 3과 함께 되돌린다. 충족: AC-18.

### Step 5. 상태 해석
- 파일: `packages/embed/lib/style-request/state-phrases.ts`(신규), `parse-style-request.ts`, `dictionary.ts`, 테스트.
- 작업: `parse-style-request.test.ts:434`·`:647`·`:709`·`:727`·`:734`·`:741`·`:747`·`:1154`를 새 목표로 바꾼다. "기본 상태에 적용하지 않는다"는 단언은 모두 남긴다. 이어 FR-5~FR-7·FR-10·FR-11.
- 검증: `pnpm --filter @csspicker/embed test`. 롤백: 새 파일 제거와 호출 삭제. 충족: AC-4·AC-7·AC-8·AC-19.

### Step 6. 상태 미리보기와 저장
- 파일: `use-style-request-preview.ts`, `InspectorPanel.tsx`, `lib/edit-store/state-items.ts`(신규, 항목 생성), 테스트(`embed/state-request.test.tsx`, `embed/state-transition.test.tsx` 신규).
- 작업: 임시 규칙이 취소·확정·선택 변경에서 지워지는 테스트 → FR-8·FR-9, FR-10의 합치기. 현재 항목의 상태는 자동으로 바꾸지 않는다.
- 표 기반 테스트: 문장 × 시점(입력 중, 미리보기, AI 권유·생성·결과, 확정 뒤) × 상태 전환을 모두 돌려, 처음부터 마지막 상태에서 확정한 결과와 같은지 확인한다.
- 검증: embed 테스트와 `pnpm typecheck`. 롤백: 이 단계만 되돌리면 상태 구절은 안내만 나온다. 충족: AC-5·AC-6·AC-20·AC-21·AC-23·AC-24.

### Step 7. 조건·위치 요청
- 파일: `condition-phrases.ts`(신규), `components/StyleRequestInput.tsx`, `lib/edit-store/types.ts`, `lib/edit-store/confirmed-patch.ts`, `lib/edit-store/selectors.ts`, `prompt-builder.ts`, `generate-edit-prompt.ts`, `tools.ts`, 테스트(`embed/saved-layout-steps.test.tsx` 신규 포함).
- 작업: FR-12~FR-22. 부모·선택 요소 대상별 전달과 고르기 전 0건, 닫기 0건 테스트를 먼저 쓴다. 조건부 배치는 확정 뒤의 모습에서 계산한다(`lib/preview/inline-style.ts`).
- 검증: 세 패키지 테스트와 `pnpm typecheck`. 롤백: 새 파일과 선택 화면 제거. 충족: AC-9~AC-14·AC-16·AC-17·AC-22·AC-25·AC-26.

### Step 8. 브라우저 검증과 크기
- 파일: `e2e/tests/ui/state-request.spec.ts`(신규).
- 작업: 실제 마우스로 올리기·누르기·포커스, 취소 후 복원, MCP로 받은 항목 확인.
- 검증: `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e`, `pnpm lint:invariants`. 크기를 `wc -c packages/embed/dist/inspector.iife.js`로 재고 Step 1과 비교한다.
- 롤백: 크기 초과면 멈추고 보고한다.

## 3. Intent 태스크 매핑
| 태스크 | Step |
| :--- | :--- |
| T-01 [P2] 상태 정보 누락 수정 | Step 2 |
| T-02 [P2] 상태(hover 등) 요청 해석·미리보기·저장 | Step 5·6 |
| T-03 [P2] 화면 크기 조건·위치 요청 계약·전달 | Step 3·4·7 |
| T-04 [P2] 브라우저 검증과 번들 크기 확인 | Step 1(착수 확인·시작 크기)·8 |

## 4. 검증 계획 (DoD)
| 시나리오 | 확인 | 시나리오 | 확인 |
| :---: | :--- | :---: | :--- |
| 1 | AC-4·AC-5 | 13 | AC-10 |
| 2 | AC-1·AC-2 | 14 | AC-10 |
| 3 | AC-1·AC-2, Step 8 E2E | 15 | AC-12 |
| 4 | AC-4, 문구 단언(Step 6) | 16 | AC-12 |
| 5 | AC-4 | 17 | AC-12 |
| 6 | AC-4 | 18 | AC-12 |
| 7 | AC-4 | 19 | AC-7 |
| 8 | AC-8 | 20 | AC-7 |
| 9 | AC-6 | 21 | spec §7-1 훅 테스트(Step 6) |
| 10 | AC-13 | 22 | AC-5 |
| 11 | AC-9·AC-16·AC-17 | 23 | AC-19 |
| 12 | AC-11 | 24 | AC-19 |
| 추가 | AC-20·AC-21 (Step 6, Step 8 E2E) | 추가 | AC-22 (Step 7) |
| 추가 | AC-23 (Step 6 표 기반 테스트) | 추가 | AC-24 (Step 6 표 기반 테스트) |
| 추가 | AC-25 (Step 7) | 추가 | AC-26 (Step 7, Step 8 E2E) |
- 완료 조건: `pnpm test`·`pnpm typecheck`·`pnpm build`·`pnpm test:e2e` 통과, 브라우저 콘솔 오류 0건, 번들 상한 이하.
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass

## 5. 리스크 · 파급
- 묶음 번들: 처음 예상은 4,500 bytes(추정)였으나 첫 전체 구현(`9033669`)에서 24,493 bytes 늘었다. 현재 694,678 bytes(`48de462`), 상한 737,280 bytes까지 여유 42,602다.
- 기존 단언 8곳이 바뀐다. 잘못 적용을 막는 단언까지 지우지 않는다.
- D-03에 따라 위치·겹침은 고른 뒤에도 화면에 적용하지 않는다. 구현 중 자동 적용으로 바꾸지 않는다.
- 011031이 바뀌면 `structuredParent`도 따라 바뀐다. Step 1에서 완성된 스키마를 보고 맞춘다.
- 범위 밖: 키프레임, 부모 hover 규칙, 상태별 부모 배치, 화면 크기 미리보기.
- 멈추고 보고할 때: 필수 필드가 필요해짐, 기존 소비자가 새 필드 때문에 실패함, 번들 초과.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Step 1 착수 확인"] --> B["Step 2 상태 누락 수정"]
  B --> C["Step 3 CORE 명세와 공유 계약"]
  C --> P["Step 4 데몬의 부모 위치"]
  P --> D["Step 5 상태 해석"]
  D --> E["Step 6 미리보기와 저장"]
  E --> F["Step 7 조건·위치 요청"]
  F --> G["Step 8 E2E와 크기"]
  G --> H["정합성 검증 2-pass"]
  H -- "FAIL" --> I["수정, 합산 최대 3회"]
  I --> H
  H -- "PASS" --> J["사용자 확인"]
```
