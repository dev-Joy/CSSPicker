# Plan: SidePanel Playground 탭(모드) 제거
- Intent: [INT-20261211-002004](intent.md) | Tier: 3 | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T00:20:04+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거: ① 사용자 기능 제거라는 파괴적 변경 ② `components`·`lib`(playground·messages·main-world·plain-controls 주석)·`entrypoints`·`e2e`·`docs`에 걸친 다중 모듈 변경 ③ F-E UI 변경으로 브라우저 검증 필요.
- `packages/shared` 변경 0건 → 전체 `pnpm test`·`pnpm typecheck`는 필수 아님(`AGENTS.md §4-7`). 단 루트 `pnpm lint`·`pnpm format:check`·`pnpm typecheck:e2e`는 DoD에 포함.
- **규칙 4 사전 승인 판정: 해당(② 파괴적 변경 — 사용자 기능 소멸)**. Stage 5(`z_skill_intent_run`) 진입 전 사용자 HITL 승인 1회 필수(자동 진입 금지).
- 하드 게이트 후보 경로(`[배포·계약 자산 경로]`) 변경 0건.

## 2. 실행 순서 (Steps)
- **Step 0 — 착수 전 사전조건(미충족 시 수정 0건으로 중단)**
  - 배경: 원 요구 "playground탭은 또 왜있는거야 불필요한거아니야?"(2026-12-11). 사용자 결정(2026-12-11): 002003 active 상태에서 "spec/plan만 작성하고, 구현(Stage 5)은 보류" 선택.
  - 조건 1: INT-20261211-002003이 `docs/intent/done/`으로 전이됐을 것(작성 시점 관측: 커밋 `664da8b`로 충족 — 착수 시 재확인).
  - 조건 2: INT-20261210-222227의 미커밋 변경(`App.tsx`·`App.test.tsx`·`schemas.ts`·`types.ts`·`PreviewEmulationToggle.tsx` 등)이 커밋됐을 것(`git status --short`에 해당 파일 `M`/`??` 없음).
  - 조건 3: spec §3의 `경로:라인`을 심볼 기준으로 재grep해 드리프트를 반영할 것 — `rg -n "PlaygroundPanel|PANEL_MODES|PanelMode|data-mode|catalogComputed|CATALOG_COMPUTED|parseCatalogComputed|postChangesSpy|generatePrompt\b" packages e2e`, `rg -n "playground/" packages/extension --glob '!lib/playground/**'`(편집 탭 재사용 import가 spec §3.6과 일치하는지, 002003 이후 `generate-edit-prompt.ts:4-8` 포함).
  - 조건 4: 규칙 4 ② HITL 승인 1회 확보(§1).
  - 검증: 위 명령 출력과 spec §3 대조 결과 기록. 롤백: 해당 없음(읽기 전용).
- **Step 1 — Playground 전용 파일 삭제**
  - 삭제: `packages/extension/components/PlaygroundPanel.tsx`·`PlaygroundPanel.test.tsx`, `packages/extension/lib/playground/{computed-mapping,initial-values,presets}.ts` + 각 `.test.ts`, `e2e/tests/ui/playground-prompt.spec.ts`.
  - 금지: `lib/playground/{catalog,types,hue-to-hex,generate-prompt}.ts`(+test)·`PlaygroundNumberField.tsx`·`use-clipboard-copy.ts`·`KeywordSegment.tsx`·`e2e/support/ui.ts` 삭제 금지.
  - 검증: Step 2와 함께 typecheck. 롤백: `git checkout -- <파일>`.
- **Step 2 — App 모드 분기 평탄화 (S-4)** — `packages/extension/entrypoints/sidepanel/App.tsx`
  - 제거: `:66` import, `:73-75` JSDoc·`PANEL_MODES`·`PanelMode`, `:340` mode state, `:1294`의 `data-mode={mode}`, `:1308-1323` 모드 전환 group.
  - `:1339-1345` 삼항 시작과 `:1448-1449` `</>`·`)}`를 제거하고 그 사이 편집 분기 JSX를 그대로 남긴다(들여쓰기는 `oxfmt`에 맡김). 3D 섹션(`:1424`)·`PreviewEmulationToggle`(`:1300-1306`) 불변.
  - `HoverPinMode` 계열 `mode` 지역 변수는 건드리지 않는다(spec §7 E-1).
  - 확인 grep: `rg -n "data-mode" packages e2e` → 0건(작성 시점 참조처는 `App.test.tsx:726,735,771`뿐, CSS 참조 0건 — 착수 시 재확인).
  - 검증: `pnpm --filter @csspicker/extension typecheck`. 롤백: `git checkout -- packages/extension/entrypoints/sidepanel/App.tsx`.
- **Step 3 — `catalogComputed` 경로 제거 (S-1)**
  - `App.tsx` `:344-346` state, `:759` setter 호출.
  - `lib/main-world/edit-context.ts` `:62-71`(주석·`CATALOG_COMPUTED_PROPERTIES`), `:73-87`(주석·`catalogComputedOf`), `:256` 필드.
  - `lib/main-world/edit-context.test.ts` `:6-7` import, `:249`·`:287` 테스트.
  - `lib/messages/types.ts` `:116-117`.
  - `lib/messages/schemas.ts` `:203-204`, `:206-221`, `:280-283`, `:298`.
  - `lib/messages/schemas.test.ts` `:4` import, `:78-107` 테스트.
  - 검증: `rg -n "catalogComputed|CATALOG_COMPUTED|parseCatalogComputed" packages` 0건 + typecheck. 롤백: 파일별 `git checkout --`.
- **Step 4 — `generate-prompt.ts` 정리 (S-3)**
  - 사전 확인: `rg -n "generatePrompt\b" packages` 결과가 `generate-prompt.ts`·`generate-prompt.test.ts`뿐일 것(아니면 제거 보류·보고).
  - 제거: `generatePrompt`(`:88`)·전용 헬퍼(`groupHeadingOf` `:37`, `brandHeaderLineOf` `:51`, `CSS_VARIABLE_HINT` `:71`, `MAX_CSS_VARIABLES` `:73`, `introOf` `:75`)·미사용 import(`:1` `SHADOW_VALUE_OF`·`LABEL_MODE_LABELS`, `:2` `hueToHex`, `:3-8` 미사용 타입).
  - 유지: `PROMPT_FIELD_MAX`(`:14`)·`sanitizeSegment`(`:17`)·`GROUP_FALLBACK_LABEL`(`:28`)·`catalog.ts`의 `LABEL_MODE_LABELS` 정의.
  - `generate-prompt.test.ts`: `:3` import에서 `generatePrompt` 제거, `generatePrompt` 의존 테스트(`:45`, `:73`, `:80`, `:92`, `:110`, `:119`, `:135`, `:160`, `:173`) 제거, `:195` `sanitizeSegment` 테스트 유지(미사용 import `DEFAULT_VALUES`·타입은 정리).
  - 검증: `pnpm --filter @csspicker/extension test`·`pnpm lint`(oxlint 미사용 판정). 롤백: `git checkout --` 두 파일.
- **Step 5 — `App.test.tsx` 정리**
  - 제거: `:7-9` AC-9 주석, `:10` `postChangesSpy`, `:12-27` `daemon-adapter` mock 래핑, `:213` `mockClear`, `:715-774` AC-1 모드 전환 테스트(`:775` describe 닫힘 유지).
  - 수정: `:1087-1098` AC-01 테스트 — `:1092-1095` Playground 클릭 `act` 블록과 `:1097` 재단언 제거, 편집 탭 `['Light', 'Dark', 'Desktop', 'Mobile 390']` 단언만 유지(테스트명에서 "in both edit and playground modes" 문구 정리 허용).
  - 추가(선택): `[aria-label="모드 전환"]` 부재·`data-mode` 부재 단언 1건(AC-1).
  - 검증: `pnpm --filter @csspicker/extension test`. 롤백: `git checkout -- App.test.tsx`.
- **Step 6 — 주석·문서 정리 (FR-8)**
  - 주석: `lib/plain-controls/catalog.ts:6-8`, `lib/plain-controls/catalog.test.ts:11,176`, `components/use-clipboard-copy.ts:3-4` — 삭제된 Playground 화면/`PlaygroundPanel` 전제 서술을 현행 사실(공유 카탈로그·`EditPromptPreview` 단독 사용)로 최소 수정.
  - `docs/code-asset-index/COMPONENTS.md` `:5,40-41,64,333-334,348-365,456,459,744~`: 삭제 자산 행 제거·유지 자산 설명 갱신(재생성 대신 해당 행 최소 수정).
  - 금지: `CHANGELOG.md:108,129`, `VERSION_HISTORY.md:30,37`, done intent 문서 수정 금지.
  - 검증: `pnpm lint`(`scripts/verify-docs.mjs` 포함). 롤백: `git checkout --`.
- **Step 7 — 전체 검증 (DoD §4)**: extension test·typecheck, 루트 `pnpm lint`·`pnpm format:check`·`pnpm typecheck:e2e`, (가능 시) `pnpm test:e2e`, 브라우저 검증.

## 3. Intent 태스크 매핑
- intent 태스크: `T-01 [P2] (착수 시 분해 예정)` — 본 plan의 Step 0~7 전부를 T-01 하위로 매핑한다(intent.md는 이번 세션 미수정).
- 착수 시 T-01 분해 제안(`z_skill_intent_run` planned→active 전이 시 반영):
  - T-01 [P2] Step 0 사전조건 확인·드리프트 재grep·규칙 4 HITL (spec §9.2)
  - T-02 [P2] Playground 전용 파일 삭제 (Step 1, AC-3) (depends: T-01)
  - T-03 [P2] App 모드 분기 평탄화 (Step 2, AC-1·AC-2) (depends: T-02)
  - T-04 [P2] `catalogComputed` 경로 제거 (Step 3, AC-5) (depends: T-03)
  - T-05 [P2] `generate-prompt.ts` 정리 (Step 4, AC-4) (depends: T-02)
  - T-06 [P2] `App.test.tsx` 정리 (Step 5, AC-1·AC-2) (depends: T-03)
  - T-07 [P3] 주석·`COMPONENTS.md` 정리 (Step 6, AC-7) (depends: T-02)
  - T-08 [P2] 전체 검증·브라우저 확인 (Step 7, AC-6·AC-8·AC-9) (depends: T-04, T-05, T-06, T-07)
- 제안 결과 매핑: "편집 탭만 남고 모드 전환 UI 소멸" → T-03·T-06 / "전용 코드·테스트·E2E 제거 후 통과" → T-02·T-04·T-05·T-08 / "재사용 자산 유지·편집 탭 동작 불변" → T-05·T-08(AC-6).

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3 · ③ 브레이킹 체인지(사용자 기능 제거) / 방식: 2-pass
- 명령(전부 Exit 0):
  - `pnpm --filter @csspicker/extension test`
  - `pnpm --filter @csspicker/extension typecheck`
  - `pnpm lint`
  - `pnpm format:check`
  - `pnpm typecheck:e2e`
  - (가능 시) `pnpm test:e2e` — 환경 불가 시 미수행 사유 보고(spec §7 E-7)
- grep 단언: spec §8 AC-1·AC-3·AC-4·AC-5의 `rg` 결과 0건.
- 브라우저 검증(`ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright) 순): SidePanel에 모드 전환 UI 없음, 편집 탭 정상 렌더, 콘솔 에러 0건.
- 재현 기준(intent 환경·재현): 변경 전 SidePanel을 열면 편집/Playground 모드 전환이 노출된다 → 변경 후 미노출.
- 완료 조건: 위 전부 + `zAgent-conformance-reviewer` 2-pass `PASS`/근거 있는 `PASS_WITH_NOTES`.

## 5. 리스크 · 파급
- **규칙 4 ②**: 파괴적 변경(사용자 기능 소멸) — Stage 5 진입 전 HITL 1회. 결정 D-02(Playground 유지 대안 기각)·D-03(병행 진행 기각) 준수.
- **선행·동시 intent 충돌**: 002003(완료 전이 `664da8b`, `generate-edit-prompt.ts`의 `lib/playground/*` import 재확인), 222227(active·미커밋, App.tsx·App.test.tsx·schemas.ts·types.ts 공유), 235655(planned, 3D 블록이 Playground 삼항 편집 분기 내부) — Step 0에서 커밋 선행·재grep.
- **후속 정합 필요(이번 intent에서 문서 수정 금지)**:
  - INT-20261210-222227 `spec.md` §8 AC-01 "Edit·Playground 양 모드" 서술 → 편집 탭 단독으로 정합 필요(222227 done 전이 시 또는 본 intent 완료 후).
  - INT-20261210-235655 `spec.md` §1·§2 Out-of-scope·§5 NFR-01 "Playground 유지" 서술 → 착수 순서에 따라 정합 필요(본 intent 선완료 시 235655 spec 갱신, 235655 선완료 시 본 Step 2는 3D 섹션 부재 상태 평탄화).
  - done intent INT-20261209-152451 문서는 이력으로 보존(수정 금지).
- **과삭제 위험**: `lib/playground/` 공유 4모듈·`PlaygroundNumberField`·`use-clipboard-copy` 삭제 시 편집 탭 파손 — spec §3.6 목록 고정.
- **계약 경계**: `catalogComputed`는 extension 내부 전용(shared·daemon·mcp-server 0건, 수동 파서) → `AGENTS.md §4-2` 순서 비적용. shared 변경이 생기면 즉시 중단·재산정.
- **범위 밖**: 편집 탭 기능 변경·프리셋 이관·공유 자산 이전/리네이밍·3D·PreviewEmulationToggle·이력 문서(`CHANGELOG.md`·`VERSION_HISTORY.md`).
- **미해결 질문**: 0건(spec §10). 미사용화된 export(`PRESET_IDS`·`LABEL_MODE_LABELS` 등)는 oxlint 실패 시에만 최소 제거.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0 사전조건<br/>002003 done · 222227 커밋 · 재grep · 규칙4 HITL"] -->|미충족| STOP["수정 0건 중단·보고"]
  S0 -->|충족| S1["Step 1 Playground 전용 파일 삭제"]
  S1 --> S2["Step 2 App 모드 분기 평탄화"]
  S2 --> S3["Step 3 catalogComputed 경로 제거"]
  S1 --> S4["Step 4 generate-prompt 정리"]
  S2 --> S5["Step 5 App.test 정리"]
  S1 --> S6["Step 6 주석·COMPONENTS.md 정리"]
  S3 --> S7["Step 7 전체 검증·브라우저"]
  S4 --> S7
  S5 --> S7
  S6 --> S7
  S7 --> G["§A 필수(하드) 2-pass"]
```
