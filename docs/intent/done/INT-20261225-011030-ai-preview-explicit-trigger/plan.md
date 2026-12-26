# Plan: AI 미리보기를 사용자가 요청할 때만 호출
- Intent: [INT-20261225-011030](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:49+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- Tier 2. embed 한 패키지의 훅·컴포넌트와 테스트, README를 바꾼다. 공유 계약·데몬·배포 자산 경로는 바꾸지 않는다.
- 구현 중 데몬이나 공유 계약 변경이 필요해지면 Tier 3으로 올리고 설계로 돌아간다.

## 2. 실행 순서 (Steps)
1. **전제 확인**: 011027이 끝났는지, `parseStyleRequest`의 `failures` 형식과 spec §3 위치가 맞는지 본다. **착수 조건**: 최신 코드를 빌드해 남은 여유(583,680 − 현재 크기)를 잰다. 이 건의 추정 증가량 900 bytes보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다. 검증: `pnpm --filter @csspicker/embed test` 통과. 되돌리기: 변경 없음.
2. **실패 테스트 작성**: `style-preview-flow.test.tsx`에 버튼 클릭 도우미를 넣고 spec §3.1대로 바꾼다. 자동 호출 0건, 두 번 클릭 1건, 같은 문장 Enter 유지 테스트를 추가한다. `StyleRequestInput.test.tsx`에 버튼 표시·문구·`aria-disabled` 테스트를 추가한다. 검증: `pnpm --filter @csspicker/embed exec vitest run embed/style-preview-flow.test.tsx components/StyleRequestInput.test.tsx`가 새 단언에서 실패. 되돌리기: 두 파일 복원.
3. **훅 분리**: `apply`에서 `runLlm` 호출을 빼고 설정 조회로 바꾼다. `requestAi`와 진행 중 문장 ref를 추가하고 phase `available`을 넣는다. 검증: 단계 2 명령 중 훅 관련 통과. 되돌리기: `use-style-request-preview.ts`, `parse-style-request.ts` 복원.
4. **화면 연결**: `StyleRequestInput` 버튼·문구, `EditPanel`·`InspectorPanel` 콜백 전달. `InspectorPanel.test.tsx` 3곳을 바꾼다. 검증: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`. 되돌리기: 해당 파일 복원.
5. **E2E 변경**: `style-preview-llm.spec.ts` 7개 테스트를 버튼 클릭으로 바꾸고, 자동 호출 0건과 320px 폭 확인을 더한다. 검증: `pnpm build` 후 `pnpm test:e2e e2e/tests/ui/style-preview-llm.spec.ts`, `pnpm typecheck:e2e`. 되돌리기: 파일 복원.
6. **README**: `README.md` 5.5·5.6을 고친다. 검증: `pnpm lint:docs`, spec AC-11 눈으로 확인. 되돌리기: README 복원.
7. **번들 측정**: `pnpm --filter @csspicker/embed build && wc -c packages/embed/dist/inspector.iife.js`. 증가량을 `result.md`에 적는다. 2,000 bytes를 넘으면 원인을 확인한다.

## 3. Intent 태스크 매핑
- `T-01` 테스트(Step 2) · `T-02` 훅(Step 3) · `T-03` 화면(Step 4) · `T-04` E2E(Step 5) · `T-05` 문서와 측정(Step 6·7). 모두 완료(2026-12-26, [result.md](result.md)).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 조건 ①(변경 파일 3개 초과)·③(FR 8건·AC 11건) 미충족 / 방식: 1-pass
- 완료 조건: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`, `pnpm lint`, 단계 5 E2E 통과.

| 시나리오 | AC | 검증 |
| :--- | :--- | :--- |
| 1·2 | AC-1·2 | flow 단위, E2E |
| 3·4·7 | AC-3 | flow 단위 |
| 5·15 | AC-4 | flow 단위 |
| 6 | AC-5 | flow 단위 |
| 8 | AC-6 | flow 단위 |
| 9·10·11 | AC-7 | flow 단위 중단 8종, E2E |
| 12·13 | AC-8 | flow 단위, E2E |
| 14 | AC-9 | flow 단위 |
| 16 | AC-2 | E2E 키보드 |
| 17 | AC-10 | E2E 320px |

## 5. 리스크 · 파급
- 자동 호출이 일부 경로에 남을 위험: 생성 요청 0건을 입력 멈춤·Enter·`미리보기 적용`·조합 중 각각에서 단언한다.
- 기존 사용자는 AI 결과를 보려면 한 번 더 눌러야 한다. 사용자가 확인한 변경이다.
- 파급: 011029·011041이 같은 컴포넌트를, 011036이 같은 훅을 이어서 바꾼다. spec §6.4 순서를 지킨다. 011031은 부모·자식 안내 문구를 바꾼다.
- 제약: 안전 거부 입력을 보내지 않는 규칙과 번들 상한을 유지한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[입력 멈춤 / Enter / 미리보기 적용] --> B[로컬 해석과 적용]
  B --> C{AI 대상 실패가 있나}
  C -- 아니오 --> Z[끝]
  C -- 예 --> D[데몬에 설정 조회]
  D -- 키 없음 --> E[등록 안내]
  D -- 키 있음 --> F[AI로 미리보기 버튼]
  F -- 사용자가 누름 --> G[설정 재조회 후 AI 1회 호출]
  G --> H[결과 적용 또는 원인 안내]
```
