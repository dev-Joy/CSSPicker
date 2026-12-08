# Spec: isolation.spec.ts 교차 루트 claim 후 resolvedFile 미설정 간헐 실패 원인 규명
- Intent: [INT-20261208-125714](intent.md) | Status: planned | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T12:57:14+09:00

## 1. 개요
`isolation.spec.ts` 교차 루트 claim 흐름에서 관측된 `resolvedFile` 단언 실패의 재발 증거를 보존하고, 재발 시 증거에 근거해 제품 결함 / 테스트·하네스 / 환경으로 분류한다. 분류 결과는 승인된 수정 또는 재현 근거가 있는 quarantine으로 연결한다. 현재 확인된 사실만으로 공통 원인이나 결함 원인을 단정하지 않으며, 재발 전에는 원인을 추정하지 않는다.

기준 관측은 2026-12-08, HEAD `5cb3abc`, fresh 빌드, `pnpm test:e2e` 전체 스위트 5회이며 결과는 회차 1~5 = `36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed)`이다. 회차 3 실패 단언은 `isolation.spec.ts:82:12`이며, 재발 관측과 실패 아티팩트가 분류의 선행 조건이다.

## 2. 범위 (In-scope / Out-of-scope)
**In-scope**
- 정상 E2E 실행에서 재발한 경우 테스트 로그·실패 문맥·아티팩트를 즉시 보존하고 관측값과 실행 환경을 기록한다.
- 실패 흐름을 조사해 증거가 뒷받침하는 범주로만 분류하고, 수정 또는 quarantine의 근거를 기록한다.
- `resolvedFile`의 검증·격리 흐름은 연구자가 확인한 경로를 기준으로 조사하되, 서로 관련된 코드 사실만으로 공통 원인을 추론하지 않는다.

**Out-of-scope**
- token-batch 후속 intent `INT-20261207-213140`의 재분류·수정.
- 재발 전 수정 또는 quarantine 결정, 근거 없는 원인 추정, 즉시 retry, timeout 상향.
- 승인 없이 `packages/*` 제품 코드 변경. 본 문서 작성 단계에서 E2E 재실행이나 코드 변경은 하지 않는다.

## 3. 영향 시스템 · 모듈 · 데이터
- E2E 대상 `e2e/tests/core/isolation.spec.ts:9-93`; 테스트명 `workspaceRoot 격리: A 루트 claim 은 A 만, B 는 pending 유지 후 B 루트로 claim 된다`. B draft 생성은 `:32-34`, cross-root claim은 `:75-88`, 실패 단언은 `:82`, `resolvedFile`이 B 루트 안인지 확인하는 단언은 `:83-87`이다. spec 최종 커밋 `e735a98`.
- 실제 UI Pick 기반 draft 흐름은 `e2e/support/driver-flow.ts:21-40`; `postDraftViaSw` fixture는 `e2e/fixtures/stack.ts:252-258`.
- 처리 경로: `packages/daemon/src/routes/changes.ts:73-97` POST /changes → pipeline → store; pipeline의 위치 정규화·후보 계산·앵커 검증은 `packages/daemon/src/pipeline/change-pipeline.ts:434-519`, 기준 위치 `:493`, `process`의 `resolveLocations` 호출은 `:557-579`.
- `packages/daemon/src/anchor/code-anchor-verifier.ts:881`의 `verifyAnchor`; ambiguous 결과 빌더 `:890-900`에는 `resolvedFile`이 없고, resolved 결과 빌더 `:1009-1018`에서만 `resolvedFile: winner.file`이 설정된다 (`:1012`).
- `packages/daemon/src/isolation/workspace-isolation-filter.ts:316-361`의 `crossConfirm`: verify `:341-347`, ambiguous→null `:350-352`, 결과 반환 `:353-360`. `apply`는 `:365-410`; 확정된 항목은 `:392-398`에서 루트 포함 여부만 검사하고 crossConfirm을 호출하지 않으며 미확정 경로는 `:400`이다. MCP 정제 경로 `sanitizeForMcp`는 `:240-291`.
- claim 호출 흐름: `packages/mcp-server/src/daemon-client.ts:260-275` POST /changes/claim; `packages/daemon/src/routes/changes.ts:139-157`에서 격리 필터 후 포함된 항목을 claim한다. `packages/daemon/src/isolation/workspace-isolation-filter.ts:53-60`에서 `isConfirmed`는 projectRoot 존재 및 rootResolutionSource != unresolved를 확인한다.
- 응답 타입에서 `resolvedFile`은 `packages/shared/src/schemas/verification.ts:14-28`의 optional string (`:18`)이다.
- 관측 데이터: `${TMPDIR}csspicker-flaky/obs/isolation-r3/`; round 3 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log`, round 4 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124917.log`. `TMPDIR`은 `/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/`이며 재부팅 시 소실될 수 있다.
- 참조 정정: intent의 `workspace-isolation-filter.ts:386-409`는 researcher가 확인한 `apply` 범위 `:365-410`으로 표기했다. 세부 확인 위치 `:392-398`은 유지했다.

## 4. 기능 요구사항 (FR-n)
- **FR-1**: 정상 E2E 실행에서 대상 실패가 재발하면 다음 Playwright 실행 전에 해당 실행의 전체 로그와 실패 아티팩트 사본을 저장소 밖의 영속 가능한 위치로 복사하고, 원본 경로·사본 경로·실행 시각을 기록한다. 재발하지 않으면 원인 분류는 미확정으로 남긴다.
- **FR-2**: 각 관측 기록에 실행 명령, 환경/버전, 빌드 신선도, 회차별 passed/failed, 실패 테스트·단언, 확보한 로그·아티팩트 경로를 포함한다. 관측하지 않은 값을 채우거나 과거 값으로 대체하지 않는다.
- **FR-3**: 분류는 보존된 재발 증거와 재현·호출 흐름의 대조에 한정한다. 분류 범주는 제품 결함 / 테스트·하네스 / 환경이며, 증거가 불충분하면 미확정으로 기록한다.
- **FR-4**: 수정 또는 quarantine은 재발 증거에 연결된 근거와 검증 결과를 기록한다. `packages/*` 제품 코드 변경 전에는 사용자 승인을 받고, 승인 없이는 중단한다. quarantine은 재현 근거 없이 결정하지 않는다.
- **FR-5**: 결과 기록은 관측 사실, 분류와 근거, 수정 또는 quarantine 결정, 검증 명령·결과, 남은 불확실성과 다음 조치를 구분해 새 세션에서 추적 가능하게 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1**: retry 및 timeout 상향을 하지 않는다. 자동 retry·`--retries`·timeout 조정 금지 원칙을 지킨다.
- **NFR-2**: 재발 관측 전 원인을 단정하지 않는다. lack of recurrence is inconclusive; recurrence absence is not evidence for environment, harness, or product cause.
- **NFR-3**: 다음 Playwright 실행 전에 실패 증거를 보존한다. `${TMPDIR}`은 재부팅 시 사라질 수 있으므로 유일한 장기 보관 위치로 취급하지 않는다.
- **NFR-4**: 현재 문서 작업은 intent 디렉터리의 `spec.md`와 `plan.md`에 한정하며, intent·소스·설정·스크립트·인덱스는 변경하지 않는다.

## 6. 인터페이스 · 데이터 스키마
- **확인된 기존 인터페이스**: POST /changes/claim을 통한 claim 흐름과 `verification.resolvedFile` optional string의 존재만 확인 사실로 취급한다. 이 명세는 공개 API나 데이터 스키마 변경을 요구하지 않는다.
- **관측 기록 초안(후속 작업에서 채움)**: `run_id`, timestamp, git HEAD, build freshness/evidence, OS 및 browser/test versions, command, per-run pass/fail, failed test/assertion, full-log path, artifact-copy path, observed classification, evidence rationale, decision, validation result, residual uncertainty.
- 위 기록 항목은 조사 산출물의 형식 제안이지 기존 저장 스키마나 구현 계약이 아니다. 필드가 확인되지 않으면 임의로 값을 추론하지 않고 미기록 사유를 남긴다.

## 7. 예외 · 엣지 케이스
- 재발이 없으면 분류를 완료한 것으로 간주하지 않는다. 무재발은 원인 부재·환경 원인·하네스 원인의 증거가 아니다.
- 실패가 재발했으나 로그 또는 실패 아티팩트가 누락되거나 다음 실행 전 사본 확보가 불가능하면 추정 분류를 중단하고 누락 및 복구 가능한 증거를 기록한다.
- `${TMPDIR}` 경로가 사라졌거나 접근 불가하면 보존 실패를 명시하고, 다음 실행을 하기 전에 사용 가능한 저장소 밖 위치를 확보한다.
- `code-anchor-verifier`의 resolved/ambiguous 분기와 sibling failure의 `ambiguous` 관측은 조사 단서일 뿐이다. 공통 원인은 관측 전 단정하지 않는다.
- timeout/retry가 필요한 것처럼 보이거나 제품 코드 수정이 필요해 보이는 경우에도 이 제약을 우회하지 않는다. 재현 증거를 기록하고 승인·재평가가 될 때까지 변경을 보류한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: 재발 관측 시 다음 Playwright 실행 전에 로그와 실패 아티팩트 사본이 저장소 밖에 존재하며 기록된 경로로 읽을 수 있다. 저장 불가 시 이를 성공으로 표시하지 않고 중단 사유를 기록한다.
- **AC-2**: 관측 레코드에 FR-2의 실행·환경·실패·증거 필드가 채워지거나, 확보되지 않은 각 필드에 미확정 사유가 명시되어 있다.
- **AC-3**: 분류는 보존 증거를 인용하고 제품 결함 / 테스트·하네스 / 환경 중 근거가 지지하는 결론만 제시한다. 불충분하면 미확정으로 남기며 무재발로 원인을 확정하지 않는다.
- **AC-4**: 수정 또는 quarantine 결론에 재발 증거·결정 근거·검증 결과가 연결되어 있다. 제품 코드 수정은 사용자 승인이 기록되기 전 착수하지 않는다.
- **AC-5**: 실행 기록에 retry·timeout 상향이 없고, 변경·검증·잔여 불확실성 및 다음 조치가 구분되어 있다.

## 9. 가정과 리스크
- 결정 D-01: 관측 대기형으로 분리 — 각 실패 5회 중 1회 발생(간헐), 재발 관측 후 분류 / 폐기 대안: 즉시 retry·timeout 상향.
- 결정 D-02: 분해 — 그룹 1/3: isolation 단언 실패 분리, 근거: ① 독립 결과(서로 다른 spec·관찰 결과)·⑤ AC 독립 검증 / 폐기 대안: 3건 통합 "E2E flaky 후속" intent.
- 기준 관측은 intent에 기록된 값이며 현재 세션에서 재실행하지 않았다. 기존 round 3/4 실패 문구는 researcher가 확보한 사본에서 확인됐지만, 그것만으로 원인을 분류하지 않는다.
- `e2e/README.md:33-45, 47-68`에는 초기 설정/build 최신성 preflight, 자동 빌드·retry 없음, stale이면 빌드 안내와 실패, fresh build·산출물 mtime·실행 결과 기록이 있다. `:70-77`은 fresh build 및 실행 결과 기록, `:117-151`은 token-batch 절차다. isolation 전용 절차는 확인되지 않았으며 token-batch 절차의 로그·실패·환경/build 상태 기록 형식만 참고할 수 있다. 재발 시 다음 Playwright 전 로그와 아티팩트를 저장소 밖에 복사하고, retry/`--retries`/timeout 상향은 금지한다.
- 설정 사실: root `package.json:19-23`의 `pnpm test:e2e`, `pnpm test:e2e:core`, `pnpm e2e:install`; `e2e/playwright.config.ts:16-25`의 workers=1, fullyParallel=false, outputDir=`e2e/.artifacts`, trace=`off`, screenshot=`only-on-failure`; isolation 프로젝트 `:52-54`; `e2e/fixtures/browser.ts:38-47` headed Chromium.
- 인계 충실성 대조표 (intent 위치 / spec 반영 / plan 반영 / 판정):

| # | 11범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
|---|---|---|---|---|---|
| 1 | 원 요구·출처 | §배경·결정·참조(원 요구) | §1, §9 | §1, §3 | 보존 |
| 2 | 문제·영향 | §문제, §영향 사용자 및 시스템 | §1, §3 | §1, §2 | 보존 |
| 3 | 결과 | §제안 결과 | §1, §4, §8 | §2-§4 | 보존 |
| 4 | 영향 시스템·경로:라인 | §영향 사용자 및 시스템, §배경·결정·참조(참조) | §3 | §2, §4 | researcher 확인 위치 반영; apply 범위 정정 |
| 5 | 제약 | §제약, §배경·결정·참조(범위 밖·전제) | §2, §5, §7 | §2, §4, §5 | 보존 |
| 6 | 결정 D-n | §배경·결정·참조(D-01·D-02) | §9 | §1, §2, §5 | 보존 |
| 7 | 범위 밖·전제 | §배경·결정·참조(범위 밖·전제) | §2, §7 | §2, §5 | 보존 |
| 8 | 용어·선호·기각 접근 | §배경·결정·참조(D-01·D-02, 범위 밖·전제) | §2, §4, §5 | §2, §4 | 보존 |
| 9 | 환경·재현 | §배경·결정·참조(원 요구, 환경·재현) | §1, §3, §9 | §2, §4 | 수치·명령·버전 보존 |
| 10 | 미확정·가정 | §문제, §배경·결정·참조(참조), §미해결 질문 | §1, §7, §10 | §2, §5 | 원인 미확정 보존 |
| 11 | 다음 단계·인계 지시 | §배경·결정·참조(인계 지시·관련 intent), §작업 | §4, §8 | §2, §3, §6 | 보존 |

인계 6요소(원 요구, D-n, 참조, 범위 밖·전제, 환경·재현, 인계 지시): 6/6 반영. researcher 반환 `경로:라인`은 ±0행으로 사용했으며 intent의 filter 범위 `:386-409`는 researcher 확인 범위 `:365-410`으로 수정했다. 수치·명령·경로·버전 토큰을 유지했다. 모의 독해: 새 세션은 본 spec/plan의 근거·금지 조건·단계를 따라 재발 증거를 보존하고, 원인 미확정 및 승인 게이트를 지키며 다음 관측을 수행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
