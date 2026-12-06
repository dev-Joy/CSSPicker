# Spec: edit-store effects.ts change:applied·change:skipped 프리뷰 제거 tabId 필터 reducer.ts 일치화
- Intent: [INT-20261206-190004](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:00:04+09:00

## 1. 개요
- **목적**: `packages/extension/lib/edit-store/effects.ts`에서 WebSocket 이벤트 `change:applied`·`change:skipped` 수신 시 프리뷰를 제거할 때 `packages/extension/lib/edit-store/reducer.ts`와 동일한 `tabId` 필터 대조(`matches` + 전체 순회)를 적용해 다중 탭 환경에서의 프리뷰 제거 불일치를 해소한다.
- **원 요구·출처**: "[IDEA-20261206-184011] `packages/extension/lib/edit-store/effects.ts`에서 `change:applied`·`change:skipped` 프리뷰 제거 시 `reducer.ts`와 동일하게 `tabId` 필터 대조 일치화 — 출처: `docs/intent/done/` 검증(2026-12-06) / 관련: INT-20261204-014557" (출처: `docs/intent/_ideas/INBOX.md` `IDEA-20261206-184011`, 승격 `2026-12-06`).
- **배경 및 인계 맥락**: `provider.tsx:99-105`의 `dispatch`는 `effectsRef.current?.handle(action)`을 먼저 실행한 뒤 `applyAction(action)`(`reducer.ts`)을 실행한다. 현재 `reducer.ts`는 `matches(item, id, tabId)`로 `tabId`를 대조해 상태 전이를 격리하지만, `effects.ts:165-179`는 `findById(state, id)`만 호출해 `tabId`를 무시하고 첫 번째 일치 항목 1건의 프리뷰만 제거한다. 승격 시점(`2026-12-06`) `intent.md`에 기록된 미커밋 `edit-store` 변경은 최신 작업 트리(`git status --short` 출력 없음, 최근 커밋 `a864f82`, `90663a3`, `bdd564c`) 기준으로 이미 반영·정리 완료된 상태이다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  - `packages/extension/lib/edit-store/effects.ts:163-181`의 `ws/event` 분기 중 `change:applied`(`165-171`) 및 `change:skipped`(`172-179`) 처리에 `reducer.ts`와 동일한 `tabId` 필터 대조 및 일치 항목 전체 순회 적용.
  - `packages/extension/lib/edit-store/effects.test.ts`에 `change:applied`·`change:skipped` 다중 탭 `tabId` 필터 단위 테스트 추가(타 탭 무시, 일치 탭 제거, 동일 ID 다중 탭 격리, `tabId: undefined` 전 탭 제거).
- **Out-of-scope**:
  - `packages/extension/lib/edit-store/reducer.ts`의 `tabId` 필터 동작 변경(`reducer.ts`가 기준 동작).
  - `packages/extension/lib/edit-store/effects.ts:183-208`의 `sync/resolved` 처리 변경(`SyncResolved` 페이로드에 `tabId` 없음, `findById` 사용 `186`, `192`, `198` 유지).
  - `packages/shared/src/schemas/ws-events.ts` 스키마 변경 및 `packages/extension/lib/edit-store/provider.tsx`·`entrypoints/sidepanel/App.tsx` 수정.
  - `packages/extension/lib/edit-store/types.ts`·`batch.ts` 및 다른 `ws/event` 타입(`change:claimed` 등)의 동작 변경.

## 3. 영향 시스템 · 모듈 · 데이터
- **영향 사용자**: 여러 탭에서 Extension을 동시에 사용하는 다중 탭 사용자(다른 탭 이벤트로 현재 탭 프리뷰가 오제거되는 불일치 대상).
- **직접 수정 대상 모듈**:
  - `packages/extension/lib/edit-store/effects.ts` (총 255줄)
    - `EditEffectsDeps` (`effects.ts:13-19`), `EditEffects` (`effects.ts:21-27`) — 공개 인터페이스 무변경.
    - `idOf` (`effects.ts:29`): `const idOf = (item: EditItem): string => item.serverId ?? item.changeId;`
    - `createEditEffects` (`effects.ts:31`), `removePreview` (`effects.ts:32-34`): `deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM, { tabId, changeId });`
    - `findById` (`effects.ts:76-77`): `state.items.find((item) => idOf(item) === id)` — `sync/resolved`(`186`, `192`, `198`)에서 계속 사용.
    - `ws/event` 블록 (`effects.ts:163-181`): `change:applied` (`165-171`), `change:skipped` (`172-179`) 수정 대상.
  - `packages/extension/lib/edit-store/effects.test.ts` (총 302줄)
    - 기존 `removes preview on applied/skipped WS events (FR-07)` (`effects.test.ts:173-200`): 단일 탭(`tabId: 101`)만 검증 → 다중 탭 격리·`tabId: undefined` 케이스 보강.
- **기준 동작 및 호출 경로 참조 (읽기 전용, 무변경)**:
  - `packages/extension/lib/edit-store/reducer.ts`:
    - `idOf` (`reducer.ts:13`), `matches` (`reducer.ts:108-109`): `idOf(item) === id && (tabId === undefined || item.tabId === tabId)`
    - `mapIds` (`reducer.ts:111-131`): `state.items` 전체 순회
    - `ws/event` (`reducer.ts:191-228`): `change:applied` (`201-204`), `change:skipped` (`209-224`)
  - `packages/extension/lib/edit-store/reducer.test.ts` (총 324줄): `change:claimed` 다중 탭 격리 (`117-133`), `change:skipped` 타 탭(`tabId: 102`) 무시·일치 탭(`tabId: 101`) 반영 (`135-162`).
  - `packages/shared/src/schemas/ws-events.ts:4-19`: `IdsWithTabPayloadSchema` (`4-7`), `change:applied` (`11`), `change:skipped` (`12-19`).
  - 호출 체인: `packages/extension/entrypoints/sidepanel/App.tsx:269`, `447-460` → `packages/extension/lib/edit-store/provider.tsx:202-207` (`onDaemonEvent`) → `provider.tsx:99-105` (`dispatch`: `effects.handle` 선실행 후 `applyAction`) → `provider.tsx:107-115` (`createEditEffects`) → `provider.tsx:79-95` (`sendFeature`: `payload.tabId`를 최상위 `message['tabId']`로 승격).
  - 관련 완료 문서 및 공통 자산: `docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/` (`intent.md`, `spec.md`, `plan.md`, `result.md`), `docs/code-asset-index/COMPONENTS.md`.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (`change:applied` `tabId` 필터 대조)**: `effects.ts:165-171`의 `change:applied` 처리에서 `event.payload.ids`의 각 `id`에 대해 `reducer.ts:108-109`와 동일한 조건 `idOf(item) === id && (event.payload.tabId === undefined || item.tabId === event.payload.tabId)`를 만족하는 항목에만 `removePreview(item.changeId, item.tabId)`를 호출해야 한다.
- **FR-2 (`change:skipped` 항목별 `tabId` 필터 대조)**: `effects.ts:172-179`의 `change:skipped` 처리에서 `event.payload.items`의 각 `skipped` 요소에 대해 `idOf(item) === skipped.id && (skipped.tabId === undefined || item.tabId === skipped.tabId)`를 만족하는 항목에만 `removePreview(item.changeId, item.tabId)`를 호출해야 한다.
- **FR-3 (다중 탭 동일 ID 및 `tabId: undefined` 전수 매칭)**: `effects.ts:165-179`는 첫 번째 항목만 반환하는 `findById`(`.find`) 대신 `state.items` 전체를 순회(`findMatching` 등 로컬 헬퍼 또는 `.filter` 순회)해 조건을 만족하는 **모든** 항목에 `removePreview(item.changeId, item.tabId)`를 호출해야 한다. 이로써 ① 동일 ID가 여러 탭에 존재하고 `tabId`가 지정된 경우 해당 탭 항목만 제거하고, ② `tabId`가 `undefined`인 경우 일치하는 모든 탭의 항목 프리뷰를 제거해 `reducer.ts`와 100% 일치시킨다.
- **FR-4 (비대상 경로 무변경)**: `effects.ts:183-208`의 `sync/resolved` 처리(`findById` 사용 `186`, `192`, `198`), `EditEffectsDeps`·`EditEffects` 시그니처, `reducer.ts`의 기존 로직은 변경하지 않는다.
- **FR-5 (다중 탭 `tabId` 필터 단위 테스트)**: `packages/extension/lib/edit-store/effects.test.ts`에 `change:applied` 및 `change:skipped` 각각에 대해 타 탭 무시, 일치 탭 제거, 동일 ID 다중 탭 공존 시 지정 `tabId`만 제거, `tabId: undefined` 시 일치 ID 전 탭 제거를 검증하는 단위 테스트를 추가한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (최소 변경 · Surgical Changes)**: `AGENTS.md §3`에 따라 수정 범위를 `packages/extension/lib/edit-store/effects.ts`와 `packages/extension/lib/edit-store/effects.test.ts` 2개 파일로 한정하고 무관한 코드·포맷·네이밍은 변경하지 않는다.
- **NFR-2 (코드 컨벤션 · 패키지 경계)**: `AGENTS.md §4.1`·`§4.3`·`§4.4`·`§4.5` 준수 — `extension`에서 Node 내장 모듈 import 금지, `import type` 및 named export 유지, 단위 테스트는 대상 옆 `*.test.ts(x)` 위치 유지.
- **NFR-3 (인코딩 · 줄바꿈 · 포맷)**: `AGENTS.md §2`에 따라 UTF-8 (No BOM), 순수 LF, 파일 끝 개행, 2-space 들여쓰기를 유지하고 `pnpm lint` (`oxlint`) 및 `pnpm format:check` (`oxfmt`)를 통과한다.
- **NFR-4 (단일 패키지 검증 명령)**: `AGENTS.md §4.7`에 따라 `pnpm --filter @csspicker/extension test` 및 `pnpm --filter @csspicker/extension typecheck`를 통과한다(`packages/extension/package.json:2`, `9`, `10`).

## 6. 인터페이스 · 데이터 스키마
- **확정 외부 스키마 (무변경, `packages/shared/src/schemas/ws-events.ts:4-19`)**:
  - `change:applied` (`ws-events.ts:4-7`, `11`):
    ```ts
    {
      type: 'change:applied';
      payload: {
        ids: string[];
        tabId?: number;
      };
    }
    ```
  - `change:skipped` (`ws-events.ts:12-19`):
    ```ts
    {
      type: 'change:skipped';
      payload: {
        items: Array<{
          id: string;
          reason: string;
          tabId?: number;
        }>;
      };
    }
    ```
- **확정 내부 헬퍼 시그니처 (초안 → 구현 시 `effects.ts` 내부 비공개 헬퍼로 확정)**:
  - `reducer.ts:108-109`와 동일한 매칭 술어:
    ```ts
    const matches = (item: EditItem, id: string, tabId: number | undefined): boolean =>
      idOf(item) === id && (tabId === undefined || item.tabId === tabId);
    ```
  - `effects.ts` 내부 매칭 조회(기존 `findById`는 `sync/resolved`용으로 보존하거나, `findMatching(state, id, tabId)` 추가):
    ```ts
    const findMatching = (
      state: EditState,
      id: string,
      tabId: number | undefined,
    ): readonly EditItem[] => state.items.filter((item) => matches(item, id, tabId));
    ```
- **공개 API (`effects.ts:13-27`)**: `EditEffectsDeps`, `EditEffects`, `createEditEffects` 시그니처 및 `PREVIEW_REMOVE_ITEM` 전송 페이로드 `{ tabId: item.tabId, changeId: item.changeId }`는 변경 없음.

## 7. 예외 · 엣지 케이스
- **E-1 (타 탭 이벤트 수신)**: `state.items`에 `id: 'srv-1', tabId: 101`만 존재할 때 `change:applied` (`{ ids: ['srv-1'], tabId: 102 }`) 또는 `change:skipped` (`{ items: [{ id: 'srv-1', reason: '...', tabId: 102 }] }`)가 수신되면 `removePreview`는 0회 호출되어야 한다.
- **E-2 (다중 탭 동일 ID 공존 + `tabId` 지정)**: `state.items`에 `id: 'srv-1'` 항목이 `tabId: 101`과 `tabId: 102`로 각각 존재할 때 `tabId: 102` 이벤트가 수신되면 `tabId: 102` 항목에 대해서만 `removePreview`를 1회 호출해야 한다(기존 `findById`였다면 배열 앞쪽의 `101`만 보고 `102`를 놓치거나 `101`을 오제거함).
- **E-3 (다중 탭 동일 ID 공존 + `tabId: undefined`)**: `state.items`에 동일 `id` 항목이 `tabId: 101`과 `tabId: 102`로 존재하고 이벤트 `tabId`가 `undefined`이면 `reducer.ts`와 동일하게 두 탭 항목 모두에 `removePreview`를 호출해야 한다.
- **E-4 (`change:skipped` 혼합 탭 배치)**: `event.payload.items`에 일치 탭 항목과 불일치 탭 항목, 미존재 ID 항목이 함께 들어온 경우 일치하는 항목만 `removePreview`를 호출하고 나머지는 안전하게 무시한다.
- **E-5 (`serverId` vs `changeId` 매칭)**: `idOf(item) = item.serverId ?? item.changeId` 규칙을 유지하므로 `serverId`가 있는 항목은 `serverId`로, 없는 항목은 `changeId`로 매칭한다.
- **E-6 (빈 배열 · 미존재 ID)**: `event.payload.ids` / `event.payload.items`가 비어 있거나 `state.items`에 일치 항목이 없으면 `removePreview`를 호출하지 않는다.
- **E-7 (`change:applied`·`change:skipped` 내 중복 ID)**: `reducer.ts:209-224`는 `new Map(event.payload.items.map((item) => [item.id, item]))`로 `id`당 마지막 항목 기준 처리하지만, 일반 정상 페이로드에서 `items`의 `(id, tabId)`는 고유하다. 단, 동일 이벤트에 같은 `id`가 중복 전달되어 동일 `(changeId, tabId)`로 `removePreview`가 중복 호출될 여지가 있더라도 `PREVIEW_REMOVE_ITEM`은 멱등 동작이다(필요 시 `reducer.ts` 기준과 정합 유지).

## 8. 수용 기준 (AC-n)
- **AC-1 (`change:applied` 타 탭 격리)**: `change:applied` 이벤트에 `tabId`가 지정된 경우, 불일치 탭 항목에는 `PREVIEW_REMOVE_ITEM`이 전송되지 않고 일치 탭 항목에만 전송된다.
- **AC-2 (`change:skipped` 항목별 타 탭 격리)**: `change:skipped` 이벤트의 각 `skipped` 항목에 `tabId`가 지정된 경우, 불일치 탭 항목에는 `PREVIEW_REMOVE_ITEM`이 전송되지 않고 일치 탭 항목에만 전송된다.
- **AC-3 (다중 탭 동일 ID · `tabId: undefined` 전수 매칭 일치)**: 동일 `id`가 2개 이상 탭에 존재할 때, ① `tabId` 지정 시 해당 탭 항목에만 `PREVIEW_REMOVE_ITEM`이 호출되고 ② `tabId: undefined` 시 일치하는 모든 탭 항목에 `PREVIEW_REMOVE_ITEM`이 호출되어 `reducer.ts` 동작과 일치한다.
- **AC-4 (회귀 없음 및 비대상 경로 무변경)**: `sync/resolved` 및 기존 `effects.test.ts` 테스트 케이스 전체가 통과하며 `reducer.ts` 변경 diff가 0줄이다.
- **AC-5 (검증 명령 전체 통과)**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check`가 모두 종료 코드 `0`으로 통과한다.

## 9. 가정과 리스크
- **가정**:
  - `packages/extension/lib/edit-store/reducer.ts:108-109`(`matches`), `111-131`(`mapIds`), `201-224`(`change:applied`·`change:skipped`)가 최종 기준 동작이며 본 작업 중 변경되지 않는다.
  - `provider.tsx:99-105`의 `dispatch` 실행 순서(`effects.handle(action)` → `applyAction(action)`)가 유지되므로 `effects.ts`는 상태 전이 직전의 `state.items`를 읽는다.
- **결정 및 폐기 대안**:
  - **D-01**: INBOX 승격 — IDEA 1건 = 1 intent로 생성(근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음).
  - **설계 선택(폐기 대안)**: `findById(state, id, tabId)`로 `.find`만 확장하는 대안은 `tabId: undefined` + 다중 탭 동일 ID 시 첫 1건만 제거되어 `reducer.ts` 전체 순회와 불일치하므로 기각하고, `matches` + 전체 순회(`filter` / `for`) 방식을 채택한다.
- **리스크**:
  - **R-1 (`sync/resolved` 오수정 리스크)**: `findById` 시그니처를 임의 변경하면 `sync/resolved`(`effects.ts:186`, `192`, `198`)에 불필요한 영향이 생길 수 있다 → `findById`는 그대로 두고 별도 `matches` / `findMatching` 헬퍼를 도입해 격리한다.
  - **R-2 (`reducer.ts`와의 `matches` 중복 유지보수)**: `effects.ts`와 `reducer.ts`가 `idOf`와 `matches`를 각각 보유한다 → `Surgical Changes`(NFR-1) 원칙에 따라 `reducer.ts` 무변경을 우선하며 향후 공통 헬퍼 추출이 필요하면 별도 리팩토링으로 다룬다.

### 인계 충실성 대조표 (맥락 인벤토리 11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (`IDEA-20261206-184011`, `docs/intent/_ideas/INBOX.md`, `INT-20261204-014557`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (`effects.ts` `tabId` 필터 미대조, 다중 탭 사용자 프리뷰 오제거 불일치) | §1·§2·§3 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (`effects.ts` `change:applied`·`change:skipped` 프리뷰 제거를 `reducer.ts` `tabId` 필터 대조와 일치화) | §4(FR-1~3)·§8(AC-1~3) | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (`effects.ts`, `reducer.ts`, `INT-20261204-014557`) + `zAgent-researcher` 실측 라인 | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`AGENTS.md §3 Surgical Changes`, `§4.5 *.test.ts(x)`, `§4.7 pnpm --filter <pkg> test`, `UTF-8 No BOM·LF`) | §5·§7 | §4·§5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (INBOX 승격 1건 = 1 intent, 폐기 대안 없음) | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`reducer.ts` 기준 동작, `reducer.ts` 변경 범위 밖) | §2·§9 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` + `reducer.ts` `matches` 기준(`.find` 단일 반환 기각) | §6·§7·§9 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (승격 시점 `2026-12-06` 미커밋 `edit-store` 항목 → 최신 작업 트리 깨끗함, 커밋 `a864f82`·`90663a3`·`bdd564c`) | §1·§5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`- 없음`), `## 제약` | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (미커밋 반영 여부 확인 → `spec.md`·`plan.md` 산출 → `effects.ts` 일치화 및 다중 탭 단위 테스트 추가) | §1·§9(모의 독해) | §3·§6 | 통과 |

- **모의 독해 판정 (새 세션 복원)**: 통과 — 새 세션이 `intent.md`나 이전 대화 없이 `spec.md`·`plan.md`만 읽어도 수정 대상(`effects.ts:165-179`, `effects.test.ts`), 기준 동작(`reducer.ts:108-109`, `111-131`, `201-224`), 제외 범위(`sync/resolved`, `reducer.ts`), 검증 명령(`pnpm --filter @csspicker/extension test` 등) 및 §A 게이트 조건까지 누락 없이 즉시 구현·검증 가능하다.

## 10. 미해결 질문 (Open questions)
- 없음
