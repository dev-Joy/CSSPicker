# Spec: 에이전트 주도 브라우저 라이브 프리뷰(소스 수정 전 DOM/CSS 임시 적용·확정 반영)
- Intent: [INT-20261215-143721](intent.md) | Status: planned | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:47:28+09:00

## 1. 개요
- **원 요구·출처**: 대화 요청 — *"LLM에 보내기전에 미리보기하고 너가 직접 DOM 조작해서 조정한거 먼저 보여주고 하면 안되나?"* / *"자연어로 그림자 은은하게 하면 미리보기로 한번 보고 그 다음에 수정해야 토큰 낭비도 줄어들거아니야"*.
- **배경 및 문제**: 현재 CSSPicker는 에이전트가 소스 파일을 직접 수정한 뒤에야 HMR로 변경 결과를 확인할 수 있다. "그림자 은은하게" 같은 자연어 스타일 요청을 여러 번 미세 조정할 때마다 소스 읽기·수정·HMR 왕복이 반복되어 LLM 토큰 낭비, 대기 시간 증가, 소스 파일 오염(`git diff` 누적)이 발생한다.
- **해결 방향**: 기존 `MCP → Daemon HTTP → WsHub.broadcast → SidePanel → Background SW → Content PreviewEngine` 파이프라인을 재사용(D-01)하여 에이전트가 소스 수정 전 임시 스타일(및 다중 시안 비교)을 브라우저에 즉시 적용한다. 사용자가 SidePanel에서 시안을 비교·되돌리기·확정하면 확장→데몬 HTTP `POST`로 결정 상태를 기록(D-02)하고, 사용자가 에이전트에게 "확정한 거 반영해줘"로 이어갈 때 에이전트가 확정 시안을 조회해 실제 소스에 1회 반영한 뒤 프리뷰를 정리한다.
- **다음 단계(인계 지시)**: `intent.md` 미해결 질문 3건 확정 완료 상태에서 본 `spec.md`·`plan.md` 산출로 Spec/Plan Gate를 개방하며, 구현 착수는 사용자 명시 지시 후 `plan.md` Step 1~8 순서로 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- **CSS/스타일 중심 라이브 프리뷰(확정)**: 색·여백·그림자·폰트·레이아웃·의사 클래스(`:hover` 등) 임시 적용. 기존 `PreviewEngine` 단일 `<style id="__csspicker_preview__">` 재사용으로 React 리렌더링에 안전하게 동작한다.
- **다중 시안 비교 1차 포함(확정)**: 에이전트가 1~5개 시안(예: 안 1 / 안 2 / 안 3)을 한 번에 전달하고, 사용자가 SidePanel에서 클릭으로 즉시 전환 비교한다.
- **확정 상태 기록 및 후속 반영 연계(확정)**: 사용자가 SidePanel에서 `[마음에 듦 → 소스 반영]`·`[되돌리기]`·`[조금만 더 수정]`을 선택하면 데몬에 확정/거절/수정 피드백 상태를 기록하고, 사용자가 에이전트에게 "반영해줘" 요청 시 에이전트가 `get_preview_status`로 확정 시안을 조회해 소스에 1회 반영한 뒤 `clear_preview`로 정리한다.
- **공유 계약·검증 SSOT 동기화**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(`§6.4.4`, `§6.4.5`, `§6.5`) 선행 갱신, `@csspicker/shared` 스키마·상수·CSS 안전성 검증기 신설, `scripts/verify-docs.mjs` 레지스트리 동기화.
- **프리뷰 키 공간 격리 및 안전 타깃 해석**: 사용자 draft 프리뷰·`HOVER_PIN_KEY`와 에이전트 프리뷰 키 공간 격리, `changeId`(`data-cp-mount`) 재사용 및 안전 가드가 적용된 일반 `cssSelector` 타깃 해석.

### Out-of-scope
- **DOM 구조·텍스트·클래스 조작**: 텍스트 내용 변경, HTML 삽입, 클래스 추가/삭제, DOM 트리 이동은 1차 범위에서 제외한다(Q1 확정: A. CSS/스타일 중심).
- **MCP long-poll 대기 자동 반영**: SidePanel 확정 시 MCP 도구가 장시간 대기해 자동 소스 반영하는 방식은 제외한다(Q3 확정: ② 데몬 기록 후 사용자 요청).
- **데몬 상시 실행·페어링 방식 변경**: `launchd`/auto-start, Chrome Native Messaging 페어링 제거는 별도 사용성 intent 후보로 제외한다.
- **별도 형제 intent 범위**: `INT-20261215-140844-dom-drag-move-edit`(드래그 DOM 이동), `INT-20261215-140846-daemon-headless-cli-runner`(Headless CLI 실행).
- **외부 전역 스킬 파일 수정**: `~/.gemini/config/skills/z_skill_csspicker/SKILL.md`는 본 저장소 외부 자산이므로 코드 구현 범위에서 직접 수정하지 않고, 완료 후 별도 워크플로우 안내 갱신 대상으로 분리한다.

### 전제 (Prerequisites)
- `INT-20261204-014556`(코어 계약·브리지 데몬), `INT-20261204-014557`(Extension SidePanel·프리뷰 엔진) 완료 기반 위에서 확장한다.

## 3. 영향 시스템 · 모듈 · 데이터
| 영역 | 실존 파일 (`경로:라인`) | 변경 내용 |
| :--- | :--- | :--- |
| 계약 SSOT | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (`§6`, `§6.4.4`, `§6.4.5`, `§6.5`) | 신규 프리뷰 HTTP 엔드포인트 5종, WS 이벤트 4종, MCP 도구 3종 선행 등록(`AGENTS.md` §4-2) |
| 문서 검증 | `scripts/verify-docs.mjs:17,52,114-149,278-316` | §6.4.4 엔드포인트 레지스트리 동기화 확인 및 테스트 갱신 |
| `@csspicker/shared` | `packages/shared/src/constants.ts:2-8,30,33-37` | `AGENT_PREVIEW_KEY_PREFIX` 및 프리뷰 상한·TTL 상수 추가 |
| `@csspicker/shared` | `packages/shared/src/schemas/ws-events.ts:9-28` | `WsServerEventSchema`에 `preview:created`·`preview:updated`·`preview:decided`·`preview:cleared` 4종 추가 |
| `@csspicker/shared` | `packages/shared/src/schemas/http.ts:17-150` | 프리뷰 HTTP 요청/응답 스키마 및 `NotFoundErrorSchema`(필요 시) export 연동 |
| `@csspicker/shared` | `packages/shared/src/schemas/mcp.ts:13-49` | `preview_styles`·`get_preview_status`·`clear_preview` 입출력 스키마 추가 |
| `@csspicker/shared` | `packages/shared/src/schemas/preview.ts` (신규), `packages/shared/src/css-safety.ts` (신규), `packages/shared/src/index.ts:1-236` | `PreviewSession`/`PreviewVariant`/`PreviewPatch` 스키마 및 순수 TS CSS 안전성 검증기 신설·re-export |
| `@csspicker/daemon` | `packages/daemon/src/server.ts:184,234-240,251-278,299`, `packages/daemon/src/ws-hub.ts:15-21,52-178,159-173`, `packages/daemon/src/security.ts:17,57-72` | `createPreviewStore` 인스턴스화, 라우터 등록, `sweepTimer` 만료 정리, `AuthClient` 권한 분기 적용(`ws-hub.ts` 단방향 유지) |
| `@csspicker/daemon` | `packages/daemon/src/preview-store.ts` (신규), `packages/daemon/src/routes/previews.ts` (신규) | 인메모리 프리뷰 세션 스토어(TTL·상한) 및 `/previews*` HTTP 핸들러 5종 |
| `@csspicker/mcp-server` | `packages/mcp-server/src/tools.ts:16-22,37-127`, `packages/mcp-server/src/daemon-client.ts:47-53,106-355` | `TOOL_NAMES` 3종 추가·`registerTools` 등록, `DaemonClient`에 프리뷰 HTTP 프록시 메서드 3종 추가 |
| `@csspicker/extension` (연결·스토어) | `packages/extension/lib/daemon-client/connection.ts:74-315,252-266`, `packages/extension/lib/edit-store/provider.tsx:200-205`, `packages/extension/lib/edit-store/reducer.ts:192-229`, `packages/extension/lib/edit-store/effects.ts:40-75,170-186` | `preview:*` WS 이벤트 수신·WS 재연결 시 `GET /previews` 재동기화, SidePanel 프리뷰 상태 관리 및 Content 프리뷰 동기화 effect |
| `@csspicker/extension` (메시지·라우터) | `packages/extension/lib/messages/types.ts:16-37,116-136`, `packages/extension/lib/messages/background-router.ts:74-100,277-392,368-392`, `packages/extension/lib/messages/install-content.ts:77-396` | `AGENT_PREVIEW_SET`/`AGENT_PREVIEW_CLEAR`/`AGENT_PREVIEW_RESULT` 메시지 타입·수기 타입가드·라우팅·Content 핸들러 추가 |
| `@csspicker/extension` (프리뷰 엔진) | `packages/extension/lib/preview/engine.ts:48,55-159`, `packages/extension/lib/preview/controller.ts:51-132`, `packages/extension/lib/preview/rule.ts:8,32-94`, `packages/extension/lib/preview/targets.ts:75-147` | `__agent-preview__:` 키 공간 격리, `changeId`·`cssSelector` 타깃 해석(안전 가드), `@csspicker/shared` CSS 검증 재사용 |
| `@csspicker/extension` (SidePanel UI) | `packages/extension/entrypoints/sidepanel/App.tsx:352-374,873-971`, `packages/extension/components/EditPanel.tsx:46-215`, `packages/extension/components/BatchQueue.tsx:24-109`, `packages/extension/components/QueueItemRow.tsx:45-200`, `packages/extension/components/AgentPreviewPanel.tsx` (신규) | 다중 시안 전환·확정·되돌리기·수정 피드백 UI (`components/ui` 프리미티브 `Panel`·`Button`·`Badge`·`Banner`·`ToggleButton`·`Textarea` 재사용) |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (에이전트 프리뷰 생성 및 다중 시안 전달)**: 에이전트가 MCP `preview_styles` 호출 시 `mcp-server`는 데몬 `POST /previews`로 프록시한다. 데몬은 1~5개 시안(`variants`)과 각 시안의 CSS 패치를 스키마·안전성 검증한 뒤 인메모리 스토어에 `status: 'active'`로 저장하고, `activeVariantId`를 첫 시안(또는 지정 시안)으로 설정하며 WS `preview:created`를 브로드캐스트한다.
- **FR-02 (브라우저 실시간 임시 CSS 적용 및 타깃 해석)**: Extension은 `preview:created`·`preview:updated` 수신(또는 WS 재연결 `resync`) 시 `GET /previews`로 최신 활성 세션을 조회하고, Background SW를 통해 활성 탭 Content Script에 `AGENT_PREVIEW_SET`을 전달한다. Content Script의 `PreviewController`는 다음 두 타깃을 해석해 `PreviewEngine`에 임시 규칙을 주입하고 매칭 결과(`AGENT_PREVIEW_RESULT`)를 SidePanel에 회신한다.
  1. `kind: 'change'`: 기존 Pick/Pending 항목의 `changeId`에 대응하는 `mountTokens`(`data-cp-mount`)로 요소 해석.
  2. `kind: 'selector'`: `document.querySelectorAll(cssSelector)`로 해석하되, 안전 가드(문법 오류 차단, `html`/`body`/`head`/`script`/`style` 루트·위험 태그 단독 매칭 차단, 최대 매칭 수 `MAX_PREVIEW_SELECTOR_MATCHES = 50` 초과 시 초과분 제외 + 경고)를 적용.
- **FR-03 (프리뷰 키 공간 격리)**: `PreviewController`는 에이전트 프리뷰 규칙을 `AGENT_PREVIEW_KEY_PREFIX` (`'__agent-preview__:'`) 접두사 키로만 등록한다.
  1. 사용자 draft Reset/Undo 및 기존 `PREVIEW_CLEAR`는 `HOVER_PIN_KEY`(`'__hover-pin__'`)와 동일하게 `'__agent-preview__:'` 키를 보존한다.
  2. `AGENT_PREVIEW_CLEAR`는 `'__agent-preview__:'` 키(특정 `previewId` 지정 시 해당 prefix만)만 제거하며 사용자 draft 규칙을 보존한다.
  3. 탭 네비게이션(`onTabNavigated`) 시에는 DOM이 교체되므로 양쪽 모두 정리한다.
- **FR-04 (다중 시안 클릭 전환 비교)**: SidePanel의 `AgentPreviewPanel`은 활성 프리뷰 세션의 시안 목록(예: 안 1 / 안 2 / 안 3)을 `ToggleButton` 그룹으로 표시한다. 사용자가 다른 시안을 클릭하면 Extension은 Content Script에 즉시 `AGENT_PREVIEW_SET`을 보내 화면을 전환하고, 동시에 데몬 `POST /previews/:id/decision` `{ action: 'select', variantId }`를 호출해 서버 상태와 동기화한다.
- **FR-05 (사용자 확정·되돌리기·추가 수정 회신)**: SidePanel은 다음 3가지 결정을 HTTP `POST /previews/:id/decision`으로 데몬에 전송한다(D-02: WS 업스트림 미사용).
  1. `[마음에 듦 → 소스 반영]` (`action: 'approve'`): 데몬이 `status: 'approved'`, `approvedVariantId`를 기록하고 WS `preview:decided`를 브로드캐스트한다. SidePanel은 확정 완료 배너("에이전트에게 '확정한 시안 반영해줘'라고 요청하세요")를 표시한다.
  2. `[되돌리기]` (`action: 'reject'`): 데몬이 `status: 'rejected'`를 기록하고 WS `preview:decided`를 브로드캐스트하며, Extension은 즉시 `AGENT_PREVIEW_CLEAR`로 브라우저 DOM 임시 스타일을 원복한다.
  3. `[조금만 더 수정]` (`action: 'revise'`, `feedback` 필수): 데몬이 `status: 'rejected'`, `feedback`을 기록하고 WS `preview:decided`를 브로드캐스트한다. Extension은 사용자가 에이전트에게 추가 조정을 요청할 수 있도록 상태를 표시한다.
- **FR-06 (확정 상태 조회 및 프리뷰 정리 MCP 도구)**:
  1. `get_preview_status`: `GET /previews/:id` 또는 `GET /previews`를 프록시해 현재/확정된 프리뷰 세션의 `status`, `approvedVariantId`, 해당 시안의 `patches`, 사용자 `feedback`을 반환한다.
  2. `clear_preview`: `POST /previews/clear`를 프록시해 지정 `previewIds`(생략 시 전체 활성/확정 프리뷰)를 `status: 'cleared'`로 전이하고 WS `preview:cleared`를 브로드캐스트한다. Extension은 수신 시 즉시 `AGENT_PREVIEW_CLEAR`로 DOM 스타일을 제거한다.
- **FR-07 (WS 재연결 및 SidePanel 재오픈 재동기화)**: `packages/extension/lib/daemon-client/connection.ts`의 `resync` 및 SidePanel 마운트 시 `GET /previews`를 호출해 미종결(`active`/`approved`) 프리뷰 세션을 복원하고, 활성 세션이 있으면 현재 활성 시안을 Content Script에 재주입한다.
- **FR-08 (권한 경계 및 CSS 안전성 이중 검증)**:
  1. `AuthClient` 권한 분기: `POST /previews`는 `client === 'mcp'` 전용(Extension 호출 시 `403`), `POST /previews/:id/decision`은 `client === 'extension'` 전용(MCP 호출 시 `403`), `GET /previews*`·`POST /previews/clear`는 양쪽 허용.
  2. CSS 안전성 이중 검증: `@csspicker/shared`의 `validateSafePreviewCss`가 데몬(`POST /previews`)과 확장(`PreviewController`) 양쪽에서 실행되어 중괄호/꺾쇠/미종결 주석·문자열 탈출과 `url(...)`·`@import`·`image-set(...)`·`expression(...)`·`-moz-binding`을 차단한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (성능·응답성)**: 다중 시안 클릭 전환 시 로컬 Extension→Content Script `AGENT_PREVIEW_SET` 적용은 네트워크 왕복 완료를 기다리지 않고 낙관적(optimistic)으로 DOM에 즉시 반영(목표 < 50ms)한 뒤 HTTP `POST /previews/:id/decision`으로 데몬 상태를 동기화한다.
- **NFR-02 (보안 불변식)**:
  - 데몬은 `127.0.0.1` 바인딩(`DAEMON_HOST = '127.0.0.1'`, `19520~19529`)과 `X-CSSPicker-Token` 단일 인증 헤더를 유지하며 `Access-Control-Allow-Origin`을 발행하지 않는다.
  - 페어링 토큰 원문은 로그·stdout·WS·응답 본문에 절대 노출하지 않으며 비교는 상수 시간(`tokensEqual`)을 유지한다.
  - `packages/daemon/src/ws-hub.ts:159-173`의 단방향 `broadcast`와 백프레셔(`bufferedAmount > maxBufferedBytes` 시 `terminate()`) 구조를 변경하지 않는다.
- **NFR-03 (리소스 상한 및 메모리 누수 방지)**: 동시 프리뷰 세션 상한 `MAX_PREVIEW_SESSIONS = 20`(초과 시 `429 queue-full`), 세션 TTL `PREVIEW_SESSION_TTL_MS = 1_800_000`(30분, `sweepTimer` 주기 정리), 시안 최대 5개, 시안당 패치 최대 20개, 패치당 선언 최대 50개, `rawCss` 최대 `65_536`(`MAX_RAW_CSS_LENGTH`), 피드백 최대 1,000자로 제한한다.
- **NFR-04 (패키지 의존 방향 및 빌드 규약)**:
  - `@csspicker/shared` ← `daemon`·`mcp-server`·`extension` 단방향 유지. `@csspicker/shared`는 `zod` 외 런타임 의존성 추가 금지.
  - `@csspicker/extension`은 Node 내장 모듈 및 `zod` 런타임 의존을 추가하지 않고 기존 수기 타입가드(`packages/extension/lib/messages/schemas.ts`) 패턴을 유지한다.
  - Node 패키지(`shared`·`daemon`·`mcp-server`) 상대 경로 import는 `.js` 확장자 필수(`NodeNext`), `enum`/`namespace` 금지(`as const` 유니언), 타입 전용 `import type`, named export 기본.
  - `scripts/verify-invariants.mjs` 전 항목(공유 심볼 중복 선언 금지, 요청 경로 `*Sync` fs 금지, `innerHTML` 금지, `process.cwd()` 금지) 통과.
- **NFR-05 (실행 환경 및 인코딩)**: macOS/Linux/Windows 로컬 개발 환경, Chrome MV3 SidePanel + 로컬 React/HTML 앱(`127.0.0.1` / `localhost` / `[::1]`), `packages/daemon` (`127.0.0.1:19520~19529`), `packages/mcp-server` (stdio). 모든 텍스트 파일은 UTF-8 (No BOM)·순수 LF·2-space 들여쓰기.

## 6. 인터페이스 · 데이터 스키마
> 구분: **[확정]**은 `intent.md` 결정(`D-01`·`D-02`·미해결 질문 3건) 및 기존 §6 계약에서 고정된 항목, **[초안]**은 구현 시 미세 조정 가능한 파라미터·필드명이다.

### 6.1 상수 및 상태 (`packages/shared/src/constants.ts`) — [초안]
```ts
export const AGENT_PREVIEW_KEY_PREFIX = '__agent-preview__:';
export const MAX_PREVIEW_SESSIONS = 20;
export const MAX_PREVIEW_VARIANTS = 5;
export const MAX_PREVIEW_PATCHES_PER_VARIANT = 20;
export const MAX_PREVIEW_DECLARATIONS_PER_PATCH = 50;
export const MAX_PREVIEW_SELECTOR_LENGTH = 500;
export const MAX_PREVIEW_SELECTOR_MATCHES = 50;
export const MAX_PREVIEW_TITLE_LENGTH = 120;
export const MAX_PREVIEW_FEEDBACK_LENGTH = 1_000;
export const PREVIEW_SESSION_TTL_MS = 1_800_000; // 30m
```

### 6.2 프리뷰 도메인 스키마 (`packages/shared/src/schemas/preview.ts`) — [확정: 구조 / 초안: 세부 상한]
```ts
export const PREVIEW_STATUSES = ['active', 'approved', 'rejected', 'cleared', 'expired'] as const;
export type PreviewStatus = (typeof PREVIEW_STATUSES)[number];

export const PREVIEW_PSEUDOS = [':hover', ':focus', ':active', ':focus-visible'] as const;
export type PreviewPseudo = (typeof PREVIEW_PSEUDOS)[number];

export const PreviewTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('change'), changeId: z.string().min(1) }),
  z.object({ kind: z.literal('selector'), cssSelector: z.string().min(1).max(MAX_PREVIEW_SELECTOR_LENGTH) }),
]);

export const PreviewDeclarationSchema = z.object({
  property: z.string().min(1).max(100),
  value: z.string().min(1).max(1_000),
});

export const PreviewPatchSchema = z.object({
  target: PreviewTargetSchema,
  pseudo: z.enum(PREVIEW_PSEUDOS).optional(),
  declarations: z.array(PreviewDeclarationSchema).max(MAX_PREVIEW_DECLARATIONS_PER_PATCH).default([]),
  rawCss: z.string().max(MAX_RAW_CSS_LENGTH).optional(),
}).refine(
  (p) => p.declarations.length > 0 || (p.rawCss !== undefined && p.rawCss.trim().length > 0),
  { message: 'declarations 또는 rawCss 중 하나 이상 필수' },
);

export const PreviewVariantSchema = z.object({
  variantId: z.string().min(1).max(64),
  label: z.string().min(1).max(80),
  description: z.string().max(300).optional(),
  patches: z.array(PreviewPatchSchema).min(1).max(MAX_PREVIEW_PATCHES_PER_VARIANT),
});

export const PreviewSessionSchema = z.object({
  previewId: z.string().min(1),
  title: z.string().min(1).max(MAX_PREVIEW_TITLE_LENGTH),
  workspaceRoot: z.string().optional(),
  tabId: z.number().int().positive().optional(),
  origin: z.string().optional(),
  variants: z.array(PreviewVariantSchema).min(1).max(MAX_PREVIEW_VARIANTS),
  activeVariantId: z.string().min(1),
  status: z.enum(PREVIEW_STATUSES),
  approvedVariantId: z.string().min(1).optional(),
  feedback: z.string().max(MAX_PREVIEW_FEEDBACK_LENGTH).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  expiresAt: z.string(),
});
```

### 6.3 CSS 안전성 검증기 (`packages/shared/src/css-safety.ts`) — [확정]
- 순수 TS 함수(외부 의존성 없음):
  - `validateSafePreviewCss(input: string): { ok: true } | { ok: false; reason: CssSafetyViolation }`
  - `validateSafePreviewDeclaration(property: string, value: string): { ok: true } | { ok: false; reason: CssSafetyViolation }`
- 차단 대상(`CSS_SAFETY_VIOLATIONS` `as const`):
  1. 규칙 탈출 4종(기존 `packages/extension/lib/diff/raw-css.ts:35-81` 승격): `'brace'`(`{`/`}`), `'angle-bracket'`(`<`/`>`), `'unterminated-comment'`, `'unterminated-string'`.
  2. 외부 리소스/실행 차단: `'external-url'`(`url(...)`), `'at-import'`(`@import`), `'image-set'`(`image-set(...)`), `'legacy-exec'`(`expression(...)`, `-moz-binding`, `behavior:`), 주석 제거·CSS 이스케이프(`\u`·`\xx`) 정규화 후 대소문자 무관 탐지.
  3. 속성명 검증: 유효한 CSS 속성명 패턴 `/^(?:--[A-Za-z0-9_-]+|[a-zA-Z][a-zA-Z0-9-]*)$/` 미충족 시 `'invalid-property'`.

### 6.4 HTTP 엔드포인트 (`§6.4.4` 추가 대상) — [확정: D-02·권한 경계 / 초안: 경로·필드]
| 메서드·경로 | 허용 `AuthClient` | 요청 | 응답 | 비고 |
| :--- | :--- | :--- | :--- | :--- |
| `POST /previews` | `'mcp'` 전용 (Extension → `403`) | `{ title, variants, activeVariantId?, workspaceRoot?, tabId?, origin? }` | `{ preview: PreviewSession }` / `400` / `429` | CSS 안전성 검증 실패 시 `400`, 활성 세션 20개 초과 시 `429 queue-full`, 성공 시 WS `preview:created` |
| `GET /previews` | `'mcp' \| 'extension'` | `?status=&workspaceRoot=&includeClosed=` | `{ previews: PreviewSession[] }` | 기본 `includeClosed=false`(`active`·`approved`만 반환), `true`면 `rejected`·`cleared`·`expired` 포함 |
| `GET /previews/:id` | `'mcp' \| 'extension'` | — | `{ preview: PreviewSession }` / `404` | 단일 세션 상세 조회 |
| `POST /previews/:id/decision` | `'extension'` 전용 (MCP → `403`) | `{ action: 'select' \| 'approve' \| 'reject' \| 'revise', variantId?, feedback? }` | `{ preview: PreviewSession }` / `400` / `404` / `409` | `select` → WS `preview:updated`; `approve`/`reject`/`revise` → WS `preview:decided`. 이미 종결(`cleared`/`expired`) 시 `409` |
| `POST /previews/clear` | `'mcp' \| 'extension'` | `{ previewIds?: string[] }` | `{ clearedIds: string[], notFoundIds: string[] }` | 멱등. `previewIds` 생략 시 전체 `active`/`approved` 세션 정리 + WS `preview:cleared` |

### 6.5 WS `/ws` 서버→클라이언트 이벤트 (`§6.4.5` 추가 대상) — [확정: 단방향 / 초안: 페이로드]
- `preview:created`: `{ previewId: string, tabId?: number }`
- `preview:updated`: `{ previewId: string, activeVariantId: string, tabId?: number }`
- `preview:decided`: `{ previewId: string, status: 'approved' | 'rejected', approvedVariantId?: string, tabId?: number }`
- `preview:cleared`: `{ previewIds: string[], tabId?: number }`

### 6.6 MCP `stdio` 도구 계약 (`§6.5` 추가 대상) — [확정: 도구 역할 / 초안: 인자명]
1. `preview_styles(args: { title: string; variants: PreviewVariantInput[]; activeVariantId?: string; workspaceRoot?: string; tabId?: number; origin?: string })` → `{ preview: PreviewSession }` (`POST /previews` 프록시).
2. `get_preview_status(args?: { previewId?: string; workspaceRoot?: string; includeClosed?: boolean })` → `{ previews: PreviewSession[] }` (`GET /previews/:id` 또는 `GET /previews` 프록시).
3. `clear_preview(args?: { previewIds?: string[] })` → `{ clearedIds: string[], notFoundIds: string[] }` (`POST /previews/clear` 프록시).
- 오류 전파는 기존 `packages/mcp-server/src/daemon-client.ts:106-355`의 `daemon-not-running` / `daemon-unreachable` / `daemon-token-mismatch` / `429` `DaemonRequestError` 규약을 그대로 따른다.

### 6.7 Extension 내부 메시지 계약 (`packages/extension/lib/messages/types.ts`) — [초안]
- `AGENT_PREVIEW_SET` (`TO_CONTENT_TYPES`): `{ type: 'AGENT_PREVIEW_SET', tabId?: number, previewId: string, variantId: string, patches: AgentPreviewPatch[] }`
- `AGENT_PREVIEW_CLEAR` (`TO_CONTENT_TYPES`): `{ type: 'AGENT_PREVIEW_CLEAR', tabId?: number, previewId?: string }`
- `AGENT_PREVIEW_RESULT` (`TO_SIDEPANEL_TYPES`): `{ type: 'AGENT_PREVIEW_RESULT', tabId?: number, previewId: string, variantId: string, matchedCount: number, unmatchedTargets: string[], truncatedCount?: number }`

## 7. 예외 · 엣지 케이스
- **E-01 (위험 CSS 주입 시도)**: 선언 값이나 `rawCss`에 `url(https://...)`, `@import`, `image-set(...)`, `}`, `<style>`, `/*` 미종결, CSS 이스케이프 우회(`\75 rl(...)`)가 포함된 경우 데몬 `POST /previews`에서 `400 invalid-request`로 즉시 거부하고, 확장 `PreviewController`에서도 동일 검증기를 재실행해 방어한다.
- **E-02 (잘못된 또는 과도한 `cssSelector`)**: `querySelectorAll` 문법 오류(`DOMException`) 발생 시 해당 패치는 건너뛰고 `unmatchedTargets`에 기록한다. `html`/`body`/`head`/`script`/`style` 루트·위험 태그 단독 매칭은 차단하며, 매칭 요소가 `MAX_PREVIEW_SELECTOR_MATCHES = 50`을 초과하면 앞 50개만 적용하고 `truncatedCount`를 SidePanel 경고 배너로 표시한다.
- **E-03 (`changeId` 미매칭 / DOM 언마운트)**: React 리렌더링·라우트 이동으로 대상 `data-cp-mount` 또는 `cssSelector` 요소가 0개 매칭되면 오류로 크래시하지 않고 `AGENT_PREVIEW_RESULT` `{ matchedCount: 0, unmatchedTargets }`를 SidePanel에 표시해 사용자가 페이지를 확인하거나 되돌릴 수 있게 한다.
- **E-04 (사용자 draft와 에이전트 프리뷰 동시 활성)**: 사용자가 `EditPanel`에서 Reset/Undo를 누르거나 `PREVIEW_CLEAR`가 실행되어도 `'__agent-preview__:'` 키는 제거되지 않는다. 반대로 `clear_preview` 또는 `[되돌리기]` 실행 시 사용자 draft 규칙과 `HOVER_PIN_KEY`는 보존된다.
- **E-05 (권한 경계 위반)**: Extension이 `POST /previews`를 호출하거나 MCP가 `POST /previews/:id/decision`을 호출하면 데몬이 `403 { error: 'forbidden' }`으로 거부한다.
- **E-06 (세션 상한 초과 및 TTL 만료)**: 활성 프리뷰 세션이 `MAX_PREVIEW_SESSIONS = 20`에 도달한 상태에서 `POST /previews` 호출 시 `429 { error: 'too-many-requests', reason: 'queue-full', retryAfterMs: 5000 }`을 반환한다. 30분 경과 세션은 `sweepTimer`가 `expired`로 정리하고 WS `preview:cleared`를 브로드캐스트한다.
- **E-07 (종결 세션에 대한 중복 결정)**: 이미 `cleared` 또는 `expired` 상태인 세션에 `POST /previews/:id/decision` 호출 시 `409`를 반환하며 SidePanel은 최신 목록으로 재동기화한다.
- **E-08 (탭 네비게이션·WS 단절 복구)**: `onTabNavigated` 시 Content 프리뷰는 초기화되며, WS 재연결(`resync`) 시 `GET /previews`로 미종결 세션을 복원해 현재 탭과 `origin`/`tabId`가 일치하면 활성 시안을 재적용한다.
- **E-09 (`revise` 피드백 누락)**: `action: 'revise'` 요청에 빈 `feedback`이 들어오면 `400 invalid-request`로 거부한다.
- **E-10 (다중 시안 ID 중복/불일치)**: `variants` 내 `variantId`가 중복되거나 `activeVariantId`가 `variants`에 존재하지 않으면 `POST /previews`에서 `400 invalid-request`로 거부한다.

## 8. 수용 기준 (AC-n)
- **AC-01 (계약 SSOT·문서 검증 통과)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(`§6.4.4`, `§6.4.5`, `§6.5`)이 선행 갱신되고, `pnpm lint:docs` 및 `pnpm lint:invariants`가 Exit 0으로 통과한다(단, 기존 `intent.md` r4 사전 위반은 §9 리스크 참조).
- **AC-02 (CSS 안전성 이중 검증)**: `validateSafePreviewCss` 단위 테스트가 규칙 탈출 4종과 `url(...)`·`@import`·`image-set(...)`·이스케이프 우회를 모두 차단하며, 데몬 `POST /previews` 통합 테스트에서 악성 CSS가 `400`으로 거부된다.
- **AC-03 (`AuthClient` 권한 경계)**: 데몬 테스트에서 Extension Origin으로 `POST /previews` 호출 시 `403`, MCP 클라이언트로 `POST /previews/:id/decision` 호출 시 `403`이 반환된다.
- **AC-04 (다중 시안 전달·전환·격리)**: MCP `preview_styles`로 2개 이상 시안을 전달하면 데몬→WS→Extension→Content `PreviewEngine`에 즉시 적용되고, SidePanel 시안 전환 클릭 시 DOM 스타일이 즉시 교체되며, 사용자 draft Reset/Undo 시 에이전트 프리뷰가 보존되고 `clear_preview` 시 사용자 draft가 보존됨을 단위·E2E 테스트로 입증한다.
- **AC-05 (확정·되돌리기·수정 피드백 및 조회 루프)**: SidePanel에서 `[마음에 듦 → 소스 반영]`(`approve`) 클릭 시 데몬에 `status: 'approved'`·`approvedVariantId`가 기록되고, MCP `get_preview_status`가 해당 확정 시안과 패치를 반환하며, `clear_preview` 호출 시 DOM 임시 스타일이 완전히 제거된다. `[되돌리기]`(`reject`)와 `[조금만 더 수정]`(`revise` + `feedback`)도 동일하게 검증된다.
- **AC-06 (타깃 해석·안전 가드)**: `kind: 'change'`(`mountTokens` 재사용)와 `kind: 'selector'`(정상 셀렉터, 문법 오류 셀렉터, 50개 초과 매칭 절단, `body` 단독 매칭 차단) 모두 단위 테스트로 검증된다.
- **AC-07 (전체 품질 게이트)**: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm test:scripts`, `pnpm build`, `pnpm test:e2e:core`가 모두 Exit 0으로 통과한다.

## 9. 가정과 리스크
### 확정된 결정 및 가정
- **D-01**: 기존 `MCP → Daemon HTTP → WsHub.broadcast → SidePanel → Background SW → Content PreviewEngine` 파이프라인 재사용(폐기 대안: 별도 WS 서버 또는 외부 브라우저 자동화 도구 단독 사용).
- **D-02**: 확장→데몬 사용자 확정/되돌리기 회신은 기존 HTTP `POST` 패턴 유지(폐기 대안: `ws-hub.ts` 클라이언트 메시지 핸들러 신설).
- **확정 범위 3건**: Q1=A(CSS/스타일 중심), Q2=다중 시안 비교 1차 포함, Q3=② 데몬에 확정 상태 기록 후 사용자 요청으로 반영.
- **가정**: `packages/extension/lib/diff/raw-css.ts:35-81,170-199`의 기존 `validateRawCss` 호출부는 `@csspicker/shared` 승격 검증기를 재사용하거나 호환 래퍼로 유지하여 기존 사용자 Raw CSS 편집 동작에 회귀가 없도록 한다.

### 리스크 및 완화 방안
- **R-01 (`intent.md` 기존 r4 줄번호 표기)**: `docs/intent/planned/INT-20261215-143721-agent-live-preview-before-apply/intent.md`의 `## 제약`과 `## 배경 · 결정 · 참조`에 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` 줄번호 참조가 포함되어 있어 `node scripts/verify-docs.mjs` 실행 시 `intent.md`에서 r4(`no-line-ref`) 위반이 보고된다. 본 `spec.md`·`plan.md`에서는 섹션 앵커만 사용해 신규 위반 0건을 보장하며, 구현 착수 전 또는 착수 시 `intent.md`의 해당 줄번호 표기를 섹션 앵커로 정리할지 사용자와 확인한다.
- **R-02 (단일 `<style>` 내 선택자 특이성 충돌)**: 사용자 draft 규칙과 에이전트 프리뷰 규칙이 동일 요소를 겨냥할 때 규칙 순서에 따라 우선순위가 달라질 수 있다. `PreviewEngine` 직렬화 시 `'__agent-preview__:'` 키 규칙을 사용자 draft 뒤에 배치해 활성 프리뷰가 시각적으로 우선 보이도록 일관성 있게 처리한다.
- **R-03 (Extension `zod` 미의존 제약)**: `@csspicker/extension`은 번들 크기·의존 경계상 `zod`를 직접 사용하지 않고 수기 타입가드를 사용한다. `PreviewSession` 응답 파싱과 `AGENT_PREVIEW_*` 메시지 파싱도 동일하게 경량 수기 검증 함수로 구현하고 단위 테스트로 스키마 정합성을 교차 검증한다.
- **R-04 (외부 전역 `z_skill_csspicker` 워크플로우 동기화)**: 본 저장소 구현 완료 후 사용자가 자연어 요청 시 에이전트가 자동으로 `preview_styles`를 우선 호출하도록 하려면 `~/.gemini/config/skills/z_skill_csspicker/SKILL.md` 후속 갱신이 필요하다(본 intent 완료 후 후속 작업으로 안내).

### 인계 충실성 대조표 (11범주 × 재독 검증)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` (`- 원 요구:`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1·§2·§3 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §1·§4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (27건 코드 실존 ±0행) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§6·§7 | §4·§5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`, `- D-02:` | §1·§6·§9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:`/`- D-02:` 폐기 대안, `## 미해결 질문` 확정 3건 | §2·§6·§7·§9 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(3건 `[x]` 확정)·`## 제약` | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 통과 |

- **새 세션 모의 독해 판정**: 통과 — 새 세션이 `spec.md`와 `plan.md`만으로 계약 SSOT 선행 갱신(`§6.4.4`·`§6.4.5`·`§6.5`), 4개 패키지(`shared`·`daemon`·`mcp-server`·`extension`) 구현 범위, `AuthClient`·CSS 안전성·키 격리 불변식, 단계별 검증 명령을 추측 없이 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음 (`intent.md` 미해결 질문 3건 모두 `[x]` 확정 완료; 구현 세부 파라미터는 §6 `[초안]`으로 명시).
