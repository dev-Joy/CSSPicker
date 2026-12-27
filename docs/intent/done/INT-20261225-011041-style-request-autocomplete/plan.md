# Plan: 스타일 요청 입력 자동완성
- Intent: [INT-20261225-011041](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:41+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- Tier 2. embed 한 패키지에서 새 함수 파일 1개와 입력란 컴포넌트를 바꾼다. 계약·데몬·외부 의존성 변경은 없다. 키보드와 한글 조합이 걸려 있어 브라우저 확인을 더한다.

## 2. 실행 순서 (Steps)
1. **전제 확인**: 011029의 쉼표 안내 위치, 011030의 버튼 줄, 011028 이후 파서를 확인한다. **착수 조건**: 최신 코드를 빌드해 남은 여유(737,280 − 현재 크기)를 잰다. 이 건의 처음 추정 증가량 2,900 bytes(실제 3,730)보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다(583,680에서 737,280으로 올린 것은 사용자 승인). 검증: `pnpm --filter @csspicker/embed test` 통과. 되돌리기: 변경 없음.
2. **추천 자료**: `parse-style-request.test.ts`에 모든 추천의 실패 0건 테스트를, 새 `suggestions.test.ts`에 `글자`·`글ㅈ`·`글잣`·`글자색 흰색, 백`·`ㅁㄴㅇ`·빈 값·완전히 같은 값·괄호 안 쉼표·500자 초과 테스트를 먼저 쓴다. 그다음 `suggestions.ts`를 구현한다. 검증: `pnpm --filter @csspicker/embed exec vitest run lib/style-request`. 되돌리기: 새 파일 2개 삭제, 테스트 복원.
3. **입력란 실패 테스트**: `StyleRequestInput.test.tsx`에 spec §6.2 표의 모든 행, 조합 중 키, 클릭, 역할 속성, 커서 이동을 넣는다. `style-preview-flow.test.tsx`에 추천을 넣은 뒤 적용 1회·생성 요청 0건·요소 변경 시 닫힘을 넣는다. 검증: `pnpm --filter @csspicker/embed exec vitest run components/StyleRequestInput.test.tsx embed/style-preview-flow.test.tsx`가 새 단언에서 실패. 되돌리기: 테스트 복원.
4. **구현**: `StyleRequestInput.tsx`에 목록과 키 처리를 넣고 `EditPanel.tsx`에 `key`를 넣는다. 글자를 바꾸는 `replace-textarea-text.ts`를 더해 Ctrl+Z가 문장을 섞지 않게 한다. 검증: 단계 3 명령 통과, `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`. 되돌리기: 두 파일 복원.
5. **브라우저 확인**: 새 `e2e/tests/ui/style-request-autocomplete.spec.ts`에서 방향키 → Enter, 클릭, Escape, 목록이 열린 채 `미리보기 적용` 클릭, 320px 폭을 확인한다. 검증: `pnpm build` 후 `pnpm test:e2e e2e/tests/ui/style-request-autocomplete.spec.ts`, `pnpm typecheck:e2e`. 되돌리기: 파일 삭제.
6. **번들 측정과 README**: `wc -c packages/embed/dist/inspector.iife.js`로 증가량을 잰다. `README.md`에 추천을 한 문장 더한다. 검증: `pnpm lint`. 되돌리기: README 복원.
7. **수동 확인 기록**: 실제 한글 입력기로 `글자`를 친 직후 ↓·Enter·클릭을 해 보고 결과를 `result.md`에 적는다. 할 수 없으면 미확인으로 남긴다.

## 3. Intent 태스크 매핑
- T-01은 Step 1·2(추천 자료), T-02는 Step 3·4(입력란), T-03은 Step 5~7(확인과 문서)이다. 모두 완료했으나 Step 7의 실제 한글 입력기 확인은 하지 못해 미확인으로 남겼다([result.md](result.md)).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 조건 ①(변경 파일 3개 초과)·③(FR 8건·AC 14건) 미충족 / 방식: 1-pass
- 완료 조건: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`, `pnpm lint`, 단계 5 E2E 통과.

| 시나리오 | AC | 검증 |
| :--- | :--- | :--- |
| 1 | AC-1 | `suggestions.test.ts` |
| 2 | AC-2 | flow 단위, E2E |
| 3 | AC-3 | `suggestions.test.ts`, flow 단위 |
| 4 | AC-4 | 컴포넌트 단위 |
| 5 | AC-5 | 컴포넌트 단위, 수동(단계 7) |
| 6 | AC-6 | 컴포넌트·flow 단위, E2E |
| 7·8 | AC-7 | 컴포넌트 단위 |
| 9 | AC-8 | 컴포넌트 단위, E2E |
| 10·11 | AC-9 | `suggestions.test.ts`, 컴포넌트 단위 |
| 12 | AC-10 | 컴포넌트 단위 |
| 13 | AC-11 | 파서 단위 |
| 14 | AC-12 | 컴포넌트 단위. 실제 낭독은 수동 |
| 15 | AC-13 | E2E 320px |
| 16 | AC-14 | flow 단위 |

## 5. 리스크 · 파급
- 한글 조합: 자동 테스트는 조합 이벤트를 흉내 낼 뿐이다. 실제 입력기 확인을 단계 7로 남긴다.
- Enter 이중 실행: 넣기 경로에서 `onPreviewSchedule`을 부르지 않고 `onPreviewApply` 1회를 단언한다.
- 뒤에 오는 011040·011039·011038·011042가 파서를 바꿔 추천이 깨질 수 있다. 단계 2의 테스트가 알려 준다.
- 되돌리기: 목록 표시만 빼면 입력란은 이전 동작으로 돌아간다. 저장된 데이터가 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[입력] --> B{커서가 끝이고 맞는 추천이 있나}
  B -- 아니오 --> C[목록 없음]
  B -- 예 --> D[최대 5개 표시]
  D -- 조합 중 키 --> D
  D -- 방향키로 고르고 Enter / 클릭 --> E[마지막 구절만 바꾸고 로컬 미리보기 1회]
  D -- 고르지 않고 Enter --> F[입력한 문장으로 로컬 미리보기]
  D -- Escape / 요소 변경 --> C
```
