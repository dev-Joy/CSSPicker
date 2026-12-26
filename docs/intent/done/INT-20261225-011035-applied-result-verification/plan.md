# Plan: 반영 결과 자동 확인
- Intent: [INT-20261225-011035](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:35+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2**. `packages/embed` 한 패키지의 기능 추가다. 공유 계약과 데몬은 바꾸지 않는다. 화면 갱신과 새로고침이 얽혀 있어 브라우저 테스트도 한다.

## 2. 실행 순서 (Steps)
각 단계는 실패하는 테스트를 먼저 쓴다.

### Step 1. 착수 확인
- 작업: 011028이 새 속성·단위를 더했는지 확인하고 §6.2 표에 빠진 값이 없는지 본다. spec의 `경로:라인`을 다시 확인하고 시작 크기를 기록한다. 011031의 `parentChange`가 이미 있는지 확인한다.
- **착수 조건**: 최신 코드를 빌드해 남은 여유(655,360 − 현재 크기)를 잰다. 이 건의 처음 추정 증가량 3,500 bytes보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다(583,680에서 655,360으로 올린 것은 2026-12-25 사용자 승인).
- 검증: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`. 롤백: 변경 없음.

### Step 2. 값 비교 함수
- 파일: `packages/embed/lib/verify/compare-values.ts`(신규)와 테스트.
- 작업: §6.2 표의 각 행을 테스트로 쓰고 구현한다. happy-dom이 계산하지 못하는 단위·색은 Step 6 브라우저 테스트로 확인한다.
- 검증: embed 테스트. 롤백: 새 파일 삭제. 충족: AC-3·AC-4.

### Step 3. 확인 실행기
- 파일: `packages/embed/lib/verify/verify-applied.ts`·`use-applied-verification.ts`(신규), 테스트. 같은 페이지의 `document`를 직접 읽으므로 `session.ts`는 바꾸지 않는다.
- 작업: 가짜 시계로 500ms·재시도·중단을 고정하고 FR-1~FR-7·FR-14를 구현한다. 미리보기 제거가 측정보다 먼저인지 호출 순서로 단언한다.
- 검증: embed 테스트, `pnpm typecheck`. 롤백: 연결 코드 제거. 충족: AC-5~AC-9·AC-11·AC-13·AC-15.

### Step 4. 새로고침 보관
- 파일: `packages/embed/lib/verify/verify-storage.ts`(신규), 전송·재연결 연결부(`InspectorPanel.tsx`), 테스트. `connection.ts`는 바꾸지 않는다.
- 작업: 저장 금지 항목(토큰·메모·문장), 50건, 1시간, 저장 실패 테스트 → FR-11·FR-12.
- 검증: embed 테스트. 롤백: 이 파일과 호출만 제거하면 새로고침 전 확인은 남는다. 충족: AC-10.

### Step 5. 결과 표시
- 파일: `components/BatchQueue.tsx`, `components/QueueItemRow.tsx`와 테스트.
- 작업: 요약, 다른 값, `다시 확인`, 한 번만 읽기. 재전송 호출 0건을 단언한다.
- 검증: embed 테스트. 롤백: 화면 변경만 되돌린다. 충족: AC-1·AC-2·AC-12·AC-14.

### Step 6. 브라우저 검증과 크기
- 파일: `e2e/tests/ui/applied-verification.spec.ts`(신규).
- 작업: 전송 → MCP로 반영 완료 → 예제 소스 변경 → 갱신 확인. 정적 HTML은 새로고침으로 확인한다. 갱신까지 걸린 시간을 기록한다.
- 검증: `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e`, `wc -c packages/embed/dist/inspector.iife.js`. 롤백: 상한을 넘으면 멈추고 보고한다.

## 3. Intent 태스크 매핑
| 태스크 | Step |
| :--- | :--- |
| T-01 값 비교 | Step 1·2 |
| T-02 확인 실행기 | Step 3 |
| T-03 새로고침 보관 | Step 4 |
| T-04 결과 표시 | Step 5 |
| T-05 E2E와 번들 | Step 6 |
- 모두 완료(2026-12-26, [result.md](result.md)). Step 6의 실제 갱신 시간 기록은 하지 않았다.

## 4. 검증 계획 (DoD)
| 시나리오 | 확인 |
| :---: | :--- |
| 1 | AC-1 |
| 2 | AC-2 |
| 3 | AC-3 |
| 4 | AC-3 |
| 5 | AC-4 |
| 6 | AC-5 |
| 7 | AC-6 |
| 8 | AC-7 |
| 9 | AC-7 |
| 10 | AC-8 |
| 11 | AC-9 |
| 12 | AC-8 |
| 13 | AC-10 |
| 14 | AC-11 |
| 15 | AC-14 |
- 완료 조건: embed 테스트·타입 검사·빌드·E2E 통과, 콘솔 오류 0건, 번들 상한 이하.
- 게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 3개 초과)·③(FR+AC 3건 초과) 미충족 / 방식: 1-pass

## 5. 리스크 · 파급
- 번들은 약 14,300 bytes 늘었다(처음 추정 3,500). 상한은 655,360 bytes다.
- D-04에 따라 불일치를 자동으로 다시 보내지 않는다. 버튼도 재측정만 한다.
- `InspectorPanel.tsx`는 분리 작업(INT-20261225-003526)과 겹친다. 연결 코드만 넣는다.
- 이 intent를 011031보다 먼저 구현하면 부모 값 비교가 연결되지 않은 채 남는다. 완료 보고에 적고 011031 구현 때 연결한다.
- 011034가 끝나면 hover 항목이 늘어 `확인 불가` 건수가 늘 수 있다. 정상이다.
- 범위 밖: 소스 비교, 스크린샷 비교, 자동 재전송.
- 멈추고 보고할 때: 페이지 요소를 바꿔야만 측정이 되는 값이 나옴, 번들 초과.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Step 1 착수 확인"] --> B["Step 2 값 비교"]
  B --> C["Step 3 확인 실행기"]
  C --> D["Step 4 새로고침 보관"]
  D --> E["Step 5 결과 표시"]
  E --> F["Step 6 E2E와 크기"]
  F --> G["정합성 검증 1-pass"]
  G -- "FAIL" --> H["수정, 합산 최대 3회"]
  H --> G
  G -- "PASS" --> I["사용자 확인"]
```
