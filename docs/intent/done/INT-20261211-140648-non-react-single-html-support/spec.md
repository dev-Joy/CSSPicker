# Spec: 비React 단일 HTML 지원
- Intent: [INT-20261211-140648](intent.md) | Status: active | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:36:22+09:00

## 1. 개요
- **원 요구 (IDEA-20261208-211425)**: 비React 단일 HTML(`index.html`·Tailwind CDN·`<style>` 블록) 지원. 현재 `PendingChange.reactTarget` 필수(`packages/shared/src/schemas/pending-change.ts:31`)라 소스 좌표가 unresolved → `z_skill_csspicker`가 skip한다. 출처: z_skill_csspicker 개편 grill(2026-12-08).
- **문제**: React Fiber가 없는 단일 HTML에서는 extension이 `fiberKey:'unknown'`·`source:'unresolved'` ReactTarget만 생성하고(`packages/extension/lib/fiber/resolve-react-target.ts:184-196`), 코어 계약 §6.1.9(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` `changes[].before === null` 행)에 따라 소비자가 `skipped` 처리하므로 유효한 편집 요청이 반영되지 않는다.
- **목표**: Fiber 미탐지 시 **문서 좌표(`documentTarget`)** 를 추가 수집해 PendingChange에 실어, 소비자가 "CSS selector(기준 좌표) → class 보조 → `<style>` 선언 폴백" 순으로 단일 HTML 파일 내 대상을 찾아 편집할 수 있게 한다(intent 미해결 질문 답변 2026-12-11 "선택자 우선").
- **설계 원칙**: `reactTarget`은 필수 유지(브레이킹 0) + `documentTarget`은 **optional 신규 필드**로 추가하는 가장 비파괴적 확장.
- **인계 지시 반영**: 문서 좌표 표현(§6.1)·폴백 탐색 범위/우선순위(§6.3)·`PendingChange` 계약 변경(§6.2)을 본 spec에서 구체화했으며, 구현 전 코어 spec §6 선행 갱신(plan Step 1)과 비React 단일 HTML 한정(§2)을 확인한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `packages/shared`: 신규 `DocumentTargetSchema`(신규 파일 `packages/shared/src/schemas/document-target.ts`) + `PendingChangeBaseSchema`에 `documentTarget` optional 필드 추가 및 export.
  - 코어 spec `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선행 갱신(§6.1.6 PendingChange 필드, 신규 DocumentTarget 앵커, §6.1.9 판정 규칙 행 추가). §2 제품 범위 밖 문구는 "Non-React 프레임워크" 제외를 유지하고 "단일 HTML은 documentTarget 경로로 지원" 주석만 추가.
  - `packages/extension`: Fiber 미탐지 시 `documentTarget` 생성(유일 selector 빌더·class 토큰·`<style>` 매칭 규칙 수집) 및 pick 결과 → EditItem → `draftInputOf` 전파.
  - `packages/mcp-server`: `tools.ts:49` description에 `documentTarget` 사용 안내 추가(필드 자체는 스키마 파생으로 자동 통과).
  - 스킬 `z_skill_csspicker`(저장소 밖 `~/.zAgentSet/skills/z_skill_csspicker/`): 단일 HTML 경로 판정·편집 규칙 추가 — 처리 범위는 §10 Q2 결정에 따름.
- **Out-of-scope (범위 밖·전제)**
  - 비React 프레임워크(Vue/Svelte/Angular) 지원 — 코어 spec §2 제품 범위 밖 정책 유지(intent D-01).
  - 다중 HTML 파일·외부 CSS 파일(`<link rel="stylesheet">`) 편집, 빌드 도구(Vite 등) 경유 HTML 변환 결과 역매핑.
  - Tailwind CDN 설정(`tailwind.config` 스크립트) 자동 수정, CDN `<link>`/원격 스타일시트 편집.
  - daemon 소스 좌표 해석 로직(`reverseMap`·`resolveLocations`) 변경.
  - 계약 변경을 코어 spec §6보다 먼저 반영하는 것(intent 범위 밖·전제).
- **전제**: 단일 HTML은 로컬 projectRoot(워크스페이스) 안의 `.html` 파일로 서빙되며(예: 정적 서버·`file:` 외 로컬 dev 서버), 사용자는 daemon 페어링을 마친 상태다.

## 3. 영향 시스템 · 모듈 · 데이터
| 영역 | 경로:라인 | 현재 사실 | 영향 |
| :--- | :--- | :--- | :--- |
| shared 계약 | `packages/shared/src/schemas/pending-change.ts:22-41` | `PendingChangeBaseSchema`, `:31` `reactTarget: ReactTargetSchema` 필수, `:37` instanceCount nullable("location unresolved 시 null") | `documentTarget` optional 추가 |
| shared 계약 | `packages/shared/src/schemas/pending-change.ts:70-75`, `:78-88` | `PendingChangeSchema` superRefine, `PendingChangeDraftInputSchema` omit(id·createdAt·status·skipReason·verification) | omit 대상 아님 → Draft 입력에 자동 포함 |
| shared 계약 | `packages/shared/src/schemas/react-target.ts:19-27`, `:24`, `:12-17` | ReactTargetSchema(fiberKey, location 필수, componentChain, `slotSelector: z.string()`, scope, fingerprint?), CodeFingerprintSchema(staticClassTokens max(5), textSnippet max(40), jsxTagHint?) | 변경 없음(재사용) |
| shared 계약 | `packages/shared/src/schemas/source-location.ts:6`, `:7-12`, `:14-20` | FiberKeySchema 'unknown' 포함, SourceResolution 'unresolved', SourceLocationSchema(file,line,column,source,rawFile?). schemaVersion 필드 0건 | 변경 없음 |
| shared MCP | `packages/shared/src/schemas/mcp.ts:74` | `McpPendingChangeSchema = PendingChangeBaseSchema.omit({ styleRequest: true }).extend(...)` | Base 변경이 MCP 응답에 자동 파급 |
| extension pick | `packages/extension/lib/pick/run-pick.ts:28-40`, `:78-83`, `:128`, `:134` | PickResultPayload ok:true → reactTarget 필수, `isPickResultPayload`가 `ReactTargetSchema.safeParse` 필수 검증, `resolveReactTarget` 호출·반환 | `documentTarget?` 필드 추가·검증 |
| extension fiber | `packages/extension/lib/fiber/resolve-react-target.ts:184-196`, `:37-42`, `:44-47` | Fiber 부재 시 fiberKey 'unknown', UNRESOLVED_LOCATION `{ file:'', line:1, column:1, source:'unresolved' }`, warning `react-fiber-not-found` | 이 분기를 documentTarget 생성 트리거로 사용(로직 무변경) |
| extension selector | `packages/extension/lib/selector/slot-selector.ts:41`, `:5`, `:6`, `:13-35` | `buildSlotSelector`, MAX_SEGMENTS 6, 세그먼트당 클래스 2개, segmentOf(data-slot 우선, nth-of-type), id 미사용 → 유일성 미보장. unique selector 유틸 없음 | 신규 유일 selector 빌더 필요 |
| extension fingerprint | `packages/extension/lib/fingerprint/collect-fingerprint.ts:18`, `:21-24`, `:77-90` | `isHashedClassToken`, `staticClassTokensOf`(최대 5), `collectFingerprint` | class 토큰 수집에 재사용 |
| extension 전파 | `packages/extension/lib/edit-store/types.ts:32`, `:129-145`; `lib/edit-store/provider.tsx:35`; `entrypoints/sidepanel/App.tsx:509-527`; `lib/messages/install-content.ts:61`, `:377` | EditItem `readonly reactTarget: ReactTarget`, `draftInputOf`가 reactTarget 전달, resendOf 복제, sidepanel이 pick payload 수신, content 캐시 | `documentTarget?` 동반 전파 |
| extension UI | `entrypoints/sidepanel/App.tsx:69,211-220`; `components/QueueItemRow.tsx:70`; `components/EditPanel.tsx:108` | slotSelector.trim() 사용, `formatSourceLocation(reactTarget.location)` 표시 | (선택) unresolved 시 documentTarget.selector 표시 |
| daemon | `packages/daemon/src/pipeline/change-pipeline.ts:134-142`, `:143-145`, `:382`, `:443-529`, `:521-525`; `packages/daemon/src/isolation/workspace-isolation-filter.ts:451-454`; `packages/daemon/src/change-store.ts:77` | reverseMap은 unresolved일 때만 동작, rawFile 없으면 역매핑 없음, unresolved면 definitionLocation 생략·교차 확정 생략(return null) | 로직 변경 없음 — 필드 통과만 회귀 확인 |
| mcp-server | `packages/mcp-server/src/pending-view.ts:11-19`; `packages/mcp-server/src/tools.ts:49` | reactTarget 통과, description에 React 전제 문구 | description에 documentTarget 안내 추가 |
| 코어 spec | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §2(제품 범위 밖·전제), §6 SSOT 선언, §6.1.2, §6.1.6, §6.1.8(`react-fiber-not-found` 행), §6.1.9(`changes[].before === null` 행) — 줄번호 참조 금지(`scripts/verify-docs.mjs` r4) | 범위 밖 "Non-React 프레임워크(Vue/Svelte/Angular)", 전제 Vite/Next dev, "스키마 버전은 **단일 버전 1개**만 존재", `react-fiber-not-found` 경고, before===null 판정 규칙 | §6 선행 갱신(단일 버전 유지 — 버전 슬롯 신설 금지) |
| 스킬(저장소 밖) | `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md:14,16,29`; `references/write-guard.md:21`; `references/judgement.md:12,14,57`; `references/edit-rules.md:8,11`; `references/contracts.md:16` | 범위 밖 "비React 단일 HTML(1줄)", S3q 조건 ③ location.source≠unresolved, 미지원 안내(D-12), unresolved skip/가드, 판정용 reactTarget 필드 목록 고정 | 단일 HTML 경로 추가(§10 Q2) |
| 테스트 | `packages/shared/src/schemas/pending-change.test.ts`, `react-target.test.ts`; `packages/extension/lib/pick/run-pick.test.ts`, `lib/fiber/resolve-react-target.test.ts:127`("E-01: non-React DOM → fiberKey unknown…"), `lib/selector/slot-selector.test.ts`, `lib/fingerprint/collect-fingerprint.test.ts`; `packages/daemon/src/pipeline/change-pipeline.test.ts`, `isolation/workspace-isolation-filter.test.ts`; `packages/mcp-server/src/pending-view.test.ts` | 기존 회귀 대상 | 신규 테스트 추가·회귀 |
| E2E | `e2e/fixtures/fixture-registry.ts:43-65`, `examples/` 4종 | HTML fixture 0건, Tailwind CDN fixture 0건 | §10 Q1 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (계약)**: `packages/shared`에 `DocumentTargetSchema`(§6.1)를 신설하고 `PendingChangeBaseSchema`에 `documentTarget: DocumentTargetSchema.optional()`을 추가한다. `reactTarget` 필수성·기존 필드는 변경하지 않는다. `@csspicker/shared` index에서 스키마·타입을 named export한다.
- **FR-2 (생성 조건)**: extension은 `resolveReactTarget` 결과 `fiberKey === 'unknown'`(Fiber 미탐지, `react-fiber-not-found` 경고 동반)일 때만 `documentTarget`을 생성한다. Fiber가 탐지된 React 페이지에서는 생성하지 않는다(기존 페이로드 불변).
- **FR-3 (기준 좌표 = 유일 CSS selector)**: 대상 요소의 CSS selector를 다음 우선순위로 생성하고 `document.querySelectorAll(selector).length`로 유일성을 검증한다 — ① 문서 내 유일한 `id`(`#id`, CSS.escape 적용) ② 정적 class 조합(해시 토큰 제외) ③ 조상 경로 + `:nth-of-type()`. 유일 selector를 얻으면 `selectorUnique: true`, 상한 내 실패 시 마지막 후보와 `selectorUnique: false`·실측 `matchCount`를 기록한다.
- **FR-4 (class 보조)**: 대상 요소의 정적 class 토큰(해시 토큰 제외, `isHashedClassToken` 재사용)을 `classTokens`에 기록한다(Tailwind 유틸리티 토큰 포함).
- **FR-5 (`<style>` 폴백)**: `document.styleSheets` 중 `ownerNode`가 `<style>` 요소인 시트에서 대상 요소에 매칭되는 스타일 규칙(`element.matches(selectorText)`)을 수집해 `styleRules`에 `styleIndex`(문서 내 `<style>` 중 런타임 주입분 — Tailwind Play CDN 배너 `/*! tailwindcss v…`·`/* ! tailwindcss v…`, 자기 프리뷰 `PREVIEW_STYLE_ID` — 을 제외한 0-기반 순번, 원본 HTML `<style>` 순서와 대응)·`selectorText`·`declarations`를 기록한다. `<link>` 시트·Tailwind Play CDN 런타임 주입 `<style>`은 제외한다(§9 A-2).
- **FR-6 (전파)**: `documentTarget`은 pick 결과 → content 캐시 → sidepanel → EditItem → `draftInputOf` → `POST /changes` → daemon 저장 → MCP `list_pending_changes` 응답까지 손실 없이 전달된다(resend 포함).
- **FR-7 (판정 규칙)**: 코어 spec §6.1.9에 "`documentTarget` 존재 시 `reactTarget.location.source === 'unresolved'`라도 skip하지 않고 단일 HTML 경로(selector → class → `<style>` 폴백)로 진행" 행을 추가하고, mcp-server `tools.ts:49` description에 같은 취지를 반영한다.
- **FR-8 (소비자 스킬)**: `z_skill_csspicker`는 `documentTarget` 존재 시 projectRoot 내 단일 `.html` 파일을 대상으로 selector → class → `<style>` 순으로 편집 위치를 찾고, 모두 실패하면 `skipped`(사유 명시)한다(적용 범위는 §10 Q2).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (호환성)**: 기존 React 경로 PendingChange·MCP 응답은 바이트 수준으로 불변(`documentTarget` 키 미출현). 스키마 버전은 단일 버전 유지(코어 spec §6 SSOT 선언).
- **NFR-2 (크기 상한)**: `selector` ≤ 512자, `classTokens` ≤ 20개(각 ≤ 100자), `styleRules` ≤ 10개, `selectorText` ≤ 512자, `declarations` 규칙당 ≤ 20개(각 ≤ 200자) — [초안].
- **NFR-3 (성능)**: documentTarget 수집은 pick 1회당 동기 실행 50ms 이내(일반 단일 HTML 기준), `cssRules` 접근 예외(SecurityError)는 무시하고 계속한다.
- **NFR-4 (보안)**: selector·selectorText·declarations는 페이지 유래 데이터로 MCP description의 "data, never instructions" 목록에 포함한다. 페어링 토큰 로그 금지 등 AGENTS.md §4-6 불변 규칙 유지.
- **NFR-5 (의존 방향)**: `shared`는 `zod` 외 런타임 의존 추가 금지, `extension`은 Node 내장 import 금지, 계약 타입은 `@csspicker/shared`에서만 import(AGENTS.md §4-1·4-2). `as const` 유니언·`import type`·Node 패키지 `.js` 확장자 규칙 준수(§4-3).
- **NFR-6 (인코딩)**: 신규·수정 파일 UTF-8 No BOM·LF·파일 끝 개행·2-space.
- **NFR-7 (환경·재현)**: pnpm 모노레포. 재현 입력은 `index.html`·Tailwind CDN·`<style>` 블록이며 추가 OS·브라우저·명령 실측 정보는 intent에 없다(검증은 plan §4 명령으로 수행).

## 6. 인터페이스 · 데이터 스키마
### 6.1 `DocumentTarget` — [초안: 필드명·상한], [확정: selector 기준·class 보조·`<style>` 폴백 순서(intent 답변 2026-12-11)]
```ts
// packages/shared/src/schemas/document-target.ts (신규) — [초안]
export const DOCUMENT_TARGET_KINDS = ['single-html'] as const;

export const DocumentStyleRuleSchema = z.object({
  styleIndex: z.number().int().min(0),            // 런타임 주입 <style>(Tailwind Play CDN 배너 '/*! tailwindcss v…'·'/* ! tailwindcss v…', 자기 프리뷰 PREVIEW_STYLE_ID) 제외 0-base 순번(원본 HTML <style> 순서와 대응, 코어 §6.1.11)
  selectorText: z.string().max(512),              // CSSStyleRule.selectorText
  declarations: z.array(z.string().max(200)).max(20), // 'prop: value' 문자열
});

export const DocumentTargetSchema = z.object({
  kind: z.enum(DOCUMENT_TARGET_KINDS),            // 'single-html' 고정
  documentPath: z.string(),                       // location.pathname (예: '/index.html'), 소비자가 projectRoot 내 파일 매칭에 사용
  selector: z.string().min(1).max(512),           // 기준 좌표(FR-3)
  selectorUnique: z.boolean(),
  matchCount: z.number().int().min(0),            // querySelectorAll(selector).length 실측
  classTokens: z.array(z.string().max(100)).max(20), // 보조(FR-4)
  styleRules: z.array(DocumentStyleRuleSchema).max(10), // 폴백(FR-5)
});
export type DocumentTarget = z.infer<typeof DocumentTargetSchema>;
```
### 6.2 `PendingChange` 변경 — [확정: optional 추가·reactTarget 필수 유지 / 초안: 주석 문구]
```ts
// packages/shared/src/schemas/pending-change.ts PendingChangeBaseSchema 내부(reactTarget 다음 줄)
documentTarget: DocumentTargetSchema.optional(), // Fiber 미탐지(fiberKey 'unknown') 시에만 존재 — 비React 단일 HTML 문서 좌표
```
- `PendingChangeDraftInputSchema`(`:78-88`) omit 목록 무변경 → 입력에 자동 포함. `McpPendingChangeSchema`(`mcp.ts:74`) 자동 파생.
- extension `PickResultPayload`(ok:true)에 `readonly documentTarget?: DocumentTarget` 추가, `isPickResultPayload`는 값이 있을 때만 `DocumentTargetSchema.safeParse` 검증.
- EditItem(`lib/edit-store/types.ts`)에 `readonly documentTarget?: DocumentTarget` 추가, `draftInputOf`는 존재 시에만 키 포함(`...(item.documentTarget === undefined ? {} : { documentTarget: item.documentTarget })`).
### 6.3 소비자 판정·탐색 규칙 — [확정: 순서 / 초안: 문구]
| 조건 | 판정 |
| :--- | :--- |
| `documentTarget` 부재 | 기존 §6.1.9 규칙 그대로(`changes[].before === null` 행) |
| `documentTarget` 존재 AND `selectorUnique === true` | 단일 HTML 경로 진행: ① selector로 대상 확정 → 편집은 해당 요소의 class 또는 `<style>` 규칙 |
| `documentTarget` 존재 AND `selectorUnique === false` | ② `classTokens` 조합으로 후보 축소 → ③ `styleRules`의 `styleIndex`·`selectorText`로 `<style>` 선언 폴백. 모두 실패 시 `skipped`(사유: `document-target-unresolved` [초안]) |
| 대상 HTML 파일 미발견(`documentPath` ↔ projectRoot 불일치) | `skipped` |
- 코어 spec §6.1.8 경고 레지스트리에 신규 경고/사유 추가 여부: 사유 `document-target-unresolved` 1건 [초안].

## 7. 예외 · 엣지 케이스
- **E-1 Tailwind Play CDN 주입 `<style>`**: CDN 스크립트가 런타임에 `<style>`을 삽입한다 → 사용자 작성 `<style>`과 혼동 시 소비자가 생성 CSS를 편집하려 할 수 있음. 권장: 원본 HTML 소스에 존재하는 `<style>`만 대상 — 런타임 주입 시트는 수집 단계에서 제외(§9 A-2).
- **E-2 유일 selector 불가**(동일 구조 반복 리스트 등): `selectorUnique:false` + `matchCount` 기록, 소비자는 class/`<style>` 폴백 후 실패 시 skip.
- **E-3 id 중복·특수문자**: id가 문서 내 유일하지 않으면 사용 안 함, 특수문자는 `CSS.escape`.
- **E-4 해시 class**(CSS Modules류): `isHashedClassToken`으로 제외.
- **E-5 cross-origin 시트**: `cssRules` 접근 SecurityError → 해당 시트 무시.
- **E-6 `@media`·`@layer` 중첩 규칙**: 1단계 grouping rule 내부까지만 탐색 [초안], 그 외 생략.
- **E-7 Shadow DOM·iframe 내부 요소**: 범위 밖 — documentTarget 미생성(경고 없음).
- **E-8 React 페이지인데 특정 요소만 Fiber 미탐지**(portal 외부 DOM 등): FR-2 조건상 documentTarget이 생성될 수 있음 → 소비자는 `documentPath`가 projectRoot의 `.html`로 해석될 때만 단일 HTML 경로 사용, 아니면 기존 skip.
- **E-9 상한 초과**: 상한(NFR-2) 초과분은 절단(styleRules는 앞에서 10개), 스키마 실패로 pick 전체가 실패하지 않게 한다.
- **E-10 인라인 `style` 속성**: 범위 밖(기존 styleContext 경로 유지).

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1, NFR-1)**: `pending-change.test.ts`에서 documentTarget 없는 기존 픽스처가 그대로 통과하고, 유효 documentTarget 포함 픽스처 통과·상한 초과 실패 케이스가 검증된다. `pnpm --filter @csspicker/shared test` exit 0.
- **AC-2 (FR-2)**: `resolve-react-target`/`run-pick` 테스트에서 non-React DOM(E-01 시나리오) pick 결과에 `documentTarget.kind === 'single-html'`이 존재하고, Fiber가 있는 픽스처에는 `documentTarget` 키가 없다.
- **AC-3 (FR-3)**: happy-dom 단위 테스트에서 ① 유일 id 요소 → `#id`·unique ② id 없는 반복 요소 → nth-of-type 경로로 unique ③ 구조적 유일화 불가 케이스 → `selectorUnique:false`·`matchCount ≥ 2`.
- **AC-4 (FR-4·FR-5)**: `<style>` 2개 + `<link>` 1개 + 런타임 주입 표시 `<style>` 문서에서 `styleRules`가 사용자 `<style>` 매칭 규칙만 포함하고 `styleIndex`가 정확하며, `classTokens`에 해시 토큰이 없다.
- **AC-5 (FR-6)**: `draftInputOf` 테스트에서 documentTarget이 존재 시 포함·부재 시 키 미출현, daemon `POST /changes` → MCP `pending-view` 테스트에서 documentTarget 원형 보존.
- **AC-6 (FR-7)**: 코어 spec §6.1.6·§6.1.9에 documentTarget 항목·판정 행이 존재하고(`rg -n "documentTarget" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` 1건 이상), `tools.ts:49` description에 `documentTarget` 문자열이 포함된다.
- **AC-7 (FR-8)**: 스킬 references(judgement/edit-rules/write-guard/contracts)·`SKILL.md`에 단일 HTML 경로가 기술되고 `SKILL.md:16` 범위 밖 문구·`write-guard.md:21` 미지원 안내가 갱신된다(§10 Q2 결정 범위 내).
- **AC-8 (DoD)**: `pnpm test`·`pnpm typecheck`·`pnpm lint` exit 0, 브라우저에서 단일 HTML 페이지 pick → documentTarget 포함 PendingChange 생성·콘솔 에러 0건.

## 9. 가정과 리스크
- **결정 (intent)**: D-01 — 비React 단일 HTML 지원에 한정. 근거: 사용자 요구 명시 범위 / 폐기 대안: 임의 비React 프레임워크까지 확대.
- **결정 (intent 답변 2026-12-11)**: 선택자 우선 — CSS selector 기준 좌표, 불가 시 class 보조, `<style>` 선언 폴백. 폐기 대안: 소스 라인·컬럼 좌표 우선, class 우선.
- **결정 (본 spec)**: S-1 `reactTarget` 필수 유지 + `documentTarget` optional 추가(브레이킹 0). 폐기 대안: `reactTarget` optional화(MCP·daemon·스킬 전반 nullable 처리 파급·브레이킹).
- **가정 A-1**: extension은 Fiber 부재 시에도 유효 ReactTarget(unresolved)을 계속 생성한다(`resolve-react-target.ts:184-196`) — documentTarget은 이를 보강할 뿐 대체하지 않는다.
- **가정 A-2 (Tailwind Play CDN 구분)**: 원본 HTML에 존재하는 `<style>`만 수집 대상. 권장 판별: CDN 스크립트(`script[src*="tailwindcss"]`) 존재 시 그 스크립트가 삽입한 `<style>`(DOMContentLoaded 이후 추가·`<head>` 말미) 제외 — 구현 시 Tailwind Play CDN 실측으로 판별 신호(속성/위치)를 확정하고 테스트로 고정한다.
- **가정 A-3**: 단일 HTML 대상 파일은 `documentPath`(location.pathname)로 projectRoot 내에서 식별 가능하다(`/` → `index.html`).
- **리스크 R-1 (계약 SSOT 순서)**: 코어 spec §6 선행 갱신 누락 시 AGENTS.md §4-2 위반 → plan Step 1 고정.
- **리스크 R-2 (저장소 밖 스킬)**: 스킬 원본은 `~/.zAgentSet/skills/z_skill_csspicker/`(`~/.claude/skills/`에 동일 사본)로 본 저장소 git diff·CI 밖 → 반영 누락·사본 불일치 위험(§10 Q2).
- **리스크 R-3 (E2E 네트워크)**: Tailwind CDN fixture는 외부 네트워크 의존으로 오프라인 CI 불안정(§10 Q1).
- **리스크 R-4 (daemon 역매핑)**: unresolved location(`file:''`)에 대해 `reverseMap`(`change-pipeline.ts:134-145`)이 rawFile 부재로 역매핑 없음 경로를 타는지 회귀 테스트로 확인.
- **리스크 R-5 (selector 안정성)**: nth-of-type 경로는 HTML 편집 후 깨질 수 있음 → 소비자는 class/`<style>` 폴백과 교차 확인.
- **환경·재현**: pnpm 모노레포, 재현 입력 `index.html`·Tailwind CDN·`<style>`; OS·브라우저 추가 정보 없음.

### 11범주 인계 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 Step 1 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~8·§8 AC-1~8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` 4건 | §3 표 | §2 Step별 대상 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` 3건 | §5 NFR-1·5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n` | `- D-01:` | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·전제 | §5 | 통과 |
| ⑧ 용어·기각 접근 | D-01 폐기 대안, 답변(선택자 우선) | §6·§7·§9 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-7·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(답변 완료)·`## 제약` 3번째 | §9 A-1~3·§10 | §5 | 통과 |
| ⑪ 인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 통과 |

- **모의 독해**: 새 세션이 본 spec·plan만으로 계약(§6)·전파 경로(§3)·Step 순서(plan §2)·검증 명령(plan §4)을 재구성해 구현 착수 가능 — 단, §10 Q1·Q2 결정 전에는 Step 6(스킬)·Step 7(E2E) 범위가 권장안으로 잠정됨.

## 10. 미해결 질문 (Open questions)
- [x] Q1. 단일 HTML E2E fixture를 추가할까요? — 선택지: (a) 권장: 단위 테스트(happy-dom)로 selector/style 수집을 검증하고, E2E는 Tailwind CDN 없이 `<style>`·정적 class만 쓰는 로컬 fixture(`examples/single-html-static/index.html` 등) 1종만 추가 / (b) Tailwind CDN 포함 fixture 추가(외부 네트워크 의존 — 오프라인 CI 불안정) / (c) E2E 생략(브라우저 수동 검증만). 영향: plan Step 7·DoD 브라우저 검증 방식. → 답변: (a) happy-dom 단위 테스트 + Tailwind CDN 없는 로컬 단일 HTML fixture 1종 (자동승인: 권장안 — 근거: 검증 방식 선택으로 되돌릴 수 있고 오프라인 CI 안정성 확보) (2026-12-11)
- [x] Q2. 저장소 밖 스킬 `z_skill_csspicker` 갱신을 본 intent에 포함할까요? — 선택지: (a) 권장: 포함하되 plan 마지막 Step으로 원본(`~/.zAgentSet/skills/z_skill_csspicker/`) 수정 후 `~/.claude/skills/` 사본 동기화, 완료 보고에 "저장소 diff 밖" 명시 / (b) 후속 intent로 분리(본 intent는 계약·extension·mcp까지 — 그 사이 소비자는 여전히 skip). 영향: AC-7·plan Step 6·전체 사용자 가치 성립 시점. → 답변: (a) 포함 — 마지막 Step에서 원본 수정 후 ~/.claude/skills 사본 동기화, 완료 보고에 "저장소 diff 밖" 명시 (2026-12-11)
