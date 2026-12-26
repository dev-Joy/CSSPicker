# Plan: 스타일 요청 입력란 안내·실패 문구 개선
- Intent: [INT-20261225-011029](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:29+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- Tier 2. 컴포넌트 1개의 문구와 표시 구조, 관련 테스트와 README를 바꾼다. 상태 타입·훅·전송 동작은 바꾸지 않는다.

## 2. 실행 순서 (Steps)
1. **전제 확인**: `README.md` 5.5의 안전 거부 설명이 고쳐져 있는지(2026-12-25에 먼저 고침, spec §10), 011030의 버튼 줄과 `available` 문구, 011027의 `no-border` 이유와 문구가 들어갔는지 본다. **착수 조건**: 최신 코드를 빌드해 남은 여유(583,680 − 현재 크기)를 잰다. 이 건의 추정 증가량 1,500 bytes보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다. 검증: `pnpm --filter @csspicker/embed test` 통과. 되돌리기: 변경 없음.
2. **예시 고정**: `parse-style-request.test.ts`에 placeholder와 spec §6.2 예시가 실패 0건인지 확인하는 테스트를 넣는다. 화면과 테스트가 같은 상수를 쓰도록 예시 문구를 `packages/embed/lib/style-request/style-request-guides.ts`에 둔다. 검증: `pnpm --filter @csspicker/embed exec vitest run lib/style-request/parse-style-request.test.ts`(상수를 만들기 전에는 실패). 되돌리기: 테스트 파일 복원.
3. **실패 테스트 작성**: `StyleRequestInput.test.tsx`에서 기존 문구 6곳을 새 기대값으로 바꾸고 묶음·전달 안내·`aria-describedby` 테스트와 `no-border` 묶음 테스트를 더한다. `EditPanel.test.tsx`, `InspectorPanel.test.tsx`도 바꾼다. 검증: `pnpm --filter @csspicker/embed exec vitest run components embed/InspectorPanel.test.tsx`가 새 단언에서 실패. 되돌리기: 테스트 복원.
4. **구현**: `StyleRequestInput.tsx`의 placeholder·상시 안내 위치·실패 묶음을 바꾼다. 011027의 `no-border` 문구는 그대로 옮긴다. 검증: 단계 2·3 명령 통과, `pnpm --filter @csspicker/embed typecheck`. 되돌리기: 파일 복원.
5. **README**: 안전 거부 설명은 먼저 고쳤으므로 `README.md` 5.5의 실패 안내 설명만 새 문구에 맞춘다. 검증: `pnpm lint:docs`. 되돌리기: README 복원.
6. **화면·번들 확인**: `pnpm --filter @csspicker/embed build && wc -c packages/embed/dist/inspector.iife.js`. 브라우저 폭 320px에서 긴 실패 문장을 넣어 가로 스크롤이 없는지 본다. E2E는 011030이 더한 320px 확인에 실패 안내를 추가한다: `pnpm build` 후 `pnpm test:e2e e2e/tests/ui/style-preview-llm.spec.ts`. 되돌리기: 해당 테스트 복원.

## 3. Intent 태스크 매핑
- `T-01` 예시 고정(Step 2) · `T-02` 표시(Step 3·4) · `T-03` 문서와 확인(Step 5·6). 모두 완료(2026-12-26, [result.md](result.md)).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 조건 ①(변경 파일 3개 초과)·③(FR 6건·AC 11건) 미충족 / 방식: 1-pass
- 완료 조건: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`, `pnpm lint` 통과와 단계 6 확인.

| 시나리오 | AC | 검증 |
| :--- | :--- | :--- |
| 1·2 | AC-1 | 컴포넌트 단위 |
| 3 | AC-2 | 파서 단위 |
| 4 | AC-3 | 파서·컴포넌트 단위 |
| 5·6 | AC-4 | 컴포넌트 단위 |
| 7 | AC-5 | 컴포넌트 단위 |
| 8·9 | AC-6 | 컴포넌트 단위 |
| 10·11·15 | AC-7 | `style-preview-flow.test.tsx` |
| 12 | AC-8 | `style-preview-flow.test.tsx` |
| 13 | AC-9 | 컴포넌트 단위 |
| 14 | AC-10 | 브라우저·E2E 320px |
| (추가) 테두리 없는 요소 | AC-11 | 컴포넌트 단위 |

## 5. 리스크 · 파급
- 예시가 나중에 해석되지 않을 위험: 파서 테스트가 막는다. 011028이 사전을 바꿀 때도 이 테스트가 실행된다.
- 스크린리더 실제 낭독은 자동으로 확인할 수 없다. 속성과 DOM 변화 횟수만 확인하고 수동 확인 항목으로 남긴다.
- 파급: 011032가 정도 선택 버튼을 넣을 때 실패 묶음의 구절 단위 요소를 쓴다. 문구가 겹치는 INT-20261224-130819·130820과는 같은 줄을 고치지 않는다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[전제 확인] --> B[예시를 파서 테스트로 고정]
  B --> C[새 문구를 기대하는 테스트]
  C --> D[입력란 표시 변경]
  D --> E[README]
  E --> F[320px·번들 확인]
```
