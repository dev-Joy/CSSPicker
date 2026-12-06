# Spec: definitionLocation.file(절대)·reactTarget.location.file(상대) 경로 표기 통일 검토
- Intent: [INT-20261206-190003](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- **원 요구·출처**: `[IDEA-20261206-184010] definitionLocation.file(절대경로)과 reactTarget.location.file(상대경로) 경로 표기 형식 통일 검토(definition-location-resolver.ts vs change-pipeline.ts)` — 출처: `docs/intent/done/` 검증(2026-12-06) / `docs/intent/_ideas/INBOX.md` IDEA-20261206-184010 승격(2026-12-06) / 관련: `INT-20261204-014556`.
- **문제 요약**: 데몬의 `POST /changes` 파이프라인에서 `reactTarget.location.file`과 `componentChain[].location.file`은 `projectRoot` 기준 `/`-구분자 상대경로로 정규화·저장되는 반면(`packages/daemon/src/pipeline/change-pipeline.ts:204-205,208-226,387,425,452`, `packages/daemon/src/anchor/code-anchor-verifier.ts:868-869,966,1007`), `componentChain[].definitionLocation.file`은 `packages/daemon/src/anchor/definition-location-resolver.ts:173`이 반환한 realpath 절대경로가 변환 없이 그대로 저장된다(`packages/daemon/src/pipeline/change-pipeline.ts:345`). 이로 인해 pending 변경을 소비하는 MCP 에이전트와 Extension 사이드패널 UI에서 두 위치 필드의 경로 형식이 불일치해 해석 혼선이 발생한다.
- **확정 방향 (D-02)**:
  1. **저장 단계(`POST /changes` 파이프라인)**: `reactTarget.location.file`, `componentChain[].location.file`, `componentChain[].definitionLocation.file` 모두 **`projectRoot` 기준 `/`-구분자 상대경로**로 통일 저장하고 항목에 `projectRoot`를 보존한다.
  2. **MCP 응답 단계(`GET /changes/pending` · `POST /changes/claim`)**: 조회 시 전달된 `workspaceRoot`가 유효하면 스토어 원본을 변경하지 않은 응답 사본의 경로 필드를 **`workspaceRoot` 기준 `/`-구분자 상대경로**로 재계산해 노출한다(소비 측에서 `workspaceRoot + file`로 절대경로 복원 가능).
  3. **루트 밖 파일 처리**: 일괄 반영 제외가 아니라 `INT-20261206-011544` D-05(주 `location.file` 루트 밖은 항목 제외, 보조 필드 루트 밖은 strip/redact) 및 `INT-20261204-014558` D-04(모노레포 형제 패키지 · E-10 realpath)와 정합하게 처리한다.
  4. **공유 계약 선 갱신(AGENTS.md §4.2)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared` 및 `packages/daemon`을 반영한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 공유 계약 문서 선 갱신: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(`§6.1.1`, `§6.1.2`, `§6.6.5`, `§6.6.6`)의 `SourceLocation.file`·`definitionLocation.file` 저장/노출 기준 및 `workspaceRoot` 재계산 규약 명문화.
- `packages/shared`: 스키마 주석 및 계약 변경(미해결 질문 §10 확정 결과에 따라 `verification.projectRoot` 유지 또는 `PendingChange` 필드 보강) 반영.
- `packages/daemon`:
  - `change-pipeline.ts`(`attachDefinitionLocation`)에서 `definitionLocation.file`을 `projectRoot` 기준 `/`-구분자 상대경로로 변환 저장(`definition-location-resolver.ts`의 realpath 절대경로 스캔 계약은 유지).
  - `workspace-isolation-filter.ts`(`sanitizeForMcp` / `apply`)에서 유효 `workspaceRoot` 지정 시 응답 사본의 `reactTarget.location.file`, `componentChain[].location.file`, `componentChain[].definitionLocation.file`(및 §10 확정 시 `verification.resolvedRelativeFile`)을 `workspaceRoot` 기준 `/`-구분자 상대경로로 재계산.
  - 루트 밖 경로(`projectRoot`·`workspaceRoot` 경계 이탈, symlink/realpath 탈출 포함)에 대한 D-05(주 위치 제외 / 보조 필드 strip) + D-04/E-10(모노레포 하위/형제 패키지 realpath) 정합 검증.
- `packages/extension` 및 `e2e/`: `definitionLocation`이 상대경로로 전달될 때 `batch.ts`·`QueueItemRow.tsx`·`e2e/support/csspicker-policy.ts` 및 관련 단위/E2E 테스트의 회귀 검증 및 fixture 정합.

### Out-of-scope
- `definitionLocation` 선언 탐색 알고리즘 자체 변경(HOC `memo`/`forwardRef` 래핑 지원, AST 파서 교체, 5MB 상한 변경 등 — 기존 `§6.6.6` 유지).
- `workspaceRoot` 미지정(`undefined`) 시의 경고 정책(`workspace-root-not-provided`) 폐지 또는 강제 차단 전환.
- `packages/mcp-server`의 경로 재가공 로직 추가(`AGENTS.md §4.1`: `mcp-server`는 데몬과 HTTP로만 통신하는 프록시 역할 유지).
- `GET /changes?ids=...`(Extension 상태 재동기화 엔드포인트)에 `workspaceRoot` 파라미터 추가(Extension은 데몬 저장분 `projectRoot` 기준 상대경로를 그대로 표시).
- (전제 주의) `intent.md` 초기 작성 당시의 "통일 방향 미결·현행 유지 가능" 전제는 D-02 재결정(2026-12-06 사용자 승인)으로 해소·대체되었다.

## 3. 영향 시스템 · 모듈 · 데이터
> 모든 `경로:라인`은 2026-12-06 기준 실제 파일 실존 확인(±0행) 결과다.

| 계층 / 패키지 | 파일 · 심볼 (`경로:라인`) | 역할 및 변경 내용 |
| :--- | :--- | :--- |
| **공유 계약 SSOT** | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md:123-166,527-536` (`§6.1.1`, `§6.1.2`, `§6.6.5`, `§6.6.6`) | `SourceLocation.file` 저장(`projectRoot` 상대)·MCP 응답(`workspaceRoot` 상대 재계산) 규약 및 `definitionLocation` 저장 형식 선 갱신 |
| **packages/shared** | `packages/shared/src/schemas/source-location.ts:14-20` (`SourceLocationSchema`), `packages/shared/src/schemas/react-target.ts:5-10,19-27` (`ComponentNodeSchema`, `ReactTargetSchema`), `packages/shared/src/schemas/verification.ts:14-28` (`SourceAnchorVerificationSchema`), `packages/shared/src/schemas/pending-change.ts:15-33,54-64` (`PendingChangeBaseSchema`, `PendingChangeDraftInputSchema`), `packages/shared/src/schemas/http.ts:42-58` (`PendingQuerySchema`, `ClaimRequestSchema`), `packages/shared/src/schemas/mcp.ts:7-11` (`ListPendingChangesArgsSchema`) | `SourceLocationSchema.file` 주석·계약 정합, `projectRoot` 보존 위치(§10 확정 반영), 스키마 단위 테스트(`packages/shared/src/schemas/*.test.ts`) 갱신 |
| **packages/daemon (파이프라인·앵커)** | `packages/daemon/src/pipeline/change-pipeline.ts:204-205` (`toRelative`), `:208-226` (`withNormalizedFile`), `:296-346` (`attachDefinitionLocation`, `:345`), `:352-431` (`resolveLocations`), `:433-458` (`resolveChainNode`) | `attachDefinitionLocation`에서 `resolveDefinitionLocation` 반환 절대경로를 `toRelative(projectRoot, resolved.file)`로 정규화해 저장(`rawFile` 미부착) |
| **packages/daemon (선언 탐색)** | `packages/daemon/src/anchor/definition-location-resolver.ts:17-18,117-140,146-174` (`scanCandidate`, `resolveDefinitionLocation`) | 입력 `candidateFiles`(realpath 절대경로) 스캔 계약 유지. 반환 `file` 형식은 파이프라인 정규화와 일관성 검증 |
| **packages/daemon (코드 앵커)** | `packages/daemon/src/anchor/code-anchor-verifier.ts:868-869` (`toRelativeFile`), `:872-983` (`verifyAnchor`, `:965-966`), `:995-1016` (`syncLocationWithVerification`) | `projectRoot` 기준 `/`-구분자 상대경로 변환 규약 대조(공통 유틸 재사용 검토) |
| **packages/daemon (격리·재계산)** | `packages/daemon/src/isolation/workspace-isolation-filter.ts:140-153` (`shouldExclude`), `:155-196` (`sanitizeMainLocation`, `sanitizeChainLocation`, `sanitizeComponentNode`), `:198-241` (`sanitizeForMcp`), `:243-263` (`normalizeWorkspaceRoot`), `:266-308` (`crossConfirm`), `:312-356` (`apply`) | `workspaceRoot` 기준 상대경로 재계산(`rebaseForWorkspaceRoot`) 추가, 스토어 원본 불변 보장, D-05 루트 밖 제외/strip 및 realpath 경계 검사 정합 |
| **packages/daemon (라우트·경로 유틸)** | `packages/daemon/src/routes/changes.ts:34-166` (`POST /changes`, `GET /changes/pending`, `POST /changes/claim`, `GET /changes`), `packages/daemon/src/path/path-candidates.ts:20-21,83-97,199-229` (`canonicalizeWslUnc`, `isWithinRoot`, `resolveCandidates`) | `GET /changes/pending`·`POST /changes/claim`이 재계산된 응답 사본을 반환하고 스토어 원본(`store.updateResolution` 제외)을 오염시키지 않음을 검증 |
| **packages/mcp-server** | `packages/mcp-server/src/tools.ts:40-51` (`list_pending_changes`), `packages/mcp-server/src/daemon-client.ts:244-273` | 무변경(HTTP 프록시 유지, 데몬 응답의 재계산된 상대경로를 그대로 전달) |
| **packages/extension** | `packages/extension/lib/edit-store/batch.ts:46-53,84-93` (`definitionLocationTextOf`, `sendDrafts`), `packages/extension/components/QueueItemRow.tsx:44-45,58,74-79` | `formatSourceLocation`(`packages/shared/src/normalize/source-location-format.ts:13-14`)을 통해 상대경로 자동 표시 — 코드 변경 없이 테스트(`batch.test.ts`, `QueueItemRow.test.tsx`) 정합 확인 |
| **E2E · 정책** | `e2e/support/csspicker-policy.ts:56,92,98`, `e2e/tests/core/driver.resolution.spec.ts:49,57`, `e2e/tests/core/domirror-gaps.spec.ts:39`, `e2e/tests/core/isolation.spec.ts` | `definitionLocation.file`·`reactTarget.location.file` 상대경로 통일 및 모노레포 `workspaceRoot` 재계산 E2E 회귀 확인 |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (`definitionLocation.file` 저장 형식 통일)**: `POST /changes` 파이프라인(`attachDefinitionLocation`)은 `resolveDefinitionLocation`이 확정한 파일 경로를 `projectRoot` 기준 `/`-구분자 상대경로(`toRelative(projectRoot, resolved.file)`)로 변환하여 `componentChain[].definitionLocation.file`에 저장해야 한다. 저장 결과는 절대경로(POSIX `/` 시작, Windows 드라이브 `C:/`, UNC `//wsl$/`)나 백슬래시(`\`) 또는 상위 탈출 세그먼트(`..`)를 포함하지 않아야 한다.
- **FR-02 (`projectRoot` 기준점 보존)**: 데몬은 `projectRoot`가 확정된 모든 `PendingChange` 항목에 `projectRoot`(realpath 검증된 디렉터리 절대경로)를 보존해야 한다(§6 확정 스키마 기준, 기존 `verification.projectRoot` 재사용 기본안). `POST /changes` 응답 및 스토어 저장본의 `reactTarget.location.file`, `componentChain[].location.file`, `componentChain[].definitionLocation.file`은 모두 이 `projectRoot`를 기준으로 한 `/`-구분자 상대경로여야 한다.
- **FR-03 (MCP 응답 시점 `workspaceRoot` 기준 상대경로 재계산)**: `GET /changes/pending`과 `POST /changes/claim`에서 유효한 `workspaceRoot`가 전달되고 항목이 격리 필터를 통과한 경우(`isWithinRoot(projectRoot, root)` 또는 `crossConfirm` 확정), `workspace-isolation-filter.ts`는 응답 사본의 다음 경로 필드를 `workspaceRoot` 기준 `/`-구분자 상대경로로 재계산해 반환해야 한다:
  1. `reactTarget.location.file`
  2. `componentChain[].location.file` (존재 시)
  3. `componentChain[].definitionLocation.file` (존재 시)
  - 예: `workspaceRoot = /repo`, `projectRoot = /repo/apps/web`, 저장된 `file = src/Button.tsx` → MCP 응답 `file = apps/web/src/Button.tsx`.
  - 동일 루트(`projectRoot === workspaceRoot`)이면 재계산 결과는 저장값과 동일한 `src/Button.tsx`가 된다.
- **FR-04 (스토어 원본 불변성 보장)**: FR-03의 `workspaceRoot` 기준 재계산은 반드시 응답 사본에만 적용되어야 하며, `change-store` 내부에 저장된 `PendingChange`의 `projectRoot` 기준 상대경로를 변이(mutate)시키지 않아야 한다. 서로 다른 `workspaceRoot`(예: `/repo`와 `/repo/apps/web`)로 연속 조회하더라도 각각 자신의 `workspaceRoot` 기준 상대경로를 정확히 반환해야 한다.
- **FR-05 (루트 밖 경로 처리 — D-05 · D-04/E-10 정합)**:
  1. **주 위치(`reactTarget.location.file`)**: `verification.reason === 'path-outside-project-root'`이거나, `projectRoot` 기준 상대경로 복원·realpath 검증 결과 `projectRoot` 또는 `workspaceRoot` 밖으로 벗어나는 항목은 MCP 응답·선점에서 제외한다(INT-20261206-011544 D-05).
  2. **보조 위치(`rawFile`, `componentChain[].location`, `componentChain[].definitionLocation`, `verification.candidateFiles`)**: 주 위치는 정상이나 보조 필드가 `projectRoot` 또는 `workspaceRoot` 밖(절대경로 또는 `..` 탈출 / symlink realpath 탈출)인 경우 항목 전체를 제외하지 않고 해당 보조 필드만 strip/redact해 반환한다(스토어 원본 불변, D-05).
  3. **모노레포 하위/형제 패키지(INT-20261204-014558 D-04 / E-10)**: `workspaceRoot`가 모노레포 루트(`/repo`)이고 `projectRoot`가 하위 앱(`/repo/apps/web`)일 때, `isWithinRoot(projectRoot, root)`를 통과한 항목의 경로는 `/repo` 기준으로 정확히 접두(`apps/web/...`)되며, symlink가 `workspaceRoot` 밖을 가리키면 realpath 기준으로 루트 밖 판정을 적용한다.
- **FR-06 (`workspaceRoot` 미지정 시 동작 유지)**: `GET /changes/pending` · `POST /changes/claim`에서 `workspaceRoot`가 생략된 경우, 기존 `warning(code: 'workspace-root-not-provided')`을 유지하고 루트 밖 제외·보조 필드 strip을 적용한 뒤 저장된 `projectRoot` 기준 `/`-구분자 상대경로를 그대로 반환한다.
- **FR-07 (공유 계약 선 갱신)**: 코드 수정에 앞서 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(`§6.1.1`, `§6.1.2`, `§6.6.5`, `§6.6.6`)을 본 명세와 일치하도록 갱신한다(AGENTS.md §4.2).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (경로 구분자 및 크로스 플랫폼 정규화)**: POSIX·Windows·WSL UNC(`\\wsl$\...`, `\\wsl.localhost\...`) 모든 환경에서 저장·응답 상대경로는 항상 `/` 구분자만 사용해야 하며, `canonicalizeWslUnc`(`packages/daemon/src/path/path-candidates.ts:20-21`)와 일관된 경로 비교·상대화 로직을 사용해야 한다.
- **NFR-02 (보안 경계·비밀/내부 절대경로 비노출)**: `definitionLocation` 저장 시 `rawFile`에 로컬 절대경로를 불필요하게 남기지 않으며, 루트 밖 절대경로가 MCP 응답의 주/보조 필드에 유출되지 않아야 한다(AGENTS.md §4.6 보안 불변 원칙과 정합).
- **NFR-03 (패키지 의존 방향 및 TS 제약 준수)**: `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존(`shared`는 `zod` 외 런타임 의존 금지, `extension`은 Node 내장 모듈 import 금지, `mcp-server`는 HTTP 프록시 유지), `import type`·`.js` 확장자·named export·UTF-8 No BOM·순수 LF를 준수한다(AGENTS.md §2, §4.1~§4.5).
- **NFR-04 (환경·재현 및 검증 범위)**: `packages/shared` 변경 포함 시 저장소 루트에서 전체 `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`가 Exit Code 0으로 통과해야 한다(AGENTS.md §1, §4.7). `intent.md` 기재 환경·재현은 `(해당 사항 없음)` — 출처 `docs/intent/done/` 검증(2026-12-06)이므로 신규 단위 테스트 및 기존 E2E 스위트로 회귀를 검증한다.
- **NFR-05 (무크래시 방어)**: `projectRoot` 미확정, `definitionLocation` 산출 실패, 잘못된 경로 문자열, 존재하지 않는 symlink 등 비정상 입력에서도 파이프라인·격리 필터가 예외를 던지지 않고 안전하게 경고 부착·제외·strip으로 폴백해야 한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 경로 형식 계약 — [확정: D-02]
| 단계 / 엔드포인트 | 대상 필드 | 경로 기준 및 형식 |
| :--- | :--- | :--- |
| **저장(Store) · `POST /changes` 응답 · `GET /changes?ids=...` 응답** | `reactTarget.location.file`, `componentChain[].location.file`, `componentChain[].definitionLocation.file` | `projectRoot` 확정 시 **`projectRoot` 기준 `/`-구분자 상대경로**(예: `src/components/Button.tsx`). `projectRoot` 미확정 시 기존 정규화 경로(`normalized.path`) 유지(`definitionLocation`은 미확정 시 생략). |
| **MCP 조회·선점 (`GET /changes/pending` · `POST /changes/claim`) — `workspaceRoot` 지정 시** | `reactTarget.location.file`, `componentChain[].location.file`, `componentChain[].definitionLocation.file` | **`workspaceRoot` 기준 `/`-구분자 상대경로**(예: `apps/web/src/components/Button.tsx`). 소비 측은 `path.join(workspaceRoot, file)`로 절대경로 복원. |
| **MCP 조회·선점 — `workspaceRoot` 생략 시** | 위와 동일 | 저장된 `projectRoot` 기준 `/`-구분자 상대경로 + `warning(code: 'workspace-root-not-provided')`. |

### 6.2 `projectRoot` 보존 위치 — [초안: 권장안 / §10 확인 대상]
- **권장안**: 기존 `PendingChange.verification.projectRoot`(`packages/shared/src/schemas/verification.ts:16`, `string | undefined`)를 단일 진실 공급원(SSOT)으로 유지한다.
  - 근거: `verifyAnchor`가 `projectRoot` 확정 시 항상 `verification.projectRoot`를 기록하고, `workspace-isolation-filter.ts:144-148,319,338-342`가 이미 이를 기준으로 격리·교차 확정을 수행한다. 최상위 `PendingChange.projectRoot`를 추가하면 중복 필드로 인한 불일치 리스크와 `PendingChangeDraftInputSchema` omit 변경이 발생한다.
- **대안(§10 확인)**: `PendingChangeBaseSchema` 최상위에 `projectRoot: z.string().optional()`을 추가하고 `PendingChangeDraftInputSchema`에서 `omit`하는 방식.

### 6.3 `verification.resolvedRelativeFile` 처리 — [초안: 권장안 / §10 확인 대상]
- **권장안**: MCP 응답에서 `workspaceRoot` 기준으로 경로를 재계산할 때, `verification.resolvedRelativeFile`도 동일하게 `workspaceRoot` 기준 `/`-구분자 상대경로로 동기화한다(단, `verification.resolvedFile`은 기존대로 realpath 절대경로 유지 또는 정책 확인 — `e2e/support/csspicker-policy.ts:56,92,98`에서 `resolvedRelativeFile`과 `location.file`을 함께 참조).
- **대안(§10 확인)**: `verification` 객체는 `projectRoot` 기준 원본 검증 메타데이터로 불변 보존하고 `reactTarget` 내부 위치 필드만 `workspaceRoot` 기준으로 재계산.

### 6.4 재계산 함수 시그니처 (데몬 내부) — [초안]
```typescript
// packages/daemon/src/isolation/workspace-isolation-filter.ts (내부 헬퍼)
// projectRoot 기준 상대경로(file)를 workspaceRoot 기준 '/'-구분자 상대경로로 재계산한다.
// file이 이미 절대경로이거나, projectRoot 밖('..' 탈출)이거나, realpath 기준 workspaceRoot 밖이면 null 반환.
type RebaseOutcome =
  | { readonly kind: 'rebased'; readonly file: string }
  | { readonly kind: 'outside' }
  | { readonly kind: 'unchanged'; readonly file: string };
```
- **변환 규칙**:
  1. `file`이 절대경로면: `isWithinRoot(file, workspaceRoot)` 검사 → 내부이면 `toRelative(workspaceRoot, file)`(`rebased`), 외부이면 `outside`.
  2. `file`이 상대경로이고 `projectRoot !== undefined`이면:
     - `..` 탈출 세그먼트가 있으면 `outside`.
     - `projectRoot`와 `workspaceRoot`가 동일(정규화 후 문자열 일치)하면 `unchanged` (`file`의 `\`만 `/` 정규화).
     - `projectRoot`가 `workspaceRoot` 하위(`isWithinRoot(projectRoot, workspaceRoot)`)이면 `prefix = toRelative(workspaceRoot, projectRoot)` → `prefix === '' ? file : `${prefix}/${file}``로 조합(단, 파일 실존 시 symlink realpath가 `workspaceRoot` 밖이면 `outside`).
  3. `projectRoot === undefined`이면: 상대경로는 재계산 불가하므로 `unchanged`(단, `..` 탈출이면 `outside`).

### 6.5 `definitionLocation` 저장 규약 (`change-pipeline.ts`) — [확정]
- `attachDefinitionLocation`(`packages/daemon/src/pipeline/change-pipeline.ts:296-346`)에서 `resolveDefinitionLocation`이 반환한 `resolved`에 대해:
  - `isWithinRoot(resolved.file, projectRoot)`를 재확인하고(불일치 시 `resolved = null` 처리 + `definition-location-unresolved` 경고),
  - `file: toRelative(projectRoot, resolved.file)`로 변환해 `componentChain[index].definitionLocation`에 저장한다.
  - `definitionLocation.rawFile`은 설정하지 않는다(내부 절대경로 노출 방지, NFR-02).

### 6.6 `crossConfirm` 시 `definitionLocation` 동작 — [초안]
- `workspace-isolation-filter.ts:266-308`(`crossConfirm`)은 동기 함수이며 `POST /changes` 시점의 비동기 Source Map 조회를 수행할 수 없다. 따라서 `crossConfirm`에서는 기존대로 `reactTarget.location`과 `verification`만 교차 확정하며(`definitionLocation` 재산출은 생략), 확정된 `location.file`은 `root`(=`workspaceRoot`) 기준 상대경로가 된다.

## 7. 예외 · 엣지 케이스
| ID | 시나리오 | 기대 동작 |
| :--- | :--- | :--- |
| **E-01** | `definitionLocation` 후보 파일이 `projectRoot` 밖이거나 symlink realpath가 `projectRoot` 밖인 경우 | `resolveCandidates`에서 1차 차단되며, `attachDefinitionLocation` 2차 방어(`isWithinRoot`)에서도 걸러져 `definitionLocation` 미부착 + `warning(code: 'definition-location-unresolved')`(크래시 금지). |
| **E-02** | 모노레포에서 `workspaceRoot = /repo`, `projectRoot = /repo/apps/web`, 저장된 `location.file = src/App.tsx`, `definitionLocation.file = src/Button.tsx` | `GET /changes/pending?workspaceRoot=/repo` 및 `POST /changes/claim` 응답에서 각각 `apps/web/src/App.tsx`, `apps/web/src/Button.tsx`로 재계산 반환. 스토어 원본은 `src/App.tsx`, `src/Button.tsx` 불변 유지. |
| **E-03** | 동일 항목을 먼저 `workspaceRoot=/repo`로 조회하고 이어서 `workspaceRoot=/repo/apps/web`로 조회 | 첫 번째 응답은 `apps/web/src/...`, 두 번째 응답은 `src/...`로 각각 정확히 반환(FR-04 스토어 불변성). |
| **E-04** | `workspaceRoot`가 `projectRoot`의 하위 디렉터리인 경우(예: `projectRoot = /repo`, `workspaceRoot = /repo/apps/web`) | `isWithinRoot(projectRoot, root)`가 `false`이므로 기존 §6.6.5-1 규약대로 항목 제외(상위 루트 포함 금지). |
| **E-05** | 주 `reactTarget.location.file`은 정상(`src/App.tsx`)이나, `componentChain[].definitionLocation.file` 또는 `componentChain[].location.file`에 루트 밖 경로(`../outside.tsx` 또는 `/etc/passwd`)가 섞인 경우 | INT-20261206-011544 D-05에 따라 항목 전체는 유지하고 해당 보조 필드(`definitionLocation` 또는 `location`)만 응답 사본에서 strip/redact(스토어 원본 불변). |
| **E-06** | 주 `reactTarget.location.file`이 루트 밖(`verification.reason === 'path-outside-project-root'` 또는 `..` 탈출 / 루트 밖 절대경로)인 경우 | D-05에 따라 항목 전체를 MCP 응답·선점에서 제외. |
| **E-07** | Windows 경로(`C:\repo\apps\web\src\App.tsx`) 및 WSL UNC 경로(`\\wsl$\Ubuntu\home\dev\repo\apps\web\src\App.tsx`) | `canonicalizeWslUnc` + `toRelative`로 백슬래시 없이 `src/App.tsx` 저장, `workspaceRoot` 재계산 시에도 `apps/web/src/App.tsx`(`/`)로 통일. |
| **E-08** | `workspaceRoot` 미지정(`undefined`) 조회·선점 | `warning(code: 'workspace-root-not-provided')` 포함, 루트 밖 제외·보조 필드 strip 적용 후 저장된 `projectRoot` 기준 상대경로 그대로 반환. |
| **E-09** | `projectRoot` 미확정 항목(`verification.projectRoot === undefined`)이 `workspaceRoot` 지정 조회에서 `crossConfirm`으로 교차 확정되는 경우 | `crossConfirm`이 `root`(=`workspaceRoot`)를 `projectRoot`로 확정하고 `location.file`을 `root` 기준 상대경로로 동기화하여 스토어 업데이트 및 응답 반환. |
| **E-10** | `POST /changes` 시점에 `reactTarget.location.source === 'unresolved'`이거나 `projectRoot === undefined`인 경우 | `attachDefinitionLocation` 생략(`definitionLocation` 미부착, 크래시 금지 — 기존 `change-pipeline.ts:309-311` 유지). |

## 8. 수용 기준 (AC-n)
- **AC-01 (계약 문서 선 갱신)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(`§6.1.1`, `§6.1.2`, `§6.6.5`, `§6.6.6`)에 저장(`projectRoot` 상대경로) · MCP 노출(`workspaceRoot` 상대경로 재계산) · 루트 밖 D-05/D-04 처리 규약이 반영되어 있다.
- **AC-02 (저장 형식 통일)**: `POST /changes` 파이프라인 테스트에서 `reactTarget.location.file`, `componentChain[].location.file`, `componentChain[].definitionLocation.file` 세 필드 모두 `projectRoot` 기준 `/`-구분자 상대경로로 저장되며, 절대경로·`\`·`..`가 포함되지 않는다.
- **AC-03 (모노레포 `workspaceRoot` 재계산 및 스토어 불변)**: `workspaceRoot = /repo`, `projectRoot = /repo/apps/web` 환경에서 `GET /changes/pending`과 `POST /changes/claim` 응답의 `reactTarget.location.file`, `componentChain[].location.file`, `componentChain[].definitionLocation.file`이 모두 `apps/web/...` 형태로 재계산되고, 이어진 `workspaceRoot = /repo/apps/web` 조회 및 `GET /changes?ids=...`에서는 원본 `projectRoot` 기준 상대경로가 유지된다.
- **AC-04 (루트 밖 D-05 · realpath 경계 정합)**: 주 위치가 루트 밖이면 항목이 제외되고, 보조 필드(`definitionLocation`·`componentChain[].location`·`rawFile`·`candidateFiles`)만 루트 밖(절대경로·`..` 탈출·symlink realpath 탈출)이면 항목은 유지되고 해당 보조 필드만 strip됨을 단위 테스트로 입증한다.
- **AC-05 (Windows · WSL UNC 경로 정규화)**: Windows 드라이브 경로와 WSL UNC 경로 입력에서도 저장 및 `workspaceRoot` 재계산 결과가 모두 `/` 구분자 상대경로임을 단위 테스트로 입증한다.
- **AC-06 (`workspaceRoot` 미지정 회귀 없음)**: `workspaceRoot` 생략 시 `workspace-root-not-provided` 경고가 유지되고 저장된 `projectRoot` 기준 상대경로가 반환된다.
- **AC-07 (Extension UI · E2E 회귀 및 전체 빌드 통과)**: `packages/extension` 단위 테스트(`batch.test.ts`, `QueueItemRow.test.tsx`), `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`가 모두 Exit Code 0으로 통과한다.

## 9. 가정과 리스크
### 가정
- **A-01**: MCP 에이전트(예: `z_skill_csspicker`)는 `list_pending_changes` 호출 시 전달한 `workspaceRoot`를 알고 있으므로, 응답의 상대경로 `file`을 `workspaceRoot + file`로 안전하게 해석할 수 있다.
- **A-02**: `definition-location-resolver.ts`의 입력 `candidateFiles`는 항상 `resolveCandidates`를 거쳐 realpath 검증된 `projectRoot` 내부 절대경로다.
- **A-03**: Extension UI(`QueueItemRow.tsx`)는 `POST /changes` 응답의 `projectRoot` 기준 상대경로를 `formatSourceLocation`으로 표시하며, `definitionLocation`이 상대경로로 바뀌어도 추가 UI 로직 변경이 필요하지 않다.

### 리스크 및 완화
| 리스크 | 영향 | 완화 전략 |
| :--- | :--- | :--- |
| **R-01 (기존 테스트·E2E 기대값 불일치)** | `definitionLocation.file`이 절대경로임을 가정한 기존 단위 테스트(`change-pipeline.test.ts`, `definition-location-resolver.test.ts`, `batch.test.ts`) 또는 E2E(`e2e/support/csspicker-policy.ts`, `driver.resolution.spec.ts`)가 실패할 수 있음 | 구현 전 영향 테스트 전수 점검 후 상대경로 계약에 맞게 기대값 갱신(`resolveDefinitionLocation` 단독 단위 테스트는 입력/출력 계약 유지 범위 구분). |
| **R-02 (스토어 객체 참조 공유로 인한 변이)** | `workspace-isolation-filter.ts`가 `PendingChange` 내부 중첩 객체(`reactTarget`, `componentChain`)를 얕은 복사 없이 수정하면 스토어 원본이 `workspaceRoot` 기준으로 오염됨 | `sanitizeForMcp` / `rebaseForWorkspaceRoot`에서 변경 발생 시 새 객체/배열을 생성(불변 업데이트)하고 AC-03 연속 다른 `workspaceRoot` 조회 테스트로 검증. |
| **R-03 (Windows/WSL 경로 대소문자·UNC 불일치)** | `canonicalizeWslUnc` 누락 시 `relative(workspaceRoot, projectRoot)`가 `..`를 반환하거나 `\`가 남을 수 있음 | 기존 `packages/daemon/src/path/path-candidates.ts`의 `canonicalizeWslUnc`·`isWithinRoot` 유틸을 재사용하고 Windows/WSL 단위 테스트로 검증. |
| **R-04 (D-05 / D-04 경계 누락)** | 모노레포 symlink 형제 패키지가 `workspaceRoot` 밖으로 탈출할 때 문자열 조합만 수행하면 루트 밖 경로가 노출될 수 있음 | `projectRoot`·`workspaceRoot` 조합 시 실존 파일이면 `realpath`로 `isWithinRoot(real, workspaceRoot)`를 재검증하고, 탈출 시 D-05 규칙(주 제외 / 보조 strip) 적용. |

### 결정 이력 요약 (`intent.md` 인계)
- **D-01**: INBOX 승격 — IDEA 1건 = 1 intent로 생성(근거: 사용자 "전체 11건" 승격 선택 · `z_skill_intent_create` 1건 = 1 intent 원칙 / 폐기 대안: 없음).
- **D-02**: 경로 저장·노출 기준 재결정 — 저장은 `projectRoot` 기준 상대경로(`/` 구분자) + 항목에 `projectRoot` 보존, MCP 응답 시점에 `workspaceRoot` 기준으로 재계산해 노출, 루트 밖 파일은 `INT-20261206-011544` D-05(보조 필드 strip/redact) · `INT-20261204-014558` D-04(모노레포 형제 패키지 · E-10 realpath)와 정합 처리(근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), `workspaceRoot`는 MCP 조회 시점 파라미터라 `POST /changes` 시점 데몬이 알 수 없음 / 폐기 대안: 저장 시점 `workspaceRoot` 기준 상대경로 고정, 루트 밖 파일 일괄 반영 제외).

### 인계 충실성 대조표 (11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261206-184010`, `docs/intent/done/` 검증 2026-12-06, `INT-20261204-014556`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (`definitionLocation.file` 절대 vs `reactTarget.location.file` 상대, 에이전트·Extension UI 혼선) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (경로 표기 통일 방향 결정 및 일관화) | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (`definition-location-resolver.ts`, `change-pipeline.ts`, `INT-20261204-014556`, `packages/shared`) | §3 (±0행 실존 확인) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`AGENTS.md §4.2` spec §6 선 갱신, 타 패키지 재정의 금지, `AGENTS.md §4.7` 전체 `pnpm test`·`pnpm typecheck`, UTF-8 No BOM·LF) | §5·§7 | §4·§5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`, `- D-02:` (저장 `projectRoot` 상대 + `projectRoot` 보존, MCP 응답 `workspaceRoot` 재계산, D-05·D-04/E-10 정합, 폐기 대안 2건) | §1·§6·§9 | §1·§2·§5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (초기 미결/현행 유지 전제 → D-02로 해소) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:` 폐기 대안(저장 시점 `workspaceRoot` 고정, 루트 밖 일괄 제외), `/` 구분자 상대경로 | §6·§7·§9 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (`(해당 사항 없음)` — 출처 `docs/intent/done/` 검증 2026-12-06) | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(D-02 재결정 완료) · 설계 세부 2건 | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`zAgent-researcher` 확인 → 방향 확정 → `spec.md`·`plan.md` → `core-contract spec §6` 선 갱신 후 구현) | §1·§9(모의 독해) | §2·§3·§6 | 통과 |

- **모의 독해 판정**: 새 세션이 `spec.md`와 `plan.md`만으로 `core-contract spec §6` 선 갱신 → `packages/shared` → `packages/daemon`(`change-pipeline.ts`, `workspace-isolation-filter.ts`) → 단위·E2E 검증까지 추가 맥락 조회 없이 실행 가능(§10 미해결 질문 2건 확정 후 즉시 착수 가능) — **통과**.

## 10. 미해결 질문 (Open questions)
- [x] `projectRoot` 보존 위치 — 기존 `PendingChange.verification.projectRoot`(`packages/shared/src/schemas/verification.ts:16`)를 단일 출처(SSOT)로 재사용할지(권장, 스키마 중복 방지), 아니면 `PendingChange` 최상위에 별도 `projectRoot` 필드를 추가할지 확인 필요. → 답변: 기존 `PendingChange.verification.projectRoot` 재사용(SSOT) (2026-12-06)
- [x] MCP 응답 재계산 범위(`verification.resolvedRelativeFile`) — `workspaceRoot` 기준 상대경로 재계산 시 `reactTarget` 위치 필드와 함께 `verification.resolvedRelativeFile`(`e2e/support/csspicker-policy.ts:56,92,98` 참조)도 `workspaceRoot` 기준으로 동반 재계산할지(권장), 아니면 `verification`은 `projectRoot` 기준 원본 검증 메타로 불변 보존할지 확인 필요. → 답변: `verification.resolvedRelativeFile`도 `workspaceRoot` 기준으로 동반 재계산 (2026-12-06)
