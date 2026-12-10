# Spec: SidePanel Playground 탭(모드) 제거
- Intent: [INT-20261211-002004](intent.md) | Status: planned | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T00:20:04+09:00

## 1. 개요
- 원 요구: "playground탭은 또 왜있는거야 불필요한거아니야?" (출처: 대화 요청 2026-12-11).
- 문제: SidePanel의 편집/Playground 모드 전환 중 Playground 모드(INT-20261209-152451 도입)는 INT-20261210-222226 편집 탭 쉬운말 컨트롤·생성 프롬프트와 기능 대부분이 겹친다(차이: 화면 단위·프리셋). 사용자는 두 탭 중 무엇을 쓸지 혼란을 겪고, 유지보수자는 중복 코드·테스트·E2E를 유지해야 한다.
- 목표: 모드 전환 UI와 Playground 전용 코드·테스트·E2E·`catalogComputed` 수집 경로를 제거하고, 편집 탭이 재사용하는 자산은 위치·이름 그대로 유지해 편집 탭 동작을 바꾸지 않는다.
- 결정 요약(상세 §9.1): D-02 Playground 모드 제거, D-03 INT-20261211-002003 완료 후 착수, S-1 `catalogComputed` 전면 제거, S-2 공유 자산 위치·이름 유지, S-3 `generatePrompt` 제거(단 `PROMPT_FIELD_MAX` 유지 — 재실존 확인으로 보정), S-4 App 모드 분기 평탄화.
- 인계 지시(intent): spec 단계 코드 조사로 제거 범위 확정(본 문서 §3) → 규칙 4 사전 승인 해당 여부를 plan에서 판정(plan §1). 사용자 결정(2026-12-11)에 따라 이번 세션은 spec/plan만 작성하고 구현(Stage 5)은 보류한다(§9.2, plan §2 Step 0).

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- SidePanel 모드 전환 UI(`aria-label="모드 전환"` group)·`PANEL_MODES`/`PanelMode`·mode state·`data-mode` 속성 제거, 편집 분기 무조건 렌더(S-4).
- Playground 전용 컴포넌트·lib 모듈·테스트·E2E 삭제(§3.2).
- `generate-prompt.ts`의 Playground 전용 `generatePrompt`와 그 비공개 헬퍼·테스트 제거(S-3).
- `catalogComputed` 수집·전송·파싱·상태 경로 전면 제거(S-1).
- Playground 언급 주석 정리(§3.4)·`docs/code-asset-index/COMPONENTS.md` 해당 행 갱신.
- `App.test.tsx` Playground 전용 테스트·스파이 제거 및 222227 AC-01 테스트의 Playground 클릭 제거.

### Out-of-scope
- 편집 탭 기능 변경·신규 프리셋 이관(intent 범위 밖). 생성 프롬프트 개선은 INT-20261211-002003 소관.
- `lib/playground/` 공유 모듈 4종·`PlaygroundNumberField`·`use-clipboard-copy`의 이전·리네이밍(S-2).
- 3D 레이어 뷰 섹션 변경(INT-20261210-235655 소관)·`PreviewEmulationToggle` 변경(INT-20261210-222227 소관).
- 이력 문서 수정: done intent `INT-20261209-152451` 문서, `CHANGELOG.md:108,129`, `VERSION_HISTORY.md:30,37`.
- 다른 intent 문서(222227·235655 spec 등) 수정 — 후속 정합 필요 사항은 plan §5에만 기록.
- `packages/shared`·`daemon`·`mcp-server` 변경(`catalogComputed` 참조 0건).

## 3. 영향 시스템 · 모듈 · 데이터
> 라인 번호는 2026-12-11 작업 트리 기준(재실존 ±0행 확인). (M) 표시는 INT-20261210-222227 미커밋 변경 파일로, 착수 시 드리프트 재확인 대상이다(plan Step 0).

### 3.1 수정 — 모드 전환 UI (`packages/extension/entrypoints/sidepanel/App.tsx`, M)
- `:66` `import { PlaygroundPanel } from '../../components/PlaygroundPanel';`
- `:73` JSDoc(`SidePanel 상단 모드 전환(기본 "편집")`), `:74-75` `PANEL_MODES = ['edit', 'playground'] as const`·`PanelMode`
- `:340` `const [mode, setMode] = useState<PanelMode>('edit');` (주의: `HoverPinMode` 관련 지역 변수 `mode`(`:105`, `:399`, `:1092` 등)는 별개로 유지)
- `:344-346` `catalogComputed` state
- `:759` `setCatalogComputed(parsed.value.catalogComputed ?? null);`
- `:1294` `<main ... data-mode={mode}>`
- `:1300-1306` `PreviewEmulationToggle` — 유지
- `:1308-1323` 모드 전환 group(`aria-label="모드 전환"`, `:1321` 라벨 `'편집' : 'Playground'`)
- `:1339-1345` `mode === 'playground' ? <PlaygroundPanel ... catalogComputed={catalogComputed} (:1343) .../> : (<>`
- `:1448` `</>`, `:1449` `)}` — 편집 분기 닫힘
- `:1424` 3D 섹션(`data-layer3d-section`)은 편집 분기 내부 — 평탄화 후에도 내용 불변
- `activeChainIndex`(`:343`)는 `:1284-1285`·`:1367`에서 계속 사용되므로 유지(`noUnusedLocals` — `tsconfig.base.json:8`).

### 3.2 삭제 — Playground 전용
- `packages/extension/components/PlaygroundPanel.tsx`, `PlaygroundPanel.test.tsx` (외부 역참조: `App.tsx:66`뿐)
- `packages/extension/lib/playground/computed-mapping.ts` + `computed-mapping.test.ts`
- `packages/extension/lib/playground/initial-values.ts` + `initial-values.test.ts`
- `packages/extension/lib/playground/presets.ts` + `presets.test.ts`
- 위 lib 3모듈은 `PlaygroundPanel.tsx:22-25` 외 외부 참조 0건.
- `e2e/tests/ui/playground-prompt.spec.ts` (`:6` 테스트 `'Playground 모드에서 프리셋·프롬프트 생성·복사가 동작한다'`)
- `e2e/support/ui.ts` 헬퍼(`domClickButton`·`setTextValue`)는 다른 spec이 공유하므로 유지(사용 파일 13개).

### 3.3 부분 수정 — Playground 전용 export·테스트
- `packages/extension/lib/playground/generate-prompt.ts`
  - 제거: `generatePrompt`(`:88`)와 이를 위해서만 쓰이는 비공개 헬퍼(`groupHeadingOf` `:37`, `brandHeaderLineOf` `:51`, `CSS_VARIABLE_HINT` `:71`, `MAX_CSS_VARIABLES` `:73`, `introOf` `:75`) 및 미사용이 되는 import(`:1` `SHADOW_VALUE_OF`·`LABEL_MODE_LABELS`, `:2` `hueToHex`, `:3-8` 타입 중 미사용분). 최종 판단은 oxlint·typecheck 결과.
  - 유지: `PROMPT_FIELD_MAX`(`:14`, `sanitizeSegment` 내부 `:23-24`에서 사용), `sanitizeSegment`(`:17`), `GROUP_FALLBACK_LABEL`(`:28`).
- `packages/extension/lib/playground/generate-prompt.test.ts`: `:3` import에서 `generatePrompt` 제거, `describe('generatePrompt')`(`:44`) 내 `generatePrompt` 의존 테스트(`:45`, `:73`, `:80`, `:92`, `:110`, `:119`, `:135`, `:160`, `:173`) 제거, `sanitizeSegment` 테스트(`:195`, `PROMPT_FIELD_MAX` 사용 `:197-199`) 유지.
- `LABEL_MODE_LABELS`는 `lib/playground/catalog.ts:106`의 export이며 `catalog.test.ts:5,73,81`에서 검증되므로 catalog 정의는 유지한다(S-2). 제거 대상은 `generate-prompt.ts:1`의 import뿐.

### 3.4 수정 — `catalogComputed` 경로 (S-1, extension 내부 전용)
- `packages/extension/lib/main-world/edit-context.ts`: `:62` 주석, `:63-71` `CATALOG_COMPUTED_PROPERTIES`, `:73` 주석, `:74-87` `catalogComputedOf`, `:256` `catalogComputed: catalogComputedOf(deps.doc, deps.element),`
- `packages/extension/lib/main-world/edit-context.test.ts`: `:6-7` import, `:249` 테스트(`collects the catalog computed properties ...`, 단언 `:269-284`), `:287` 테스트(`omits catalog computed values when there is no default view`, 단언 `:289`)
- `packages/extension/lib/messages/types.ts` (M): `:116-117` 주석·`readonly catalogComputed?: Readonly<Record<string, string>>;`
- `packages/extension/lib/messages/schemas.ts` (M, 해당 hunk는 HEAD 유래): `:203-204` `MAX_CATALOG_COMPUTED_KEYS = 16`, `:206-221` `parseCatalogComputed`, `:280-283` 파싱·실패 분기, `:298` spread
- `packages/extension/lib/messages/schemas.test.ts` (M): `:4` `MAX_CATALOG_COMPUTED_KEYS` import, `:78-107` `validates the optional catalogComputed map` 테스트
- `packages/shared`·`packages/daemon`·`packages/mcp-server` 참조 0건, core-contract spec §6 언급 0건, zod가 아닌 수동 파서 → `AGENTS.md §4-2` 비해당.

### 3.5 수정 — 테스트 (`packages/extension/entrypoints/sidepanel/App.test.tsx`, M)
- `:7-9` AC-9 주석, `:10` `postChangesSpy`, `:12-27` `daemon-adapter` mock 래핑, `:213` `postChangesSpy.mockClear();` — `postChangesSpy` 사용처는 `:10,:21,:213,:747,:764`뿐(Playground 전용)이므로 전부 제거.
- `:715-774` `it('switches between 편집 and Playground modes while keeping the edit tree (AC-1)')` 제거(`:775`는 `describe('App — AC-01 integration')`(`:232`)의 닫힘 — 유지). `data-mode` 단언 `:726,:735,:771`은 모두 이 테스트 내부.
- `:1087-1098` `it('renders the four preview buttons in both edit and playground modes (AC-01)')`(222227 추가): Playground 클릭(`:1093`)과 뒤따르는 재단언을 빼고 편집 탭 단언만 남긴다.

### 3.6 유지 — 편집 탭 재사용 자산 (S-2)
- `components/PlaygroundNumberField.tsx` ← `PlainControlsSection.tsx:15`
- `components/use-clipboard-copy.ts` ← `EditPromptPreview.tsx:2`
- `lib/playground/catalog.ts` ← `PlainControlsSection.tsx:2`, `lib/plain-controls/catalog.ts:1-2`, `derive.ts:4`, `draft-patch.ts:3`, `generate-edit-prompt.ts:4`
- `lib/playground/types.ts` ← `PlainControlsSection.tsx:4`, `derive.ts:5-6`, `draft-patch.ts:5`, `generate-edit-prompt.ts:7-8`, `plain-controls/catalog.ts:3`
- `lib/playground/hue-to-hex.ts` ← `derive.ts:3`, `draft-patch.ts:4`, `generate-edit-prompt.ts:6`
- `lib/playground/generate-prompt.ts` ← `GROUP_FALLBACK_LABEL`: `PlainControlsSection.tsx:3`, `generate-edit-prompt.ts:5` / `sanitizeSegment`: `generate-edit-prompt.ts:5`
- `components/KeywordSegment.tsx` ← `PlainControlsSection.tsx`·`DeclarationRow.tsx`(유지)
- 결론: `lib/playground/` 디렉터리 통째 삭제 금지(편집 탭 파손).

### 3.7 주석·문서
- 주석 정리: `lib/plain-controls/catalog.ts:6-8`, `lib/plain-controls/catalog.test.ts:11,176`, `components/use-clipboard-copy.ts:3-4`
- `docs/code-asset-index/COMPONENTS.md`: `:5,40-41,64,333-334,348-365,456,459,744~` (Playground 언급 행: `:348-365`, `:744-767` 포함)
- README·manifest·`wxt.config` 언급 0건.

## 4. 기능 요구사항 (FR-n)
- **FR-1**: SidePanel에 모드 전환 UI(`role="group"` `aria-label="모드 전환"`, "편집"/"Playground" 버튼)가 렌더되지 않는다.
- **FR-2**: SidePanel은 기존 편집 분기 내용(선택 없음 안내·편집 패널·3D 레이어 뷰 섹션 등)을 모드 조건 없이 항상 렌더하며, `PreviewEmulationToggle`과 상단 툴바는 그대로다.
- **FR-3**: `<main>`에 `data-mode` 속성이 없고 `PANEL_MODES`·`PanelMode`·mode state가 코드에서 제거된다.
- **FR-4**: Playground 전용 파일(§3.2)이 삭제되고 저장소 내 import 0건이다.
- **FR-5**: `generate-prompt.ts`에서 `generatePrompt`와 그 전용 헬퍼가 제거되고 `sanitizeSegment`·`GROUP_FALLBACK_LABEL`·`PROMPT_FIELD_MAX`는 유지된다.
- **FR-6**: `catalogComputed` 수집(main-world)·메시지 타입 필드·파서·App 상태가 제거되어 extension 내 `catalogComputed|CATALOG_COMPUTED|parseCatalogComputed` 참조가 0건이다.
- **FR-7**: 편집 탭 재사용 자산(§3.6)은 파일 위치·이름·export가 그대로이며 편집 탭 동작(쉬운말 컨트롤·생성 프롬프트·복사)이 변하지 않는다.
- **FR-8**: Playground 언급 주석(§3.7)과 `COMPONENTS.md`의 삭제 자산 행이 현행 상태로 정리된다(이력 문서 제외).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 무회귀**: 편집 탭·프리뷰·3D·hover pin 관련 기존 테스트가 삭제 대상 외 전부 통과한다.
- **NFR-2 검증 명령**(원문): `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck:e2e`, (가능 시) `pnpm test:e2e`. 스크립트 원문: 루트 `package.json:11` `"lint": "oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs"`, `:15` `"format:check": "oxfmt --check packages scripts"`, `:16` `"typecheck": "pnpm -r typecheck"`, `:17` `"test": "pnpm -r test"`, `:21` `"test:e2e": "playwright test --config=e2e/playwright.config.ts"`, `:22` `"typecheck:e2e": "tsc -p e2e/tsconfig.json --noEmit"`; `packages/extension/package.json:9` `"typecheck": "wxt prepare && tsc --noEmit"`, `:10` `"test": "vitest run"`.
- **NFR-3 컨벤션**: `AGENTS.md §4` — `as const` 유니언·`import type`·named export 유지, `packages/shared` 무변경(전체 `pnpm test`·`pnpm typecheck`는 shared 변경 시에만 필수, `AGENTS.md §4-7`).
- **NFR-4 인코딩**: 수정 파일 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space(`AGENTS.md §2`).
- **NFR-5 브라우저 검증(Tier 3)**: SidePanel에 모드 전환 UI 없음·편집 탭 정상 렌더·콘솔 에러 0건.
- **NFR-6 최소 diff**: 공유 자산 이전·리네이밍·편집 탭 로직 변경 금지(S-2).

## 6. 인터페이스 · 데이터 스키마
- **확정 — 메시지 필드 제거**: `EditContextResult`(`lib/messages/types.ts:116-117`)의 optional 필드 `catalogComputed?: Readonly<Record<string, string>>` 제거. 송신(`edit-context.ts:256`)과 수신 파서(`schemas.ts:280-283,298`)를 같은 변경에서 함께 제거하므로 확장 내부 호환성 영향 없음(필드가 optional이었고 외부 패키지 소비자 0건).
- **확정 — 상수/함수 제거**: `MAX_CATALOG_COMPUTED_KEYS`(export), `parseCatalogComputed`(비공개), `CATALOG_COMPUTED_PROPERTIES`·`catalogComputedOf`(export), `generatePrompt`(export).
- **확정 — 유지 export**: `PROMPT_FIELD_MAX`·`sanitizeSegment`·`GROUP_FALLBACK_LABEL`(`generate-prompt.ts`), `lib/playground/catalog.ts`·`types.ts`·`hue-to-hex.ts` 전 export(S-2 — 미사용화된 export(예: `PRESET_IDS`·`LABEL_MODE_LABELS`)도 이번 범위에서 정리하지 않음; oxlint가 실패로 판정할 때만 최소 제거).
- **확정 — DOM 계약**: `<main>`의 `data-mode` 속성 제거. 참조처는 `App.test.tsx:726,735,771`(제거 대상 테스트 내부)뿐 — 착수 시 E2E·CSS grep 재확인(plan Step 2).
- shared 계약(`@csspicker/shared`)·core-contract spec §6 변경 없음.

## 7. 예외 · 엣지 케이스
- **E-1 `mode` 이름 충돌**: App 내 `HoverPinMode` 지역 변수·매개변수 `mode`(`:105,:126,:137,:385-403,:1092-1110` 등)는 제거 대상이 아니다. mode state(`:340`)만 제거한다.
- **E-2 미사용 변수 발생**: 평탄화 후 `setNotice`·`selection`·`activeChainIndex` 등은 편집 분기에서 계속 사용되나, `noUnusedLocals`(`tsconfig.base.json:8`) 위반이 발생하면 해당 선언만 최소 제거한다.
- **E-3 `generate-prompt.ts` 잔여 import**: 타입 import(`:3-8`) 중 `PlaygroundTargetGroup`은 `GROUP_FALLBACK_LABEL`에서 계속 쓰인다. 나머지는 oxlint·typecheck 결과로 판단.
- **E-4 드리프트**: 222227·235655 커밋으로 `App.tsx`·`App.test.tsx`·`schemas.ts`·`types.ts` 라인이 이동할 수 있다 — Step 0에서 심볼 기준 재grep 후 반영.
- **E-5 235655 선착수**: 3D 제거가 먼저 들어가면 편집 분기의 3D 섹션(`:1424`)이 이미 사라져 있을 수 있다 — 그 상태를 그대로 평탄화(3D 관련 수정 금지).
- **E-6 002003 import 변동**: `generate-edit-prompt.ts:4-8`의 `lib/playground/*` import가 바뀌었으면 §3.6 유지 판정을 재확인.
- **E-7 E2E 환경 불가**: `pnpm test:e2e` 실행 환경이 없으면 미수행 사유를 보고하고 단위·브라우저 검증으로 대체.
- **E-8 테스트 공유 파일**: `e2e/support/ui.ts`는 삭제·수정하지 않는다(공유 헬퍼).

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1·FR-3): `App.test.tsx`에서 `[aria-label="모드 전환"]` 요소가 `null`이고 `<main>`에 `data-mode` 속성이 없다. `rg -n "PANEL_MODES|PanelMode|data-mode" packages/extension e2e` 결과 0건.
- **AC-2** (FR-2): `App.test.tsx`의 기존 편집 탭·프리뷰·3D 테스트가 통과하며 222227 AC-01 테스트(`:1087`)는 편집 탭에서 `['Light', 'Dark', 'Desktop', 'Mobile 390']`를 단언한다.
- **AC-3** (FR-4): §3.2 파일이 존재하지 않고 `rg -n "PlaygroundPanel|playground/(presets|initial-values|computed-mapping)|playground-prompt" packages e2e` 결과 0건(이력 문서 제외).
- **AC-4** (FR-5): `rg -n "generatePrompt\b" packages` 결과 0건, `sanitizeSegment`·`GROUP_FALLBACK_LABEL`·`PROMPT_FIELD_MAX` export 존재, `generate-prompt.test.ts`의 `sanitizeSegment` 테스트 통과.
- **AC-5** (FR-6): `rg -n "catalogComputed|CATALOG_COMPUTED|parseCatalogComputed" packages` 결과 0건.
- **AC-6** (FR-7): §3.6 유지 자산 파일이 그대로 존재하고 `PlainControlsSection`·`EditPromptPreview`·`lib/plain-controls/*` 테스트가 수정 없이 통과(주석 정리 제외).
- **AC-7** (FR-8): `lib/plain-controls/catalog.ts:6-8`, `catalog.test.ts:11,176`, `use-clipboard-copy.ts:3-4` 주석에 삭제된 Playground 화면/`PlaygroundPanel` 전제 서술이 없고, `COMPONENTS.md`에 삭제 자산(`PlaygroundPanel`·`applyPreset` 등) 행이 없다.
- **AC-8** (NFR-2): `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck`·`pnpm lint`·`pnpm format:check`·`pnpm typecheck:e2e` Exit 0, (가능 시) `pnpm test:e2e` 통과.
- **AC-9** (NFR-5): 브라우저에서 SidePanel 확인 — 모드 전환 UI 없음, 편집 탭 정상 렌더, 콘솔 에러 0건.

## 9. 가정과 리스크
### 9.1 결정 기록
- D-01(intent): 분해 — 그룹 2/2, SidePanel Playground 모드 제거 분리 / 폐기 대안: 생성 프롬프트 개선과 단일 intent 병합.
- D-02(intent): Playground 모드 제거 — 근거: 편집 탭과 기능 대부분 중복, 사용자 불필요 판단 / 폐기 대안: Playground 유지(페이지 단위·프리셋 용도) 기각.
- D-03(intent): INT-20261211-002003 완료 후 착수 — 근거: 동일 영역 동시 수정 충돌 회피 / 폐기 대안: 병행 진행.
- S-1: `catalogComputed` 수집 경로 전부 제거(§3.4) — 근거: intent가 "Step 4a `catalogComputed` 수집 경로"를 영향 시스템으로 명시, 소비자가 Playground뿐, optional 필드라 수신 측 호환 영향 없음 / 폐기 대안: 수집 경로 존치(dead data).
- S-2: `lib/playground/` 공유 모듈 4종(catalog·types·hue-to-hex·generate-prompt)·`PlaygroundNumberField`·`use-clipboard-copy`는 위치·이름 유지 — 근거: 최소 diff / 폐기 대안: `lib/plain-controls/` 등으로 이전·리네이밍(범위 밖).
- S-3: `generate-prompt.ts`에서 Playground 전용 `generatePrompt`와 그 테스트·전용 헬퍼 제거(착수 시 재grep으로 편집 탭 참조 0건 확인 조건). **보정**: 오케스트레이터 지시의 `PROMPT_FIELD_MAX` 제거는 재실존 확인 결과 `sanitizeSegment`(`generate-prompt.ts:23-24`)가 사용하므로 유지로 보정. `LABEL_MODE_LABELS`는 `catalog.ts:106` 정의·`catalog.test.ts` 검증 대상이라 정의는 유지하고 `generate-prompt.ts:1` import만 제거. 판단 기준은 oxlint·typecheck 결과.
- S-4: App에서 `PANEL_MODES`·mode state·`data-mode`·모드 전환 group 제거, 편집 분기 무조건 렌더. 3D 섹션 포함 편집 탭 내용·`PreviewEmulationToggle` 불변. `data-mode`의 E2E·CSS 참조 여부는 Step에서 grep 확인.

### 9.2 가정 · 사용자 결정
- 사용자 결정(2026-12-11, 이번 세션): 선행 의존 INT-20261211-002003이 active(구현 커밋 `5893321` 반영, 태스크 미체크·`result.md` 부재)인 상태에서 "spec/plan만 작성하고, 구현(Stage 5)은 보류"를 선택. 착수 조건은 plan §2 Step 0.
- 작성 시점 관측(2026-12-11): 커밋 `664da8b`(`docs: INT-20261211-002003 완료 전이 — result.md·INDEX 갱신`)로 002003이 `docs/intent/done/`으로 이동됨 — Step 0 조건 1은 착수 시 재확인만 하면 된다.
- 가정: 222227 미커밋 변경(App.tsx·App.test.tsx·schemas.ts·types.ts 등)이 현재 형태로 커밋된다. 형태가 바뀌면 §3 라인을 재확인한다.
- 가정: Playground 사용자 데이터(저장 상태) 없음 — Playground는 저장소·storage를 쓰지 않는 읽기 전용 프롬프트 미리보기였다(INT-20261209-152451).

### 9.3 리스크
| 리스크 | 영향 | 대응 |
| :--- | :--- | :--- |
| 222227·235655와 App.tsx·App.test.tsx 동시 수정 충돌 | 머지 충돌·라인 드리프트 | Step 0 커밋 선행 조건 + 심볼 기준 재grep |
| `lib/playground/` 과삭제 | 편집 탭 쉬운말 컨트롤·프롬프트 파손 | §3.6 유지 목록 고정, 파일 단위 삭제만 수행 |
| `PROMPT_FIELD_MAX` 제거 시 `sanitizeSegment` 컴파일 실패 | typecheck 실패 | S-3 보정(유지) |
| 평탄화 시 JSX 괄호·Fragment 오류 | 렌더 실패 | typecheck + App.test + 브라우저 검증 |
| 사용자 기능 소멸(파괴적 변경) | Playground 사용자 진입점 상실 | 규칙 4 ② HITL 1회(plan §1) |
| 다른 intent spec 서술 불일치(222227 AC-01 "양 모드", 235655 "Playground 유지") | 후속 검증 혼선 | plan §5 후속 정합 항목 기록 |

### 9.4 재실존 확인 보정 (2026-12-11)
- `App.test.tsx:715-775` → `:715-774`(`:775`는 `describe` 닫힘).
- `edit-context.ts:61` 주석·`:62-71` 상수 → `:61` 빈 줄, `:62` 주석, `:63-71` `CATALOG_COMPUTED_PROPERTIES`.
- `edit-context.test.ts:249` 단일 테스트 → `:249`·`:287` 두 테스트(단언 `:269-284`, `:289`).
- 보충: `App.tsx:73`(PANEL_MODES JSDoc), `App.tsx:1343`(`catalogComputed` prop), `generate-prompt.ts:23-24`(`PROMPT_FIELD_MAX` 내부 사용).
- 상태: 002003은 `664da8b`로 done 전이 완료(§9.2).
- 모의 독해 판정: 새 세션은 본 spec + plan만으로 Step 0 조건 확인 → 심볼 재grep → 삭제·수정·검증을 수행할 수 있다(통과).

### 9.5 인계 충실성 — 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (대화 요청 2026-12-11) | §1 | §2 Step 0 | 반영 |
| ② 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` 3항 | §4·§8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` 3줄 | §3 | §2 | 반영(±0 재확인, 보정 목록 §9.4) |
| ⑤ 제약·금지·불변 계약 | `## 제약` 5항(파괴적 변경·재사용 자산 유지·§4-2 경계·done 이력 보존·선행 의존) | §5·§7 | §5 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-03:` | §9.1 | §5 | 반영(+S-1~S-4) |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:` 폐기 대안(Playground 유지)·`- D-01:` 폐기 대안(단일 intent 병합) | §6·§7 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` (모드 전환 노출, 검증 명령 3종) | §5·§9 | §2·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`)·`## 제약`(제거 범위 spec 확정) | §9·§10 | §5 | 반영(§10 0건) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (002003 완료 후 specplan, 참조 그래프 조사, 규칙 4 판정) | §1·§9 | §3·§6 | 반영 |

## 10. 미해결 질문 (Open questions)
- 없음 (S-1~S-4 확정, 제거 범위는 §3에서 확정)
