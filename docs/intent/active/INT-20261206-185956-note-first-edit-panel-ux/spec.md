# Spec: 편집 패널 자연어 스타일 요청(styleRequest) 입력란 중심 UX 개편·메모 보조 입력·CSS 속성 편집 고급 옵션화
- Intent: [INT-20261206-185956](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- 원 요구(intent 원문): `"[IDEA-20261206-010026] 편집 패널을 메모(자연어) 중심 입력 UX로 개편, CSS 속성 편집은 고급 옵션으로 — 목표: CSS 모르는 사용자도 사용 가능 / 관련: INT-20261206-005538"` (출처: `docs/intent/_ideas/INBOX.md` `IDEA-20261206-010026`, 승격 2026-12-06).
- 문제: 현행 `EditPanel.tsx`는 `상태(pseudoState)` → 토큰 힌트 → `HoverPinToggle` → `DeclarationRow` CSS 선언 목록(상시 펼침) → `RawCssInput`(상시 펼침) → `NoteInput` 순으로 CSS 전문가 중심 입력이 상단·전면을 차지하고 있어 CSS를 모르는 사용자가 사용하기 어렵다.
- 해법(D-02): 선행 의존 `INT-20261206-005538`에서 신설되는 자연어 스타일 요청 전용 입력란(`StyleRequestInput`, 필드 `styleRequest`)을 편집 패널의 중심(최상단 주 입력)으로 승격하고, `메모(note)`는 순수 데이터 보조 입력으로 유지하며, CSS 속성 편집(`DeclarationRow` 목록·`RawCssInput` 등)은 기본 접힘 상태의 **고급 옵션**으로 개편한다.
- 선행 게이트 상태: 선행 의존 `INT-20261206-005538`(`docs/intent/done/INT-20261206-005538-note-only-send-to-pending/intent.md` frontmatter `status`)은 `done`으로 완료되었으며, `StyleRequestInput.tsx`·`EditItem.styleRequest`가 코드베이스에 실존한다. 본 intent의 코드 구현은 `INT-20261206-005538` 완료(`done`) 확인 후 착수한다(D-02, intent `- 인계 지시:`).

## 2. 범위 (In-scope / Out-of-scope)
- In-scope
  - `packages/extension/components/EditPanel.tsx` 입력 위계·레이아웃 개편: `StyleRequestInput`(`INT-20261206-005538` 산출) 중심 배치, `NoteInput` 순수 데이터 보조 입력화, CSS 속성 편집 영역 기본 접힘 고급 옵션 토글 도입.
  - 필요 시 고급 옵션 접기/펼치기 전용 컴포넌트(`packages/extension/components/` 하위 `PascalCase.tsx`) 신설 및 요약 배지(접힌 상태에서 편집된 CSS 변경 건수/Raw CSS 여부 표시) 구현.
  - `packages/extension/components/EditPanel.test.tsx` 단위 테스트 갱신·확충(중심 입력 위계, 고급 옵션 기본 접힘/토글, 접힘 상태에서 `styleRequest` 단독 전송·메모 단독 차단 유지, 편집 값 보존).
  - 기존 E2E 테스트(`e2e/tests/ui/token-batch.spec.ts`, `preview-release.spec.ts`, `force-release.spec.ts`, `hover-portal.spec.ts`) 및 보조 헬퍼(`e2e/support/ui.ts`)의 고급 옵션 기본 접힘 대응 갱신.
- Out-of-scope
  - `styleRequest` 공유 계약 필드 신설·전송 불변식 확장·`sanitizeStyleRequest`·`StyleRequestInput` 최초 신설·MCP 별도 필드(`userDesiredVisualResult`) 전달·`QueueItemRow.tsx` `summaryOf(item)` 요약 보강 자체 — 선행 의존 `INT-20261206-005538` 소관.
  - `note`(메모)를 자연어 지시로 해석하는 변경 — 프롬프트 인젝션 경계 붕괴로 폐기(D-02, `INT-20261206-005538` D-04·D-05, `INT-20261204-014558` R-11).
  - `@csspicker/shared` 추가 스키마 변경, `packages/daemon`·`packages/mcp-server` 변경, `chrome.storage`/`localStorage` 기반 접기 상태 영속화.
  - `packages/extension/lib/edit-store/` 상태 모델·프리뷰 전송(`effects.ts`) 로직 변경.

## 3. 영향 시스템 · 모듈 · 데이터
| 패키지 | 경로:라인 (±0행 확인) | 현재 사실 | 변경 방향 |
| :--- | :--- | :--- | :--- |
| extension | `packages/extension/components/EditPanel.tsx:67-207` | `<header>`(`:71-87`) → `pseudoState`(`:89-108`) → 토큰 힌트(`:110-125`) → `HoverPinToggle`(`:127-135`) → `DeclarationRow` 목록(`:137-167`, 상시 펼침) → `RawCssInput`(`:169`, 상시 펼침) → `NoteInput`(`:170`) → `InstanceImpactBadge`(`:172-181`) → 하단 액션 바(`:183-201`) → 전송 불가 사유(`:202-206`) | `StyleRequestInput`(`005538` 산출) 최상단 주 입력 배치, `NoteInput` 보조 입력 유지, CSS 속성 편집 영역 기본 접힘 고급 옵션 섹션으로 감싸기 |
| extension | `packages/extension/components/NoteInput.tsx:1-26` | `#edit-note`, `aria-label="메모"`, `rows={2}`, 상시 펼침 | 보조 입력 위계·순수 데이터 안내 문구 보강(필요 시) |
| extension | `packages/extension/components/RawCssInput.tsx:1-38` | `#raw-css`, `aria-label="Raw CSS"`, 상시 펼침 | 고급 옵션 섹션 내부로 이동(컴포넌트 계약 유지) |
| extension | `packages/extension/components/DeclarationRow.tsx:1-68` | baseline 속성별 행 입력 | 고급 옵션 섹션 내부로 이동(컴포넌트 계약 유지) |
| extension | `packages/extension/components/HoverPinToggle.tsx:1-105` | `hover` 고정 토글 | Q-1 확정 결과에 따라 고급 옵션 포함 또는 상시 노출 유지 |
| extension | `packages/extension/components/InstanceImpactBadge.tsx:1-42` | `instanceCount >= 2` 경고·확인 체크박스 | 고급 옵션 외부(하단 액션 바 직전) 상시 노출 유지 |
| extension | `packages/extension/components/EditPanel.test.tsx:1-315` | `EditPanel` 단위 테스트(메모 단독 차단·선언 편집·Raw CSS·토큰 힌트 등) | 고급 옵션 기본 접힘·토글 동작·`StyleRequestInput` 중심 배치 케이스 추가 및 기존 CSS 편집 테스트 펼침 절차 반영 |
| extension | `packages/extension/entrypoints/sidepanel/App.tsx:1172-1189` | `EditPanel` 마운트 지점 | `EditPanel` props 계약 유지 시 무변경(확인 대상) |
| extension | `packages/extension/lib/edit-store/selectors.ts:18-31` | `selectSendBlockReason` | 무변경(기존 전송 차단·허용 규칙 100% 유지) |
| extension | `packages/extension/lib/edit-store/provider.tsx:28-55` | 인메모리 상태만 유지(`chrome.storage`/`localStorage` 영속화 없음) | 무변경(고급 옵션 펼침 상태는 컴포넌트 로컬 상태로 관리) |
| extension | `packages/extension/lib/edit-store/effects.ts:36-74` | `sendPreviewSet`(`:57`) | 무변경(접기/펼치기 토글로 불필요한 프리뷰 재전송 없음) |
| extension | `packages/extension/components/BatchQueue.tsx:39`, `:73-88` | `canSend`, 일괄 전송 버튼 | 무변경 |
| extension | `packages/extension/components/QueueItemRow.tsx:23-30` | `summaryOf` (`005538`에서 `styleRequest` 요약 보강 예정) | 무변경 |
| shared | `packages/shared/src/schemas/pending-change.ts:15-68` | 공유 계약 스키마 | 무변경(`005538` 완료 전제 하에 추가 계약 변경 불필요) |
| e2e | `e2e/support/ui.ts:236`, `:240` | UI 상호작용 헬퍼 | 고급 옵션 펼침 공용 헬퍼(예: `openAdvancedOptions`) 추가 검토 |
| e2e | `e2e/tests/ui/token-batch.spec.ts:24-32`, `:43`, `:62` | `[data-authored-token-hint]`, `[aria-label="background-color 값"]`, `[data-token-match-hint]`, `#raw-css` 직접 조작 | 고급 옵션 기본 접힘 시 펼침 단계 선행 추가 |
| e2e | `e2e/tests/ui/preview-release.spec.ts:31` | `#raw-css` 직접 조작 | 고급 옵션 펼침 단계 선행 추가 |
| e2e | `e2e/tests/ui/force-release.spec.ts:20` | `#raw-css` 직접 조작 | 고급 옵션 펼침 단계 선행 추가 |
| e2e | `e2e/tests/ui/hover-portal.spec.ts:21`, `:29-35` | `select[aria-label="상태(pseudoState)"]`, `button[aria-label="hover 고정 토글"]` 직접 조작 | Q-1에서 `pseudoState`·`HoverPinToggle`을 고급 옵션에 포함할 경우 펼침 단계 선행 추가 |
| 선행 intent | `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/intent.md`(frontmatter `status`), 같은 폴더 `spec.md`·`plan.md`(`StyleRequestInput` 신설 항목) | `status: done`, `StyleRequestInput.tsx` 신설 및 `<NoteInput>` 위 단순 배치 완료 | 본 intent 구현 전 완료(`done`) 선행 필수 |
| 참조 문서 | `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md` | NFR-09·§6.3.1·§6.3.4·X-15·R-11(`note` 순수 데이터 원칙) | 원칙 준수(무변경) |
| 자산 인덱스 | `docs/code-asset-index/COMPONENTS.md:13-19` | UI Components·Custom Hooks 미스캔, 아코디언/접기 공통 컴포넌트 없음 | 공통 접기 컴포넌트 부재 확인 — `packages/extension/components/` 내 경량 구현 |

- 데이터: 신규 영속 데이터·공유 스키마 필드 없음. 고급 옵션 펼침/접힘 상태는 `EditPanel` 내부 UI 상태로만 관리한다.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (자연어 스타일 요청 중심 배치)**: `EditPanel.tsx`에서 `StyleRequestInput`(`INT-20261206-005538` 산출)을 `<header>`(선택 요약·`타깃 분리됨` 배지) 직후 최상단 주 입력 영역으로 배치하여, 편집 패널을 열었을 때 CSS 비전문가가 가장 먼저 자연어 스타일 요청 입력란과 전송 액션을 인지·사용할 수 있게 한다.
- **FR-2 (메모 보조 입력 유지)**: `NoteInput`(`#edit-note`, `aria-label="메모"`)은 순수 데이터 보조 입력으로 유지하며, 자연어 지시 입력란(`StyleRequestInput`)과 시각적·문구적으로 구분되어 단독 전송 불가(E-09) 및 지시 미해석 원칙(D-02)을 사용자가 오해하지 않게 한다(배치·접힘 여부는 §10 Q-3 확정 따름).
- **FR-3 (CSS 속성 편집 고급 옵션화·기본 접힘)**: CSS 선언 목록(`DeclarationRow` 목록)과 `RawCssInput`을 고급 옵션 접기/펼치기 섹션으로 묶고 초기 렌더링 상태를 **접힘(collapsed)**으로 둔다(`pseudoState`·토큰 힌트·`HoverPinToggle`의 포함 여부는 §10 Q-1 확정 따름).
- **FR-4 (고급 옵션 접근성·변경 요약 배지)**: 고급 옵션 토글 컨트롤은 접근 가능한 버튼/요약(`aria-expanded`, `aria-controls` 또는 시맨틱 토글)과 키보드 조작(Enter/Space)을 제공하며, 접힌 상태에서도 해당 항목에 CSS 선언 변경 또는 Raw CSS 입력이 있으면 요약 배지(예: 변경 건수·Raw CSS 표시)를 노출한다.
- **FR-5 (편집 상태 보존 및 항목 전환 동작)**: 고급 옵션을 접거나 펼쳐도 `item.edits`·`item.changes`·`item.rawCss`·`item.pseudoState` 등 편집 상태는 유지되며, 이미 CSS 편집값이 있는 항목으로 전환했을 때의 펼침 동작은 §10 Q-2 확정 정책을 따른다.
- **FR-6 (필수 안전·전송 컨트롤 상시 노출)**: `<InstanceImpactBadge>`(`instanceCount >= 2` 경고·확인 체크박스), `프리뷰` 체크박스(`aria-label="프리뷰"`), `Pending 일괄 전송` 버튼(`disabled={blockReason !== null || sendDisabled}`), 전송 불가 사유(`[data-send-block="true"]`)는 고급 옵션 접힘 상태에서도 항상 노출되고 기존 차단/허용 규칙 그대로 동작한다.
- **FR-7 (단위·E2E 테스트 정합성)**: `EditPanel.test.tsx`와 영향받는 E2E(`token-batch.spec.ts`, `preview-release.spec.ts`, `force-release.spec.ts`, Q-1에 따라 `hover-portal.spec.ts`)가 고급 옵션 기본 접힘 구조에서 모두 통과하도록 갱신하고, 자연어 중심 입력·고급 옵션 토글 테스트를 추가한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (프롬프트 인젝션 경계 보존)**: `note`·`rawCss`·페이지 유래 문자열은 순수 데이터로만 유지하고 자연어 지시 입력은 `styleRequest`만 사용한다(`INT-20261206-005538` D-04·D-05, `INT-20261204-014558` NFR-09·X-15·R-11).
- **NFR-2 (공유 계약 무변경·변경 시 순서 준수)**: `INT-20261206-005538` 완료 전제 하에 `@csspicker/shared` 추가 변경은 0건이다. 예외적으로 공유 계약 변경이 필요해질 경우 `AGENTS.md §4.2`에 따라 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 선 갱신한다.
- **NFR-3 (코드 컨벤션·최소 변경)**: `AGENTS.md §3`(Surgical Changes), `§4.1`(`extension`에서 Node 내장 모듈 import 금지), `§4.3`(`as const`, `import type`), `§4.4`(named export 기본), `§4.5`(React 컴포넌트 `PascalCase.tsx`, 테스트 `*.test.ts(x)`).
- **NFR-4 (접근성·사이드이펙트 없음)**: 고급 옵션 토글은 `aria-expanded`와 DOM 가시성이 일치하고 키보드로 조작 가능해야 하며, 토글 조작만으로 `sendPreviewSet`(`effects.ts:36-74`) 등 불필요한 부수효과를 유발하지 않는다.
- **NFR-5 (인코딩·포맷)**: `AGENTS.md §2` UTF-8 No BOM·순수 LF·파일 끝 개행·2-space 들여쓰기 준수.
- **NFR-6 (검증 명령)**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check`, E2E 수정 시 `pnpm typecheck:e2e` 및 `pnpm test:e2e` 통과.
- **NFR-7 (환경·재현)**: intent `- 환경·재현:` `(해당 사항 없음)` — 로컬 pnpm 모노레포 환경(Node/Vitest/WXT/Playwright)에서 검증한다.

## 6. 인터페이스 · 데이터 스키마
- **[확정] 공유 계약·스토어 무변경**: `PendingChange` 스키마(`packages/shared/src/schemas/pending-change.ts:15-68`), `EditItem`/`DraftPatch`(`packages/extension/lib/edit-store/types.ts:23-59,85-99`), `selectSendBlockReason`(`selectors.ts:18-31`)는 `INT-20261206-005538` 완료 상태 그대로 사용한다.
- **[확정] `EditPanel` 외부 Props 유지**: `packages/extension/entrypoints/sidepanel/App.tsx:1172-1189`의 `EditPanel` 마운트 인터페이스를 불필요하게 깨지 않는다.
- **[초안: D-S1] 고급 옵션 섹션 UI 인터페이스**:
  - `EditPanel.tsx` 내부 또는 신규 컴포넌트 `packages/extension/components/AdvancedCssSection.tsx`(named export `AdvancedCssSection`)로 분리 가능.
  - 토글 버튼 속성 초안: `type="button"`, `aria-expanded={open}`, `aria-controls="advanced-css-options"`, `data-advanced-toggle="true"`, 라벨 예 `"고급 옵션 (CSS 속성 편집)"` + 변경 시 배지(예: `변경 N건` / `Raw CSS`).
  - 콘텐츠 컨테이너 초안: `id="advanced-css-options"`, 접힘 시 미렌더링 또는 `hidden` 처리(테스트 셀렉터·E2E 가시성 일관성은 구현 설계 시 확정; 미렌더링 시에도 편집 상태는 `EditItem` 스토어에 보존).
- **[초안: D-S2] 입력 위계 배치(상단 → 하단)**:
  1. `<header>` (제목 `편집`, 선택 요약 `[data-selection-summary="true"]`, `타깃 분리됨` 배지 `[data-detached-target="true"]`)
  2. `<StyleRequestInput>` (주 입력, 상시 노출, 최상단 강조)
  3. `<NoteInput>` (순수 데이터 보조 입력 — 구체 위치·접힘 여부는 §10 Q-3 확정 따름)
  4. 고급 옵션 토글 및 접힘 영역 (`DeclarationRow` 목록 + `RawCssInput`; `pseudoState`·토큰 힌트·`HoverPinToggle` 포함 여부는 §10 Q-1 확정 따름)
  5. `<InstanceImpactBadge>` (상시 노출)
  6. 하단 액션 바 (`프리뷰` 체크박스 + `Pending 일괄 전송` 버튼) 및 전송 불가 사유(`[data-send-block="true"]`)
- **폐기 대안 (D-02)**: 메모(`note`) 입력란을 자연어 지시 중심 입력으로 승격·해석하는 접근은 프롬프트 인젝션 경계 붕괴(`005538` D-04·D-05, `014558` R-11)로 기각한다.

## 7. 예외 · 엣지 케이스
- **E-1 (선행 의존 미구현 상태에서 착수 시도)**: `INT-20261206-005538`이 `done`이 아니거나 `StyleRequestInput`·`EditItem.styleRequest`가 코드베이스에 부재하면 본 intent 구현을 착수하지 않고 즉시 중단한다.
- **E-2 (고급 옵션 접힘 상태에서 `styleRequest` 단독 전송)**: 고급 옵션을 한 번도 펼치지 않은 채 `StyleRequestInput`에만 입력해도 `Pending 일괄 전송` 버튼이 활성화되고 정상 전송된다(`instanceCount >= 2` 미확인 차단은 유지).
- **E-3 (고급 옵션 접힘 상태에서 `note` 단독 입력)**: `NoteInput`에만 텍스트를 입력해도 `styleRequest`·`changes`·`rawCss`가 모두 비어 있으면 전송 불가 사유(`[data-send-block="true"]`)와 버튼 비활성이 유지된다(E-09 보존).
- **E-4 (고급 옵션 편집 후 접기)**: `DeclarationRow`나 `RawCssInput`을 수정한 뒤 고급 옵션을 다시 접어도 편집 값과 프리뷰·전송 가능 상태가 유실되지 않고, 접힌 헤더에 변경 요약 배지가 표시된다.
- **E-5 (항목 전환 시 접힘 상태 및 기존 편집값)**: 큐에서 다른 항목으로 전환할 때 편집값이 이미 존재하는 항목의 펼침 동작은 §10 Q-2 확정안을 따르며, 다른 항목의 편집 상태가 섞이지 않는다.
- **E-6 (`baseline`이 비어 있는 항목)**: `item.baseline.size === 0`인 경우에도 고급 옵션을 펼쳤을 때 `RawCssInput`은 정상 노출·편집 가능하고 레이아웃 깨짐이 없다.
- **E-7 (기존 E2E 셀렉터 가시성 깨짐)**: `token-batch.spec.ts:24-32,43,62`, `preview-release.spec.ts:31`, `force-release.spec.ts:20`, `hover-portal.spec.ts:21,29-35`가 접힌 상태의 `#raw-css`·`[aria-label="background-color 값"]` 등에 바로 접근하면 타임아웃 실패한다 → E2E 헬퍼에서 고급 옵션 펼침을 선행하도록 갱신한다.
- **금지**: `note`를 지시 입력으로 오도하는 라벨·동작 변경, `StyleRequestInput`·`InstanceImpactBadge`·전송 버튼을 고급 옵션 내부로 숨기는 배치, 공유 계약 무단 수정.

## 8. 수용 기준 (AC-n)
- **AC-1 (선행 의존 검증)**: 착수 시점에 `INT-20261206-005538`이 `done`이고 `StyleRequestInput.tsx` 및 `EditItem.styleRequest`가 실존함이 확인된다.
- **AC-2 (중심 입력 위계)**: `EditPanel.test.tsx`에서 초기 렌더링 시 `StyleRequestInput`이 `<header>` 바로 아래 주 입력으로 노출되고, 고급 옵션 토글의 `aria-expanded="false"`이며 `DeclarationRow`·`RawCssInput`이 초기 숨김 상태임을 단언한다.
- **AC-3 (고급 옵션 토글·요약·상태 보존)**: 토글 클릭(및 키보드)으로 고급 옵션을 펼치면 `DeclarationRow`·`RawCssInput`이 노출되어 편집 가능하고, 편집 후 다시 접어도 값이 유지되며 접힌 토글 헤더에 변경 요약이 표시됨을 단위 테스트로 단언한다.
- **AC-4 (보안·전송 불변식 유지)**: 고급 옵션이 접힌 상태에서 `styleRequest` 단독 입력 → 전송 버튼 활성, `note` 단독 입력 → 전송 차단(`[data-send-block="true"]`) 및 버튼 비활성 유지, `instanceCount >= 2` 미확인 시 `<InstanceImpactBadge>`가 상시 노출되어 전송을 차단함을 단언한다.
- **AC-5 (확정 정책 반영)**: §10 미해결 질문 Q-1(고급 옵션 포함 범위), Q-2(기존 CSS 편집값 항목 자동 펼침 여부), Q-3(메모 배치·접힘 여부)의 확정 결과가 `EditPanel.tsx` 및 단위 테스트에 정확히 반영된다.
- **AC-6 (E2E·정적 검증 통과)**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check`가 모두 Exit 0이고, E2E 갱신 시 `pnpm typecheck:e2e` 및 영향 UI E2E(`token-batch`, `preview-release`, `force-release`, `hover-portal`)가 통과한다.

## 9. 가정과 리스크
- **D-01 (intent)**: INBOX 승격 — `IDEA-20261206-010026` 1건 = 1 intent 생성 / 근거: 사용자 전체 11건 승격 선택·INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음.
- **D-02 (intent)**: 편집 패널 중심 입력을 메모가 아닌 자연어 스타일 요청(`styleRequest`) 입력란으로 재정의하고 메모는 순수 데이터 보조 입력·CSS 속성 편집은 고급 옵션으로 둔다(`INT-20261206-005538` 완료 후 착수, 폴더명 유지) / 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), 메모 중심 해석 시 프롬프트 인젝션 경계 붕괴(`005538` D-04·D-05, `014558` R-11) / 폐기 대안: 메모를 자연어 지시로 사용.
- **A-1 (가정)**: `INT-20261206-005538` 구현 완료 시 `packages/extension/components/StyleRequestInput.tsx`가 `EditPanel.tsx`에 통합되어 있으며, 본 intent는 해당 컴포넌트를 재사용해 배치·시각적 위계만 개편한다.
- **A-2 (가정)**: `packages/extension/lib/edit-store/provider.tsx:28-55`는 인메모리 상태만 유지하므로, 고급 옵션 접힘 상태 역시 별도 영속 저장 없이 컴포넌트 로컬 상태로 충분하다.
- **R-1 (리스크, 선행 의존 차단)**: `INT-20261206-005538`은 `done`으로 해소되었으나(`StyleRequestInput` 실존), 선행 완료 전 착수하면 `StyleRequestInput` 및 전송 경로가 부재해 구현 불가 → `plan.md` Step 0에서 선행 완료 게이트를 강제 검증한다.
- **R-2 (리스크, 기존 테스트 회귀)**: 고급 옵션 기본 접힘 적용 시 `EditPanel.test.tsx`와 기존 UI E2E 4종(`token-batch.spec.ts:24-32,43,62`, `preview-release.spec.ts:31`, `force-release.spec.ts:20`, `hover-portal.spec.ts:21,29-35`)이 접힌 영역의 입력란에 직접 접근해 실패할 위험 → `e2e/support/ui.ts`에 공용 펼침 헬퍼를 추가하고 영향 테스트를 일괄 갱신한다.
- **R-3 (리스크, 숨겨진 변경분 인지 누락)**: CSS 편집값이 있는 항목에서 고급 옵션이 접혀 있으면 사용자가 기존 CSS 수정을 놓칠 위험 → 접힌 헤더에 변경 건수/Raw CSS 요약 배지를 표시하고 Q-2로 자동 펼침 정책을 확정한다.
- **R-4 (리스크, UX 혼동)**: `StyleRequestInput`과 `NoteInput`이 공존할 때 사용자가 메모에 스타일 지시를 적을 위험 → 중심 입력(`StyleRequestInput`)을 최상단에 강조하고 `NoteInput`은 보조 스타일·순수 데이터 안내를 유지한다(Q-3 확정 반영).
- **모의 독해**: 새 세션이 본 `spec.md`·`plan.md`만으로 선행 의존 `INT-20261206-005538` 완료 여부 확인(Step 0), §10 Q-1~Q-3 확정 결과 반영, `EditPanel.tsx:67-207` 중심 입력·고급 옵션 개편, 영향 단위·E2E 테스트(`EditPanel.test.tsx`, `token-batch.spec.ts`, `preview-release.spec.ts`, `force-release.spec.ts`, `hover-portal.spec.ts`) 갱신 및 검증 명령 실행까지 추가 조사 없이 수행 가능 — 통과(구현 착수는 `005538` 완료 및 §10 Q-1~Q-3 확정 후).

### 인계 충실성 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (`IDEA-20261206-010026`) | §1 | §2 Step 0 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~7·§8 AC-1~6 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3(±0행 재실존) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-1~6·§7 금지 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 D-01·D-02 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·§9 R-1 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:` 폐기 대안(`메모를 자연어 지시로 사용`) | §6 폐기 대안·§7 금지 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` `(해당 사항 없음)` | §5 NFR-7 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`)·`## 제약` | §6 [초안]·§9 A-1~A-2·§10 Q-1~Q-3 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 통과 |

## 10. 미해결 질문 (Open questions)
- [x] **Q-1 (고급 옵션 포함 범위)**: 기본 접힘 대상인 "고급 옵션"에 CSS 선언 목록(`DeclarationRow`)과 `RawCssInput` 외에 `상태(pseudoState)`·토큰 힌트(`matchedTokenHints`/`authoredTokens`)·`HoverPinToggle`도 함께 포함할지? — 선택지: (A, 권장) 전부 고급 옵션에 포함(CSS 비전문가 화면 단순화 극대화, `token-batch.spec.ts`·`hover-portal.spec.ts`에 펼침 헬퍼 1줄 추가) / (B) `DeclarationRow`·`RawCssInput`만 고급 옵션에 넣고 `pseudoState`·토큰 힌트·`HoverPinToggle`은 상시 노출 / 영향: `EditPanel.tsx` 레이아웃 구조 및 기존 E2E(`token-batch.spec.ts`, `hover-portal.spec.ts`) 수정 범위. → 답변: (A) 전부 고급 옵션에 포함 (CSS 선언 목록·Raw CSS·상태(pseudoState)·토큰 힌트·HoverPinToggle) (2026-12-06)
- [x] **Q-2 (기존 CSS 편집값이 있는 항목의 자동 펼침 여부)**: 큐에서 이미 `changes` 또는 `rawCss` 편집값이 있는 항목을 다시 선택했을 때 고급 옵션을 자동으로 펼칠지? — 선택지: (A, 권장) 기본 접힘 유지 + 토글 헤더에 `변경 N건` 요약 배지 표시(레이아웃 일관성 유지, 클릭 1회로 펼침) / (B) `changes.length > 0 || Boolean(rawCss?.trim())`이면 자동 펼침 / 영향: `EditPanel.tsx` 토글 상태 제어 로직 및 항목 전환 UX. → 답변: (A) 기본 접힘 유지 + 토글 헤더에 `변경 N건` 요약 배지 표시 (2026-12-06)
- [x] **Q-3 (메모(`NoteInput`) 배치 및 접힘 여부)**: 순수 데이터 보조 입력인 `메모(note)` 입력란을 편집 패널에서 어떻게 배치할지? — 선택지: (A, 권장) `StyleRequestInput` 바로 아래에 축소·보조 스타일(1~2줄)로 상시 노출하되 "참고 메모(지시 해석 안 됨)" 안내 유지 / (B) 별도 접힘 토글 또는 고급 옵션 내부로 이동 / 영향: 주 화면 밀도 및 `NoteInput` 접근성·`EditPanel.test.tsx` 메모 단독 차단 테스트. → 답변: (A) `StyleRequestInput` 바로 아래에 축소·보조 스타일(1~2줄)로 상시 노출하되 "참고 메모(지시 해석 안 됨)" 안내 유지 (2026-12-06)
