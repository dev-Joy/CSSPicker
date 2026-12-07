# Plan: E2E flaky 추적 — token-batch·hover-portal 3D 스냅샷 타임아웃
- Intent: [INT-20261207-165904](intent.md) | Tier: 2 | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T16:59:04+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
**Tier 2 (Standard).** 여러 E2E 경로(UI의 token-batch·hover-portal, core의 domirror-gaps E-9·`driver.resolution[next-webpack]`)를 기준선과 비교해 원인을 분류하고 테스트 전용 처리 근거를 수립해야 한다. 작업 범위는 테스트·테스트 설정이며, 구조적 제품 코드 변경은 이 계획으로 승인된 것이 아니다. 제품 코드 변경이 필요하다고 판단되는 즉시 중단해 별도 사용자 승인을 받는다.

현재 명세·계획 작성만의 변경은 코드·설정·스크립트·배포 경로 diff 0건이다. 아래 §4의 구현 예정 범위 gate는 실제 구현 diff에 대한 제안이며, 최종 변경 범위에 따라 재판정한다.

## 2. 실행 순서 (Steps)
1. **기준 정보와 분리 환경 확정:** 현재 작업 상태를 보존하고 기준 commit `d46f39f` 및 비교 대상 HEAD commit을 기록한다. 기준선은 `git worktree add`로 detached HEAD worktree를 만들고, 비교 대상도 별도 worktree에서 다룬다. 기존 작업 트리 변경을 덮어쓰거나 섞지 않는다.
2. **사전조건 점검:** 두 worktree의 OS와 실제 확인 가능한 실행 조건, Playwright/fixture 준비 상태를 기록한다. global setup prerequisites가 빠져 테스트가 시작되지 않으면 이를 제품/E2E 실패로 분류하지 않고 준비 차단으로 남긴다. 실제 Chromium binary version은 확인될 때만 기록한다.
3. **동일 조건 실행·증거 수집:** 기준선과 HEAD에서 같은 환경 조건으로 정확히 `pnpm test:e2e`를 실행한다. 두 실행의 commit, 명령, 실행 시각, 종료 코드, pass/fail 목록과 비교에 필요한 출력 기록을 보존하고, 생성된 Playwright 결과 아티팩트(실패 screenshot 포함)는 생성 여부와 함께 대조한다. 실행 조건이 달라지면 동등 비교가 아님을 표시하고 원인 판정을 보류한다.
4. **네 실패군 개별 대조:** token-batch, hover-portal, domirror-gaps E-9, `driver.resolution[next-webpack]` 각각을 baseline/HEAD에서 따로 대조한다. 재현 여부와 관련 assertion/오류, 실행 환경 차이를 근거로 분류하고 관측과 가설을 구분한다. 과거 31 pass / 4 fail 및 2026-12-05의 30 passed + 1 expected failure는 서로 다른 날짜·실행 기준의 별도 기록으로 유지한다.
5. **건별 처리 선택:** 각 건의 근거를 검토해 테스트 코드/테스트 설정 범위에서 수정할지, 사유와 재개 조건을 갖춰 quarantine할지 결정한다. 원인이나 재현 근거가 부족하면 변경을 강행하지 않고 미확정 사유와 후속 확인 조건을 기록한다. 기존 quarantine 수단이 확인되지 않으면 적용을 가정하지 않는다.
6. **승인 경계 적용:** 제품 코드 변경이 필요하면 즉시 중단하고 별도 사용자 승인을 요청한다. 승인 전 제품 코드는 변경하지 않으며, 전역 timeout 상향·무조건 retry 증가·새 시나리오·CI 도입·성능 리팩토링도 수행하지 않는다.
7. **결과 및 diff 검토:** 네 건 각각의 분류, 결정, 증거, 잔여 불확실성과 quarantine 재개 조건을 정리한다. 실제 변경이 요청 범위를 벗어났는지 확인하고 §4 gate를 최종 diff 기준으로 재판정한다.

## 3. Intent 태스크 매핑
| Intent 태스크 | 계획 단계 |
| :--- | :--- |
| T-01 — E2E 기준선 대조 절차 고정(분리 worktree·실행 명령·비교 기준·기록 형식) | Step 1–3 |
| T-02 — token-batch·hover-portal `SNAPSHOT_3D_RESULT`·domirror-gaps E-9·`driver.resolution[next-webpack]` 4건 원인 분류 | Step 4 |
| T-03 — 건별 수정 또는 quarantine 근거 기록(제품 코드 수정 필요 시 별도 승인 요청) | Step 5–7 |

## 4. 검증 계획 (DoD)
- 각 baseline/HEAD 실행에 분리 worktree, commit, 실행 조건, 원문 명령 `pnpm test:e2e`, 종료 코드와 결과 목록이 연결되어 있어야 한다.
- 네 실패군은 각각 비교 결과·근거·분류·처리 결론 또는 미확정 이유를 가져야 한다. 날짜/실행 기준이 다른 과거 결과는 동일 기준선처럼 결합하지 않는다.
- quarantine 결정에는 사유와 재개 조건을 남기며, 기존 적용 방식이 확인되지 않으면 실제 적용 대신 제안으로 기록한다.
- 제품 코드 변경 필요 시 승인을 요청하고, 승인 전 변경이 0건이어야 한다. 일괄 timeout/retry 상향 및 범위 밖 항목이 없어야 한다.
- **구현 예정 범위 gate:** `게이트: 조건부-실행 / 근거: 저위험 조건 ① 미충족(범위가 UI·core·support 경로에 걸침) / 방식: 1-pass`. §A 저위험 조건의 단일 모듈·≤3 파일 기준과 네 실패군 경로를 모두 다룰 계획이 맞지 않는다. 다만 이 spec/plan 문서 작성 자체는 코드·설정·스크립트·배포 경로 diff 0건이므로 해당 문서 전용 작업은 §A 1호 `생략(문서전용)`이다. 실제 구현 diff가 정해지면 최종 변경 범위로 gate를 재판정한다.

## 5. 리스크 · 파급
- **비교 조건 불일치:** commit, OS, 준비 상태가 다르면 baseline 차이와 환경 차이를 구별하지 못할 수 있다. 두 실행 정보를 기록하고 조건이 동등하지 않으면 결론을 보류한다.
- **flaky 오판:** 단일 통과/실패는 반복 변동을 설명하지 못할 수 있다. 불충분한 결과는 원인 확정 대신 미확정·재개 조건으로 남기며, 무조건 retry를 늘려 신호를 가리지 않는다.
- **historical baseline 혼동:** `docs/intent/done/INT-20261206-185956-note-first-edit-panel-ux/result.md:26,31-37`의 31 pass / 4 fail 기록과 `e2e/cross-os-matrix.md:3-4,16-24`의 2026-12-05 headed Chromium 30 passed + 1 expected failure는 실행 날짜와 기준이 다르다. 서로 같은 baseline처럼 비교하지 않는다.
- **제품 코드 파급:** 테스트 수준에서 설명되지 않는 증상이 제품 변경으로 이어질 수 있다. 해당 판단 시 즉시 멈춰 별도 승인을 요청하며, 승인 전 제품 코드 변경은 하지 않는다.
- **quarantine 은폐:** 원인 미분류 상태에서 격리하면 테스트 신호가 사라질 수 있다. 건별 이유·범위·재개 조건을 기록하고, 확인되지 않은 메커니즘을 적용했다고 주장하지 않는다.
- **계획 범위 이탈:** 신규 시나리오, CI, 성능 리팩토링 또는 일괄 설정 조정으로 확산하지 않는다. 필요성이 발견되면 별도 요구/승인으로 분리한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[기준 commit d46f39f 및 HEAD 기록] --> B[분리 worktree와 환경 사전조건 확인]
  B --> C{두 실행 조건 비교 가능?}
  C -- 아니오 --> D[조건 차이 기록·판정 보류]
  C -- 예 --> E[두 worktree에서 동일 명령 pnpm test:e2e 실행]
  E --> F[commit·환경·종료 코드·결과 증거 대조]
  F --> G[네 실패군을 각각 분류]
  G --> H{제품 코드 변경 필요?}
  H -- 예 --> I[즉시 중단·별도 사용자 승인 요청]
  H -- 아니오 --> J[건별 테스트 수정 또는 quarantine 결정]
  J --> K[근거·재개 조건·잔여 불확실성 기록]
  D --> K
  I --> L[승인 전 제품 코드 변경 없음]
```
