# Plan: edit-store effects.ts change:applied·change:skipped 프리뷰 제거 tabId 필터 reducer.ts 일치화
- Intent: [INT-20261206-190004](intent.md) | Status: done | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:00:04+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 2 (Standard)**
- **근거**:
  - 변경 범위가 단일 패키지(`@csspicker/extension`) 내 단일 모듈(`packages/extension/lib/edit-store/`)의 2개 파일(`effects.ts`, `effects.test.ts`)로 국소적이다.
  - 비즈니스/상태 동기화 로직(`change:applied`·`change:skipped` 프리뷰 제거의 다중 탭 격리)을 수정하므로 단순 문구·주석 수준(Tier 1)을 초과하며, 단위 테스트 보강과 타겟 타입·린트 검증이 필요하다.
  - 공유 스키마(`packages/shared`), 공개 API, 배포·계약 자산 경로, 아키텍처 변경이나 브레이킹 체인지가 없어 Tier 3에 해당하지 않는다.

## 2. 실행 순서 (Steps)
> 전제: 승격 시점(`2026-12-06`) `intent.md`에 기록된 `edit-store` 미커밋 항목은 `git status --short` 출력 없음(최근 커밋 `a864f82`, `90663a3`, `bdd564c`)으로 이미 반영·정리 완료되었음을 확인함.

### Step 1. `effects.ts`에 `matches`·`findMatching` 헬퍼 추가 및 `change:applied`·`change:skipped` 반영
- **대상 파일**: `packages/extension/lib/edit-store/effects.ts` (`76-77`, `163-181`)
- **작업 내용**:
  - `reducer.ts:108-109`와 동일한 조건 `const matches = (item: EditItem, id: string, tabId: number | undefined): boolean => idOf(item) === id && (tabId === undefined || item.tabId === tabId);` 및 `findMatching(state, id, tabId)`(`state.items.filter(...)`)를 추가한다(기존 `findById`는 `sync/resolved`(`186`, `192`, `198`)용으로 무변경 유지).
  - `change:applied` (`165-171`): 각 `id`에 대해 `findMatching(state, id, event.payload.tabId)` 결과를 순회해 `removePreview(item.changeId, item.tabId)` 호출(FR-1, FR-3).
  - `change:skipped` (`172-179`): 각 `skipped`에 대해 `findMatching(state, skipped.id, skipped.tabId)` 결과를 순회해 `removePreview(item.changeId, item.tabId)` 호출(FR-2, FR-3).
- **검증**: `pnpm --filter @csspicker/extension typecheck`
- **롤백**: `git checkout -- packages/extension/lib/edit-store/effects.ts`

### Step 2. `effects.test.ts`에 다중 탭 `tabId` 필터 단위 테스트 추가
- **대상 파일**: `packages/extension/lib/edit-store/effects.test.ts` (`173-200` 인근)
- **작업 내용**:
  - 기존 `removes preview on applied/skipped WS events (FR-07)` 테스트를 보존한 채, `reducer.test.ts:117-162` 패턴에 맞춰 아래 테스트 케이스를 추가한다(FR-5):
    1. `change:applied`: `tabId` 불일치 타 탭 항목 무시 / 일치 탭 항목만 `PREVIEW_REMOVE_ITEM` 호출 (AC-1).
    2. `change:skipped`: 항목별 `tabId` 불일치 무시 / 일치 탭 항목만 `PREVIEW_REMOVE_ITEM` 호출 (AC-2).
    3. 동일 `id`가 여러 탭(`tabId: 101`, `102`)에 공존할 때 ① `tabId: 102` 지정 시 `102`만 제거 ② `tabId: undefined` 시 `101`·`102` 모두 제거 (`change:applied`·`change:skipped` 각각 검증, AC-3).
- **검증**: `pnpm --filter @csspicker/extension test`
- **롤백**: `git checkout -- packages/extension/lib/edit-store/effects.test.ts`

### Step 3. 패키지 및 저장소 정적 분석·포맷·회귀 검증
- **대상**: `@csspicker/extension` 패키지 및 저장소 루트 린트·포맷
- **작업 내용**:
  - `pnpm --filter @csspicker/extension test` (단위 테스트 전체)
  - `pnpm --filter @csspicker/extension typecheck` (`wxt prepare && tsc --noEmit`)
  - `pnpm lint` (`oxlint`)
  - `pnpm format:check` (`oxfmt`)
  - `git diff --stat`으로 `effects.ts`·`effects.test.ts` 2개 파일 외 무변경(`reducer.ts` diff 0줄) 확인(FR-4, AC-4, AC-5).
- **검증**: 위 4개 명령 모두 종료 코드 `0`
- **롤백**: 검증 실패 시 Step 1~2로 회귀해 수정

### Step 4. 정합성 검증 (`zAgent-conformance-reviewer`, 1-pass)
- **대상**: `intent.md`, `spec.md`, `plan.md`, 변경 diff, `zAgent-code-tester` 원시 출력
- **작업 내용**: FR-1~5 및 AC-1~5, `AGENTS.md` 컨벤션 준수 여부를 1-pass로 대조해 `PASS` 또는 비차단 근거 포함 `PASS_WITH_NOTES` 확보.
- **검증**: 정합성 리포트 `PASS` / `PASS_WITH_NOTES`
- **롤백**: `FAIL` 시 수정 루프(합산 상한 3회)로 회귀

## 3. Intent 태스크 매핑
| Intent 태스크 | 상태 | 대응 Step | 대응 FR / AC | 비고 |
| :--- | :---: | :--- | :--- | :--- |
| `T-01 [P2] effects.ts에 matches·findMatching 헬퍼 추가 및 change:applied·change:skipped tabId 필터 대조 적용` | `[x]` | Step 1 | FR-1~4 / AC-1~4 | `findById`·`sync/resolved` 무변경 유지 |
| `T-02 [P2] effects.test.ts에 다중 탭 tabId 필터 단위 테스트 추가` | `[x]` | Step 2 | FR-5 / AC-1~4 | 타 탭 무시·일치 탭·동일 ID 다중 탭·`tabId: undefined` |
| `T-03 [P2] @csspicker/extension test·typecheck 및 pnpm lint·pnpm format:check·diff 범위 검증` | `[x]` | Step 3 | FR-4 / AC-4~5 | `reducer.ts` diff 0줄 확인 포함 |
| `T-04 [P2] zAgent-conformance-reviewer 1-pass 정합성 검증 통과` | `[x]` | Step 4 | FR-1~5 / AC-1~5 | §A `조건부-실행` 1-pass |

## 4. 검증 계획 (DoD)
- **단위 테스트**: `pnpm --filter @csspicker/extension test` (`vitest run`, `packages/extension/package.json:10`) — 종료 코드 `0`, 신규 다중 탭 케이스 포함 전수 통과.
- **타입 체크**: `pnpm --filter @csspicker/extension typecheck` (`wxt prepare && tsc --noEmit`, `packages/extension/package.json:9`) — 종료 코드 `0`.
- **린트·포맷·인코딩**: `pnpm lint` (`package.json:11`), `pnpm format:check` (`package.json:15`) 종료 코드 `0`, UTF-8 No BOM·순수 LF 유지.
- **브라우저 검증**: 비대상(Tier 2 순수 store effect 단위 로직 수정, UI/DOM 렌더링 변경 없음).
- **정합성 게이트 (§A SSOT)**: `게이트: 조건부-실행 / 근거: ③ 요구 문서 연계 및 판정 항목(FR+AC) > 3건(FR 5건·AC 5건, 합계 10건) / 방식: 1-pass / 미검증: 해당 없음`

## 5. 리스크 · 파급
- **파급 범위**: `effects.ts`의 `ws/event` 내 `change:applied`·`change:skipped` 2개 분기만 영향. `provider.tsx:99-105`의 `dispatch` 및 `sendFeature`(`79-95`) 인터페이스 변경 없음.
- **핵심 리스크 및 완화**:
  - `sync/resolved`(`effects.ts:183-208`)가 `findById`를 사용 중이므로 `findById` 시그니처를 변경하지 않고 `matches` + `findMatching`을 별도 추가해 회귀를 차단한다.
  - `reducer.ts`는 기준 동작(범위 밖)이므로 수정하지 않으며, D-01(1 IDEA = 1 intent) 및 `AGENTS.md §3 Surgical Changes` 원칙을 준수한다.
  - `.find` 단일 반환 방식은 다중 탭 동일 ID + `tabId: undefined`에서 불일치를 유발하므로 기각하고 전체 순회로 구현한다.

## 6. 실행 흐름
```mermaid
flowchart LR
  S0["작업 트리 확인 완료 (git status clean)"] --> S1["Step 1: effects.ts matches·findMatching 적용"]
  S1 --> S2["Step 2: effects.test.ts 다중 탭 단위 테스트 추가"]
  S2 --> S3["Step 3: test · typecheck · lint · format:check"]
  S3 -->|Fail| S1
  S3 -->|Pass| S4["Step 4: zAgent-conformance-reviewer 1-pass"]
  S4 -->|FAIL| S1
  S4 -->|PASS| Done["완료 보고 및 결과 정리"]
```
