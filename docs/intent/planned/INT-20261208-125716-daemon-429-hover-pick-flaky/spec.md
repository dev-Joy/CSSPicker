# Spec: daemon-429-notices.spec.ts hoverPickTarget hover 대기 타임아웃 간헐 실패 원인 규명
- Intent: [INT-20261208-125716](intent.md) | Status: planned | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T12:57:16+09:00

## 1. 개요
- 전체 스위트 관측 회차 4에서 ui-shadcn `daemon-429-notices.spec.ts:40`의 `hoverPickTarget`(`e2e/support/ui.ts:278:6`)이 `Timeout 10000ms exceeded while waiting on the predicate`로 실패했다. intent 원문상 5회 중 1회 간헐 실패이며 원인은 미분류다.
- 목표는 재발 관측과 실패 아티팩트에 근거해 제품 결함 / 테스트·하네스 / 환경으로 원인을 분류하고, 분류에 따라 승인된 수정 또는 재현 근거를 포함한 quarantine 결정을 기록하는 것이다.
- 영향을 받는 사용자는 E2E 신뢰도에 의존하는 개발자·후속 세션이다.

## 2. 범위 (In-scope / Out-of-scope)
**In-scope**
- `e2e/tests/ui/daemon-429-notices.spec.ts`에서 실패가 재발하는지 기존 전체 스위트 관측 절차로 확인하고, 실패 시 로그·error·artifact를 즉시 보존한다.
- `hoverPickTarget`의 관측 가능한 predicate, 호출 순서, overlay hover/highlight 경로, Playwright 제한을 대조해 원인을 분류한다.
- 관측 결과와 분류 근거, 후속 수정 또는 quarantine 결정을 기록한다.
- 조사 대상: `e2e/tests/ui/daemon-429-notices.spec.ts`, `e2e/support/ui.ts`, `e2e/playwright.config.ts`, 확장 overlay hover/highlight.

**Out-of-scope**
- token-batch (`INT-20261207-213140`) 범위 및 다른 flaky spec의 원인 규명.
- 재발 관측 전 수정 또는 quarantine 확정.
- retry 또는 timeout 상향.
- 사용자 승인 전 `packages/*` 제품 코드 변경.

## 3. 영향 시스템 · 모듈 · 데이터
- `e2e/tests/ui/daemon-429-notices.spec.ts:40-63`: UI 테스트가 `구독하기` 버튼으로 draft를 만들고 59–63행에서 `pickFromSidePanel(stack, sidePanel, …)`을 호출한다. `e2e/tests/ui/daemon-429-notices.spec.ts:70-91, 93-121, 143-145`에서 daemon queue saturation, Service Worker 429 response replacement, draft 유지, console error 없음도 확인한다.
- `e2e/support/ui.ts:251-279`: `hoverPickTarget`은 target hover 후 bounding box를 얻고 overlay shadow `[data-cp-highlight]`의 표시와 rect가 target box ±1px 이내일 때까지 `expect.poll`한다.
- `e2e/support/ui.ts:281-293`: `pickFromSidePanel`은 fixture tab activate → Pick 시작 → `OVERLAY_PICK_MODE` relay 대기 → `hoverPickTarget` → target click 순서다.
- `e2e/playwright.config.ts:18-25`: test timeout 120s, default expect timeout 10,000ms, failure screenshot only, trace off. poll 개별 timeout 인자가 없어 기본값이 적용된다.
- `packages/extension/lib/overlay/controller.ts:323-330`: trusted pointermove를 저장하고 hover frame을 예약한다. `packages/extension/lib/overlay/controller.ts:263-305`에서 frame이 `updateHover`를 호출하며, `packages/extension/lib/overlay/controller.ts:228-260`에서 candidate rect 기준 `deps.highlight.show`를 실행한다.
- `packages/extension/lib/overlay/highlight.ts:50-57, 68-87`: Shadow DOM `[data-cp-highlight]`를 만들고 rect를 렌더한다. `packages/extension/lib/overlay/host.ts:4-27`: overlay host/Shadow DOM을 구성한다.
- 제약·관측 경로: `e2e/support/ui.ts:32-80` (relay는 `e2e/support/ui.ts:10-24`); `e2e/README.md:25-31`은 일반 탭 side panel·sender.tab relay를, `e2e/README.md:112-145`는 관측 규정을 설명한다. `e2e/README.md:119`는 retry/timeout 상향 금지 및 원인 추정 전 관측, `e2e/README.md:124-132`는 실패 로그/error/artifact 수집, `e2e/README.md:134-145`는 다음 실행 전 외부 보존을 규정한다.
- 회차 4 원시 로그 `/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/csspicker-flaky/obs/e2e-20261208-124917.log:80-107`에서 10초 predicate timeout·`hoverPickTarget`/test 호출·PNG/error-context 경로를 확인했다. 같은 로그 `:33`은 테스트 실패를 표시한다. 회차 1·2·3·5 해당 테스트 통과는 각 로그 `:33`으로 제공된 사실이다.
- 실패 사본 경로: `/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/csspicker-flaky/obs/r4/ui-daemon-429-notices-사이드패-a6f8c-aft-가-유지된다-console-error-0--ui-shadcn/`. `error-context.md`, `test-failed-1.png`–`test-failed-3.png`가 존재하나 내용은 조사되지 않았다.
- 코드와 로그는 실패 위치를 보이나 원인 분류는 확정하지 않는다. 이미지와 `error-context.md`는 열람하지 않았으며, 그 내용에 관한 주장을 하지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-1**: 재발 관측은 기존 E2E 관측 절차와 명령을 사용하고 retry·timeout을 늘리지 않는다. 관측 전 원인을 추정하거나 수정·quarantine을 확정하지 않는다.
- **FR-2**: 대상 테스트 실패가 재발하면 다음 실행 전에 원시 로그와 관련 error/artifact를 외부 보존 위치에 복사하고 경로를 기록한다.
- **FR-3**: 보존 자료와 실행 조건을 근거로 원인을 제품 결함 / 테스트·하네스 / 환경 중 하나 또는 미분류로 판정하고, 근거와 반대 가능성을 기록한다.
- **FR-4**: 제품 결함으로 분류되어 `packages/*` 수정이 필요하면 변경 전에 사용자 승인을 받는다. 승인 전 제품 코드 변경은 금지한다.
- **FR-5**: 테스트·하네스 또는 환경 원인으로 분류되면 허용된 영향 범위에서만 대응한다. 수정 또는 quarantine은 재발 관측 증거와 분류 근거가 있을 때만 결정한다.
- **FR-6**: 재발하지 않거나 자료만으로 분류할 수 없으면 수정·quarantine을 확정하지 않고, 관측 횟수·보존 자료·미확정 사유를 기록해 후속 관측으로 넘긴다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 — 관측 무결성**: retry·timeout 상향 없이 실패 양상을 관측하며, 원인 추정은 재발 증거와 artifact 대조 이후에만 수행한다.
- **NFR-2 — 재현 가능성**: 실행 명령, 실행 조건, 회차별 결과, 로그 및 artifact 경로를 원문 토큰과 함께 남긴다.
- **NFR-3 — 변경 안전성**: 제품 코드(`packages/*`)는 사전 사용자 승인 없이는 수정하지 않는다. 변경 시 해당 변경의 검증 결과와 되돌릴 경로를 기록한다.
- **NFR-4 — 증거 보존**: 실패 재발 시 다음 실행 전에 로그/error/artifact를 외부 위치에 보존하여 임시 저장소 유실 위험을 줄인다.
- 환경 수치·명령은 intent 원문의 주장으로만 보존한다: macOS(darwin) Darwin 25.6.0, Playwright 1.65.2, headed Chromium, `pnpm test:e2e`; 회차 1~5 = 36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed). 이를 코드 근거로 독립 확인한 사실로 취급하지 않는다.

## 6. 인터페이스 · 데이터 스키마
- 입력: 기존 E2E 관측 실행의 명령·환경·회차 결과, 실패 로그, error/context, screenshot 및 기타 생성 artifact.
- 처리 인터페이스: 기존 `pickFromSidePanel` → `OVERLAY_PICK_MODE` relay → `hoverPickTarget` 흐름과 `[data-cp-highlight]` 표시/rect 관측 predicate. 제품 동작 변경은 이 명세에서 확정하지 않는다.
- 출력 기록(초안): 실행 식별자·환경·명령·관측 시각·대상 테스트 결과·원시 로그 경로·artifact 경로·관측한 증거·원인 분류/불확실성·승인 여부·결정·검증 결과.
- 기존 코드 인터페이스나 데이터 스키마 변경은 요구하지 않는다. 후속 대응이 스키마·계약 변경을 요구하면 별도 검토 대상으로 남긴다.

## 7. 예외 · 엣지 케이스
- 재발하지 않음: 원인 확정이나 quarantine 없이 현재 미분류 상태와 추가 관측 필요성을 기록한다.
- 실패했으나 로그/artifact가 누락되거나 보존 실패: 원인을 추정하지 않고 누락 사실을 기록하며, 증거 확보 전 수정·quarantine을 보류한다.
- 자료가 상충하거나 제품/하네스/환경을 구분하지 못함: `미분류`로 남기고 추가 관측 항목을 명시한다.
- 제품 변경 승인이 없거나 거부됨: `packages/*`는 변경하지 않고 승인 대기/미승인 상태와 가능한 비제품 대응만 기록한다.
- quarantine 근거가 재현되지 않거나 재발 관측이 없음: quarantine을 채택하지 않는다.
- 임시 경로가 재부팅으로 사라짐: 이미 기록된 경로만 남기고, 새 실행부터 `e2e/README.md:134-145`의 외부 보존 규정에 따라 먼저 복사한다. 사라진 자료를 복원했다고 가정하지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1**: 관측 실행이 retry·timeout 상향 없이 수행되고, 명령·환경·회차별 결과가 기록된다.
- **AC-2**: 실패 재발 시 다음 실행 전 로그/error/artifact 외부 보존이 완료되고, 각 경로가 기록된다.
- **AC-3**: 분류 기록이 제품 결함 / 테스트·하네스 / 환경 / 미분류 중 하나를 명시하고, 실제 관측 증거와 불확실성을 연결한다.
- **AC-4**: `packages/*` 수정은 사용자 승인 증거가 있는 경우에만 수행되며 승인 전 제품 코드 diff가 없다.
- **AC-5**: 수정 또는 quarantine 결정은 재발 관측 증거·분류 근거·대안 및 검증 결과를 포함한다. 재발 증거가 없으면 두 조치 모두 미확정으로 남는다.
- **AC-6**: 재발하지 않거나 증거 불충분한 경우 수정·quarantine을 확정하지 않고 미해결 사유와 다음 관측 조건을 기록한다.

## 9. 가정과 리스크
- **intent 인계 원문 보존**:
  - 원 요구: INT-20261207-213140 관측(2026-12-08, HEAD 5cb3abc, fresh 빌드, `pnpm test:e2e` 전체 스위트 5회) 중 token-batch 외 spec 간헐 실패 3건의 원인 규명 및 수정 또는 quarantine 근거 기록. (출처: `docs/intent/done/INT-20261207-213140-token-batch-flaky/result.md` 잔여 리스크·`observation-log.md` 회차 3·4, 사용자 요청 2026-12-08) (공통 — INT-20261208-125714)
  - D-01: 관측 대기형으로 분리 — 각 실패 5회 중 1회 발생(간헐), 재발 관측 후 분류 / 폐기 대안: 즉시 retry·timeout 상향. (공통 — INT-20261208-125714)
  - D-02: 분해 — 그룹 3/3: daemon-429-notices hover 대기 타임아웃 분리, 근거: ① 독립 결과(서로 다른 spec·관찰 결과)·⑤ AC 독립 검증 / 폐기 대안: 3건 통합 "E2E flaky 후속" intent
  - 참조: `e2e/tests/ui/daemon-429-notices.spec.ts:40` 테스트 '사이드패널 429 과부하/큐 초과 안내가 렌더되고 draft 가 유지된다 (console error 0)', `:59-63` pickFromSidePanel('구독하기' 버튼). spec 최종 커밋 `d2fea99`.
  - 참조: `e2e/support/ui.ts:251-279` hoverPickTarget(`:255` hover, `:256` boundingBox, `:260-278` expect.poll — shadowRoot `[data-cp-highlight]` rect가 대상 box ±1px), `:281-293` pickFromSidePanel(`:290` 호출).
  - 참조: poll에 명시 timeout 없음 → `e2e/playwright.config.ts:19` `expect: { timeout: 10_000 }`.
  - 참조: hoverPickTarget은 커밋 `7e15bf5`(INT-20261207-213138)에서 추가 — INT-20261207-213138(hover-portal pick flake 하네스 hover 대기) 선례.
  - 참조: 실패 사본 `${TMPDIR}csspicker-flaky/obs/r4/`.
  - 범위 밖·전제: 재발·아티팩트 관측 전 수정·quarantine 확정 금지; token-batch(INT-20261207-213140 종료)는 범위 밖.
  - 환경·재현: macOS(darwin) Darwin 25.6.0, Playwright 1.65.2, headed Chromium, `pnpm test:e2e`; 회차 1~5 = 36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed). 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log`(회차3)·`e2e-20261208-124917.log`(회차4), TMPDIR=/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/ (재부팅 시 유실 가능). (공통 — INT-20261208-125714)
  - 인계 지시: 재발 시 아티팩트·로그 즉시 보존 → 원인 분류 → 수정 또는 quarantine 근거 기록(`e2e/README.md` token-batch 관측 절차 형식 재사용 가능).
  - 관련 intent: INT-20261208-125714, INT-20261208-125715, INT-20261207-213140, INT-20261207-213138
- 결정 및 근거: D-01은 5회 중 1회 간헐 발생을 근거로 재발 관측 후 분류하며, 즉시 retry·timeout 상향을 폐기했다. D-02는 그룹 3/3 중 서로 다른 spec·관찰 결과 및 독립 AC 검증을 근거로 본 intent를 분리하고, 3건 통합 “E2E flaky 후속”을 폐기했다.
- 변경 범위 밖·전제: 재발·artifact 관측 전 수정·quarantine 확정 금지; token-batch (`INT-20261207-213140`, 종료)는 범위 밖이다. 관련 intent: `INT-20261208-125714`, `INT-20261208-125715`, `INT-20261207-213140`, `INT-20261207-213138`.
- 참조 기록: 테스트 최종 커밋 `d2fea99`; `hoverPickTarget` 커밋 `7e15bf5` (`INT-20261207-213138`). 기존 실패 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log` (회차3) 및 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124917.log` (회차4); 실패 사본 `${TMPDIR}csspicker-flaky/obs/r4/`; TMPDIR `/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/` (재부팅 시 유실 가능).
- 인계 지시: 재발 시 즉시 로그/아티팩트 보존 → 원인 분류 → 승인/수정/quarantine 중 허용 분기 수행. `e2e/README.md`의 token-batch 관측 절차 형식은 참고 가능하나 token-batch 자체는 범위 밖이다.
- 리스크: 단일 실패 회차와 열람하지 않은 error-context/이미지만으로는 원인 확정이 불가능하다. 현재 코드·로그 관측은 실패 지점을 보여줄 뿐 분류 결과가 아니다. 후속 세션은 보존 전 다음 실행을 시작하지 않는다.

| # | 인계 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 원 요구·출처 | `## 배경 · 결정 · 참조` / `- 원 요구:` | §1 / §2 | §2 | 충족 |
| 2 | 문제·영향 | `## 문제` | §1·§2 | §5 | 충족 |
| 3 | 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 충족 |
| 4 | 영향 시스템·경로:라인 | `## 영향` + `- 참조:` | §3 | §2 | 충족 |
| 5 | 제약·금지 | `## 제약` | §5·§7 | §5 | 충족 |
| 6 | D-n 결정/근거/폐기대안 | `## 배경 · 결정 · 참조` | §9 | §5 | 충족 |
| 7 | 범위밖·전제 | `## 배경 · 결정 · 참조` / `- 범위 밖·전제:` | §2 | §5 | 충족 |
| 8 | 용어·기각 접근 | `## 문제`, `## 제약`, `D-01` | §6·§7 | §5 | 충족 |
| 9 | 환경·재현 | `## 배경 · 결정 · 참조` / `- 환경·재현:` | §5·§9 | §2·§4 | 충족 |
| 10 | 미확정·가정 | `## 문제`, `## 미해결 질문` | §9·§10 | §5 | 충족 |
| 11 | 다음 단계·인계 | `## 배경 · 결정 · 참조` / `- 인계 지시:` | §1·§9 | §3·§6 | 충족 |

- **재실존(±0행)**: 아래 인용 경로:라인은 researcher가 확인해 전달한 사실을 그대로 사용했으며 ±0행으로 대조 완료: `e2e/tests/ui/daemon-429-notices.spec.ts:40-63, 70-91, 93-121, 143-145`; `e2e/support/ui.ts:251-279, 281-293, 32-80, 10-24`; `e2e/playwright.config.ts:18-25`; `packages/extension/lib/overlay/controller.ts:323-330, 263-305, 228-260`; `packages/extension/lib/overlay/highlight.ts:50-57, 68-87`; `packages/extension/lib/overlay/host.ts:4-27`; `e2e/README.md:25-31, 112-145, 119, 124-132, 134-145`; `/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/csspicker-flaky/obs/e2e-20261208-124917.log:80-107, :33`.
- **원문 보존**: 환경·재현 수치·명령·버전·경로 토큰, D-01/D-02, 커밋, 관련 intent, TMPDIR 유실 주의, failure artifact 목록을 intent 원문과 전달된 관측 사실 그대로 옮겼다. 환경값은 intent 원문 주장으로만 기록했다.
- **모의 독해**: 새 세션은 이 spec/plan만으로 재발 관측 → 재발 시 다음 실행 전 artifact 보존 → 증거 기반 원인 분류 → 제품 변경 전 승인 확인 → 승인된 수정 또는 재현 근거를 갖춘 quarantine 분기(증거가 없으면 미확정 유지)를 수행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
