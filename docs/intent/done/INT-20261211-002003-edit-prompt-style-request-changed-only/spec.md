# Spec: Edit 모드 생성 프롬프트에 자연어 스타일 요청 반영 + 변경된 컨트롤만 출력
- Intent: [INT-20261211-002003](intent.md) | Status: planned | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T00:20:03+09:00

## 1. 개요
- **원 요구**: "내가 스타일 변경 요청하면 프롬프트가 바뀌어야 하잖아.. 저렇게 고정되면 안되잖아" (출처: 대화 요청 2026-12-11).
- **문제**:
  - 문제1 — 편집 탭 "스타일 변경 요청(자연어)"에 "배경색 토마토로"를 입력해도 "생성된 프롬프트"가 바뀌지 않는다. `packages/extension/components/EditPanel.tsx:84-92`가 `editPromptOf(target, item.baseline, item.edits)`만 호출하고 `item.styleRequest`는 `:119-122` `StyleRequestInput`(`value={item.styleRequest ?? ''}`)에만 쓰인다. `lib/plain-controls/generate-edit-prompt.ts:37-39` `EditPromptInput`에는 `groups`만 있고, `:137-138` `groups.length === 0 → ''`가 컨트롤 0건이면 요청까지 소멸시킨다(store 반영 자체는 정상 — `lib/edit-store/types.ts:42`, `components/QueueItemRow.tsx:35` "스타일 요청:").
  - 문제2 — 변경하지 않은 컨트롤의 현재값(margin-bottom: 0px "필드 간격", margin-top: 0px "링크 상단 여백")이 "다음과 같이 조정해줘" 지시 아래 나열돼 변경 지시로 오인된다. `generate-edit-prompt.ts:110-134` `editPromptGroupsOf`가 `lib/plain-controls/derive.ts:146-160` `plainValuesOf` 중 value !== null 전부를 수록하고(`:119`), `derive.ts:40-41` `isPlainControlMatched`는 baseline 속성 존재만으로 노출한다.
- **제안 결과**: 요청 입력 즉시 프롬프트에 `■ 스타일 변경 요청(자연어)` 블록 반영(순서 intro → 요청 → 그룹 → 제약), 요청이 있을 때 제약에 1줄 추가, 그룹은 변경된 컨트롤만, 변경 0건·요청 없음일 때만 미렌더, note는 계속 미포함.
- **인계 지시**: 본 spec·plan 산출 후 구현(예상 Tier 2). `INT-20261211-002004`(Playground 제거)는 본 intent 완료 후 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/extension/lib/plain-controls/generate-edit-prompt.ts` — `EditPromptInput.styleRequest` 수용, 요청 블록·제약 1줄, `editPromptGroupsOf`/`editPromptOf` 변경분 한정 시그니처.
- `packages/extension/lib/plain-controls/generate-edit-prompt.test.ts` — 기존 케이스 기대값 유지·조정, 신규 6건.
- `packages/extension/components/EditPanel.tsx` — `item.changes`·`item.styleRequest`를 프롬프트 생성에 전달(`:84`).
- `packages/extension/components/EditPanel.test.tsx` — `:178-198` 기대값 갱신(intent 표기 `:178-197`), styleRequest 반영·note 미포함 단언 신규.
- `e2e/tests/ui/edit-plain-controls.spec.ts` — `:84-85` 편집 전 프롬프트 visible 단언을 hidden으로 갱신, 요청 입력 반영 단언(선택).
### Out-of-scope
- 패딩 rem "rem 단위로 지정되어 직접 조정할 수 없습니다"·모서리 "값을 숫자로 해석할 수 없어" 안내(`derive.ts:59-72`, 의도된 동작).
- 프롬프트 파일 경로의 Vite dev URL·`?t=` HMR 쿼리 정규화.
- `packages/shared` 계약·`mcp-server`·데몬 변경, `EditPromptPreview`·`derive.ts`·`draft-patch`·`PlainControlsSection` 변경.
- note(참고 메모)의 프롬프트 포함(D-04).
- done intent `INT-20261210-222226` 문서(intent·spec·plan·result) 수정.
- Playground 제거(`INT-20261211-002004` 소관).

## 3. 영향 시스템 · 모듈 · 데이터
경로 기준: 별도 표기 없으면 `packages/extension/`.

| 경로 | 확인된 사실(`경로:라인` ±0) | 변경 성격 |
| :--- | :--- | :--- |
| `lib/plain-controls/generate-edit-prompt.ts` | `:4` `sanitizeSegment` import(정의 `lib/playground/generate-prompt.ts:17`, `PROMPT_FIELD_MAX=120` `:14`) / `:17-21` `EditPromptLine` / `:23-26` `EditPromptGroup` / `:28-35` `EditPromptTarget` / `:37-39` `EditPromptInput`(groups만) / `:85-94` `introOf`(`:93` "스타일을 다음과 같이 조정해줘.") / `:96-104` `constraintsBlockOf`(`:98` `'■ 제약'`, `:103` 기존 동작 유지 문구) / `:110-134` `editPromptGroupsOf(baseline, edits?)` — `:116` `PLAYGROUND_TARGET_GROUPS` 순회, `:118` `plainValuesOf`, `:119` `if (plain.value === null \|\| seen.has(plain.property))` / `:136-154` `generateEditPrompt`, `:137-138` groups 0건 → `''`, `:151` 조립 join / `:157-161` `editPromptOf` | 수정 |
| `components/EditPanel.tsx` | `:8` `editPromptOf` import / `:84-92` `editPromptOf(target, item.baseline, item.edits)`(styleRequest 미전달) / `:119-122` `StyleRequestInput` / `:213` `<EditPromptPreview value={prompt} />` | 수정 |
| `components/EditPromptPreview.tsx` | `:20-21` `value === ''`이면 `null`(블록 숨김) | 무변경(재사용) |
| `lib/plain-controls/derive.ts` | `:25` `UNPARSABLE_REASON` / `:40-41` `isPlainControlMatched` / `:44-55` `plainRawValueOf` / `:68` 단위 미지원 안내 / `:146-160` `plainValuesOf` | 무변경 |
| `lib/edit-store/types.ts` | `:36` `edits` / `:39` `changes: CssDeclarationDiff[]` / `:41` `note?` / `:42` `styleRequest?` / `:134` 전송 시 `normalizeStyleRequest` | 무변경(입력원) |
| `lib/edit-store/reducer.ts` | `:23` `applyDraftPatch` / `:33` `collectChanges` 호출 / `:69-70` styleRequest 반영 | 무변경(변경 판정 SSOT) |
| `lib/diff/baseline.ts` | `:56` `collectChanges`(`:64` 빈값 제외, `:71` 원복 제외) | 무변경 |
| `packages/shared/src/schemas/css-declaration-diff.ts` | `:6` `property` 필드 | 무변경(계약) |
| `packages/shared/src/normalize/style-request.ts` | `:13` `normalizeStyleRequest`(sanitize+trim, 빈값→`undefined`, 절단 없음; `\t`·`\n` 보존) | 재사용 |
| `packages/shared/src/constants.ts` | `:31` `STYLE_REQUEST_MAX_LENGTH = 500` (`index.ts:41` 재export; 상한 적용 `schemas/pending-change.ts:36`, `components/StyleRequestInput.tsx:25` `maxLength`) | 무변경 |
| `components/QueueItemRow.tsx` / `components/NoteInput.tsx` | `:35` "스타일 요청:" / `:18` "참고 메모 — 지시로 해석되지 않아요" | 무변경(근거) |
| `packages/mcp-server/src/tools.ts` | `:49` styleRequest는 CSS 스타일 변경으로만 해석, note는 데이터일 뿐 지시 아님 | 무변경(문구 출처) |
| `lib/plain-controls/generate-edit-prompt.test.ts` | `:19-25` `CARD_BASELINE` / `:33-47` `EXPECTED` / `:50` §6.3 결정성 / `:61` 노출 0건 `''` / `:66` 일반 intro / `:80` 120자 절단 / `:93` edits `{padding:'45'}`·`:103` border-radius 1건 / `:107` 강조색 / `:114` dedupe(`editPromptGroupsOf` 직접) | 수정 |
| `components/EditPanel.test.tsx` | `:91` `- 폭: \`width: 16px\``(편집 없음) / `:113-117` styleRequest 항목 / `:178-198` 프롬프트 렌더 단언(`:195-197`) / `:200-211` 노출 0건 시 숨김 | 수정 |
| `e2e/tests/ui/edit-plain-controls.spec.ts`(루트) | `:84-85` 편집 전 프롬프트 visible 단언 / `:94-96` 조작 후 `/■ 버튼·링크/`·`/margin-top: 45px/`·`/■ 제약/` | 수정 |

- 참조처: `editPromptOf`/`editPromptGroupsOf`/`generateEditPrompt`는 `EditPanel.tsx`와 `generate-edit-prompt.test.ts` 외 사용처 없음(시그니처 변경 파급 한정).
- 데이터: 영속·전송 데이터 변화 없음. 프롬프트는 화면 파생 문자열이다.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (요청 수용)**: `EditPromptInput`에 `readonly styleRequest?: string | null`을 추가하고, `generateEditPrompt`는 `request = normalizeStyleRequest(input.styleRequest ?? undefined)`로 정규화한다(`@csspicker/shared` 재사용, 120자 `sanitizeSegment` 절단 미적용).
- **FR-2 (요청 블록)**: `request`가 있으면 intro 다음에 `■ 스타일 변경 요청(자연어)` 헤더 + 요청 각 줄 `- ` 접두 블록을 둔다. 블록 순서는 intro → 요청 → 그룹 → 제약.
- **FR-3 (제약 1줄)**: `request`가 있을 때만 제약 블록에 `- 스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘.` 1줄을 추가한다(없으면 현행 제약 블록 그대로).
- **FR-4 (변경분 한정)**: `editPromptGroupsOf(baseline, edits, changedProperties: ReadonlySet<string>)`는 `:119` 조건에 `!changedProperties.has(plain.property)`를 추가해 미변경·원복 컨트롤을 제외한다(`seen` dedupe 유지). 변경 판정 SSOT는 `item.changes`(`collectChanges` 결과)이며 프롬프트 모듈에서 baseline 비교로 별도 판정하지 않는다.
- **FR-5 (렌더 조건)**: groups 0건 **그리고** `request` 없음일 때만 `''`을 반환한다(→ `EditPromptPreview` 숨김). 요청만 있으면 intro + 요청 + 제약으로 렌더한다.
- **FR-6 (호출부)**: `editPromptOf(target, baseline, edits, extra: { changedProperties; styleRequest? })`로 바꾸고, `EditPanel.tsx:84`는 `editPromptOf(target, item.baseline, item.edits, { changedProperties: new Set(item.changes.map((c) => c.property)), styleRequest: item.styleRequest ?? null })`로 호출한다. note(`item.note`)는 전달·포함하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (순수·결정성)**: 프롬프트 생성은 순수 함수이며 동일 입력에 동일 출력, 블록 구분 `\n\n`·블록 내부 `\n`·후행 개행 없음(현행 §6.3 포맷 규약 유지).
- **NFR-2 (계약 불변)**: `packages/shared` 계약 변경 0건, 다른 패키지에서 계약 타입 재정의 금지(`AGENTS.md §4-2`). `import type`·`as const` 규약 준수(`§4-3`).
- **NFR-3 (상한)**: 요청 길이 상한은 기존 `STYLE_REQUEST_MAX_LENGTH` 500(입력 `maxLength`·스키마)에 맡기고 프롬프트에서 추가 절단하지 않는다.
- **NFR-4 (환경·재현)**: localhost:5173 Vite 앱, ZBCButton(`src/components/ZBCButton.tsx:161:25`) 선택 후 편집 탭 요청 입력 "배경색 토마토로" → 수정 전 생성된 프롬프트 불변(재현), 수정 후 요청 블록 표시. 검증 명령: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`.

## 6. 인터페이스 · 데이터 스키마
### 6.1 시그니처 (확정)
```ts
export type EditPromptInput = EditPromptTarget & {
  readonly groups: readonly EditPromptGroup[];
  readonly styleRequest?: string | null;
};

export const editPromptGroupsOf = (
  baseline: Baseline,
  edits: DraftPatch['edits'] | undefined,
  changedProperties: ReadonlySet<string>,
): readonly EditPromptGroup[];

export const editPromptOf = (
  target: EditPromptTarget,
  baseline: Baseline,
  edits: DraftPatch['edits'] | undefined,
  extra: { readonly changedProperties: ReadonlySet<string>; readonly styleRequest?: string | null },
): string;
```
- `normalizeStyleRequest`는 `@csspicker/shared`에서 import한다(`packages/shared/src/index.ts:41` 재export).

### 6.2 출력 포맷 (확정)
```text
<intro>                                   ← introOf (:85-94)

■ 스타일 변경 요청(자연어)                  ← request 있을 때만
- <요청 1행>
- <요청 2행>

■ <그룹 헤딩>                               ← 변경된 컨트롤이 있는 그룹만
- <라벨>: `<property>: <value>`

■ 제약
- 변경은 ... 범위로 한정해줘.
- 공용 컴포넌트·전역 테마 토큰 계약을 ...
- 기존 동작과 위에 적지 않은 다른 속성 값은 그대로 유지해줘.
- 스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘.   ← request 있을 때만, 마지막 줄
```
- 요청 줄 분할(세부 확정 — 본 spec): 정규화된 `request`를 `\n`으로 나누고 각 줄을 trim, 빈 줄은 생략, 각 줄 앞에 `- `를 붙인다(`normalizeStyleRequest`는 `\n`을 보존하고 `\r`은 제거).
- 예시(요청만, 변경 0건, `fileName: 'src/App.tsx'`, `componentName: 'LoginCard'`, 요청 "배경색 토마토로"):
```text
src/App.tsx의 `LoginCard` 요소 스타일을 다음과 같이 조정해줘.

■ 스타일 변경 요청(자연어)
- 배경색 토마토로

■ 제약
- 변경은 src/App.tsx 와 해당 화면의 스타일 파일 범위로 한정해줘.
- 공용 컴포넌트·전역 테마 토큰 계약을 바꿔야 하면 영향 범위(다른 화면 동작)를 먼저 설명하고 승인을 받아줘.
- 기존 동작과 위에 적지 않은 다른 속성 값은 그대로 유지해줘.
- 스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘.
```

### 6.3 무변경 계약
- `EditPromptPreview`(`value === ''` → null), `derive.ts`, `draft-patch`, `PlainControlsSection`, `packages/shared` 스키마·상수.

## 7. 예외 · 엣지 케이스
- **E-1 공백·null 요청**: `styleRequest`가 `null`/`undefined`/공백·제어문자만이면 `request = undefined` → 요청 블록·제약 추가 줄 없음. 변경도 0건이면 `''`(미렌더).
- **E-2 원복**: 컨트롤 값을 baseline과 같게 되돌리면 `collectChanges`가 원복 제외(`lib/diff/baseline.ts:71`) → `item.changes`에서 빠져 해당 라인 사라짐.
- **E-3 빈 값 편집**: 값 비움은 `collectChanges` 빈값 제외(`baseline.ts:64`) → 라인 없음.
- **E-4 dedupe**: 같은 속성이 여러 그룹에 걸쳐도(border-radius·width) 변경된 경우 앞 그룹 1회만(`seen` 유지).
- **E-5 속성명 정합**: `changedProperties`는 `item.changes[].property`(`css-declaration-diff.ts:6`) 집합이며 `plain.property`와 문자열 일치로만 판정한다. 컨트롤이 쓰는 속성과 `plain.property`가 다르면 라인이 누락될 수 있다 — 구현·테스트에서 shadow·border·전체 폭 컨트롤 변경 시 라인 출력 여부를 확인한다(§9 R-3).
- **E-6 긴 요청**: 최대 500자 요청도 절단 없이 그대로 수록(120자 `sanitizeSegment` 미적용).
- **E-7 note**: note가 있어도 프롬프트에 포함하지 않는다(`NoteInput.tsx:18`).
- **E-8 Raw CSS·pseudoState**: Raw CSS 입력·상태 선택은 본 변경 범위 밖이며 프롬프트 반영 규칙은 현행 유지(해당 사항 없음).

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1·2·3·5)**: 변경 0건 + 요청 "배경색 토마토로" → 결과가 §6.2 예시 문자열과 정확히 일치한다.
- **AC-2 (FR-2·4)**: 변경 1건(`padding` 45) + 요청 → 블록 순서가 intro → `■ 스타일 변경 요청(자연어)` → 그룹 → `■ 제약`이며 제약 마지막 줄이 요청 해석 문구다.
- **AC-3 (FR-4)**: `CARD_BASELINE` + 빈 `changedProperties` + 요청 없음 → `''`. 변경된 속성만 그룹에 나열되고 미변경 컨트롤(예: margin-bottom 0px, margin-top 0px)은 출력되지 않는다.
- **AC-4 (E-1)**: `styleRequest`가 `'   '`·`null`이고 변경 0건 → `''`; 변경 1건이면 요청 블록·요청 해석 제약 줄이 없다.
- **AC-5 (E-2)**: 편집 후 원복으로 `item.changes`가 비면 프롬프트에서 해당 라인이 사라지고(요청 없으면 `EditPromptPreview` 미렌더).
- **AC-6 (NFR-1·NFR-3)**: 동일 입력 2회 호출 결과 동일, 후행 개행 없음, 200자 이상 요청이 절단 없이 수록.
- **AC-7 (FR-6)**: `EditPanel` 렌더 시 `item.styleRequest`가 있으면 `textarea[aria-label="생성 프롬프트"]`에 `■ 스타일 변경 요청(자연어)`와 요청 문구가 포함되고, `item.note` 문구는 포함되지 않는다. 변경 0건·요청 없음이면 textarea가 없다.
- **AC-8 (e2e)**: `e2e/tests/ui/edit-plain-controls.spec.ts`에서 편집 전 프롬프트는 hidden, 슬라이더 조작 후 `/■ 버튼·링크/`·`/margin-top: 45px/`·`/■ 제약/` 포함.
- **AC-9 (검증 명령)**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check` Exit 0(`pnpm test:e2e`는 환경 가용 시).

## 9. 가정과 리스크
### 결정 반영 (intent D-n)
- D-01: 분해 — 본 intent는 그룹 1/2(프롬프트 요청 반영·변경분 한정), Playground 제거는 `INT-20261211-002004` / 폐기 대안: 단일 intent 병합.
- D-02: done spec SD-4("프롬프트는 노출된 컨트롤 전체의 유효값을 나열한다(변경분 한정 아님)", `docs/intent/done/INT-20261210-222226-edit-mode-plain-language-controls/spec.md` §1 SD-4)를 폐기하고 변경된 컨트롤만 나열 / 폐기 대안: "■ 현재 값(참고, 변경 아님)" 블록 분리, 요청 블록만 추가하고 SD-4 유지.
- D-03: 요청 블록 추가·순서 intro → 요청 → 그룹 → 제약·제약 1줄(문구 출처 `packages/mcp-server/src/tools.ts:49`) / 폐기 대안: 요청을 Pending 표시에만 유지.
- D-04: note 미포함(`NoteInput.tsx:18`) / 폐기 대안: note 블록 추가.
- D-05: 변경 0건·요청 없음만 미렌더(원인 `generate-edit-prompt.ts:137`) / 폐기 대안: 현행 유지.
### 가정
- A-1: `item.changes`는 `applyDraftPatch`(`reducer.ts:23`)에서 `collectChanges`(`:33`)로 항상 최신화되며 렌더 시점에 신뢰 가능하다.
- A-2: 이 intent가 이전 done intent `INT-20261210-222226` spec SD-4·§6.3(편집 없는 baseline 전체 결정성 예시)·§7 첫 행을 **대체**한다. done 문서는 수정하지 않는다(종결 기록 보존).
### 리스크
- R-1: 복사 1회로 요소 스타일 전체를 재현하던 성질 상실 — 사용자 수용(D-02).
- R-2: 편집 전 프롬프트 소멸로 기존 단언이 깨진다 — `generate-edit-prompt.test.ts:50`·`:93`, `EditPanel.test.tsx:178-198`, `e2e/tests/ui/edit-plain-controls.spec.ts:84-85` 갱신 필요(plan Step 2·4·5).
- R-3: 컨트롤이 기록하는 속성명과 `plain.property` 불일치 시 변경 라인 누락(E-5) — 구현 시 shadow·border·폭 컨트롤 변경 케이스로 확인, 불일치 발견 시 설계 회귀(`zAgent-code-planner`).
- R-4: 사용자 자연어가 프롬프트에 그대로 들어감 — 지시 해석 범위는 제약 줄로 CSS 스타일 한정, sanitize는 `normalizeStyleRequest` 재사용.

### 11범주 인계 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 통과(researcher ±0 확인분만 인용) |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01`~`D-05` | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `D-n` 폐기 대안 | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5(NFR-4)·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 통과 |

- 모의 독해: 새 세션이 본 spec §4·§6(시그니처·포맷)과 plan §2(파일별 Step·검증 명령)만으로 구현·테스트 갱신·검증을 수행할 수 있다 — 통과.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
