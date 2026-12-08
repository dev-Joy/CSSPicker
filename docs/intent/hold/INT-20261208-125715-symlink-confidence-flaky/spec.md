# Spec: symlink.spec.ts 로컬 Button confidence ambiguous 간헐 실패 원인 규명
- Intent: [INT-20261208-125715](intent.md) | Status: planned | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T12:57:15+09:00

## 1. 개요
- **원 요구·출처**: INT-20261207-213140 관측(2026-12-08, HEAD 5cb3abc, fresh 빌드, `pnpm test:e2e` 전체 스위트 5회) 중 token-batch 외 spec 간헐 실패 3건의 원인 규명 및 수정 또는 quarantine 근거 기록. 출처는 `docs/intent/done/INT-20261207-213140-token-batch-flaky-reclassify/result.md` 잔여 리스크·`observation-log.md` 회차 3·4 및 사용자 요청 2026-12-08 (공통 — INT-20261208-125714).
- **문제**: 과거 전체 스위트 관측 회차 4에서 Playwright 프로젝트 `monorepo`의 로컬 Button confidence 단언이 실패했고, 실제 confidence는 `"ambiguous"`였다(기대 배열 `["exact","anchored"]`; 5회 중 1회). 최초 요청의 Expected/Received 표기는 뒤바뀌었다는 intent 기록을 유지한다. 원인은 미분류이며, 제품 결함·테스트/하네스·환경 중 어느 것인지 단정하지 않는다.
- **접근**: 재발 전 테스트 전용 진단 계측과 관측 기록을 준비하고, 단계 A(대상 프로젝트 반복 관측) 및 단계 B(전체 스위트 반복 관측)를 수행한다. 실패 시 다음 실행 전에 아티팩트·로그를 보존하고, 확보한 응답의 verification 정보와 증거를 함께 대조해 분류한다.
- **요구 결과**: 재발 관측과 보존 증거로 원인을 분류하거나 미확정으로 남기고, 근거가 확인된 뒤 처리 방향을 기록한다. 제품 코드 수정은 별도 사용자 승인 전 금지하며, retry 또는 timeout 상향으로 실패를 회피하지 않는다. quarantine은 관측 근거와 재개 조건을 검토한 뒤에만 결정한다.
- **기록 드리프트 처리**: intent.md는 수정하지 않는다. 아래 §3에서 researcher 확인 사실을 정확히 반영한다. 특히 실제 E2E 서버는 실제 verifier를 사용하며, stub은 기본 흐름이 아니다. intent의 참조 원문은 보존하고 코드 사실과 다른 위치·설명은 여기서 정정해 구분한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `e2e/tests/core/symlink.spec.ts`의 shared/local Button confidence 단언에 실패 시 진단 정보를 노출하는 테스트 전용 계측을 추가한다. 테스트 판정 기준과 흐름은 바꾸지 않는다.
  - intent 디렉터리에 `observation-log.md`를 만들고 기존 실패를 과거 관측으로 구분해 기록한다.
  - 단계 A 대상 프로젝트 반복 관측 후 단계 B 전체 스위트 반복 관측을 수행하고, 단계 B 연속 5회 통과를 종료 조건으로 삼는다. 단계 A 결과는 참고 관측으로 별도 기록한다.
  - 실패 시 다음 Playwright 실행 전에 해당 회차의 artifact 디렉터리와 로그를 저장소 외부에 보존한다. 보존에 실패하면 증거 소실로 기록한다.
  - 관측한 reason 및 응답·실행 경로·후보/fingerprint 입력에 관한 증거로 제품 결함 / 테스트·하네스 / 환경 / 미확정 중 하나를 분류하고 판단 근거를 기록한다.
  - 분류와 증거가 확보된 뒤 테스트 수정 / 제품 수정 / quarantine / 미확정 유지 중 처리 결과와 근거를 기록한다. 제품 코드 수정은 별도 사용자 승인을 먼저 받는다.
- **Out-of-scope**
  - 재발·증거 관측 전 원인 단정, 제품 수정, quarantine 확정.
  - 사용자의 별도 승인 없는 `packages/*` 제품 코드 변경.
  - retry 도입·증가, timeout 상향, 재시도로 실패를 숨기는 조치.
  - token-batch (INT-20261207-213140 종료) 및 형제 intent의 독립 증상 분류·수정. 동반 실패는 회차 맥락으로만 기록한다.
  - 이번 명세·계획 작성 단계의 테스트 실행·코드 변경.

## 3. 영향 시스템 · 모듈 · 데이터
- **테스트 및 실행 구성**
  - `e2e/tests/core/symlink.spec.ts:9-15, 18-35, 64-78`: 기대 realpath `examples/monorepo-pnpm-app/apps/web/src/components/Button.tsx`, shared/local Button 테스트 흐름 및 confidence 단언. 테스트명은 `pnpm symlink 공용 Button 과 로컬 Button 이 서로 다른 실제 파일로 해석된다`(spec 최종 커밋 `e735a98`). local confidence 실패 시 후속 resolved path 단언에 도달하지 않는다.
  - `e2e/playwright.config.ts:14-26, 65-68`: 단일 worker·순차 실행, monorepo 프로젝트 fixtureName `monorepo-pnpm-app`, `symlink.spec.ts` 포함, artifacts `e2e/.artifacts`, trace off, 실패 스크린샷 on.
  - `e2e/playwright.core.config.ts:4-17`: monorepo 프로젝트 없음.
  - verification 획득 경로: `e2e/support/driver-flow.ts:21-40` createRealDraft → `e2e/fixtures/stack.ts:256-257` postDraft → `e2e/support/extension.ts:249-269` 단발 POST `/changes` 및 응답 스키마 파싱. 재조회/poll 없음.
  - `packages/daemon/src/server.ts:202-217`: 실제 서버 verifier 주입. `packages/daemon/src/pipeline/change-pipeline.ts:425-432, 445-500`: pipeline verifier 흐름. 실제 E2E 서버 경로는 stub 아닌 `createCodeAnchorVerifier` 사용.
  - `packages/daemon/src/pipeline/change-pipeline.ts:63-73, 492`: stub 구현 및 선택 지점. stub 선택은 `fallbackAnchor` → `resolution.anchor` → `stubAnchorVerifier` 순서의 fallback이며 기본 E2E 서버 흐름이 아니다.
- **진단 시 대조할 제품 코드(읽기 전용 참조)**
  - `packages/daemon/src/path/path-candidates.ts:191-205, 213-242`: 경로 후보를 realpath로 변환해 projectRoot 내부인지 확인하고, 후보 중복은 realpath 경로 Set으로 제거한다.
  - `packages/daemon/src/anchor/code-anchor-verifier.ts:881-918, 951-1032`: reason 분기 대조 지점. `input.reason`/`projectRoot`/후보 부재 `:903-912`; no candidate reason file-too-large/line-out-of-range/file-not-found `:967-975`; insufficient-fingerprint `:985-987`; duplicate-file-candidates `:989-992`; 불일치 `:993-1001`; multiple-matches `:1020-1023`; exact/anchored `:1024-1031`. resolvedFile은 성공 builder `:1009-1018`에서만 기록된다.
  - 위 코드는 조사 대조 지점이지 원인 판정이 아니다. 실제 응답·실행 경로와 증거가 맞을 때에만 해당 분기를 근거로 인용한다.
- **관측 절차·명령**
  - `e2e/README.md:117-158`: token-batch flaky 절차 참조. retry·timeout 상향 금지 `:119-132`, 다음 실행 전 로그/아티팩트 외부 보존 `:134-145`, 연속 5회 통과 종료 `:153-158`. symlink 적용 시 artifact 경로와 reason 수집을 맞춘다.
  - root `package.json:11-23`: `lint`, `typecheck`, `test:e2e:core`, `test:e2e`, `typecheck:e2e` scripts 존재. 이 명세 작성 조사 중 명령은 실행하지 않았다.
- **과거 관측 증거 및 환경**
  - 회차 4 사본은 `${TMPDIR}csspicker-flaky/obs/r4/` 보관 경로에 존재한다. `error-context.md:12-19, 87-101`에는 local confidence 실패 및 ambiguous가 있으나 verification reason은 없다.
  - 당시 로그 `/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/csspicker-flaky/obs/e2e-20261208-124917.log:31-43, 46-70, 109-113`. 현재 `e2e/.artifacts`에는 symlink 산출물 없음.
  - 과거 전체 스위트 관측: macOS(darwin) Darwin 25.6.0, Playwright 1.65.2, headed Chromium, `pnpm test:e2e`; 회차 1~5 = 36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed), HEAD 5cb3abc, fresh 빌드. 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log`(회차3)·`e2e-20261208-124917.log`(회차4), TMPDIR=/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/ (재부팅 시 유실 가능).
  - 당시 로그의 package 버전은 0.1.65, 현재 `package.json:3`은 0.1.67이다. 이 package 버전과 Playwright 1.65.2를 혼동하지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-1 테스트 전용 진단 계측**: shared/local confidence 단언 실패 시 해당 verification 응답에서 실제 제공되는 진단 정보(특히 reason이 있으면 원문)를 실패 출력에 남긴다. 기대 confidence `exact` 또는 `anchored`, 검증 대상, 실행 흐름 및 제품 코드 동작은 변경하지 않는다.
- **FR-2 관측 로그**: `<intent_dir>/observation-log.md`에 과거 관측과 신규 회차를 구분해 남긴다. 각 회차에는 일시, 단계(A/B), 실행 명령, HEAD·dirty 상태, 빌드 최신성, 대상 결과, 실패 지점, 실제 수집된 verification/reason, 동반 실패, 증거 보관 경로, 연속 통과 카운트를 기록한다. 과거 회차 4는 `사전 기록`으로 표시하고 reason은 `미노출(계측 전)`으로 기록한다.
- **FR-3 단계별 반복 관측**: 단계 A는 monorepo 프로젝트의 단독 반복 관측(참고)으로 수행하고, 단계 B는 `pnpm test:e2e` 전체 스위트 회차를 관측 카운트에 사용한다. 기존 프로젝트 실행 설정을 유지하고 retry·timeout을 늘리지 않는다. 단계별 명령과 실측 결과를 로그에 남기며, 검증되지 않은 실행 옵션을 가정하지 않는다.
- **FR-4 실패 증거 보존**: symlink 실패 시 다음 Playwright 실행 전에 `e2e/.artifacts`의 해당 실패 산출물과 회차 로그를 `${TMPDIR}csspicker-flaky/<ts>/` 아래 저장소 외부에 보존한다. 실제 산출물 위치를 확인하고 경로를 기록한다. 존재하지 않거나 보존하지 못한 항목은 꾸며내지 않고 증거 부재/소실로 표시한다.
- **FR-5 증거 기반 분류**: 실제 응답 reason(존재하는 경우), verifier 실행 경로, 경로 후보·fingerprint 관련 입력 및 보존 artifact/log를 함께 대조하여 제품 결함 / 테스트·하네스 / 환경 / 미확정 중 하나로 분류한다. reason만으로 확정하지 않으며, 기록에는 reason 원문 또는 미노출, 대조 `경로:라인`, 판단 근거 경로를 포함한다. 근거가 부족하면 미확정으로 남긴다.
- **FR-6 처리 결정**: 관측 증거를 확보하고 분류한 뒤 테스트 수정 / 제품 수정 / quarantine / 미확정 유지 중 처리 방향과 근거를 기록한다. 제품 수정은 별도 사용자 승인 후에만 수행한다. quarantine은 재현·증거와 재개 조건을 명시하고 근거가 확인된 뒤에만 선택한다. 결정 전에는 제품 변경·quarantine을 확정하지 않는다.
- **FR-7 관측 종료 및 인계**: 단계 B에서 연속 5회 통과하면 회차 범위와 증거를 기록해 관측 종료를 제안한다. 재발 또는 미확정이면 분류·후속 관측 상태를 기록한다. `result.md` 생성 및 done 전이는 구현·관측 완료 후 별도 사용자 확인에 따른다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 동작 불변**: 계측은 실패 진단 출력만 보강하며 confidence 조건, fixture, 순서, 재시도/대기 동작을 바꾸지 않는다.
- **NFR-2 명시 제약**: retry·타임아웃 상향 금지. 관측 없는 원인 추정 금지. 제품 코드(`packages/*`) 수정은 승인 필요.
- **NFR-3 증거 무결성**: 로그와 artifact는 실행 회차를 식별할 수 있게 보존한다. 동반 실패는 별도 증상으로 기록하며 형제 intent와 공통 원인을 단정하지 않는다.
- **NFR-4 인코딩**: 신규·수정 문서는 UTF-8 No BOM, 순수 LF, 파일 끝 개행, 2-space 들여쓰기를 사용한다.
- **NFR-5 환경 비교**: 과거 관측 환경과 신규 실행 환경·HEAD·dirty·빌드 최신성을 별도로 기록한다. 과거 결과는 이후 실행 결과와 섞지 않는다.

## 6. 인터페이스 · 데이터 스키마
- **진단 출력**: 실패 메시지에는 테스트명/회차와 해당 assertion의 verification 응답을 포함한다. 실제 응답에 없는 필드는 합성하지 않으며 reason이 없으면 `미노출`로 기록한다. 계측 구현 문법은 구현 시 기존 테스트 스타일에 맞춘다.
- **observation-log 회차 레코드**: `회차 | 일시 | 단계(A 단독/B 전체) | 명령 | HEAD·dirty | 빌드 최신성 | 결과·소요 | 실패 지점 | verification/reason(실제값) | 동반 실패 | 증거 보관 경로 | 연속 통과 카운트/상태`.
- **상태 표기**: 단계 A는 `참고(단독)`, 과거 기록은 `사전 기록`, 실패는 `재발`, 빌드 조건 불충족은 근거와 함께 `무효(stale)`, 증거가 없거나 분류 불가능하면 각각 `증거 부재` 또는 `미확정`으로 구별한다.
- **reason 대조 규칙**: §3에 열거한 verifier 분기와 관측값을 대조하되, 특정 reason을 특정 원인(제품/테스트/환경)으로 자동 치환하지 않는다. 후보 경로와 fingerprint 입력도 관측 증거로 확인하고, stub은 실제 실행 경로에서 선택되었다는 증거가 있을 때만 검토한다.
- **검증 명령 참조**: 대상 프로젝트/전체 E2E는 root `package.json:11-23`의 `test:e2e` 계열 script를 이용한다. 계측 변경 후에는 `typecheck:e2e` 및 `lint`도 검증한다. retry 또는 timeout 상향 인자는 사용하지 않는다.

## 7. 예외 · 엣지 케이스
- **E-1 단계 A만 실패**: 해당 회차도 다음 실행 전에 증거를 보존하고 분류하되, 단계 B 연속 통과 카운트와 구분한다.
- **E-2 shared confidence 실패**: 같은 진단·보존 절차를 적용하고 local confidence 실패와 별도 기록한다.
- **E-3 confidence 외 단언 실패**: 실패 지점과 로그를 기록하되 본 intent 증상과 동일시하지 않는다. 관련 형제 intent가 있으면 연결 사실만 남긴다.
- **E-4 verifier/reason 정보 부재**: 실제 제공 필드 및 실행 경로를 확인하고 미노출 사실을 기록한다. 근거 없이 stub 또는 verifier 분기를 원인으로 지목하지 않는다.
- **E-5 dirty/stale 실행**: 조건 차이를 기록하고 유효 관측 카운트에 포함할지 근거를 남긴다. stale 여부를 확인할 수 없으면 임의로 유효 처리하지 않는다.
- **E-6 artifact 부재·유실**: artifact 또는 로그의 부재를 명시하고, 다음 실행 전에 남은 증거를 보존한다. 누락 증거를 추정해 채우지 않는다.
- **E-7 근거 불충분**: `미확정`으로 기록하고 관측을 이어간다. 제품 코드 계측 추가는 별도 승인을 요구한다.
- **E-8 회피책 금지**: retry·timeout 상향은 어떤 분류에서도 사용하지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1, NFR-1)**: shared/local confidence 실패 출력에 해당 verification에서 실제 제공된 진단 정보가 포함되고, 기대 confidence와 테스트 흐름은 그대로다. `pnpm typecheck:e2e` 및 `pnpm lint` 통과.
- **AC-2 (NFR-2)**: 변경 내역에 `packages/*` 제품 코드 수정이 없고 retry·timeout 상향이 없다. E2E 설정 변경 없이 단일 worker·순차 실행 등 기존 설정을 유지한다.
- **AC-3 (FR-2)**: `observation-log.md`에 과거 회차 4가 `사전 기록`, reason `미노출(계측 전)`로 구분되어 있고 신규 관측 행에 §6 필드가 기록된다.
- **AC-4 (FR-3, FR-7)**: 단계 A와 단계 B가 구분되어 기록되고, 단계 B 연속 5회 통과 또는 재발/미확정 상태 및 다음 행동이 증거와 함께 명시된다.
- **AC-5 (FR-4, FR-5)**: 재발 회차에서는 다음 실행 전에 artifact/log를 보존하거나 보존 불가 사유를 기록한다. 분류에는 관측 reason(또는 미노출), 대조 경로:라인, 증거 경로가 포함되며 근거가 부족하면 미확정이다.
- **AC-6 (FR-6, NFR-2)**: 처리 결정과 근거가 기록된다. 제품 수정은 별도 승인 후에만 가능하며 quarantine은 재현 근거와 재개 조건이 기록된 경우에만 선택된다.
- **AC-7 (NFR-4, NFR-5)**: 변경 문서는 UTF-8 No BOM·CR 0건·EOF 개행이며, 과거와 신규 환경/버전/실행 결과가 혼동되지 않게 구분된다.

## 9. 가정과 리스크
- **intent 결정 보존**: D-01 관측 대기형으로 분리 — 각 실패 5회 중 1회 발생(간헐), 재발 관측 후 분류 / 폐기 대안: 즉시 retry·timeout 상향. D-02 분해 — 그룹 2/3: symlink confidence 불일치 분리, 근거: ① 독립 결과(서로 다른 spec·관찰 결과)·⑤ AC 독립 검증 / 폐기 대안: 3건 통합 "E2E flaky 후속" intent.
- **과거 관측 기록**: macOS(darwin) Darwin 25.6.0, Playwright 1.65.2, headed Chromium, `pnpm test:e2e`; 회차 1~5 = 36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed), HEAD 5cb3abc, fresh 빌드. 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log`(회차3)·`e2e-20261208-124917.log`(회차4), TMPDIR=/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/ (재부팅 시 유실 가능). 당시 로그 package 버전은 0.1.65이며 현재 `package.json:3`은 0.1.67이다. 이는 Playwright 1.65.2와 별도 버전 표기다.
- **확인된 과거 증거 한계**: `${TMPDIR}csspicker-flaky/obs/r4/` 사본의 `error-context.md:12-19, 87-101`에는 local confidence 실패와 ambiguous가 있지만 verification reason은 없다. 로그 `/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/csspicker-flaky/obs/e2e-20261208-124917.log:31-43, 46-70, 109-113`; 현재 `e2e/.artifacts`에는 symlink 산출물 없음.
- **코드 기록 드리프트(원문 불변)**: intent `packages/daemon/src/pipeline/change-pipeline.ts:10-19`를 stub 위치로 적었으나 researcher 확인 위치는 `:63-73, 492`다. intent `code-anchor-verifier.ts:996-997` 설명은 사유 미확인이나 확인된 reason 분기 범위는 `:993-1001`이다. intent의 원문 토큰은 변경하지 않고 이 spec에서는 researcher 확인 사실을 사용한다. 실제 E2E 서버는 `packages/daemon/src/server.ts:202-217`에서 `createCodeAnchorVerifier`를 주입하므로 stub을 기본 경로로 취급하지 않는다.
- **가정·리스크**: 실제 verifier 응답의 필드 구성은 실행 시점에 확인한다. 단발 POST `/changes` 응답만 확보되며 재조회/poll은 없다(`e2e/support/driver-flow.ts:21-40`, `e2e/fixtures/stack.ts:256-257`, `e2e/support/extension.ts:249-269`). TMPDIR 자료는 재부팅 시 유실될 수 있다. 원인·quarantine 필요성은 미확정이다.
- **모의 독해**: 새 세션은 본 spec/plan으로 계측 → observation-log 작성 → 단계 A/B 반복관측 → 실패 시 다음 실행 전 증거 보존 → 증거 기반 분류 → 승인·근거에 따른 처리 순서를 복원할 수 있으며, 원인·quarantine을 선결하지 않는다 — 통과.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 원 요구·출처 | §2 S1 | 반영 |
| ② 문제·영향 | `## 문제`·`## 영향 사용자 및 시스템` | §1 문제·§2 범위 | §5 리스크 | 반영 |
| ③ 제안 결과 | `## 제안 결과` | §1 요구 결과·§4 FR-5~FR-7 | §2 S4·§3 | 반영 |
| ④ 영향 시스템·경로:라인 | `## 영향`·`- 참조:` | §3 연구자 확인 경로와 드리프트 구분 | §2 S2·S3 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5 NFR-1~2·§7 E-8 | §4 검증·§5 제약 | 반영 |
| ⑥ 결정 D-n·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 intent 결정 보존 | §5 결정 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 범위 밖 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `## 문제` 표기 주의·`- D-01:` | §1 Expected/Received 정정·§4·§7 | §5 제약 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` | §3·§9 과거 관측, 버전 구분 | §2 S3·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`·`## 제약` | §1·§5·§9·§10 | §5 리스크 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§4·§9 모의 독해 | §2·§3·§6 | 반영 |

## 10. 미해결 질문 (Open questions)
- 없음
