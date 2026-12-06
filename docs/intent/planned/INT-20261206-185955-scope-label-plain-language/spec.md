# Spec: scope 선택·영향 인스턴스 확인·skip 사유 라벨 문구 쉬운 말 개편
- Intent: [INT-20261206-185955](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- **원 요구·출처**: `"[IDEA-20261206-010025] scope 선택·영향 인스턴스 확인 문구를 CSS 비전문가용 쉬운 말로 개편(\"이 버튼만 / 같은 버튼 전부\" 등) — 관련: INT-20261206-005538"` (출처: `docs/intent/_ideas/INBOX.md` `IDEA-20261206-010025`, 승격 `2026-12-06`).
- **목적**: Extension 사이드패널의 scope 선택 UI(`ScopeSelector`), 영향 인스턴스 확인 UI(`ScopeSelector` 배너·`InstanceImpactBadge`), 큐 행 skip 사유 표시 라벨(`StatusBadge`, D-02)에 노출되는 개발자·CSS 전문 용어(`instance`, `JSX 호출부`, `component`, `slotSelector`, `영향 인스턴스`, `실패:`)를 CSS 비전문가도 즉시 이해할 수 있는 쉬운 말로 개편한다.
- **배경 및 인계**: 관련 intent `INT-20261206-005538`(자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용)이 위임한 `StatusBadge.tsx` `"실패:"` 라벨 개편을 D-02로 통합 수용했다. 본 명세·계획 산출 후 `§10` 미해결 질문 3건을 HITL(`z_skill_grill_me`)로 확정한 뒤 구현에 착수한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  1. `packages/extension/components/ScopeSelector.tsx`: legend, `fiberMissingReason`, 3종 옵션(`instance`·`component`·`slot`) 라벨·위치·설명(`normal`/`fiberMissing`/`slotAvailable`/`!slotAvailable`), `instanceCount >= 2` 영향 안내 배너 문구 개편.
  2. `packages/extension/components/InstanceImpactBadge.tsx`: 영향 개수 배지 및 확인 체크박스 라벨 문구 개편.
  3. `packages/extension/components/StatusBadge.tsx`: `status === 'skipped' && skipReason !== undefined` 시 표시되는 `"실패:"` 앞 라벨 문구 개편(`skipReason` 원문은 무가공 유지).
  4. (Q2 확정 시 포함) 보조 문구 통일: `packages/extension/components/QueueItemRow.tsx:73,84-85`(scope 표시·권장 안내) 및 `packages/extension/lib/edit-store/selectors.ts:28,47`(전송 차단 사유·`selectImpact` 라벨).
  5. 위 변경에 대응하는 `packages/extension` 단위 테스트 단언 갱신(`ScopeSelector.test.tsx`, `InstanceImpactBadge.test.tsx`, `EditPanel.test.tsx`, `StatusBadge.test.tsx`, Q2 확정 시 `QueueItemRow.test.tsx`, `selectors.test.ts`).
- **Out-of-scope**:
  1. scope 동작·계약(`ChangeScope` 값 `'instance' | 'component' | 'slot'`, 영향 인스턴스 계산 로직, 전송 차단 조건) 변경.
  2. `packages/shared`, `packages/daemon`, `packages/mcp-server`, `e2e/` 수정.
  3. `packages/extension/components/QueueItemRow.tsx`의 `summaryOf(item)` 수정(`INT-20261206-005538` 수정 예정 영역 — 충돌 회피).
  4. `packages/extension/components/StatusBadge.tsx:15-21` 상태 배지 라벨(`초안`·`대기`·`반영 중`·`반영 완료`·`건너뜀`) 변경.
  5. `skipReason` 원문 문자열의 번역·치환·절단·가공.

## 3. 영향 시스템 · 모듈 · 데이터
- **대상 패키지**: `packages/extension` (단일 패키지)
- **핵심 UI 컴포넌트 (실존 `경로:라인` — `zAgent-researcher` ±0행 검증 완료)**:
  - `packages/extension/components/ScopeSelector.tsx:6-14` (`Props`: `value: ChangeScope`, `onChange`, `slotSelector: string`, `instanceCount: number | null`, `instanceCountTruncated?: boolean`, `fiberMissing?: boolean`)
  - `packages/extension/components/ScopeSelector.tsx:34` (`fiberMissingReason`)
  - `packages/extension/components/ScopeSelector.tsx:36-66` (옵션 3종 정의: `instance` `:37-45`, `component` `:46-54`, `slot` `:55-65`)
  - `packages/extension/components/ScopeSelector.tsx:70` (`<legend>적용 범위</legend>`)
  - `packages/extension/components/ScopeSelector.tsx:71-98` (옵션 렌더링, 비활성 `title` 툴팁 `:76`·`:85`, `{label} · {place}` `:89-92`, `[overflow-wrap:anywhere]` `:93`)
  - `packages/extension/components/ScopeSelector.tsx:99-111` (`data-instance-impact="true"` 배너: 제목 `:101-104`, 안내 `:105-109`)
  - `packages/extension/components/InstanceImpactBadge.tsx:1-42` (`instanceCount === null || instanceCount < 2` 시 `null` 반환 `:17-19`, `suffix` `:20`, `data-instance-badge="true"` `:24-27`, 체크박스 라벨 `:35-38`)
  - `packages/extension/components/StatusBadge.tsx:3` (주석: `// FR-07·§6.6 — 큐 상태 라벨과 실패/경고 배지. skipReason 은 가공 없이 원문을 표시한다.`)
  - `packages/extension/components/StatusBadge.tsx:15-21` (상태 라벨 맵 — `:20` `skipped: '건너뜀'`), `:45-49` (`data-skip-reason="true"` 배지 — intent 인용 `:45-47`은 삼항 시작~텍스트 라인 기준이며 닫는 태그가 `:48-49`)
- **호출부 및 보조 문구 위치**:
  - `packages/extension/entrypoints/sidepanel/App.tsx:1161-1168` (`<ScopeSelector>` 호출부; 참고: `activeLayer?.name`은 `:1108-1111`에 존재하나 미전달)
  - `packages/extension/components/EditPanel.tsx:172-181` (`<InstanceImpactBadge>` 호출부), `:202-206` (`전송 불가: {blockReason}` 출력)
  - `packages/extension/components/QueueItemRow.tsx:62-69` (`<StatusBadge>` 단독 호출부: `:63` `status={item.status}`, `:64` `skipReason: item.skipReason`), `:72-80` (`:73` `scope: {item.reactTarget.scope}`, `:74-79` `· 정의 위치: <code>{item.definitionLocationText}</code>`), `:82-87` (`:84-85` 권장 안내), `:112-121` (`<InstanceImpactBadge>` 호출부)
  - `packages/extension/lib/edit-store/selectors.ts:18-31` (`selectSendBlockReason`, `:27-29` 확인 필요 문구), `:41-48` (`selectImpact`, `:47` 라벨 — 컴포넌트 호출처 없음, `selectors.test.ts` 검증)
- **기존 테스트 단언 위치**:
  - `packages/extension/components/ScopeSelector.test.tsx:20-22,42,60-62,75,86,105-106,109-131` (긴 `slotSelector` `[overflow-wrap:anywhere]` 회귀 포함)
  - `packages/extension/components/InstanceImpactBadge.test.tsx:37-38,54`
  - `packages/extension/components/EditPanel.test.tsx:124`
  - `packages/extension/components/StatusBadge.test.tsx:16,27`
  - `packages/extension/components/QueueItemRow.test.tsx:96,133`
  - `packages/extension/lib/edit-store/selectors.test.ts:98-101`
  - `packages/extension/entrypoints/sidepanel/App.test.tsx:211-219` (scope 라벨 단언 없음)
  - `e2e/`: UI 표시 문구 단언 0건(스키마 `scope` 값·MCP `skipReason`만 단언)
- **공유 계약·공통 자산 (불변 참조)**:
  - `packages/shared/src/schemas/source-location.ts:5,23` (`ChangeScopeSchema = z.enum(['instance', 'component', 'slot'])` — 불변)
  - `packages/shared/src/schemas/react-target.ts:5-31` (`ComponentNode`, `CodeFingerprint`의 `jsxTagHint?: string` — `packages/extension/lib/fingerprint/collect-fingerprint.ts:79`, `ReactTarget`)
  - `docs/code-asset-index/COMPONENTS.md` (2026-12-04 23:34:41, 202건; UI Components 섹션 `:13-15` 비어 있음, `ReactTarget` `:216`, `ChangeScope` `:218`, `ChangeStatus` `:219` 등재)

## 4. 기능 요구사항 (FR-n)
- **FR-1 (scope 선택 옵션 쉬운 말 개편)**: `ScopeSelector.tsx`의 legend(`:70`), `fiberMissingReason`(`:34`), 3종 옵션(`instance` `:37-45`, `component` `:46-54`, `slot` `:55-65`)의 `label`·`place`·`description`(정상·`fiberMissing`·`slotAvailable`·`!slotAvailable`)과 비활성 `title` 툴팁(`:76`, `:85`)을 CSS 비전문가용 쉬운 말로 교체한다. `slotAvailable` 설명에는 `${slotSelector}` 값을 유지하고 `:93`의 `[overflow-wrap:anywhere]` 클래스를 보존한다.
- **FR-2 (ScopeSelector 영향 인스턴스 배너 쉬운 말 개편)**: `ScopeSelector.tsx:99-111`(`data-instance-impact="true"`, 조건 `instanceCount !== null && instanceCount >= 2`)의 제목(`:101-104`)과 안내 문구(`:105-109`)를 쉬운 말로 교체하며, `{instanceCount}`와 `{instanceCountTruncated ? '개 이상' : '개'}` 수량 표기를 유지한다.
- **FR-3 (InstanceImpactBadge 쉬운 말 개편)**: `InstanceImpactBadge.tsx:24-27`(`data-instance-badge="true"`)의 배지 문구와 `:35-38` 확인 체크박스 라벨을 쉬운 말로 교체한다. `instanceCount === null || instanceCount < 2` 시 `null` 반환(`:17-19`) 및 `suffix` 규칙(`:20`)은 유지한다.
- **FR-4 (StatusBadge skip 사유 라벨 개편)**: `StatusBadge.tsx:45-49`(`data-skip-reason="true"`)의 `"실패:"` 앞 라벨을 쉬운 말(§10 Q3 확정 문구)로 교체하되 `{skipReason}` 원문은 가공 없이 그대로 출력한다. `:15-21` 상태 라벨 맵과 `:3` 주석의 원문 보존 원칙을 유지한다.
- **FR-5 (보조 문구 일관화 — Q2 확정 시 적용)**: Q2에서 일괄 통일이 선택되면 `QueueItemRow.tsx:73`(scope 표시), `QueueItemRow.tsx:84-85`(권장 안내), `selectors.ts:28`(전송 차단 사유 → `EditPanel.tsx:202-206`), `selectors.ts:47`(`selectImpact`)의 문구를 FR-1~FR-3과 동일한 쉬운 말 용어로 통일한다. `QueueItemRow.tsx`의 `summaryOf(item)`은 수정하지 않는다.
- **FR-6 (단위 테스트 동기화 및 회귀 방지)**: 변경된 모든 문구에 맞춰 `packages/extension` 내 단위 테스트 단언(`ScopeSelector.test.tsx`, `InstanceImpactBadge.test.tsx`, `EditPanel.test.tsx`, `StatusBadge.test.tsx`, Q2 포함 시 `QueueItemRow.test.tsx`, `selectors.test.ts`)을 갱신하고, 긴 `slotSelector`의 `[overflow-wrap:anywhere]` 회귀 테스트(`ScopeSelector.test.tsx:109-131`)와 `data-*`·`input[value]` 불변 단언을 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (Surgical Changes)**: `AGENTS.md §3`에 따라 요청된 UI 표시 문구 및 해당 단위 테스트 범위만 최소 수정하고 무관한 코드·스타일·설정을 변경하지 않는다.
- **NFR-2 (계약·식별자 불변)**: `ChangeScopeSchema` 값(`'instance' | 'component' | 'slot'`), `input[value="instance"|"component"|"slot"]`, `data-scope-option`, `data-instance-impact`, `data-instance-badge`, `data-skip-reason` 속성은 일절 변경하지 않는다.
- **NFR-3 (레이아웃·줄바꿈 안전성)**: 좁은 Extension 사이드패널에서 긴 `slotSelector`가 오버플로되지 않도록 `ScopeSelector.tsx:93`의 `[overflow-wrap:anywhere]`를 보존한다.
- **NFR-4 (명명·테스트·인코딩 규약)**: `AGENTS.md §2`·`§4.4`·`§4.5`에 따라 UTF-8(No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기, React 컴포넌트 `PascalCase.tsx`, named export, 대상 옆 `*.test.ts(x)` 규칙을 준수한다.
- **NFR-5 (검증 범위)**: `AGENTS.md §4.7` 단일 패키지 수정 기준 `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build` 및 루트 `pnpm lint`, `pnpm format:check`를 통과한다.
- **NFR-6 (환경·재현)**: `intent.md` `- 환경·재현: (해당 사항 없음)`. 별도 외부 인프라 없이 로컬 `vitest`·`tsc`·`wxt build`·`oxlint`·`oxfmt`로 검증한다.

## 6. 인터페이스 · 데이터 스키마
- **[확정] 공유 계약 불변**: `packages/shared/src/schemas/source-location.ts:5,23`의 `ChangeScopeSchema = z.enum(['instance', 'component', 'slot'])` 및 `ReactTarget` 스키마는 변경하지 않는다.
- **[확정] DOM 테스트 훅·값 불변**: `data-scope-option`, `data-instance-impact`, `data-instance-badge`, `data-skip-reason`, 라디오 `input[value="instance"|"component"|"slot"]` 불변.
- **[확정] `skipReason` 원문 보존**: `StatusBadge.tsx:45-49`는 앞 라벨만 변경하며 `{skipReason}` 문자열은 가공·번역·절단 없이 그대로 렌더링한다.
- **[초안: Q1 확정 전] 컴포넌트 Props**: Q1에서 `(A) 범용 쉬운 말 고정`이 확정되면 `<ScopeSelector>`·`<InstanceImpactBadge>`·`<StatusBadge>`의 Props 인터페이스는 무변경이다. `(B) 동적 보간` 선택 시에만 `<ScopeSelector>`에 선택 prop(예: `targetLabel?: string`)을 추가한다.
- **[초안: Q1~Q3 확정 전] 쉬운 말 문구 대응표 (범용 고정 초안)**:

| 위치 (`경로:라인`) | 현행 문구 | 제안 초안 (범용 쉬운 말) | 비고 |
| :--- | :--- | :--- | :--- |
| `ScopeSelector.tsx:70` | `적용 범위` | `어디까지 바꿀까요?` | legend |
| `ScopeSelector.tsx:34` | `React Fiber를 찾지 못해 컴포넌트 편집을 사용할 수 없습니다` | `이 화면에서는 컴포넌트 정보를 찾을 수 없어 직접 CSS 입력만 사용할 수 있어요` | `fiberMissingReason` |
| `ScopeSelector.tsx:39-40` | `instance` · `JSX 호출부` | `이 요소만` · `현재 선택한 자리` | `:89-92` `{label} · {place}` |
| `ScopeSelector.tsx:41-43` (정상) | `이 호출부(reactTarget.location)의 JSX 위치를 수정합니다.` | `지금 선택한 이 자리의 스타일만 바꿉니다.` | `instance` 설명 |
| `ScopeSelector.tsx:41-43` (`fiberMissing`) | `React Fiber가 없어 instance JSX 위치도 확인할 수 없습니다 — Raw CSS만 사용할 수 있습니다.` | `컴포넌트 정보를 찾을 수 없어 이 자리만 따로 수정할 수 없어요 — 직접 CSS 입력만 사용할 수 있어요.` | `instance` 비활성 설명·툴팁 |
| `ScopeSelector.tsx:48-49` | `component` · `컴포넌트 정의 파일` | `같은 컴포넌트 전부` · `원본 컴포넌트` | `:89-92` `{label} · {place}` |
| `ScopeSelector.tsx:50-52` (정상) | `정의 파일을 수정해 이 컴포넌트의 모든 사용처에 반영됩니다.` | `원본 컴포넌트를 수정해 화면의 같은 요소 전체에 반영됩니다.` | `component` 설명 |
| `ScopeSelector.tsx:57-58` | `slot` · `slotSelector 내부 대상` | `안쪽 세부 영역` · `내부 요소` | `:89-92` `{label} · {place}` |
| `ScopeSelector.tsx:59-63` (`slotAvailable`) | `` `정의 파일 내부 대상(${slotSelector})을 수정합니다.` `` | `` `원본 컴포넌트 안쪽의 특정 영역(${slotSelector})만 수정합니다.` `` | `:93` `[overflow-wrap:anywhere]` 유지 |
| `ScopeSelector.tsx:59-63` (`!slotAvailable`) | `선택한 요소에 내부 슬롯 셀렉터가 없어 사용할 수 없습니다.` | `선택한 요소에는 따로 지정할 안쪽 영역이 없어 사용할 수 없어요.` | `slot` 비활성 설명·툴팁 |
| `ScopeSelector.tsx:101-104` | `영향 인스턴스: {instanceCount}{suffix}` | `함께 바뀌는 요소: {instanceCount}{suffix}` | `data-instance-impact="true"` |
| `ScopeSelector.tsx:105-109` | `이 호출부의 모든 반복 인스턴스({instanceCount}{suffix})에 반영됩니다 — 특정 행만 바꾸려면 메모(note)에 의도를 적어 주세요.` | `같은 자리에서 반복 표시되는 {instanceCount}{suffix} 요소에 모두 반영됩니다 — 특정 항목만 바꾸려면 메모에 의도를 적어 주세요.` | 반복 인스턴스 안내 |
| `InstanceImpactBadge.tsx:24-27` | `영향 인스턴스: {instanceCount}{suffix}` | `함께 바뀌는 요소: {instanceCount}{suffix}` | `data-instance-badge="true"` |
| `InstanceImpactBadge.tsx:35-38` | `영향 인스턴스 {instanceCount}{suffix}에 반영될 수 있음을 확인` | `같은 요소 {instanceCount}{suffix}에 함께 반영될 수 있음을 확인했어요` | 확인 체크박스 라벨 |
| `StatusBadge.tsx:45-49` | `실패: {skipReason}` | `적용 안 됨: {skipReason}` | Q3 확정 대상, 원문 무가공 |
| `QueueItemRow.tsx:73` (Q2 조건부) | `scope: {item.reactTarget.scope}` | `범위: {scopeLabel}` (`이 요소만` / `같은 컴포넌트 전부` / `안쪽 세부 영역`) | Q2 (A) 선택 시 |
| `QueueItemRow.tsx:84-85` (Q2 조건부) | `에이전트가 위치 검증 실패로 skipped 처리할 수 있습니다 — instance로 다시 보내는 것을 권장합니다.` | `위치를 확인하지 못해 적용이 건너뛰어질 수 있어요 — '이 요소만' 범위로 다시 보내는 것을 권장합니다.` | Q2 (A) 선택 시 |
| `selectors.ts:28` (Q2 조건부) | `영향 인스턴스 확인이 필요합니다` | `함께 바뀌는 요소 확인 체크가 필요합니다` | Q2 (A) 선택 시 (`EditPanel.tsx:202-206` 노출) |
| `selectors.ts:47` (Q2 조건부) | `` `영향 인스턴스: ${item.instanceCount}${suffix}` `` | `` `함께 바뀌는 요소: ${item.instanceCount}${suffix}` `` | Q2 (A) 선택 시 (`selectImpact`) |

## 7. 예외 · 엣지 케이스
- **E-1 (비버튼 요소 선택)**: `div`·`span`·`p`·카드·입력창 등 버튼이 아닌 요소를 선택했을 때 `"이 버튼만"`으로 하드코딩되어 있으면 오안내가 발생한다(Q1에서 범용 쉬운 말 고정 또는 안전한 동적 보간으로 해소).
- **E-2 (`fiberMissing === true`)**: React Fiber가 없는 페이지/요소에서 3종 옵션이 모두 비활성화되며, `title` 툴팁(`ScopeSelector.tsx:76,85`)과 설명 문구 모두 쉬운 말로 표시되고 클릭 불가 동작은 유지된다.
- **E-3 (`slotSelector === ''` 또는 공백)**: `!slotAvailable` 상태에서 `slot` 옵션만 비활성화되고 쉬운 말 사유가 설명·`title` 툴팁에 표시된다.
- **E-4 (긴 `slotSelector`)**: 공백 없는 긴 CSS 셀렉터가 들어와도 `ScopeSelector.tsx:93`의 `[overflow-wrap:anywhere]`로 줄바꿈이 유지된다.
- **E-5 (`instanceCount < 2` 또는 `null`, `instanceCountTruncated === true`)**: `instanceCount === null || instanceCount < 2`일 때 `ScopeSelector` 영향 배너와 `InstanceImpactBadge`는 렌더링되지 않는다(`null`). `instanceCountTruncated === true`일 때는 `개 이상` 접미사를 유지한다.
- **E-6 (`status === 'skipped'` + `skipReason` 유무)**: `skipReason !== undefined`일 때만 `data-skip-reason="true"` 배지가 렌더링되며, `skipReason` 원문(영문·한글·특수문자·코드 경로 포함)은 가공 없이 그대로 표시된다. `skipReason === undefined`이면 배지를 렌더링하지 않는다.
- **E-7 (`INT-20261206-005538` 병행 충돌)**: `QueueItemRow.tsx`의 `summaryOf(item)`은 `INT-20261206-005538`이 수정 예정이므로 본 작업에서 건드리지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1 (`ScopeSelector.test.tsx`)**: 3종 옵션(`instance`·`component`·`slot`)의 확정된 쉬운 말 라벨·위치·설명(정상·`fiberMissing`·`slotAvailable`·`!slotAvailable`), legend, 영향 배너(`instanceCount >= 2` 및 `instanceCountTruncated`)가 렌더링됨을 단언하고, 기존 긴 `slotSelector` `[overflow-wrap:anywhere]` 회귀 단언(`:109-131`)과 `input[value]`·`data-scope-option`·`data-instance-impact` 속성이 통과한다.
- **AC-2 (`InstanceImpactBadge.test.tsx` · `EditPanel.test.tsx`)**: `instanceCount >= 2` 시 확정된 쉬운 말 배지·체크박스 라벨이 표시되고(`data-instance-badge="true"` 유지), `instanceCount < 2`/`null` 시 `null` 반환 및 체크박스 토글 동작이 유지된다.
- **AC-3 (`StatusBadge.test.tsx`)**: `status === 'skipped'` + `skipReason` 전달 시 `"실패:"` 대신 Q3 확정 라벨과 함께 `skipReason` 원문이 가공 없이 출력됨(`data-skip-reason="true"` 유지)을 단언하고, 상태 라벨(`건너뜀` 등)은 현행 유지됨을 확인한다.
- **AC-4 (보조 문구 — Q2 확정 시)**: Q2 (A) 선택 시 `QueueItemRow.test.tsx`와 `selectors.test.ts`, `EditPanel.test.tsx`에서 통일된 쉬운 말 문구(`QueueItemRow.tsx:73,84-85`, `selectors.ts:28,47`)가 단언 통과하며 `summaryOf(item)` 동작은 무변경이다. Q2 (B) 선택 시 기존 테스트가 그대로 통과한다.
- **AC-5 (계약·E2E 무영향)**: `packages/shared/src/schemas/source-location.ts:5,23` 무변경 및 `git diff`가 `packages/extension/` 내 대상 파일에 한정된다.
- **AC-6 (정적·테스트·빌드 검증)**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check` 전부 Exit 0.

## 9. 가정과 리스크
- **D-01 (intent)**: INBOX 승격 — `IDEA` 1건 = 1 intent로 생성(근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` 원칙 / 폐기 대안: 없음).
- **D-02 (intent)**: 범위에 skip 사유 표시 라벨(`"실패:"` — `StatusBadge.tsx:45-47`, 실제 `:45-49`) 쉬운 말 개편 추가(근거: 2026-12-06 planned 교차 검토 반영·사용자 승인, `INT-20261206-005538` 위임분 누락 보완 / 폐기 대안: `005538` 범위로 환원).
- **A-1 (가정)**: `ScopeSelector.tsx`와 `QueueItemRow.tsx`(Q2 (A) 선택 시)에서 동일한 scope 쉬운 말 라벨을 쓸 경우, `packages/extension` 내부에 작은 라벨 맵(예: `SCOPE_LABELS` 상수)을 공유해 드리프트를 방지할 수 있다(`packages/shared`에는 UI 한국어 문구를 두지 않음).
- **A-2 (가정)**: `App.test.tsx:211-219` 및 `e2e/`에는 UI 표시 문구 단언이 없어(researcher 확인) 수정 불필요.
- **A-3 (가정)**: `INT-20261206-005538`과의 `QueueItemRow.tsx` 병행 작업은 수정 라인(`summaryOf` vs `:73,84-85`)이 분리되어 있어 충돌 없이 병합 가능.
- **R-1 (리스크, 오안내)**: IDEA 예시(`"이 버튼만 / 같은 버튼 전부"`)를 그대로 하드코딩하면 비버튼 요소(`div`·`span`·카드 등)에서 오안내 발생 → Q1에서 범용 쉬운 말 고정(권장) 또는 동적 보간으로 확정.
- **R-2 (리스크, 용어 불일치)**: `ScopeSelector`/`InstanceImpactBadge`만 바꾸고 `QueueItemRow.tsx:73,84-85`·`selectors.ts:28,47`를 그대로 두면 같은 화면 안에서 `"이 요소만"`과 `"instance"`, `"함께 바뀌는 요소"`와 `"영향 인스턴스"`가 혼용됨 → Q2에서 일괄 통일 여부 확정.
- **R-3 (리스크, 레이아웃)**: 한국어 문구가 길어져 좁은 사이드패널에서 줄바꿈이 깨질 수 있음 → 간결한 문구 채택 및 `ScopeSelector.tsx:93` `[overflow-wrap:anywhere]` 보존.
- **정정 메모**: `intent.md` 인용 `StatusBadge.tsx:45-47`은 삼항 시작~텍스트 라인 기준이며 실제 JSX 닫는 태그 포함 범위는 `StatusBadge.tsx:45-49`임(researcher ±0행 실측).
- **모의 독해**: 새 세션이 본 `spec.md`·`plan.md`만으로 `§10` Q1~Q3 확정 후 수정 대상 파일·정확한 라인(`ScopeSelector.tsx`, `InstanceImpactBadge.tsx`, `StatusBadge.tsx`, 조건부 `QueueItemRow.tsx`·`selectors.ts`), 불변 계약(`data-*`·`input[value]`·`ChangeScope`·`[overflow-wrap:anywhere]`·`skipReason` 원문), 테스트 파일 및 검증 명령을 추가 조사 없이 실행 가능 — 통과.

### 인계 충실성 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 | §2 Step 0 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~6·§8 AC-1~6 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 …` + `- 참조:` | §3 (±0행 재실존) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-1~6·§6·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 D-01·D-02 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:` 폐기 대안·원 요구 예시 | §6 대응표·§7 E-1·§9 R-1 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (`해당 사항 없음`) | §5 NFR-6 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`없음`)·코드 조사 후 확정 필요 3건 | §6 [초안]·§9 A-1~3·§10 Q1~3 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 통과 |

## 10. 미해결 질문 (Open questions)
- [x] **Q1. scope 선택 문구의 요소 지칭 방식 (범용 고정 vs 동적 보간)**: IDEA 원문 예시(`"이 버튼만 / 같은 버튼 전부"`)의 `"버튼"`을 임의 요소(`div`·`span`·카드 등)에 하드코딩하면 오안내가 발생합니다. 어느 방식으로 확정할까요? — **(A, 권장)** 범용 쉬운 말 고정(`"이 요소만"` / `"같은 컴포넌트 전부"` / `"안쪽 세부 영역"`, `<ScopeSelector>` props 무변경) / **(B)** `activeLayer?.name` 또는 `jsxTagHint`를 `<ScopeSelector>` prop으로 전달해 동적 보간(미확인 시 `"요소"` 폴백). → 답변: (A) 범용 쉬운 말 고정("이 요소만" / "같은 컴포넌트 전부" / "안쪽 세부 영역", ScopeSelector props 무변경) (2026-12-06)
- [x] **Q2. 보조 문구(`QueueItemRow.tsx:73,84-85`·`selectors.ts:28,47`) 동시 개편 포함 여부**: 핵심 3개 컴포넌트(`ScopeSelector.tsx`, `InstanceImpactBadge.tsx`, `StatusBadge.tsx`) 외에 큐 행의 `scope: {item.reactTarget.scope}`(`:73`), 권장 안내(`:84-85`, `instance로 다시 보내는 것을 권장합니다`), 전송 차단 사유(`selectors.ts:28`, `'영향 인스턴스 확인이 필요합니다'`), 미사용 셀렉터(`selectors.ts:47`)도 함께 개편할까요? — **(A, 권장)** 보조 문구까지 일괄 쉬운 말로 통일(`QueueItemRow.tsx` `summaryOf`는 `005538` 충돌 회피를 위해 무변경) / **(B)** 핵심 3개 컴포넌트만 개편하고 `QueueItemRow.tsx`·`selectors.ts`는 현행 유지. → 답변: (A) 보조 문구까지 일괄 쉬운 말로 통일(QueueItemRow.tsx :73, :84-85 및 selectors.ts :28, :47 포함, summaryOf 무변경) (2026-12-06)
- [x] **Q3. `StatusBadge.tsx:45-49` skip 사유 표시 라벨 문구 선택**: 현행 `실패: {skipReason}`의 앞 라벨(`skipReason` 원문은 무가공 유지)을 어떤 쉬운 말로 바꿀까요? — **(A, 권장)** `적용 안 됨: {skipReason}` / **(B)** `건너뛴 이유: {skipReason}` / **(C)** `사유: {skipReason}`. → 답변: (A) 적용 안 됨: {skipReason} (2026-12-06)
