# Spec: 프로젝트 루트 자동 확정 및 기존 '루트 미확정' 항목 자동 복구
- Intent: [INT-20261217-182318](intent.md) | Status: active | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T21:15:20+09:00

## 1. 개요
- WSL↔Windows 크로스 OS 환경에서 포트 리스닝 프로세스 cwd 조회(`CwdQuery`)가 `null`이거나 워크스페이스 표식이 없으면 데몬이 `projectRoot`를 확정하지 못해(`unresolved`) 큐 항목에 '루트 미확정' 배지가 붙고 workspaceRoot 지정 조회·에이전트 실행에서 제외된다. 현재는 수동 바인딩(`PUT /project-roots`), `git init`/`package.json` 표식 추가, 처리 후 큐 항목 재등록을 사용자가 직접 해야 한다.
- 이번 작업은 (1) 루프백 Origin에서 페이지 소스 경로 힌트와 WSL↔Windows 경로 브리지를 이용한 안전 자동 확정 확장, (2) 모호 시 후보 제시·1클릭 고정·직접 경로 입력·해제/재선택 UI, (3) 루트 확정 시 기존 '루트 미확정' 항목의 재등록 없는 전체 재검증(projectRoot·rootResolutionSource·배지 + 앵커·정의 위치·경고)을 제공한다. Pending 자동 전송과 에이전트 자동 실행은 하지 않는다(D-01, D-02, D-03, D-08, D-10).
- 인계: `z_skill_intent_to_specplan`으로 작성된 이 문서와 `plan.md`를 기준으로 새 세션이 구현할 수 있도록, 기존 코드에서 확인된 계약·경로와 신규 설계(초안/확정 필요 지점)를 분리했다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/shared`: 루트 해석 소스/후보/바인딩 요청·응답 스키마, 변경 입력의 페이지 소스 경로 힌트 필드(초안), 재검증용 스토어 패치·WS 이벤트 계약(초안).
- `packages/daemon`: `project-root-resolver`의 크로스 OS 페이지 경로 힌트 기반 상향 탐색·가드·후보 산출, 경로 브리지 변환 연동, 수동 바인딩 변경 시 캐시 무효화, 후보 조회/후보 고정 라우트, 기존 항목 전체 재검증 오케스트레이션, `change-store` 패치·이벤트, 앵커 결과 캐시 키/무효화 보강.
- `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.5·§6.6.1·§6.6.5 선행 갱신(AGENTS.md:18 / §4.2).
- `packages/embed`: 데몬 클라이언트/어댑터의 `/project-roots`·후보 API 연동, `QueueItemRow` 안내문 아래 후보 목록·'이 폴더로 고정'·직접 경로 입력, 바인딩 해제/재선택 UI, `change:revalidated` 이벤트 반영.
- 단위·통합·E2E 테스트 및 기존 회귀 테스트 보존.
### Out-of-scope
- 비로컬 Origin 자동 추론·후보·1클릭 바인딩(비로컬은 기존 수동 바인딩만 허용, E-07).
- 데몬 `process.cwd()` 사용, 임의 프로세스·파일시스템 전수 스캔.
- 자동 추론 결과의 `project-roots.json` 영속화(1클릭 고정만 영속), Pending 자동 전송·에이전트 자동 실행.
- 기존 수동 바인딩 우선순위·격리 필터 규칙 변경, 신규 외부 의존성.
- `packages/extension` 경로 기준 구현(실제 UI는 `packages/embed` 기준 — 인계 지시).
### 전제
- 사용자는 데몬 페어링을 마쳤고 대상은 로컬 루프백 Origin이며, WSL↔Windows 경로 브리지가 적용 가능하다.
- 기존 우선순위(수동 바인딩 > 포트 cwd > workspaceRoot 교차 확인)와 수동 바인딩 최우선 순위를 유지한다.

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 루트 해석·경로 브리지 (`packages/daemon`)
- `packages/daemon/src/root/project-root-resolver.ts:21-55` 공개 타입: `ResolverFs = Pick<FsDeps,'exists'|'realpath'|'readFile'|'readdir'|'stat'>`; `ProjectRootResolveInput = { origin: string; absolutePathHints?: readonly string[]; relativePath?: string; workspaceRoot?: string }`(:23-31, 페이지 소스 힌트 전용 필드 없음); `ProjectRootResolution = { projectRoot?: string; source: ProjectRootResolutionSource; reason?: VerificationReason }`(:33-38); `ProjectRootResolver = { resolve(input): Promise<ProjectRootResolution>; invalidate(origin?: string): void }`(:40-44); `ProjectRootResolverOptions = { manual: ManualBindingStore; cwdQuery: CwdQuery; fs: ResolverFs; homeDir: string; runtime: RuntimeEnv; now?: () => number; ttlMs?: number }`(:46-55).
- `packages/daemon/src/root/project-root-resolver.ts:57` `UNRESOLVED`; `:60-71` `loopbackPortOf(originKey)` — `new URL(originKey).hostname === '127.0.0.1'` + 포트 1..65535만; `:73-86` `realDirectory`; `:90-105` `createProjectRootResolver`, ttl 기본 `ORIGIN_CACHE_TTL_MS`(`packages/shared/src/constants.ts:28` = `10_000`), `portCache = Map<string, CacheEntry>`; `:106` `manual.onChange(originKey => invalidate(originKey))`; `:108-115` `fromManual` source `'manual-binding'`; `:117-142` `fromAbsoluteHints` — 절대경로 힌트가 baseRoot 내부일 때만 `findWorkspaceRoot`, source `'absolute-path-walkup'`; `:144-175` `fromPortQuery` — TTL 캐시, `cwdQuery(port)`→`realDirectory`→`findWorkspaceRoot`, 표식 루트 있으면 source `result.source`, 없으면 `isFallbackEligibleCwd` 통과 시 `'port-cwd-fallback'`, 실패 null 캐시; `:177-196` `fromWorkspaceCrossCheck` — `resolveCandidates({path: relativePath, kind:'project-relative'}, root, fs)` 결과 정확히 1개일 때만 `'workspace-root-cross-check'`; `:200-221` `resolve` 순서: `normalizeOriginKey` null → `{...UNRESOLVED, reason:'non-local-origin'}` → manual → `loopbackPortOf` null → `non-local-origin` → `fromPortQuery` 성공 시 `fromAbsoluteHints(hints, portRoot.projectRoot) ?? portRoot` → 아니면 `fromWorkspaceCrossCheck(...) ?? UNRESOLVED`(이 경우 `reason` 없음).
- `packages/daemon/src/root/workspace-root.ts:47-91` `findWorkspaceRoot(absRealPath, fs)`: `pnpm-workspace.yaml` 수집, `package.json`(가장 가까운 것·`workspaces`), `.git` 수집, 첫 `.git`에서 상승 중단, 반환 우선순위 `pnpm-workspace.yaml` > `workspaces` > `.git` > 가장 가까운 `package.json`; `:8-32` `readPackageJsonWorkspaces`; `:35-41` `isDirectory`.
- `packages/daemon/src/root/cwd-root-guard.ts:9-17` 정규식 `DRIVE_RELATIVE /^[A-Za-z]:$/`, `UNC_ROOT /^\/\/[^/]+\/[^/]+\/?$/`, `WIN_DRIVE_ROOT /^[A-Za-z]:[\\/]*$/`; `:20-60` `isFallbackEligibleCwd(cwd, deps)` 8단계 차단(trim 빈값·드라이브 상대·UNC 루트·비절대·`realpath`/`stat` 디렉터리·FS 루트·홈 동일·홈 조상), 예외 시 `false`.
- `packages/daemon/src/root/os-adapters/types.ts:15-27` `CwdQuerySource = Extract<ProjectRootResolutionSource, 'port-process-cwd'|'wsl-bridge-cwd'>`, `CwdQueryResult = { cwd: string; source: CwdQuerySource }`, `CwdQuery = (port:number) => Promise<CwdQueryResult|null>`; `packages/daemon/src/root/os-adapters/index.ts:20-45` `selectAdapter`, `:47-59` `createCwdQuery`; `packages/daemon/src/root/os-adapters/wsl.ts:27-57` `createWslBridgeCwdQuery`, `:67-89` `createWslDaemonCwdQuery`.
- `packages/daemon/src/path/wsl-path-bridge.ts:8-9` `RUNTIME_ENVS = ['darwin','win32','linux','wsl']`; `:16-30` `wslToWindows(path, distro?): string|null`(`/mnt/<d>`, Linux 루트는 distro 필수); `:33-36` `distroFromUncPath`; `:39-51` `windowsToWsl(path): string|null`; `:59-86` `toRuntimePath(normalized, runtime, distro?): NormalizedBundlerPath|null`; `:97-116` `createWslpath`; `:125-141` `detectRuntimeEnv`; `:6` 코어 계약 E-15 주석 distro 미식별 추측 금지.
### 3.2 수동 바인딩·라우트·서버 (`packages/daemon`)
- `packages/daemon/src/root/manual-bindings.ts:15-31` `ManualBindingStore { list(); get(origin); set(origin, projectRoot): Promise<ProjectRootBinding|null>; delete(origin): Promise<boolean>; onChange(listener): () => void }`; `:33-49` `resolveExistingDirectory` 비절대 null(cwd 해석 금지·NFR-03); `:53-59,78-105,107-148` 파일 `join(runtimeDirPath(homeDir), PROJECT_ROOTS_FILE_NAME)`=`~/.csspicker/project-roots.json`, 로드 `ProjectRootsResponseSchema.safeParse`, 손상 시 경고 후 무시, 직렬화 큐·`writePrivateFileAtomic`(0600), set은 normalize된 `originKey`·실존 `realpath`만, binding `{origin, projectRoot, source:'manual-binding', updatedAt}`.
- `packages/daemon/src/routes/project-roots.ts:20-79`: `GET /project-roots` 200 `{ bindings }`(:23-30); `PUT /project-roots` `PutProjectRootRequestSchema{origin,projectRoot}` → origin invalid 400 `invalid-request` path `['origin']` "origin must be an http(s) origin", projectRoot invalid 400 path `['projectRoot']` "projectRoot must be an existing absolute directory", 성공 200 `{binding}`(:31-59); `DELETE /project-roots?origin=` `DeleteProjectRootQuerySchema` invalid 400, 성공 200 `{deleted}`(없으면 `deleted:false`)(:60-78). 라우트 auth 필드 없음 → 서버 기본 `authorizeRequest`(Host·Origin·토큰, `packages/daemon/src/server.ts:368-381`, `packages/daemon/src/http/router.ts:10,17-21`). 라우트 자체 origin 루프백 제한 없음.
- `packages/daemon/src/server.ts:258-271,301-322,332` store/resolver/anchor verifier(`files`,`anchors` 공유)/pipeline/isolation/router 조립. `packages/daemon/src/runtime-file.ts:12-13,41-63` `RUNTIME_DIR_MODE 0o700`, `PRIVATE_FILE_MODE 0o600`, `writePrivateFileAtomic` tmp write→chmod 0600→rename.
- `packages/daemon/src/security.ts:53-59,74-75,107-126` 비로컬 HTTP Origin은 루프백/Extension 아니면 403; Host 루프백 제한; `Origin` 허용 검증.
### 3.3 공유 스키마 (`packages/shared`)
- `packages/shared/src/schemas/verification.ts:4-12` `ProjectRootResolutionSourceSchema` 7값 `'manual-binding'|'absolute-path-walkup'|'port-process-cwd'|'wsl-bridge-cwd'|'port-cwd-fallback'|'workspace-root-cross-check'|'unresolved'`; `:13` `SourceConfidenceSchema` `'exact'|'anchored'|'ambiguous'`; `:15-29` `SourceAnchorVerificationSchema` 필드(`confidence`, `projectRoot?`, `rootResolutionSource`, `resolvedFile?`, `resolvedRelativeFile?`, `originalLine>=1`, `originalColumn>=1`, `resolvedLine?`, `resolvedColumn?`, `lineDelta?(-5..5)`, `matchCount>=0`, `candidateFiles?`, `reason?`); `:31-41` `ProjectRootBindingSchema {origin, projectRoot, source, updatedAt}`.
- `packages/shared/src/schemas/http.ts:127-134` `ProjectRootsResponseSchema`, `PutProjectRootRequestSchema`, `PutProjectRootResponseSchema`, `DeleteProjectRootQuerySchema`, `DeleteProjectRootResponseSchema`; 타입 `:261-265`.
- `packages/shared/src/schemas/codes.ts:5-11` `WARNING_CODES` 5종(`react-fiber-not-found`,`sourcemap-unresolved`,`protected-area`,`workspace-root-not-provided`,`definition-location-unresolved`); `:13-25` `VERIFICATION_REASONS` 10종(`non-local-origin`,`line-out-of-range`,`path-outside-project-root`,`no-fingerprint-match`,`multiple-matches`,`file-not-found`,`insufficient-fingerprint`,`duplicate-file-candidates`,`workspace-root-mismatch`,`file-too-large`).
- `packages/shared/src/normalize/origin-key.ts:3-8,16-32` `isLoopbackHost`(localhost/127.0.0.1/[::1]/::1), `normalizeOriginKey`(루프백 `http://127.0.0.1:<port>`, 비루프백 `scheme://host:port` 소문자, 비http(s)/파싱불가 null); `packages/shared/src/normalize/loopback.ts:3-45` `isLoopbackWebOrigin`·`isLoopbackReferer`; `constants.ts:18,28` `PROJECT_ROOTS_FILE_NAME='project-roots.json'`, `ORIGIN_CACHE_TTL_MS=10_000`.
### 3.4 변경 파이프라인·스토어·앵커 (`packages/daemon`)
- `packages/daemon/src/pipeline/change-pipeline.ts:23-103` `AnchorVerifierInput` 58-68, `AnchorVerifier` 70, `stubAnchorVerifier` 73-82, `ChangePipelineDeps.resolution` 88-102(`sourceMap`,`rootResolver`,`fs`,`runtime`,`wslDistro?`,`anchor?`,`files?`,`anchors?`,`nextLocalSourceMap?`), `process` 109-111; `:306-307` `isLoopbackOriginKey = originKey !== null && originKey.startsWith('http://127.0.0.1:')`; `:437-445` fallbackAnchor 1회; `:505-679` `resolveLocations`: local 515, 힌트 수집 524-558(`absolutePathHints` 524-525, `relativePath` 526-527, dom_move 531-558), `rootResolver.resolve({origin, absolutePathHints, ...(relativePath?)})` 561-565(workspaceRoot/relativePath 미전달), projectRoot 566, .next remap 568-576, 후보 578-581, 보호영역 583-586, componentChain 589-592, reason 594-602, anchor 603-611, attachDefinitionLocation 613-620, dom_move 622-649; `:713-762` process 내 `resolveLocations` 1회 호출(743-747), catch 시 입력 그대로 반환(757-759). 등록 이후 재검증 경로 없음.
- `packages/daemon/src/routes/changes.ts:81-96` `applyIsolation` → `isolation.apply(changes, workspaceRoot)` 후 `isolated.updated`마다 `store.updateResolution(change.id, { reactTarget, verification?, mutation? })`; `:142-148` GET pending 후 `applyIsolation`; `:166-177` POST claim 전 `applyIsolation` 후 predicate 선점, 응답 sanitize 매핑.
- `packages/daemon/src/change-store.ts:78-81` `ChangeResolutionPatch = Pick<PendingChange,'reactTarget'|'verification'> & { mutation?: DomMoveMutation }`; `:284-305` `updateResolution`: 미존재·종결 false, structuredClone, dom_move+patch.mutation만 mutation 갱신, **WS 이벤트 발행 없음**, verification undefined면 키 미변경; `:198-230` add 시 `change:pending` emit, `:340-345` markApplied 시 applied/skipped emit.
- `packages/daemon/src/anchor/code-anchor-verifier.ts:35-46` `AnchorFs`, `VerifyAnchorInput`; `:892-1046` `verifyAnchor`(reason 있으면 즉시 ambiguous 914-916, projectRoot/candidates 부재 file-not-found 917-919, 약한 지문 insufficient-fingerprint 922-924, 캐시 키·조회 930-962, 오류 우선순위 file-too-large > line-out-of-range > file-not-found 982-989, unreadable ambiguous 996-998, 동명 다수 1004-1006, 일치 0 1009-1016, multiple matches 1034-1037, exact 1039-1041, 그 외 anchored 1042-1045); `:1049-1068` `createCodeAnchorVerifier`; `:1074-1095` `syncLocationWithVerification`; `:89` `maskCode`.
- `packages/daemon/src/cache/anchor-result-cache.ts:1-106` `ANCHOR_CACHE_MAX_ENTRIES=1_024`; `buildAnchorLocationKey` 18-25, `buildAnchorCacheKey` 36-43(sorted candidateKeys + locationKey + projectRoot + rootSource + reason `\0` 결합); `AnchorResultCache {get,set,stats,clear}` 51-56; `createAnchorResultCache` 62-105 LRU; 무효화 API는 `clear()`만. `verifyAnchor` 캐시 키 호출에 reason 미전달(:937-950).
### 3.5 UI·클라이언트 (`packages/embed`)
- `packages/embed/package.json:2,11-25` `@csspicker/embed`, React 19·Vite 8, vitest happy-dom. `packages/embed/components/QueueItemRow.tsx:12-24,68-73,84-92,112-131` — `rootUnresolved` 73(`item.verification?.rootResolutionSource === 'unresolved'`), StatusBadge 전달 91, 안내문 `data-warning="project-root-unresolved"` 125·텍스트 128-130. `packages/embed/components/StatusBadge.tsx:6-14,71-75` props `projectRootUnresolved?` 13, `data-badge="project-root-unresolved"` "루트 미확정" 71-75. `packages/embed/components/BatchQueue.tsx:9-32,117-131` props 및 QueueItemRow 렌더; `packages/embed/embed/InspectorPanel.tsx:858-872` BatchQueue 연결(루트 콜백 없음).
- `packages/embed/embed/InspectorPanel.tsx:37,198-230` 실제 WS는 `createEmbedConnection`(`packages/embed/embed/connection.ts:30-49` `CreateEmbedConnectionOptions{client, wsFactory, timers, getLocalUnresolvedIds, onEvent, onSyncResolved, onPreviewsResync?, onStateChange, onReachabilityChange?}`) 사용. `packages/embed/lib/daemon-client/connection.ts:47-59,122-181`은 확장/공용 모듈(embed 직접 미사용).
- `packages/embed/embed/auth-client.ts:17-33,61-...` `EmbedDaemonClient` `requestJson(path, {method?: GET|POST|PUT|DELETE, body?})`, `isSafeEmbedPath = isSafeDaemonPath(path) && !path.includes('..')`. `packages/embed/lib/daemon-client/daemon-fetch.ts:23-27,46-51,85-140` `DaemonRequestInit` 메서드 GET/POST/PUT/DELETE, `isSafeDaemonPath`, `daemonUrl`, `daemonFetch`(토큰 헤더·no-store·401 처리·에러 JSON data·schema 검증).
- `packages/embed/lib/edit-store/daemon-adapter.ts:145-157,159-212` `DaemonAdapter` 메서드 `postChanges`, `deleteChange`, `releaseChanges`, `getPreviews`, `decidePreview`, `clearPreviews`, `getAgents`, `updateAgentConfig`, `startRun`, `getRun`, `cancelRun`뿐 — `/project-roots` 호출 0건(파일 전체 grep).
- `packages/embed/lib/edit-store/types.ts:27-74` `EditItem` 필드(`origin`,`verification?`,`definitionLocationText?`,`warnings?`,`unknownAfterSync?`,`detachedTarget?` 등), `SendPair` 103-111, `EditAction` 131-164(루트 액션 없음), `draftInputOf` 167-200.
- `packages/embed/lib/edit-store/reducer.ts:170-192` `applySendPairs`(verification/warnings 부착), `:229-266` ws/event 전이(`change:pending` no-op), `:268-296` sync/resolved. `packages/embed/lib/edit-store/provider.tsx:69-77,99-115,214-226,237-262` reducer+effects, resolvedBatch, `onDaemonEvent`/`onSyncResolved`, `getLocalUnresolvedIds`. `packages/embed/lib/edit-store/effects.ts:20-39` `EditEffects`. `packages/embed/lib/edit-store/batch.ts:13-56,68-111` `sendDrafts`(verification·warnings·definitionLocationText 전달).
### 3.6 계약 문서·데이터·테스트
- `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.5, §6.6.1 확정 순서, §6.6.4 앵커 캐시, §6.6.5 격리 필터, §7 E-07 비로컬 Origin.
- 영속 데이터: `~/.csspicker/project-roots.json`(`0600`)만 수동·1클릭 고정 영속. 자동 추론 결과는 `portCache`/메모리 TTL 캐시만(영속 금지). 신규 외부 의존성 0건.
- 테스트/명령: 루트 `package.json` scripts `test: pnpm -r test`, `typecheck: pnpm -r typecheck`, `lint: oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`, `test:e2e: playwright test --config=e2e/playwright.config.ts`, `test:e2e:core: playwright test --config=e2e/playwright.core.config.ts`, `format:check`. 패키지 각각 `test: vitest run`, `typecheck: tsc --noEmit`. 단일 실행 `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/embed test`; shared 수정 시 루트 `pnpm test`·`pnpm typecheck`(AGENTS.md:23). 기존 테스트: `project-root-resolver.test.ts:12-208` 외 210-361, `cwd-root-guard.test.ts:32-157`, `project-roots.test.ts:14-133`, `QueueItemRow.test.tsx:215-257`, `e2e/tests/ui/project-root-unresolved.spec.ts:17-108`(fetch 가로채 첫 POST /changes origin을 `allocatePort` 빈 포트로 치환 46-75, `git init` 배지·경고 대조 83-93), `StatusBadge.test.tsx:59-65`, `batch.test.ts:177-199` 등.

## 4. 기능 요구사항 (FR-n)
- **FR-01 (루트 확정 우선순위 확장·루프백 한정)**: 기존 순서 `수동 바인딩 > 포트 cwd(및 루트 내부 absolute-path-walkup) > 페이지 경로 힌트 walkup(신규) > workspaceRoot 교차 확인 > unresolved`를 유지한다. 자동 추론은 루프백 Origin에만 적용하고 비로컬 Origin은 수동 바인딩만 확인한다(`security.ts:107-126`, core-contract spec §7 E-07). `resolveLocations`의 루트 확정은 `project-root-resolver.ts:200-221` 순서를 깨지 않는다.
- **FR-02 (크로스 OS 페이지 경로 힌트 자동 확정, D-08)**: `CwdQuery`가 `null`이거나 포트 루트가 없을 때, 페이지 소스 경로 힌트(신규 입력 필드, 초안 `sourcePathHints`)를 `wsl-path-bridge.ts:16-30,39-51,59-86`의 `wslToWindows`/`windowsToWsl`/`toRuntimePath`(+가능 시 `wslpath`)로 데몬 런타임 경로로 변환한다. 실존 디렉터리/파일에서 `findWorkspaceRoot`(`workspace-root.ts:47-91`)로 표식 워크스페이스 루트를 산출하고, `isFallbackEligibleCwd`(`cwd-root-guard.ts:20-60`)로 홈·파일시스템 루트·홈 조상·비실경로를 차단한다. 실존·가드 통과 후보 루트가 **정확히 1개**이면 자동 확정(`page-hint-walkup`, 초안 source 값)하고, 0개 또는 2개 이상이면 자동 선택하지 않고 후보 제시로 넘긴다. distro 미식별 Linux 루트는 추측하지 않고 변환 실패(`null`)로 처리한다(코어 계약 E-15, `wsl-path-bridge.ts:6,25-27`).
- **FR-03 (루트 후보 조회 API, 초안)**: 루프백 Origin에 대해 자동 해석 결과와 후보 목록을 계산해 반환하는 읽기 전용 엔드포인트(초안 `GET /project-roots/candidates?origin=...`)를 추가한다. 후보는 realpath·가드 통과·표식 루트 기준으로 중복 제거하며 `{ projectRoot, source, hint }`(초안)를 포함한다. 자동 추론 결과·후보를 `project-roots.json`에 쓰지 않는다. 비로컬 Origin은 후보를 반환하지 않는다(`non-local-origin`).
- **FR-04 (1클릭 고정·직접 경로 입력·해제/재선택, D-06)**: '루트 미확정' 안내문 아래에 후보 목록과 '이 폴더로 고정' 버튼, 직접 경로 입력 필드와 고정 버튼을 제공한다. 고정은 `manual-bindings.ts:107-148`의 `set`과 동일한 검증(절대·실존 디렉터리·realpath·신규 가드)으로 `project-roots.json`(0600)에 `source: 'manual-binding'`로 영속한다. 고정된 바인딩 표시·해제(`DELETE /project-roots?origin=`)/재선택 UI를 제공한다(위치 초안: `QueueItemRow` 안내문 아래 + `InspectorPanel` 바인딩 상태).
- **FR-05 (캐시·무효화)**: 자동 추론은 메모리 TTL(`ORIGIN_CACHE_TTL_MS = 10_000`)만 사용한다. `manual.onChange`(`project-root-resolver.ts:106`)로 set/delete 시 origin 캐시를 무효화하고, 수동 바인딩·후보 고정·해제 시 해당 Origin 기존 항목 재검증을 트리거한다. 후보/힌트 변경으로 자동 해석이 바뀌면 TTL 내 재사용·TTL 경과 후 재계산한다.
- **FR-06 (기존 '루트 미확정' 항목 자동 전체 재검증, D-03·D-10)**: 루트가 확정될 때(수동 바인딩 set 또는 후보 고정, 해제로 인한 재확정 포함) 해당 Origin의 기존 pending/claimed 항목을 재등록 없이 전체 재검증한다. 결과로 `projectRoot`·`rootResolutionSource`·`verification`(confidence·reason·resolved*)·배지 + 앵커·정의 위치(`definitionLocationText`/`componentChain`)·`warnings`를 갱신한다. Pending 전송·에이전트 실행은 자동 수행하지 않는다(D-03).
- **FR-07 (재검증 결과 저장·구독)**: `change-store.ts:78-81,284-305`의 `ChangeResolutionPatch`/`updateResolution`을 확장해 `warnings`(및 필요한 경우 `definitionLocationText`/컴포넌트 체인 변경)을 반영하고, 재검증 갱신 시 새 WS 이벤트(초안 `change:revalidated`)를 탭 그룹 단위로 발행한다. `packages/embed`의 `onDaemonEvent`/reducer(`reducer.ts:229-266`)가 이를 받아 기존 큐 항목을 갱신한다.
- **FR-08 (공유 계약 선행 갱신·스키마)**: AGENTS.md:18/§4.2에 따라 코어 계약 spec §6.1.5·§6.6.1·§6.6.5를 `packages/shared`보다 먼저 갱신한다. 공유 스키마는 `as const` 유니언/zod 스키마와 `import type`·`.js` 확장자 규칙(AGENTS.md §4.3)을 따른다. 추가 후보/바인딩 스키마와 페이지 경로 힌트·재검증 이벤트 계약을 `packages/shared`에 반영하고 다른 패키지에서 타입을 재정의하지 않는다.
- **FR-09 (UI 표시·기존 패턴 보존)**: `QueueItemRow`의 `rootUnresolved` 판별(`:73`), `data-warning="project-root-unresolved"` 안내문(`:122-131`), `StatusBadge`의 `data-badge="project-root-unresolved"`/`projectRootUnresolved`(`:6-14,71-75`) 계약을 유지한다. 후보·직접 입력·바인딩 해제/재선택 UI는 `BatchQueue`(`:9-32,117-131`)와 `InspectorPanel`(`:858-872`)을 통해 연결하고 기존 항목 조작(Undo·강제 해제·재전송)과 충돌하지 않게 한다.
- **FR-10 (데몬 클라이언트·어댑터 연동)**: `packages/embed`의 `EmbedDaemonClient.requestJson`(`auth-client.ts:21-30`)과 `daemon-adapter.ts:145-157`에 `/project-roots` 조회·후보 조회·고정·삭제 메서드를 추가한다. 경로는 `isSafeEmbedPath`/`isSafeDaemonPath`(`daemon-fetch.ts:46-51`) 규칙을 준수하고 400 `issues`·401 `pairing-required`·429/네트워크 오류를 기존 envelope 처리로 전달한다.
- **FR-11 (격리 필터 불변, §6.6.5)**: `GET /changes/pending`·`POST /changes/claim`의 격리 필터 교차 확정은 기존처럼 스토어를 변경하지 않는다(core-contract spec §6.6.5). 신규 자동 재검증은 바인딩 변경·명시적 복구 경로에서만 스토어를 갱신하며, 응답 시점 격리 필터 규칙과 `path-outside-project-root` 제외·보조 필드 redact는 변경하지 않는다.
- **FR-12 (보안·가드·관찰성)**: 데몬 `process.cwd()`를 사용하지 않는다(NFR-03). 자동 추론·후보·1클릭 고정은 루프백만 허용하고 비로컬은 기존 수동 바인딩만 허용한다. 홈·파일시스템 루트(`/`, `C:\`)·홈 조상·UNC 루트·드라이브 상대·비절대·비디렉터리는 루트로 확정하지 않는다(`cwd-root-guard.ts:9-17,20-60`). 페어링 토큰·시크릿을 로그/stdout/응답에 남기지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (안전·추측 금지)**: 모호 후보(2개 이상)는 자동 선택하지 않는다(D-07). distro 미식별 경로 브리지는 추측하지 않고 실패 처리한다(코어 계약 E-15, `wsl-path-bridge.ts:6`). 가드 예외는 크래시 없이 `false`/`null`로 강등한다(`cwd-root-guard.ts:57-59`).
- **NFR-02 (성능·자원)**: 자동 해석은 기존 `portCache` TTL 구조와 bounded 후보 탐색을 유지한다. 후보 산출은 힌트·상향 탐색 깊이를 제한하고 앵커 캐시 LRU(`ANCHOR_CACHE_MAX_ENTRIES=1_024`, `anchor-result-cache.ts:6`)를 유지한다. 재검증은 해당 Origin 항목만 대상으로 하고 중복 실행을 직렬화·멱등 처리한다.
- **NFR-03 (cwd 비의존)**: 데몬·resolver·manual-bindings 어디서도 `process.cwd()`/`os.homedir()` 직접 호출을 사용하지 않는다(주입된 `homeDir`·`fs`만 사용; `project-root-resolver.ts:18,50-51`, `manual-bindings.ts:33-49`).
- **NFR-04 (장애 격리)**: 파일·FS 오류, 경로 변환 실패, 후보 없음, 네트워크/401 실패는 데몬·UI 크래시 없이 기존 unresolved/오류 상태로 유지한다. `pipeline.process`의 `catch`는 입력 그대로 반환(`change-pipeline.ts:756-759`) 규약을 유지한다.
- **NFR-05 (보안 경계)**: 루프백 전용 자동화(E-07), `~/.csspicker/project-roots.json` `0600` 원자적 쓰기(`runtime-file.ts:12-13,41-63`), 경로 주입(`..`/`@`/authority) 차단(`daemon-fetch.ts:46-51`), 토큰 비노출.
- **NFR-06 (계약·타입·인코딩)**: 공유 계약 선행 갱신 순서(AGENTS.md:18), `enum`/`namespace` 대신 `as const` 유니언, 타입 전용 `import type`, Node 대상 상대 import `.js`(AGENTS.md §4.3), UTF-8 No BOM·순수 LF·파일 끝 개행·2-space(AGENTS.md §2), 신규 외부 의존성 금지.
- **NFR-07 (검증 범위)**: `packages/shared` 수정 시 루트 `pnpm test`·`pnpm typecheck`; 단일 패키지 수정은 `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/embed test`; E2E `pnpm test:e2e`/`pnpm test:e2e:core`; `pnpm lint`·`pnpm format:check`(AGENTS.md:23, 루트 package.json scripts).
- **NFR-08 (비자동화 불변)**: 루트 확정·재검증으로 Pending 전송·에이전트 실행을 자동화하지 않으며 사용자 클릭 흐름을 유지한다(D-03, 인계 지시).

## 6. 인터페이스 · 데이터 스키마
### 6.1 확정(기존 코드·intent에서 확정된 계약)
- `ProjectRootResolutionSource` 7값(`verification.ts:4-12`), `SourceAnchorVerification`·`ProjectRootBinding`(`:15-41`), `ProjectRootsResponseSchema`/`PutProjectRootRequestSchema`/`PutProjectRootResponseSchema`/`DeleteProjectRootQuerySchema`/`DeleteProjectRootResponseSchema`(`http.ts:127-134,261-265`)는 현행 계약을 보존한다.
- `ManualBindingStore`(`manual-bindings.ts:15-31`): `set`은 정규화 `originKey` + 실존 절대 realpath만 저장, binding `{ origin, projectRoot, source: 'manual-binding', updatedAt }`; `delete`는 존재 시 `true`; `onChange`는 set/delete 시 originKey 통지.
- `ProjectRootResolver.resolve` 기존 우선순위(`project-root-resolver.ts:200-221`)와 `invalidate(origin?)`(`:40-44`), `ORIGIN_CACHE_TTL_MS = 10_000`(`constants.ts:28`).
- `GET/PUT/DELETE /project-roots`의 요청·응답·400 메시지(`routes/project-roots.ts:20-79`) 및 서버 기본 `authorizeRequest`(Host·Origin·토큰)는 유지한다.
- `ChangePipelineDeps.resolution`(`change-pipeline.ts:88-102`)에 `rootResolver`/`anchor`/`files`/`anchors`/`wslDistro?`가 주입되고, `server.ts:258-271,301-322,332`에서 조립된다.
- `verifyAnchor`(`code-anchor-verifier.ts:892-1046`)의 판정 우선순위와 캐시 키 구성(`anchor-result-cache.ts:18-25,36-43`)은 유지하되, `reason` 전달 누락을 보강한다(초안 변경).
### 6.2 초안(신규 설계 — 구현 시 확정 필요)
- **소스 값 확장(초안)**: `ProjectRootResolutionSourceSchema`(`verification.ts:4-12`)에 `'page-hint-walkup'` 추가(대안: 기존 `'absolute-path-walkup'` 재사용). `ProjectRootCandidateSchema = z.object({ projectRoot: z.string(), source: ProjectRootResolutionSourceSchema, hint: z.string().optional() })`.
- **후보 조회 API(초안)**: `GET /project-root-candidates?origin=<url-encoded>` (경로명 확정 필요; 예시 `GET /project-roots/candidates`). 응답 `{ origin: string; resolution: { projectRoot?: string; source: ProjectRootResolutionSource; reason?: VerificationReason }; candidates: ProjectRootCandidate[] }`. 루프백 Origin만 후보를 계산하며 비로컬은 `source: 'unresolved', reason: 'non-local-origin'` + `candidates: []`.
- **후보 고정 API(초안)**: `POST /project-root-bind-candidate`(또는 `PUT /project-roots` 재사용 + `mode` 필드) 요청 `{ origin: string; projectRoot: string }`, 성공 응답 `{ binding: ProjectRootBinding }`. 서버에서 루프백 Origin·후보 실존/가드·후보 일치 여부를 재검증한다. 직접 경로 입력도 동일 검증을 거친다(기존 `PUT /project-roots`는 API 호환을 위해 유지). 확정 필요: 비로컬 수동 바인딩과 UI 루프백 제한의 경계, 후보 일치 검증 범위.
- **페이지 경로 힌트 입력(초안)**: 변경 초안 입력 및 저장 `PendingChange`에 `sourcePathHints?: readonly string[]`(페이지가 관측한 원시 소스 경로 문자열 배열, 상한·정규화 필요)을 추가하고 `pipeline.resolveLocations`에서 런타임 경로로 변환해 resolver에 전달한다. 기존 `absolutePathHints`/`relativePath`(`change-pipeline.ts:524-527`)는 유지한다. 확정 필요: 필드명·최대 개수·정규화 책임(파이프라인 vs resolver), `PendingChange` 저장 여부(재검증에 필요).
- **Resolver 입력 확장(초안)**: `ProjectRootResolveInput`(`project-root-resolver.ts:23-31`)에 `sourcePathHints?: readonly string[]`(런타임 형식 변환 완료 또는 원시 + 브리지 옵션) 추가. `ProjectRootResolverOptions`에 경로 브리지 변환에 필요한 `wslDistro?` 또는 변환 의존성 주입(초안). `resolve` 새 분기는 `fromPortQuery` 실패/부재 후, `fromWorkspaceCrossCheck` 전에 실행하며 `isFallbackEligibleCwd`로 결과 루트를 가드한다.
- **후보 산출(초안)**: resolver 내부 후보 수집 함수(예: `collectProjectRootCandidates`)가 실존 표식 루트·가드 통과 후보를 실경로 중복 제거해 반환한다. 자동 확정은 후보 수 === 1이고 자동 추론 가능한 루프백·힌트 조건을 만족할 때만 수행한다.
- **재검증 API·파이프라인(초안)**: `pipeline.revalidate(change)` 또는 별도 `ChangeRevalidator`가 저장된 항목 입력으로 `resolveLocations`와 동일한 계산을 재실행해 `{ reactTarget, verification, warnings?, definitionLocationText?, mutation? }` 패치를 만든다. 기존 `change-pipeline.ts:505-679`의 계산을 공유 함수로 추출(중복 구현 금지). `workspaceRoot`를 resolver에 전달할지 여부(현재 `:561-565` 미전달)는 회귀 영향 검토 후 확정한다.
- **스토어 패치·WS 이벤트(초안)**: `ChangeResolutionPatch`(`change-store.ts:78-81`)에 `warnings?: ChangeWarning[]`(명시적 빈 배열로 경고 제거 가능하도록 설계) 추가, `updateResolution`이 반영하고 재검증 갱신 시 `change:revalidated` 이벤트(탭 그룹 payload) 발행. 확정 필요: `definitionLocationText` 서버 저장 여부, 기존 `change:pending` 재사용 여부, WS 이벤트 타입명·payload 스키마, 경고 중복 방지(기저 경고 보존/계산 경고 재계산).
- **바인딩 변경 트리거(초안)**: `manual.onChange(originKey)`(`project-root-resolver.ts:106`)에 재검증 오케스트레이터를 구독시켜 해당 Origin 항목 재검증을 예약·직렬화한다. 삭제 시에도 재검증해 unresolved 복귀를 반영한다. 확정 필요: 동시 다발 변경 디바운스·실패 재시도 정책.
- **앵커 캐시 보강(초안)**: `verifyAnchor` 캐시 키 호출(`code-anchor-verifier.ts:937-950`)에 `reason`을 포함하고(이미 `buildAnchorCacheKey`는 `reason` 지원, `anchor-result-cache.ts:36-43`), 루트 확정 재검증 시 캐시 무효화 전략(`clear()` 또는 projectRoot 단위 삭제)을 정한다.
- **Embed 클라이언트/UI(초안)**: `DaemonAdapter`에 `getProjectRoots`, `getProjectRootCandidates(origin)`, `bindProjectRoot(origin, projectRoot)`, `deleteProjectRoot(origin)` 추가. `EditItem`/reducer에 루트 후보·바인딩 상태와 `change:revalidated` 반영. UI props를 `InspectorPanel` → `BatchQueue` → `QueueItemRow`로 전달.

## 7. 예외 · 엣지 케이스
- **E-01 비로컬 Origin**: 자동 추론·후보·1클릭 고정 대상에서 제외하고 `non-local-origin`으로 unresolved 유지. 기존 수동 바인딩 API/동작은 유지한다(E-07, `security.ts:107-126`).
- **E-02 `CwdQuery` null/실패·표식 없음**: 기존처럼 실패는 예외 삼킴·null(`cwd-root-guard.ts:57-59`, resolver `try/catch`); 페이지 경로 힌트가 있으면 FR-02로 진행, 없으면 후보 없음·unresolved.
- **E-03 경로 브리지 변환 불가**: distro 미식별 Linux 경로, 비지원 UNC, 상대/빈 경로는 `null` 처리하고 추측 변환하지 않는다(`wsl-path-bridge.ts:16-51,6`). 변환된 경로가 실존하지 않으면 후보에서 제외.
- **E-04 모호 후보(2개 이상)**: 자동 선택하지 않고 후보 목록만 제시(D-07). WSL/Windows 양쪽 실존·모노레포 루트 vs 하위 패키지 등 실경로 중복 제거 후 2개 이상이면 자동 확정 금지.
- **E-05 가드 위반**: 홈 동일·홈 조상·FS 루트(`/`, `C:\`)·UNC 루트·드라이브 상대(`C:`)·비절대·비디렉터리·`realpath` 실패는 후보/자동 확정 모두 차단한다(`cwd-root-guard.ts:9-17,20-60`). 심볼릭 링크는 realpath 기준으로 판정한다.
- **E-06 바인딩이 가리키는 디렉터리 소실**: `fromManual`은 `realDirectory` 실패 시 null(`project-root-resolver.ts:108-115,73-86`) → 다음 단계/후보로 폴백하고, UI에는 고정 바인딩과 실제 해석 상태를 구분 표시.
- **E-07 바인딩 해제·재선택**: `DELETE /project-roots` 성공 시 origin 캐시 무효화·기존 항목 재검증으로 unresolved/다른 후보 상태를 반영. 해제 실패(`deleted:false`)는 UI 오류 안내만 하고 상태 왜곡 금지.
- **E-08 자동 추론 캐시 stale**: TTL `10_000`ms 내 동일 Origin 캐시 재사용, TTL 경과·manual 변경 시 재계산. 자동 추론은 파일에 저장하지 않는다(`project-root-resolver.ts:144-175`, `constants.ts:28`).
- **E-09 재검증 대상·상태 경계**: 종결(`applied`/`skipped` 등) 항목은 `updateResolution`이 false(`change-store.ts:284-305`)로 무시된다. pending/claimed 대상만 갱신하며, claimed의 claimToken·상태·claimedAt은 변경하지 않는다.
- **E-10 재검증 중복·경합**: 동일 Origin에 대해 동시에 여러 바인딩 변경/재검증이 발생하면 직렬화·멱등 처리(마지막 확정 루트 기준). 재검증 중 새 변경 등록과 경합해도 store id 단위 원자적 갱신으로 기존 항목만 패치.
- **E-11 경고·정의 위치 중복/잔존**: 재검증으로 경고가 사라져야 할 때 빈 배열로 제거 가능해야 하며, 기저 입력 경고와 계산 경고(`sourcemap-unresolved`, `protected-area`, `definition-location-unresolved`)를 중복 없이 재산출한다. `definitionLocationText`·`componentChain`도 새 projectRoot 기준으로 갱신.
- **E-12 앵커 캐시 stale**: `verifyAnchor` 캐시 키에 `reason`이 빠져 있던 누락(`:937-950`)을 보강하고, 루트 확정·파일/경로 변경 시 이전 projectRoot/rootSource 키와 분리되거나 무효화한다.
- **E-13 격리 필터 비변경 보장**: `applyIsolation`(`routes/changes.ts:81-96`)의 `isolated.updated` 반영은 기존 계약을 유지하고, GET/claim 교차 확정이 스토어를 변경하지 않는 §6.6.5 불변(core-contract spec §6.6.5)을 깨지 않는다.
- **E-14 UI/클라이언트 오류**: 후보 조회·고정·해제 요청의 400/401(`pairing-required`)/네트워크 오류는 기존 envelope(`daemon-fetch.ts:85-140`)로 처리하고 데몬·패널 크래시 없이 안내한다. `..`/`@` 경로 주입은 `isSafeDaemonPath`로 차단.
- **E-16 비동기 이벤트 순서**: `change:revalidated`가 초기 동기화(`onSyncResolved`)와 뒤섞여 도착해도 항목이 없으면 무시하거나 다음 동기화에서 복원; 기존 `change:pending` no-op(`reducer.ts:229-266`) 및 로컬 미전송 초안을 훼손하지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-01 (FR-01)**: resolver 테스트에서 `manual-binding > port-process-cwd/wsl-bridge-cwd(및 루트 내부 absolute-path-walkup) > page-hint-walkup > workspace-root-cross-check > unresolved` 순서와 비로컬 Origin `non-local-origin`이 검증된다.
- **AC-02 (FR-02)**: WSL↔Windows 크로스 OS 힌트 픽스처에서 `wslToWindows`/`windowsToWsl`/`toRuntimePath`로 변환된 실존 표식 루트가 유일·가드 통과 시 `projectRoot`가 자동 확정되고 `rootResolutionSource`가 신규 소스로 기록된다. 2개 이상 후보·변환 실패·표식 없음은 자동 확정되지 않는다.
- **AC-03 (FR-02/FR-12)**: `isFallbackEligibleCwd` 테스트에 빈값·`C:`·UNC 루트·비절대·비디렉터리·`/`/`C:\`·홈·홈 조상 차단 케이스가 유지·추가되어 모두 자동 확정에서 제외된다.
- **AC-04 (FR-03/FR-12)**: 후보 조회 라우트 테스트에서 루프백 Origin은 후보·resolution을 반환하고, 비로컬 Origin은 후보 0건·`non-local-origin`이며, 조회가 `project-roots.json`을 변경하지 않음이 확인된다.
- **AC-05 (FR-04)**: 후보 고정·직접 경로 입력 테스트에서 실존 절대 디렉터리만 `source: 'manual-binding'`으로 저장되고 파일 권한 `0600`·원자적 쓰기(`writePrivateFileAtomic`)가 유지된다. 잘못된 origin/path는 400 `invalid-request`를 반환하고, 해제(`DELETE`) 시 `deleted` 응답과 캐시 무효화가 동작한다.
- **AC-06 (FR-05)**: resolver 단위 테스트에서 TTL `10_000`ms 캐시 재사용·만료, `manual.onChange`에 의한 set/delete 캐시 무효화, 자동 추론 결과가 파일에 영속되지 않음이 검증된다.
- **AC-07 (FR-06)**: 루트 확정 트리거(수동 바인딩 set/후보 고정) 후 해당 Origin의 기존 unresolved pending/claimed 항목이 재등록 없이 `projectRoot`·`rootResolutionSource`·`verification`·`warnings`·정의 위치까지 갱신되는 통합 테스트가 통과한다. Pending 전송·에이전트 실행 호출은 0건이다.
- **AC-08 (FR-07)**: `updateResolution`이 `warnings`(빈 배열 포함)과 재검증 결과를 반영하고 `change:revalidated` WS 이벤트를 발행하며, embed reducer 테스트에서 해당 이벤트가 기존 항목 verification/warnings/badge를 갱신하고 없는 항목·종결 항목을 훼손하지 않는다. 앵커 캐시 키에 `reason`이 포함되고 루트 변경 후 stale 결과가 재사용되지 않는다.
- **AC-09 (FR-04/FR-09)**: `QueueItemRow` 테스트에서 `rootResolutionSource: 'unresolved'` 항목의 기존 `data-warning="project-root-unresolved"`·`data-badge="project-root-unresolved"`·`git init` 안내문이 유지되고, 후보 목록·'이 폴더로 고정'·직접 경로 입력·해제/재선택 UI가 렌더·콜백 호출된다. 확정 항목에는 미노출이다.
- **AC-10 (FR-08)**: 코어 계약 spec §6.1.5·§6.6.1·§6.6.5가 `packages/shared` 변경보다 먼저 갱신되었고, `packages/shared`의 신규 스키마·타입에 대해 `pnpm test`·`pnpm typecheck`가 통과한다.
- **AC-11 (FR-11)**: §6.6.5 격리 필터 회귀 테스트에서 GET/claim 교차 확정이 스토어를 변경하지 않고(`routes/changes.ts:142-148,166-177`), `workspaceRoot` 경계·`path-outside-project-root` 제외·보조 필드 redact 규칙이 기존과 동일하다.
- **AC-12 (회귀)**: 기존 테스트가 통과한다 — `packages/daemon/src/root/project-root-resolver.test.ts:12-208` 외 `:210-361`, `cwd-root-guard.test.ts:32-157`, `packages/daemon/src/routes/project-roots.test.ts:14-133`, `packages/embed/components/QueueItemRow.test.tsx:215-257`, `StatusBadge.test.tsx:59-65`, `batch.test.ts:177-199`. 기존 E2E `e2e/tests/ui/project-root-unresolved.spec.ts:17-108`(빈 포트 Origin을 fetch 가로채로 주입, 후보·힌트 없음 케이스)가 계속 배지·안내문을 검증한다.
- **AC-13 (FR-10)**: `packages/embed` daemon-adapter/client 테스트에서 `/project-roots`·후보·고정·삭제 요청의 path 안전성·응답 스키마 검증·401/400/네트워크 오류 처리가 검증되고, `pnpm --filter @csspicker/embed test`가 통과한다.
- **AC-14 (전역 검증)**: 루트 `pnpm test`·`pnpm typecheck`·`pnpm lint`·`pnpm format:check` 통과, 신규/변경 E2E(후보 표시·1클릭 고정·기존 항목 자동 복구, 콘솔 에러 0건) 통과, 모든 텍스트 파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행을 충족한다. 신규 외부 의존성 0건.

## 9. 가정과 리스크
### 9.1 가정
- 1클릭 고정·직접 입력은 기존 `ManualBindingStore.set`을 재사용하고, 자동 추론은 영속하지 않는다(D-05, 인계 지시).
- `packages/embed`가 실제 UI 기준이며 구 문서의 `packages/extension` 경로는 사용하지 않는다(인계 지시).
- 코어 계약 §6 선행 갱신 규칙(AGENTS.md:18)을 따르며 계약 변경은 구현 전에 문서화한다.
- 기존 unresolved E2E 픽스처(힌트 없음 케이스) 전제는 보존한다(D-07 회귀 방지).
### 9.2 리스크
- **R-01 크로스 OS 자동 확정 계약 확장**: `ProjectRootResolveInput`에 페이지 힌트 전용 필드가 없고(`project-root-resolver.ts:23-31`) resolver 옵션에 `wslDistro`가 없어 입력 계약·옵션 확장이 필요하다(D-08). 소스 enum 신규 값 vs 기존 재사용은 구현 착수 시 확정 필요.
- **R-02 파이프라인 미전달 값**: `resolveLocations`가 `rootResolver.resolve`에 `workspaceRoot`/`relativePath` 일부를 전달하지 않는다(`change-pipeline.ts:561-565`, `:524-527`). 변경 시 기존 교차 확인·격리 회귀에 주의한다.
- **R-03 캐시 무효화**: 자동 추론 캐시(manual set/delete·후보 변경)와 앵커 캐시(`clear()`만 존재, `verifyAnchor` reason 미전달) 연결이 누락되면 stale 루트/앵커가 남는다. `src/cache/anchor-result-cache.ts:51-56`, `code-anchor-verifier.ts:937-950`.
- **R-04 재검증 패치 범위**: `ChangeResolutionPatch`가 현재 `reactTarget`·`verification`·`mutation`만 지원하고(`change-store.ts:78-81,284-305`) `updateResolution`은 WS 이벤트를 발행하지 않아, `warnings`·정의 위치·구독 갱신을 확장하지 않으면 배지·경고가 자동 복구되지 않는다.
- **R-05 경고 중복·제거**: 재검증 시 계산 경고가 누적되거나 해소된 경고가 남지 않도록 기저 경고와 계산 경고 분리 규칙을 확정해야 한다.
- **R-06 보안 회귀**: 후보/고정 라우트에 루프백 제한과 가드를 누락하면 비로컬 Origin·홈/루트 자동 확정 위험이 생긴다(E-07, `security.ts:107-126`, `cwd-root-guard.ts:9-17,20-60`).
- **R-07 기존 E2E 전제**: `e2e/tests/ui/project-root-unresolved.spec.ts:46-75,83-93`는 힌트 없는 빈 포트 Origin을 unresolved로 만든다. 자동 추론 확장이 이 전제를 깨지 않아야 한다.
- **R-08 계약 선행 순서**: 코어 계약 §6.1.5·§6.6.1·§6.6.5 갱신 전 `packages/shared`를 변경하면 AGENTS.md:18 위반이다.
### 9.3 인계 6요소 반영 확인
- 원 요구·출처: intent `- 원 요구:` → 본 spec §1, `plan.md §2` Step 1.
- 결정 `D-01`~`D-11`: intent `- D-01:`~`- D-11:` → 본 spec §1·§4·§5·§6, `plan.md §5`.
- 참조(`경로:라인`): intent `- 참조:` → 본 spec §3(재실존 실제 라인 기준), `plan.md §2`·`§5`.
- 범위 밖·전제: intent `- 범위 밖·전제:` → 본 spec §2, `plan.md §5`.
- 환경·재현: intent `- 환경·재현:` → 본 spec §5·§9, `plan.md §2`·`§4`.
- 인계 지시: intent `- 인계 지시:` → 본 spec §1·§9 모의 독해, `plan.md §3`·`§6`.
- 6요소 판정: 6/6 반영(누락 0).
### 9.4 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1, §9.3 | §2 Step 1 | 기록 |
| ② 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1, §2, §3 | §2, §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4(FR-01~12), §8(AC-01~14) | §3(T-01 매핑) | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`, `- 참조:` | §3(3.1~3.6) | §2(Steps), §5 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5(NFR-01~08), §7(E-01~E-14·E-16) | §5(리스크·불변) | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-11:` | §9.1·§9.2, §1·§4 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-0n:`의 폐기 대안, `## 제약` | §6(확정/초안), §7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5, §9.1 | §2, §4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`), `## 제약` | §9.1, §10 | §5 | 기록(해당 없음 0건·가정 반영) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1, §9.3(모의 독해) | §3, §6 | 기록 |
- 11범주 판정: 11/11 반영(누락 0).
### 9.5 인계 충실성 검증 결과(재독)
- ① 11범주 대조표: §9.4에 11범주 × 5열 기재 완료.
- ② `경로:라인` 재실존: §3·§4·§5·§6·§7·§8 인용 라인은 실제 파일에서 ±0행 일치 확인 완료. intent.md의 구 라인과 다른 재실존 드리프트(`cwd-root-guard.ts:20-60`, `wsl.ts:67-89`, `change-pipeline.ts:713-762`·호출 `743-747`, `change-store.ts:78-81`, `code-anchor-verifier.ts:892-1046`, `anchor-result-cache.ts:1-106`, `QueueItemRow.tsx:73·84-92·122-131`, `QueueItemRow.test.tsx:215-257`)는 본 문서에서 실제 라인으로 인용했다.
- ③ 원문 보존: 수치(`10_000`, `1_024`, `0600`, `1..65535`, `17-108`, `215-257`), 명령(`pnpm test`, `pnpm typecheck`, `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/embed test`, `pnpm test:e2e`, `pnpm test:e2e:core`, `pnpm lint`, `pnpm format:check`), 버전(React 19·Vite 8·vitest happy-dom), `경로:라인`을 원문 그대로 보존했다.
- ④ 새 세션 모의 독해: 통과 — spec/plan만으로 계약 선행 갱신→shared→daemon resolver/routes/store/anchor→embed UI/E2E 순서와 검증·롤백을 실행할 수 있으며, 신규 설계의 확정 필요 지점(초안 표기)이 명시되어 있다.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
