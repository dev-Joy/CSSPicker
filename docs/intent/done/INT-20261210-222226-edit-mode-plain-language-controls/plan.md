# Plan: Edit 모드 CSS 속성명 행을 쉬운말 묶음 컨트롤로 교체하고 생성된 프롬프트·복사 제공
- Intent: [INT-20261210-222226](intent.md) | Tier: 3 | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T22:25:20+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **판정: Tier 3 (Strict)** — 자동 판정 근거:
  1. **다중 모듈 UI 재구성**: `components/EditPanel.tsx` 본문 구조 변경(쉬운말 섹션 삽입 + `AdvancedOptions` 내부 선언 행 루프 `EditPanel.tsx:163-193` 제거) + `AdvancedOptions` 소비 구조 변경.
  2. **신규 모듈·컴포넌트 다수**: `lib/plain-controls/`(catalog·derive·draft-patch·generate-edit-prompt) 4파일 + `PlainControlsSection`·`EditPromptPreview`·`use-clipboard-copy` 등 신규 컴포넌트/훅 3파일 이상.
  3. **신규 프롬프트 생성기**: `generateEditPrompt` 신규(결정성·후행 개행 없음·120자 sanitize 요구) + `PlaygroundPanel` 복사 로직 리팩터.
  4. **기존 테스트 7종 이상 갱신**: `EditPanel.test.tsx`, `App.test.tsx`(모드 전환 보존 확인), `PlaygroundPanel.test.tsx`, `e2e/tests/ui/slider-segment.spec.ts`(대체), `e2e/tests/ui/style-request.spec.ts`(유지 확인), `e2e/tests/ui/playground-prompt.spec.ts`(회귀 확인), `docs/code-asset-index/COMPONENTS.md`(자산 등재).
  5. **변경 파일 수**: `packages/extension` 내 신규 9 + 수정 4 + 대체 1 = 14파일(5개 초과).
- **교차 검증(구현·검증 단계 확인 항목)**: `zAgent-code-tester`가 실제 diff로 ① 신규 파일 수 ② `packages/shared` diff 0건 ③ 삭제 파일 유무를 확인하고, 범위가 확장되면 Tier 3를 유지한 채 Step을 추가한다(하향 불가).
- **설계 생략 불가**: Tier 3이므로 `zAgent-code-planner` 설계·교차 검증 필수.

## 2. 실행 순서 (Steps)
> 각 Step은 원자 커밋 단위이며, 실패·중단 시 `git checkout -- <경로>`(또는 신규 파일 `rm`)로 해당 Step만 되돌린다. `packages/shared`는 어떤 Step에서도 수정하지 않는다.

### Step-1 컨트롤 카탈로그
- **파일**: 신규 `packages/extension/lib/plain-controls/catalog.ts`, 신규 `packages/extension/lib/plain-controls/catalog.test.ts`
- **내용**: spec §6.1 표를 `as const satisfies Readonly<Record<PlainControlKey, PlainControlSpec>>`로 옮긴다. 라벨·범위·그림자 값은 `lib/playground/catalog.ts`(`:14-19`, `:60-70`, `:73-89`, `:92-104`)에서 import해 재사용하고 중복 문자열을 만들지 않는다. 그룹 타입은 `lib/playground/types.ts:10-11`의 `PlaygroundTargetGroup`을 import한다.
- **검증**: `pnpm --filter @csspicker/extension test -- plain-controls/catalog` (12키 누락·중복 0건, 라벨/범위 동일성 단언).
- **롤백**: 신규 2파일 삭제.

### Step-2 baseline 파생
- **파일**: 신규 `packages/extension/lib/plain-controls/derive.ts`, 신규 `derive.test.ts`
- **내용**: `groupMatchCountsOf`(그룹별 매칭 컨트롤 수), `activeGroupOf`(최다 매칭, 동률 시 card→field→action), `plainValuesOf`(유효값·`fallback`·`unsupportedReason`). 값 파싱은 `lib/diff/units.ts`의 `parseNumeric`, 그림자 역산은 `lib/playground/catalog.ts:152-174` `shadowLevelOf`, baseline 타입은 `lib/diff/baseline.ts:12-19`를 재사용한다.
- **검증**: `plain-controls/derive` 단위 테스트 — `border-radius`만 있는 요소 → card 모서리 1건, `width`+`padding` → card 2건, `%` 값 → `unsupportedReason` 비-null, 빈 baseline → `activeGroupOf === null`.
- **롤백**: 신규 2파일 삭제.

### Step-3 `DraftPatch` 변환
- **파일**: 신규 `packages/extension/lib/plain-controls/draft-patch.ts`, 신규 `draft-patch.test.ts`
- **내용**: spec §6.4 표대로 `edits`/`units`를 만든다. 대상 속성 선택은 SD-3(baseline 존재 속성 우선, 없으면 후보 1순위). 강조색은 `lib/playground/hue-to-hex.ts`의 `hueToHex` 재사용. 반환 타입은 `lib/edit-store/types.ts`의 `DraftPatch`를 import(type-only).
- **검증**: 단위 테스트 — `border-radius` 존재 시 동일 속성 키, longhand만 존재 시 longhand 키, `units`는 px 컨트롤에만 존재.
- **롤백**: 신규 2파일 삭제.

### Step-4 프롬프트 생성기
- **파일**: 신규 `packages/extension/lib/plain-controls/generate-edit-prompt.ts`, 신규 `generate-edit-prompt.test.ts`
- **내용**: spec §6.3 포맷. `sanitizeSegment`·`PROMPT_FIELD_MAX`(`lib/playground/generate-prompt.ts:14-26`), `SHADOW_VALUE_OF`(`catalog.ts:14-19`), 그룹 한글 라벨은 `catalog.ts:28-35` 톤을 재사용하되 `generatePrompt`(`:88`)는 **수정하지 않는다**(D-04·SD-5). 블록 구분 `\n\n`, 후행 개행 없음.
- **검증**: `generate-edit-prompt` 단위 테스트 — 결정성(2회 호출 동일), 후행 개행 없음, `border-radius: 20px`·`box-shadow: 0 20px 48px -8px rgba(15,23,42,0.22)` 포함, 121자 컴포넌트명 절단, 빈 그룹 시 블록 생략.
- **롤백**: 신규 2파일 삭제.

### Step-5 복사 훅 공유
- **파일**: 신규 `packages/extension/components/use-clipboard-copy.ts`, 수정 `packages/extension/components/PlaygroundPanel.tsx`
- **내용**: `writeText → 성공/실패 notice → 실패 시 focus+select` 흐름을 훅으로 추출하고 `PlaygroundPanel.handleCopy`(`:272-286`)를 훅 호출로 치환한다. 문구·폴백 동작은 그대로 유지한다.
- **검증**: `pnpm --filter @csspicker/extension test -- PlaygroundPanel` 통과(복사 성공/실패 문구·`select()` 호출 단언 유지), `pnpm --filter @csspicker/extension typecheck`.
- **롤백**: `git checkout -- packages/extension/components/PlaygroundPanel.tsx` + 신규 훅 삭제.

### Step-6 프롬프트 미리보기 컴포넌트
- **파일**: 신규 `packages/extension/components/EditPromptPreview.tsx`, 신규 `EditPromptPreview.test.tsx`
- **내용**: `value: string`·`onNotice: (message: string) => void` props. `readOnly` textarea(`aria-label="생성 프롬프트"`, `rows={14}`) + `프롬프트 복사` 버튼, Step-5 훅 사용. 빈 문자열이면 렌더하지 않는다(§7).
- **검증**: 단위 테스트 — aria-label 존재, 클릭 시 `navigator.clipboard.writeText` 1회, 실패 시 textarea 선택.
- **롤백**: 신규 2파일 삭제.

### Step-7 컨트롤 섹션 컴포넌트
- **파일**: 신규 `packages/extension/components/PlainControlsSection.tsx`, 신규 `PlainControlsSection.test.tsx`
- **내용**: props `item: EditItem`·`onChange: (patch: DraftPatch) => void`. 내부에서 Step-1~3을 조합해 그룹 탭(`role="group"`·`aria-label="쉬운말 스타일"`, 탭 버튼 `aria-pressed`)과 컨트롤을 렌더한다. 수치는 `PlaygroundNumberField`(`:8-18`), 그림자·테두리·전체 폭은 `KeywordSegment`(`:3-17`)를 재사용한다. 빈 상태 문구는 spec §7 표 첫 행.
- **검증**: 단위 테스트 — 그룹 탭 전환 시 컨트롤 집합 변경, 슬라이더/세그먼트 조작 시 기대 `DraftPatch`, `%` 값 비활성 + 사유 노출.
- **롤백**: 신규 2파일 삭제.

### Step-8 EditPanel 개편(핵심)
- **파일**: 수정 `packages/extension/components/EditPanel.tsx`, 수정 `packages/extension/components/EditPanel.test.tsx`
- **내용**: ① 본문 순서를 `헤더 → PlainControlsSection → StyleRequestInput → NoteInput → AdvancedOptions(상태·토큰 힌트·hoverPin·RawCss) → InstanceImpactBadge → 프리뷰/전송 → EditPromptPreview`로 재배치. ② `AdvancedOptions` 내부 `item.baseline.entries()` 루프(`:163-193`)와 `DeclarationRow` import, 미사용 `unitOf` 제거. ③ `generateEditPrompt`로 프롬프트를 계산(파일=`item.reactTarget.location.file`, 컴포넌트명=chain leaf, 라벨=`selectionLabel`)해 `EditPromptPreview`에 전달. ④ `RawCssInput`(`:195`)·`StyleRequestInput`(`:108-111`)·pseudoState·hoverPin 유지, `EditPanelProps` 시그니처 불변(→ `App.tsx` 무변경 확인).
- **검증**: `EditPanel.test.tsx` 갱신 — 선언 행/`data-property` 단언 제거, 쉬운말 섹션·프롬프트 블록 단언 추가, 기존 전송 차단·토큰 힌트·advanced 접힘(T1~T8)은 유지. `rg -n "data-property|DeclarationRow" packages/extension/components/EditPanel.tsx` → 0건.
- **롤백**: `git checkout -- packages/extension/components/EditPanel.tsx packages/extension/components/EditPanel.test.tsx`.

### Step-9 단위 테스트·회귀 정리
- **파일**: 수정 `packages/extension/entrypoints/sidepanel/App.test.tsx`(필요 시), 수정 `packages/extension/components/EditPanel.test.tsx`
- **내용**: `App.test.tsx:715` 모드 전환(AC-1)이 쉬운말 섹션 추가 후에도 통과하는지 확인하고, Edit 트리 보존 단언만 최소 보정한다. `DeclarationRow.test.tsx`·`ValueSlider.test.tsx`·`UnitSelect.test.tsx`는 컴포넌트 존치(SD-6)로 **수정하지 않는다**.
- **검증**: `pnpm --filter @csspicker/extension test` 전체 통과.
- **롤백**: 해당 테스트 파일 `git checkout`.

### Step-10 E2E 재작성
- **파일**: 신규 `e2e/tests/ui/edit-plain-controls.spec.ts`, 삭제 `e2e/tests/ui/slider-segment.spec.ts`
- **내용**: 기존 Edit 행 기반 시나리오(`slider-segment.spec.ts:203-350`, `:353-386`)를 쉬운말 컨트롤 기준으로 대체한다 — ① 슬라이더 조작 → 프리뷰 computed 변화 + 큐 행 수 불변 ② 전송 시 최종값 1건 ③ 그림자 세그먼트 → `box-shadow` 반영 ④ 프롬프트 텍스트 갱신 + 복사 성공. `style-request.spec.ts`·`playground-prompt.spec.ts`는 손대지 않는다.
- **검증**: `pnpm test:e2e:core`(또는 대상 spec 지정 실행) 통과, 콘솔 에러 0건.
- **롤백**: 신규 spec 삭제 + `git checkout -- e2e/tests/ui/slider-segment.spec.ts`.

### Step-11 자산 인덱스·최종 검증
- **파일**: 수정 `docs/code-asset-index/COMPONENTS.md`
- **내용**: 신규 자산(`PlainControlsSection`·`EditPromptPreview`·`useClipboardCopy`·`generateEditPrompt`·`plain-controls` 유틸) 등재, `DeclarationRow`/`UnitSelect`/`ValueSlider`는 "Edit 모드 미사용" 표기.
- **검증**: `pnpm lint`(oxlint+invariants+verify-docs), `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm test:e2e` 최종 1회.
- **롤백**: `git checkout -- docs/code-asset-index/COMPONENTS.md`.

## 3. Intent 태스크 매핑
- `intent.md`의 현재 태스크는 `- [ ] T-01 [P2] (착수 시 분해 예정)` 단일이다(파일 본문 변경 금지 — 이 계획에서는 분해안만 제시).

| intent 태스크(제안) | 우선순위 | plan Step | 완료 기준 |
| :--- | :--- | :--- | :--- |
| T-01 쉬운말 컨트롤 카탈로그·파생·`DraftPatch` 변환 | P2 | Step-1~3 | `plain-controls` 단위 테스트 3종 통과 |
| T-02 생성 프롬프트 생성기 | P2 | Step-4 | `generate-edit-prompt.test.ts` 통과(결정성·CSS 속성 포함) |
| T-03 복사 훅 공유 + 프롬프트 미리보기 | P2 | Step-5~6 | `PlaygroundPanel.test.tsx`·`EditPromptPreview.test.tsx` 통과 |
| T-04 EditPanel 개편(쉬운말 섹션·선언 행 제거) | P2 | Step-7~8 | `EditPanel.test.tsx` 통과, `data-property` 0건 |
| T-05 회귀 정리·E2E·인덱스·최종 검증 | P2 | Step-9~11 | 전체 `test`·`typecheck`·`lint`·`e2e` 통과 |
- 의존: T-02·T-03 ← T-04(프롬프트·복사 UI), T-04 ← T-01, T-05 ← T-01~T-04.

## 4. 검증 계획 (DoD)
- **게이트**: `게이트: 필수(하드) / 근거: ① Tier 3 / 방식: 2-pass`
- **완료 조건(Tier 3)**: 전체 빌드·정적 분석·테스트 통과 + F-E 브라우저 검증(콘솔 에러 0건, Edit 모드 정상 렌더).
| 검증 항목 | 명령 / 근거 | 통과 기준 |
| :--- | :--- | :--- |
| 단위·통합 | `pnpm --filter @csspicker/extension test` | 0 fail |
| 타입 | `pnpm --filter @csspicker/extension typecheck`(`wxt prepare && tsc --noEmit`, `packages/extension/package.json:9`) | exit 0 |
| 정적·문서 | `pnpm lint`(`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`, 루트 `package.json:11`) | exit 0 |
| 빌드 | `pnpm --filter @csspicker/extension build`(`wxt build && node scripts/verify-manifest.mjs`, `:8`) | exit 0 |
| 브라우저(E2E) | `pnpm test:e2e`(`playwright test`, 루트 `package.json:21`) — `edit-plain-controls.spec.ts`·`style-request.spec.ts`·`playground-prompt.spec.ts` | 전부 통과, 콘솔 에러 0 |
| 계약 불변 | `git diff --stat packages/shared` | 0파일 |
| 속성명 비노출 | `rg -n "data-property" packages/extension/components/EditPanel.tsx` | 0건 |
| 정합성 게이트 | `~/.zAgentSet/prompts/AGENTS.md §A` 3호 ① + 상시 2-pass(`zAgent-conformance-reviewer`) | `PASS`/`PASS_WITH_NOTES` |
- **브라우저 도구 우선순위**: `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright).
- **롤백 전략**: Step 단위 `git checkout -- <경로>`/신규 파일 삭제, 전체 실패 시 브랜치 단위 revert. `packages/shared`·`intent.md`는 어떤 경우에도 수정 대상이 아니다.

## 5. 리스크 · 파급
| 리스크 | 파급 범위 | 완화 |
| :--- | :--- | :--- |
| 그룹 판별 휴리스틱 오분류 | Edit 모드 라벨이 실제 역할과 불일치 | 매칭 0 그룹 비노출 + 탭 전환(spec §10 질문 1 확정 시 조정) |
| `border-radius`·`width` 중복 매핑 | 동일 속성 중복 조정 | 그룹 상호 배타 렌더(spec §6.1) |
| 기존 Edit 테스트/E2E 의존 | 회귀 실패 | Step-8·10에서 선언 행 단언을 쉬운말 단언으로 치환, `DeclarationRow.test.tsx`는 존치로 무영향 |
| Playground 복사 로직 리팩터 | Playground 회귀 | 동작 등가 치환 + `PlaygroundPanel.test.tsx`·`playground-prompt.spec.ts` |
| 미매핑 속성만 있는 요소 | 조정 수단이 원시 CSS/자연어뿐 | 빈 상태 안내문에 자연어 요청 우선 안내(D-02 준수) |
| `border: 1px solid` 색상 재설정 | 의도와 다른 테두리 색 | 프롬프트·spec §7에 명시, 후속 색상 컨트롤은 범위 밖 |
| `DeclarationRow`·`UnitSelect`·`ValueSlider` 미사용 잔존 | dead code | SD-6 유지, 후속 정리 intent 후보로 기록 |
| `packages/shared` 계약 유혹(예: 프롬프트 필드 추가) | 계약 변경·전 패키지 파급 | 계약 변경 0건 고정(spec §8 AC-8), 변경 필요 시 `INT-20261204-014556` spec §6 선갱신 규칙(AGENTS §4.2) |

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step-1 카탈로그 12키] --> B[Step-2 baseline 파생·그룹 결정]
  B --> C[Step-3 DraftPatch 변환]
  C --> D[Step-4 generateEditPrompt]
  D --> E[Step-5 복사 훅 공유]
  E --> F[Step-6 EditPromptPreview]
  C --> G[Step-7 PlainControlsSection]
  F --> H[Step-8 EditPanel 개편: 선언 행 제거·섹션 재배치]
  G --> H
  H --> I[Step-9 단위 테스트·회귀 정리]
  I --> J[Step-10 E2E 재작성]
  J --> K[Step-11 인덱스·최종 검증]
  K --> L{게이트 필수·하드 2-pass}
  L -- PASS/PASS_WITH_NOTES --> M[구현 완료 보고·done 전이 후보]
  L -- FAIL --> H
```
