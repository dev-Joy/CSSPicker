# Plan: 테두리·상대 크기 요청이 잘못 적용되는 문제 수정
- Intent: [INT-20261225-011027](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:27+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2**: `packages/embed` 한 패키지의 파서·적용 단계·훅·문구를 바꾼다. 공유 계약·데몬·보안 규칙은 바꾸지 않는다.

## 2. 실행 순서 (Steps)
0. **전제 확인**: `git status --short`로 겹치는 변경이 없는지, spec §3의 `경로:라인`이 그대로인지 본다.
   - **착수 조건**: 최신 코드를 빌드해 남은 여유(583,680 − 현재 크기)를 잰다. 이 건의 추정 증가량 1,000 bytes보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다.
1. **파서 실패 테스트**: `parse-style-request.test.ts`에 AC-1~AC-4·AC-6~AC-8의 파서 단언을 더한다.
   - 검증: `pnpm --filter @csspicker/embed test -- parse-style-request`에서 새 단언만 실패. 되돌리기: 테스트 파일 원복.
2. **여러 선언 구조**: `SinglePhraseResult`를 배열로 바꾸고 `emit`과 `parseDeclarationsForProperty`를 넣는다. 이 단계에서는 출력이 바뀌지 않는다.
   - 검증: 기존 130건 통과. 되돌리기: `parse-style-request.ts` 원복.
3. **테두리 나누기·숫자+크기 실패**: `parseBorderValue`를 선언 배열을 내는 함수로 바꾸고 §6.2 판정을 구절 나누기와 `evaluatePhrase`에 넣는다.
   - 검증: 1단계 단언과 기존 130건 통과. 되돌리기: 이 단계 커밋 원복.
4. **적용 단계 실패 테스트**: `inline-style.test.ts`에 테두리 없음·위쪽만 있음·전체 있음·AI의 `border`와 함께인 경우를, `schemas.test.ts`에 새 필드를, `use-style-request-preview.test.tsx`에 건너뛴 선언이 확정에서 빠지는지를 더한다. 취소·재입력·요소 전환은 `style-preview-flow.test.tsx`에 더한다.
   - 검증: 새 단언만 실패.
5. **적용 단계 구현**: `inline-style.ts`에서 판정하고 `types.ts`·`schemas.ts`·`install-content.ts`로 전달한다. 훅이 실패로 바꾸고 `StyleRequestInput.tsx`가 문구를 보인다.
   - 검증: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`. 되돌리기: 이 단계 커밋 원복(3단계는 독립적으로 유지 가능).
6. **번들·실화면**: `pnpm --filter @csspicker/embed build && wc -c packages/embed/dist/inspector.iife.js`. 테두리가 있는 버튼, 없는 요소, 아래쪽만 있는 요소에서 AC-1·AC-2·AC-5·AC-10을 본다.
   - 상한을 넘으면 중단하고 보고한다.

## 3. Intent 태스크 매핑
- intent의 T-01은 1~3단계(잘못된 적용 0건), T-02는 4~6단계(테두리 없는 요소 안내)다. 모두 완료(2026-12-26, [result.md](result.md)).

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(변경 파일 3개 초과)·③(FR 6 + AC 11건) 미충족 / 방식: 1-pass

| 시나리오 | AC | 확인 |
| :--- | :--- | :--- |
| 1·2·3 | AC-1·AC-2 | 파서 테스트, 실화면 |
| 4·5 | AC-3 | 기존 테스트 |
| 6 | AC-4 | 파서·훅 테스트 |
| 7 | AC-5 | 적용·훅 테스트, 실화면 |
| 8 | AC-6 | 파서 테스트 |
| 9·10 | AC-7 | 파서 테스트 |
| 11 | AC-8 | 파서·적용 테스트 |
| 12·13·14 | AC-9 | 흐름 테스트 |
| 15 | AC-10 | 적용 테스트, 실화면 |

- 회귀: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7), `pnpm lint`.

## 5. 리스크 · 파급
- **다른 intent**: 011029의 이유별 안내 표에 `no-border`를 더해야 한다. 타입이 모든 이유의 문구를 요구하므로 빠지면 typecheck가 실패한다. 011028은 §6.1 구조를 전제로 한다.
- **범위 밖 오적용**: `배경 파란색 크게`는 글자 크기를 바꾼다. INT-20261225-011028에서 막는다.
- **번들**: 여유 18,207 bytes를 여러 intent가 함께 쓴다. 실제 증가량을 결과에 적는다.
- **파일 크기**: `parse-style-request.ts`는 1343행이다. INT-20261225-003526(1,000줄 초과 파일 분리)이 먼저 끝나면 인용 위치를 다시 확인한다.
- 사용자 결정(D-01·D-03)에 따라 AI 호출과 추측 적용을 더하지 않는다.

## 6. 실행 흐름
```mermaid
flowchart LR
  A[파서 실패 테스트] --> B[여러 선언 구조]
  B --> C[테두리 나누기·숫자+크기]
  C --> D[적용 단계 실패 테스트]
  D --> E[테두리 판정·안내]
  E --> F[번들·실화면]
  F --> G[011030 착수]
```
