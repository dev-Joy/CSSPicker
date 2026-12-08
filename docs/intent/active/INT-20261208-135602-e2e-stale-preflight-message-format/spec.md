# Spec: E2E stale preflight 메시지 형식 개선
- Intent: [INT-20261208-135602](intent.md) | Status: planned | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T13:56:02+09:00

## 1. 개요
- E2E stale preflight 진단에서 산출물 경로와 빌드 시각을 표시하는 형식을 조정해, 사용자가 Playwright 출력에서 이를 스택 프레임으로 오인하는 혼동을 줄인다.
- 원 요구·출처: stale 안내 줄의 표기 조정 요청(예: `built at …`); 출처는 [intent.md](intent.md)의 원 요구에 기록된 `IDEA-20261208-011217` 및 검증 출력이다.
- 사용자 보고 사례 `at - packages/daemon/dist/bin.js (built 2026-12-08T00:53:0)`은 저장소에서 재현·독립 검증되지 않았다. Playwright의 해당 문자열 처리 방식은 사실로 단정하지 않으며, 실제 출력 확인을 수용 단계에 둔다.
- 다음 단계는 특별 제약을 확인하고, 사용자의 명시적 구현 지시가 있을 때만 최소 변경을 구현·검증하는 것이다.

## 2. 범위 (In-scope / Out-of-scope)
**포함**
- stale preflight 진단에 표시되는 산출물 경로와 산출물 빌드 시각의 사람이 읽는 표기만 검토·조정한다.
- 산출물 시각의 기존 값과 의미를 유지하면서, 시각을 괄호로 감싸 줄 끝에 두지 않는 표기를 사용한다. 제안 예시는 `built at <시각>`이다.
- 현재 표시 형식의 직접 회귀 검증을 추가할 수 있는지 확인한다. 기존 테스트 도구만으로 가능할 때 formatter 테스트를 추가한다.

**제외**
- stale 판정, mtime 비교, 허용오차, prerequisite 검사, 자동 빌드·재시도, extension freshness 제외 동작은 변경하지 않는다.
- stale 진단의 다른 정보(최신 입력, 빌드 명령, shared stale note), 경로 기준·구분자, 시각 생성 방식·정밀도는 변경하지 않는다.
- Playwright 자체의 스택 프레임 파서·리포터 구현이나 외부 동작에 대한 변경·보장은 포함하지 않는다.
- 이 문서는 설계 산출물이며 구현 승인이 아니다.

## 3. 영향 시스템 · 모듈 · 데이터
- `e2e/support/build-freshness.ts:131-146`: `formatStaleReport()`가 그룹별 stale 산출물 목록, `— built at <시각> (local)`, 최신 입력, 빌드 명령 및 shared stale note를 조립하고 줄바꿈으로 결합한다.
- `e2e/support/build-freshness.ts:82-118`: `findStaleArtifacts()`가 stale 여부를 판정한다. `e2e/support/build-freshness.ts:105-106`: 입력 mtime이 산출물보다 엄격히 클 때만 stale이며 동률은 fresh다.
- `e2e/support/build-freshness.ts:121-126`: 산출물 timestamp는 로컬 시각 `YYYY-MM-DDTHH:mm:ss`이며 시간대 표시는 없다. `e2e/support/build-freshness.ts:128-129`: 저장소 기준 상대경로와 `/` separator를 사용한다.
- `e2e/global-setup.ts:4-5`: freshness 모듈을 import한다. `e2e/global-setup.ts:67-88`: prerequisite 존재를 검사한다. `e2e/global-setup.ts:93-95`: freshness 검사를 호출하며, `e2e/global-setup.ts:96-97`: 형식화된 결과를 Error에 넣어 throw한다. Missing prerequisites는 먼저 별도 오류(`e2e/global-setup.ts:76-87`)로 처리한다.
- `e2e/global-setup.ts:89-95`: `CSSPICKER_E2E_EXTENSION_PATH`가 지정되면 extension freshness를 제외하고 경고한다.
- `e2e/playwright.config.ts:21-22`: globalSetup 및 list reporter를 지정한다. `e2e/playwright.core.config.ts:13-17`: 기본 config를 spread하여 같은 setup을 사용한다.
- `package.json:19-22`: 기존 E2E 명령은 `pnpm test:e2e:core`, `pnpm test:e2e`, `pnpm typecheck:e2e`이다.
- 저장소 조사에서 stale formatter 문자열 전용 자동 테스트는 확인되지 않았다. 이전 수동 AC 검증 기록은 `docs/intent/done/INT-20261207-213139-e2e-build-freshness-preflight/result.md:31-36`에 있으나 자동 테스트의 증거는 아니다.
- `e2e/README.md:59-68`, `e2e/global-setup.ts:63-66`: stale 검사에서 자동 빌드·재시도는 하지 않으며 checkout/worktree·시계 오차·미래 mtime·mtime 보존 복사로 보수적 false positive가 발생할 수 있다.
- 데이터베이스, 영속 데이터, 공개 API 또는 공유 패키지 계약 변경은 제안하지 않는다. 외부 Playwright 출력·파서 동작과 사용자가 보고한 정확한 출력은 독립 확인되지 않았다.

## 4. 기능 요구사항 (FR-n)
- **FR-1**: stale 안내의 산출물 시각은 괄호로 감싸 줄 끝에 놓는 기존 형식 대신 `built at <시각>`과 같은 비괄호 표기로 표시한다. 값은 기존 formatter가 제공하는 시각을 그대로 사용한다.
- **FR-2**: 형식 조정은 stale 안내의 산출물 경로·시각 표시에 한정하며, 경로·timestamp 값의 산출과 나머지 진단 내용 및 stale 판정 동작은 보존한다.
- **FR-3**: 변경 후 E2E 사전 검사에서 표시되는 실제 오류 출력을 확인해 산출물 경로·시각이 읽히는지, 사용자 보고와 같은 혼동이 관찰되는지 검증한다. 이를 통해 Playwright 내부 파서 동작을 일반화하거나 보장하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 — 최소 변경**: 기존 E2E 진단의 문장·구조를 필요한 범위만 바꾸고, 새 런타임/테스트 의존성을 도입하지 않는다.
- **NFR-2 — 보존성**: 로컬 시각 문자열 `YYYY-MM-DDTHH:mm:ss`, 저장소 기준 상대경로와 `/` separator를 바꾸지 않는다.
- **NFR-3 — 검증 가능성**: 직접 formatter 테스트가 기존 테스트 도구로 가능하면 문자열 형식과 값 보존을 자동 검증하고, E2E 실행으로 출력 경로를 확인한다.
- 특별 기술·정책·일정·보안 제약은 현재 미확정이다. 구현 전 확인이 필요하다.

## 6. 인터페이스 · 데이터 스키마
- 외부 인터페이스 및 데이터 스키마 변경 없음.
- 영향받는 산출물은 `formatStaleReport()`가 만드는 사람이 읽는 stale 진단 문자열이다. 표기는 `<상대경로> — built at <기존 시각> (local)`로 확정되었으며, timestamp는 괄호로 감싸이지 않고 명시적 레이블 뒤에 온다. 말단 `(local)`은 Playwright 스택 프레임 파서가 `:숫자:숫자` 말단 줄을 프레임으로 오인하는 것을 막기 위한 표기이다.
- 포맷터의 함수 시그니처, 입력 자료, 판정 결과는 변경하지 않는다.

## 7. 예외 · 엣지 케이스
- Missing prerequisite는 freshness 검사보다 먼저 별도 오류로 보고되므로, 이 변경으로 해당 오류 경로를 합치거나 재형식화하지 않는다.
- `CSSPICKER_E2E_EXTENSION_PATH`가 지정된 경우 extension freshness 제외 및 경고 동작을 보존한다.
- 입력 mtime이 산출물보다 엄격히 큰 경우에만 stale이고 동률은 fresh인 기존 규칙을 보존한다.
- 산출물별 로컬 timestamp의 정밀도와 상대경로 separator를 보존한다. 시간대 부재는 기존 동작이며 이번 범위에서 보정하지 않는다.
- Playwright가 Error 출력의 해당 줄을 스택 프레임으로 표시하는지는 저장소 근거만으로 확인되지 않았다. 실제 E2E 출력에서 관찰되지 않으면 수용 결과를 “요구된 문구 형식 변경 및 출력 확인 완료, 외부 표시 개선은 미확인”으로 기록한다.
- 직접 formatter 자동 테스트를 기존 테스트 구조에 추가할 수 없으면, 의존성을 추가하지 않고 허용된 기존 E2E/typecheck 확인 및 코드 수준 회귀 확인으로 대체 사유를 남긴다.

## 8. 수용 기준 (AC-n)
- **AC-1**: stale 산출물 줄에 기존 형식 `(built <시각>)`이 더는 사용되지 않고, `built at <시각>` 형태의 비괄호 레이블이 표시된다.
- **AC-2**: 산출물 경로와 동일한 timestamp 문자열이 보존되며 timestamp는 `YYYY-MM-DDTHH:mm:ss` 형식이고 경로는 저장소 기준 상대경로 `/` separator를 유지한다.
- **AC-3**: formatter 회귀 검증은 실제 stale 출력으로 AC-1·AC-2를 확인한다. 직접 자동 테스트가 기존 테스트 도구로 가능하면 자동화하고, 그렇지 않으면 대체 검증 및 사유를 결과에 기록한다.
- **AC-4**: 기존 E2E 사전 검사 경로를 통해 오류 출력에서 변경된 stale 진단을 확인하고, missing prerequisite와 extension 제외 동작이 변경되지 않았음을 확인한다.
- **AC-5**: 기존 확인 명령 `pnpm test:e2e:core` 및 `pnpm typecheck:e2e`를 실행해 결과를 기록한다. 외부 Playwright 표시 개선은 실제 관찰 결과로만 보고하며 사전 보장하지 않는다.

## 9. 가정과 리스크
- 가정: 요청된 개선은 진단용 사람이 읽는 산출물·시각 표기 조정으로 충족될 수 있다. 특별 제약은 확정되지 않았으므로 구현 전 확인한다.
- 리스크: 사용자 보고의 `at - packages/daemon/dist/bin.js (built 2026-12-08T00:53:0)`는 저장소에서 재현되지 않았고, Playwright 처리 방식도 독립 확인되지 않았다. 따라서 괄호가 아닌 명시적 `built at` 레이블과 실제 E2E 출력 검증으로 범위를 제한한다.
- 리스크: E2E 전용 직접 formatter 테스트가 확인되지 않았다. 테스트 추가가 기존 의존성·구조로 가능한지 구현 단계에서 판정한다.
- 결정: `D-01` 우선순위는 P3이며, 사용자 원문 “우선순위 낮음”을 따른다. 별도 구체 출력 형식은 아직 초안이다.

| # | 맥락 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` 원 요구 | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제`, 영향 사용자 및 시스템 | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | 영향 사용자 및 시스템, `- 참조:` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `D-01` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | 제안 결과·인계 지시(`built at …`) | §6·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`, `## 제약` | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 기록 |

- 인계 재독: 제공된 요구·연구 사실·경로:라인·명령·시각 형식을 지정 위치에 반영했으며, 확인되지 않은 Playwright 동작을 사실로 확장하지 않았다. 11범주 11/11 대조 완료.
- 모의 독해: 새 세션은 §2·§4·§8로 변경 범위와 판정 가능한 완료 조건을 확인하고, §10의 미확정 제약 확인 전에는 구현하지 않으며 명시적 구현 지시 후에만 진행할 수 있다.
- 새 세션 자체완결성 판정: 저장소 근거, 기존 검증 명령, 사용자 보고와 미확인 사실의 경계, 구현 전 확인사항을 spec/plan에서 복원할 수 있다.

## 10. 미해결 질문 (Open questions)
- [x] 구현 전에 확인: 특별 제약(기술·정책·일정·보안 등)이 있는가? → 답변: 특별 제약 없음 (2026-12-08)
