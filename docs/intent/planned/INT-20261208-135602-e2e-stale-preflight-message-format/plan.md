# Plan: E2E stale preflight 메시지 형식 개선
- Intent: [INT-20261208-135602](intent.md) | Tier: 2 | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T13:56:02+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: 제안된 변경은 E2E preflight의 진단 문자열 표시와 그 회귀 검증에 한정되며, stale 판정·공개 계약·DB 스키마에는 영향이 없다. 영향 근거는 `e2e/support/build-freshness.ts:131-146` 및 호출 경로 `e2e/global-setup.ts:93-97`이다.
- 외부 Playwright 출력 해석은 검증되지 않았으므로, 이 Tier 판단은 제안된 저장소 변경 범위에 대한 것이며 외부 동작을 보장하지 않는다.

## 2. 실행 순서 (Steps)
1. 구현 전 특별 기술·정책·일정·보안 제약에 대한 미해결 질문을 확인하고, 사용자의 명시적 구현 지시를 받는다. 미확정이면 여기서 대기한다.
2. `e2e/support/build-freshness.ts:131-146`의 stale report formatting을 확인해 artifact timestamp 표기만 `built at <기존 시각>` 형태로 최소 조정한다. stale 판정·출력 데이터 및 기타 진단 문구는 바꾸지 않는다.
3. 기존 테스트 구조에서 formatter를 직접 검증할 수 있는지 확인한다. 의존성 추가 없이 가능하면 stale 문자열의 새 레이블·경로·시각 보존 테스트를 추가하고, 불가능하면 대체 확인 사유를 남긴다.
4. `pnpm test:e2e:core`와 `pnpm typecheck:e2e`를 실행하고, E2E preflight 오류 출력에서 변경된 형식을 확인한다. 테스트 실행·결과는 구현 시 기록하며 현재 계획 단계에서 실행 완료로 간주하지 않는다.
5. missing prerequisite 분리와 `CSSPICKER_E2E_EXTENSION_PATH` freshness 제외 경고가 보존되는지 확인한다. 사용자 보고의 Playwright 표시 개선은 관찰 가능할 때만 결과로 기록한다.
6. 실패 시 변경된 formatter 및 새 테스트만 되돌리거나 수정하는 최소 롤백을 수행하고, 원인·미확인 동작을 기록한다. 구현 승인 전에는 파일을 수정하지 않는다.

## 3. Intent 태스크 매핑
- `T-01 [P3] stale preflight 안내 형식 개선을 검토하고 최소 변경안을 결정한다.` → Steps 1–3. 제안 형식과 범위는 Spec §2·§4·§6, 수용 판정은 AC-1~AC-3에 매핑한다.
- 검증 및 출력 보존 → Steps 4–5, AC-2~AC-5에 매핑한다.

## 4. 검증 계획 (DoD)
- 자동 테스트: 기존 테스트 구조로 formatter 단위 회귀 검증이 가능하면 추가해 실행한다. 그렇지 않으면 기존 의존성을 추가하지 않고 사유와 대체 확인을 기록한다.
- 명령: `pnpm test:e2e:core`, `pnpm typecheck:e2e` (실행 전용 계획; 성공 결과를 선기록하지 않음).
- 실제 출력에서 artifact 경로와 timestamp가 표시되고 `(built <시각>)` 말단 표기가 제거되었는지 확인한다. missing prerequisite 및 extension 제외 동작도 보존되어야 한다.
- Tier 2 조건부 게이트의 저위험 3조건 중 §A-4의 ③이 충족되지 않는다: 이 문서의 FR 3건 + AC 5건 = 8건으로 3건 초과이며, 작업은 `docs/intent/` 연계이다.
- 게이트: 조건부-실행 / 근거: 저위험 조건 ③ 미충족(FR 3건·AC 5건, 합계 8건 > 3; intent 연계) / 방식: 1-pass

## 5. 리스크 · 파급
- 사용자 보고의 스택 프레임 혼동은 재현되지 않았으므로, 문자열을 명시적으로 바꾼 뒤 실제 Playwright E2E 출력에서 관찰 결과를 확인한다. 외부 파서 동작 개선은 보장하지 않는다.
- 기존 수동 기록은 `docs/intent/done/INT-20261207-213139-e2e-build-freshness-preflight/result.md:31-36`에 있으나, 현재 자동 formatter 테스트의 증거가 아니다.
- 입력 mtime이 산출물보다 엄격히 커야 stale이고 동률은 fresh, Missing prerequisites는 별도 오류, `CSSPICKER_E2E_EXTENSION_PATH` 지정 시 extension freshness 제외 및 경고는 보존한다.
- 로컬 timestamp `YYYY-MM-DDTHH:mm:ss`와 저장소 기준 상대경로 `/` separator를 유지한다. 자동 빌드·재시도 및 시간대 보정은 범위 밖이다.
- D-01은 P3 우선순위(사용자 원문 “우선순위 낮음”)이다. 기술·정책·일정·보안 제약은 미확정이며, §10 확인 전 구현을 시작하지 않는다.
- 변경 예상 지점은 `e2e/support/build-freshness.ts:131-146` 및 직접 formatter 회귀 검증(가능한 기존 테스트 위치)이다. 사용자 지시 없는 공유 모듈 계약·DB 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[미해결 제약 HITL 확인] --> B{제약 확인 및 명시적 구현 지시}
  B -- 미확정 또는 미승인 --> C[대기: 구현하지 않음]
  B -- 확인 및 승인 --> D[formatter 최소 변경]
  D --> E{기존 테스트 도구로 직접 회귀 테스트 가능?}
  E -- 가능 --> F[회귀 테스트 추가 및 실행]
  E -- 불가 --> G[의존성 추가 없이 대체 확인 사유 기록]
  F --> H[E2E core 및 typecheck 실행]
  G --> H
  H --> I[preflight 출력과 보존 동작 확인]
  I --> J[결과·관찰된 외부 표시만 기록]
```
