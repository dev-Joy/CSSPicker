# Plan: 해석 실패 문장 로컬 수집
- Intent: [INT-20261225-011036](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:36+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- Tier 3. `shared`·`daemon`·`embed` 세 패키지에 걸치고 공개 계약(HTTP 경로 4개·스키마)과 사용자 문장을 담는 파일을 새로 만든다.

## 2. 실행 순서 (Steps)
1. **전제 확인**: 011030의 `requestAi`와 011028의 파서가 들어갔는지, spec §3 위치가 맞는지 본다. **착수 조건**: 최신 코드를 빌드해 남은 여유(655,360 − 현재 크기)를 잰다. 이 건의 추정 증가량 3,200 bytes보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다(583,680에서 655,360으로 올린 것은 2026-12-25 사용자 승인). 검증: `pnpm test` 통과. 되돌리기: 변경 없음.
2. **계약 문서 먼저**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.16과 §6.4.4에 spec §6.1·§6.2를 추가한다. 검증: `pnpm lint:docs`. 되돌리기: 해당 문서 복원.
3. **shared**: `style-preview.test.ts`에 스키마 테스트(`safety-rejected` 거부, 501자 거부, 빈 배열 거부, 모르는 키 거부)를 먼저 넣고 상수·스키마·export를 추가한다. 검증: `pnpm --filter @csspicker/shared test`, 이어서 AGENTS.md §4.7대로 `pnpm test`·`pnpm typecheck`. 되돌리기: shared 파일 복원.
4. **데몬 저장소**: `unparsed-log-store.test.ts`를 먼저 쓴다(기본 꺼짐, 파일 미생성, 횟수, 앞부분 교체, 200개 상한, 손상 파일, 쓰기 실패, 동시 추가 2건, 0600, 로그에 구절 없음). 그다음 저장소를 구현한다. 검증: `pnpm --filter @csspicker/daemon exec vitest run src/style-preview/unparsed-log-store.test.ts`. 되돌리기: 새 파일 2개 삭제.
5. **데몬 경로**: `style-previews.test.ts`에 4개 경로의 정상·`400`·MCP `403` 테스트를 넣고 경로와 `server.ts` 연결을 구현한다. 검증: `pnpm --filter @csspicker/daemon test`. 되돌리기: 두 파일 복원.
6. **embed 호출과 저장 시점**: `use-unparsed-log.test.tsx`를 먼저 쓴다(가짜 타이머로 5초, 다시 입력하면 버림, 확정 동작 즉시, 안전 거부 제외, 같은 문장 1회, 꺼짐이면 요청 0건, 실패해도 조용함). 이어서 `daemon-adapter.ts` 메서드와 독립 훅 `use-unparsed-log.ts`를 구현한다. `use-style-request-preview.ts`는 바꾸지 않는다. 검증: `pnpm --filter @csspicker/embed exec vitest run lib/style-request lib/edit-store`. 되돌리기: 새 파일 삭제, 나머지 복원.
7. **화면**: `UnparsedLogSection.test.tsx`를 먼저 쓰고 컴포넌트, `EditPanel`·`InspectorPanel` 연결을 구현한다. 검증: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`. 되돌리기: 새 파일 삭제, 연결 복원.
8. **E2E**: 새 `e2e/tests/ui/unparsed-log.spec.ts`에서 켜기 → 실패 문장 → 목록 → 새로고침 → 삭제 → 새로고침을 확인하고, CLI 프록시 경유 `GET`·`PUT` 1회, 320px 폭, 콘솔 오류 0건을 본다. 검증: `pnpm build` 후 `pnpm test:e2e e2e/tests/ui/unparsed-log.spec.ts`, `pnpm typecheck:e2e`. 되돌리기: 파일 삭제.
9. **README와 번들**: 경로 표, 5.5 기능 설명, 파일 권한과 루프백 페이지가 읽을 수 있다는 한계, 원복 범위(`uninstall`이 이 파일을 지우지 않음)를 적는다. `wc -c packages/embed/dist/inspector.iife.js`로 증가량을 잰다. 검증: `pnpm lint`. 되돌리기: README 복원.

## 3. Intent 태스크 매핑
- `T-01` 계약(Step 2·3) · `T-02` 데몬(Step 4·5) · `T-03` embed(Step 6·7) · `T-04` E2E와 문서(Step 8·9). 모두 완료(2026-12-26, [result.md](result.md)).

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass
- 완료 조건: `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, 단계 8 E2E 통과. 콘솔 오류 0건.

| 시나리오 | AC | 검증 |
| :--- | :--- | :--- |
| 1 | AC-1 | embed 훅·데몬 저장소 단위 |
| 2 | AC-2 | embed 훅 단위, E2E |
| 3 | AC-3 | embed 훅·데몬 저장소 단위 |
| 4 | AC-4 | embed 훅·데몬 저장소 단위 |
| 5 | AC-5 | embed 훅 단위 |
| 6 | AC-6 | embed 훅·shared·경로 단위 |
| 7 | AC-7 | 경로 단위, E2E |
| 8 | AC-8 | 컴포넌트 단위, E2E |
| 9 | AC-9 | 데몬 저장소 단위 |
| 10 | AC-10 | 데몬 저장소 단위 |
| 11·12 | AC-11·12 | 데몬 저장소·embed 훅 단위 |
| 13 | AC-13 | 경로 단위(Origin 2개) |

## 5. 리스크 · 파급
- 개인정보: 사용자가 적은 말이 그대로 파일에 남는다. 기본 꺼짐, 안내, 전체 삭제, MCP 차단으로 줄인다. 구절에서 개인정보를 자동으로 찾는 기능은 넣지 않는다.
- 로그 유출: 저장소에서 예외를 삼키거나 내용 없는 오류로 바꾼다. 로그 검사 테스트를 필수로 둔다.
- 번들: 이 묶음에서 가장 많이 늘어난다. 5,000 bytes를 넘으면 화면 문구와 응답 확인 코드를 먼저 줄인다.
- 파급: `InspectorPanel.tsx`가 이미 1,000줄을 넘어 INT-20261225-003526(파일 분리)과 겹친다. 새 코드는 별도 파일에 두고 연결만 추가한다. 011038은 글자 내용이 저장되지 않게 이유 처리를 확인해야 한다.
- 데몬만 옛 버전이면 새 경로가 `404`다. embed는 이를 연결 실패처럼 다뤄 꺼짐으로 둔다.
- 구현 순서: 이 건까지 끝나면 실제 번들 크기를 재서 보고하고, 나머지 10건의 진행 방법은 사용자가 정한다(2026-12-25 결정).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[로컬 해석에서 실패가 남음] --> B{켜져 있고 안전 거부가 없나}
  B -- 아니오 --> Z[아무것도 하지 않음]
  B -- 예 --> C[후보로 기억]
  C -- 다시 입력·요소 변경 --> Z
  C -- Enter·적용·AI·전송 또는 5초 --> D[데몬에 POST]
  D --> E{데몬도 켜짐인가}
  E -- 아니오 --> Z
  E -- 예 --> F[횟수 증가·앞부분 교체·200개 유지 후 0600 파일에 저장]
```
