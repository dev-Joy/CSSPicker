# Spec: CLI dev 실행 시 프로젝트 루트 자동 고정
- Intent: [INT-20261217-230445](intent.md) | Status: planned | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T23:04:45+09:00

## 1. 개요

`pnpm csspicker`(=`node packages/cli/dist/bin.js`, `package.json:12`) 및 `npx csspicker`의 모든 dev 실행은 대상 프로젝트 경로(`targetDir`)를 인자 또는 cwd로 받아 데브서버를 띄우지만, 그 경로를 데몬에 프로젝트 루트로 자동 고정하지 않아 UI '고정된 프로젝트 루트'가 비거나 이전 경로로 남는다. 사용자는 직접 경로를 입력하거나 자동 추론/후보 선택에 의존해야 하고, Windows 네이티브에서는 포트→루트 해석이 `unresolved`로 남을 수 있다.

원 요구: `pnpm csspicker 프로젝트 경로 적을때 고정된 프로젝트 루트 http://127.0.0.1:5173 → D:\dev-Joy\teraplan 고정 해제 /path/to/project 경로로 재고정  여기부분이 자동으로 들어가게끔 할 수 없는거야?` (출처: 2026-12-17 사용자 대화·화면 문의)

제안 결과: 모든 dev 실행(`csspicker <path>`, `csspicker dev <path>`, Vite/generic/`-- <dev-command>`) 시작 시 CLI가 대상 프로젝트 경로를 데브서버 Origin의 '고정된 프로젝트 루트'로 데몬에 자동 영속 저장한다. 기존 고정이 있으면 항상 CLI 경로로 덮어쓰고(UI '고정 해제' 후 재실행 시에도 재고정), 자동 고정 실패 시 경고 1줄만 출력하고 dev 서버·브라우저는 계속 진행한다. 끄기 옵션은 두지 않는다. `dry-run`·승인 거부처럼 서버를 실제로 띄우지 않는 경우와 `init`/`uninstall`/`mcp`/`daemon` 명령에는 적용하지 않는다.

확정 결정:
- D-01: CLI 실행 시 자동 고정으로 확정(UI '경로로 재고정' 입력란 자동 채움은 제외) — 근거: 사용자 답변(2026-12-17) "CLI 실행 시 자동 고정 (권장)" / 폐기 대안: 재고정 입력란 자동 채움, 둘 다.
- D-02: 기존 고정은 항상 CLI 경로로 덮어쓰기(UI '고정 해제' 후 재실행 시에도 재고정) — 근거: 사용자 답변(2026-12-17) "항상 CLI 경로로 덮어쓰기 (권장)" / 폐기 대안: 고정이 없을 때만 자동 고정.
- D-03: 자동 고정 실패 시 경고 1줄만 출력하고 dev 서버·브라우저 계속 진행 — 근거: 사용자 답변(2026-12-17) "경고만 출력하고 계속 (권장)" / 폐기 대안: 실패 시 CLI 중단.
- D-04: 적용 범위는 모든 dev 실행(`csspicker <path>`, `csspicker dev <path>`, 패치 없는 기존 vite/generic, `-- <dev-command>`), `dry-run`·승인 거부 제외 — 근거: 사용자 답변(2026-12-17) "모든 dev 실행 (권장)" / 폐기 대안: `csspicker <path>`만, 경로 인자 명시 시만.
- D-05: 끄기 옵션 없음(항상 켜짐) — 근거: 사용자 답변(2026-12-17) "옵션 없이 항상 켜짐 (권장)" / 폐기 대안: `--no-pin` 플래그 추가.
- D-06: 데몬의 기존 `POST /project-roots/bind` 라우트를 재사용해 영속(`0600`)·가드·기존 항목 재검증(`change:revalidated`)을 그대로 활용하고 공유 스키마 변경은 하지 않는다 — 근거: 해당 라우트·스키마·테스트가 이미 존재 / 폐기 대안: CLI 전용 라우트·저장소 신설.

인계 지시 요약: 구현 시 `packages/cli`의 `runDev`에서 루프백 host 검증 통과 후(`packages/cli/src/cli.ts:345` 이후)·ready/브라우저 오픈 전(`:347-351`)에 `handle.url` origin과 `targetDir`로 데몬 `POST /project-roots/bind`를 호출(주입 가능한 함수로 테스트), `X-CSSPicker-Token` 헤더 사용·토큰 비노출, 실패 시 경고 1줄 후 계속. CLI deps 주입 테스트와 데몬 bind·재검증 회귀 테스트 포함.

## 2. 범위 (In-scope / Out-of-scope)

### In-scope
- `packages/cli` dev 실행 흐름(`runDev`)의 데몬 HTTP 호출 및 테스트.
- `runDev`에서 `handle.url` 루프백 검증(`packages/cli/src/cli.ts:322-345`) 통과 후, ready/script 출력 및 브라우저 열기(`packages/cli/src/cli.ts:347-352`) 이전에 데몬 `POST /project-roots/bind` 호출.
- `handle.url` 기준 Origin과 `targetDir`을 바인딩 요청으로 전달, 기존 고정 덮어쓰기.
- 실패 시 경고 1줄 출력 후 dev 계속 진행.
- `RunCliDeps` 주입 패턴을 따르는 테스트 가능한 훅 및 `packages/cli` 단위 테스트 추가.
- 데몬 기존 `POST /project-roots/bind`·바인딩 재검증 경로의 회귀 확인(동작 변경 0).

### Out-of-scope
- UI '경로로 재고정' 입력란 자동 채움(`packages/embed/embed/InspectorPanel.tsx:915-999`).
- `init`/`uninstall`/`mcp`/`daemon` 명령.
- `--no-pin` 등 끄기 옵션.
- 자동 추론(`page-hint-walkup`) 결과의 영속화.
- 기존 루트 해석 우선순위·격리 규칙 변경.
- 비루프백 dev host 바인딩(CLI가 이미 차단, `packages/cli/src/cli.ts:328-345`).
- `packages/daemon` 라우트·`packages/shared` 스키마·`packages/embed` UI 변경.

### 전제
- 대상 프로젝트는 실존 절대 디렉터리이며 CLI가 `resolveProjectDir`/cwd로 절대화·검증한다(`packages/cli/src/cli.ts:140-152`, `:168-178`).
- 데몬은 `ensureDaemon`으로 구동되어 인증 토큰(`endpoint.token`)이 확보된다(`packages/cli/src/cli.ts:276-284`, `packages/cli/src/daemon.ts:251-369`).
- dev URL은 루프백이다(`packages/cli/src/environment.ts:5-10` 허용 `localhost`/`127.0.0.1`/`[::1]`).

## 3. 영향 시스템 · 모듈 · 데이터

### `packages/cli`
- `packages/cli/src/cli.ts:154-354` `runDev` 전체 흐름.
- `packages/cli/src/cli.ts:31-51` `RunCliDeps`(argv, cwd, homeDir, env, stdout, stderr, isTTY?, prompt?, registerSignal?, ensureDaemonFn?, resolveDaemonBundlePathFn?, resolveInspectorBundlePathFn?, resolveMcpBundlePathFn?, spawnFn?, detectViteProjectFn?, startViteDevFn?, startGenericDevFn?, detectGenericDevCommandFn?, openBrowserFn?). 신규 주입 훅 추가 예상.
- `packages/cli/src/cli.ts:168-178` `targetDir` 절대화·디렉터리 검증. `:140-152` `resolveProjectDir`.
- `packages/cli/src/cli.ts:251-262` `requestApproval`·`!approval.proceed` 시 `return approval.exitCode`(dry-run·승인 거부 조기 반환).
- `packages/cli/src/cli.ts:276-284` `ensureDaemonFn` 호출·`endpoint.port`/`endpoint.token` 확보, `proxyTarget` 구성.
- `packages/cli/src/cli.ts:285-314` dev 3분기: `command.devCommand.length > 0` → `startGenericFn` / `detectViteFn(targetDir)` → `startViteFn` / else `detectGenericFn` → `startGenericFn`.
- `packages/cli/src/cli.ts:322-345` `new URL(handle.url).hostname`·`isLoopbackDevHost` 검증, 실패 시 `handle.close()` 후 `formatEnvironmentFailure`·`return 1`.
- `packages/cli/src/cli.ts:347-352` ready/script 출력·`!command.noOpen`이면 `openBrowserFn(handle.url)`·`waitForDevClose(handle, registerSignal)`·`return 0`.
- `packages/cli/src/daemon.ts:17-21` `DaemonEndpoint { port, token, reused }`; `:251-369` `ensureDaemon`; `:199-202` `fetch(http://${DAEMON_HOST}:${port}/health, { headers: { [TOKEN_HEADER]: token }, signal })` 패턴. CLI에 재사용 가능한 데몬 HTTP 헬퍼 없음; `packages/cli/src/http-utils.ts:3-21` `sendJson`은 서버 응답용만.
- `packages/cli/src/vite-dev.ts:165` `url: http://localhost:${actualPort}/`; `packages/cli/src/generic-dev.ts:465` `url: http://localhost:${frontPort}/`.
- `packages/cli/src/dev-types.ts:7-12` `DevServerHandle = { readonly port: number; readonly url: string; readonly closed: Promise<void>; close(): Promise<void> }`.
- `packages/cli/src/environment.ts:5-10` `isLoopbackDevHost`(허용 `localhost`/`127.0.0.1`/`[::1]`).
- `packages/cli/src/cli.test.ts:21-31` `baseDeps`, `:33-45` `fakeDevHandle(url, pending)`(`{ port: 5173, url, closed, close: vi.fn, resolveClosed }`), `:143-271` dev 테스트(Vite wrapper·generic custom route·`--no-open`·SIGINT close·startup 에러 토큰 미노출), `:462-487` 비루프백 `http://0.0.0.0:5173/` close·ready 미출력 검증.
- `packages/cli/package.json:2` `name: "csspicker"`, `:14-18` scripts `build: node scripts/build.mjs`·`typecheck: tsc --noEmit`·`test: vitest run`.

### `packages/shared` (변경 불필요, 재사용)
- `packages/shared/src/constants.ts:2` `DAEMON_HOST = '127.0.0.1'`; `:12` `TOKEN_HEADER = 'x-csspicker-token' as const`.
- `packages/shared/src/normalize/origin-key.ts:16-32` `normalizeOriginKey` 루프백(`localhost`·`127.0.0.1`·`[::1]`·`::1`)→`http://127.0.0.1:<port>` 정규화.
- `packages/shared/src/schemas/http.ts:146-150` `BindProjectRootRequestSchema = z.object({ origin: z.string(), projectRoot: z.string() })`·`BindProjectRootResponseSchema = z.object({ binding: ProjectRootBindingSchema })`.

### `packages/daemon` (변경 불필요, 재사용·회귀 확인)
- `packages/daemon/src/routes/project-roots.ts:155-208` `POST /project-roots/bind` 처리: 스키마 검증→`normalizeOriginKey` null 400→`loopbackPortOf` null 400→`resolveExistingDirectory` null 400→`isFallbackEligibleCwd` false 400→`projectRoots.set`→200 `{ binding }`. 실패 400 형식 `:188-194` `sendJson(res, 400, invalid('projectRoot', 'projectRoot must be an existing allowed project directory'))`, `invalid` 헬퍼 `:26-29`(`{ error: 'invalid-request', issues: [{ code: 'custom', path: [path], message }] }`).
- `packages/daemon/src/root/cwd-root-guard.ts:20-60` `isFallbackEligibleCwd(cwd, deps)`(빈 문자열/`C:` 드라이브 상대/UNC 루트/비절대/realpath 실패/비디렉터리/파일시스템 루트/홈 동일·홈 조상이면 false, 예외 흡수).
- `packages/daemon/src/server.ts:385-402` 인증 가드(`host-only`/`public` 아니면 `authorizeRequest`).
- `packages/daemon/src/security.ts:50-59` `LOOPBACK_HOST_NAMES = [DAEMON_HOST, 'localhost', '[::1]']`·`isAllowedHost`(`${name}:${port}` 정확 일치); `:107-139` `authorizeCredentials`(Host 불일치 403·비허용 Origin 403·토큰 불일치 401), `authorizeRequest`가 `headers[TOKEN_HEADER]` 사용.
- `packages/daemon/src/root/manual-bindings.ts:57` `filePath`(`project-roots.json`), `:80-88` `writeSnapshot`(`writePrivateFileAtomic`), `:89-95` `persist` 직렬화 큐(실패는 경고 후 흡수), `:114-131` `set`(`resolveExistingDirectory`·`source: 'manual-binding'`·persist·notify).
- `packages/daemon/src/root/project-root-revalidator.ts:37-90` `runOnce`(`change:revalidated` emit), `:123-125` `manual.onChange` 구독→`schedule(originKey)`.
- `packages/daemon/src/routes/project-roots.test.ts:239-311` bind 성공(realpath·`0600`·DELETE)·비루프백/위험 경로 400·malformed 400·bindings 빈 배열 테스트.

### `packages/embed` (변경 불필요, 검증 대상)
- `packages/embed/embed/InspectorPanel.tsx:915-999` '고정된 프로젝트 루트' 섹션(`고정 해제`·`bindingPathInputs`·`경로로 재고정`).
- `packages/embed/lib/edit-store/daemon-adapter.ts:468-474` `bindProjectRoot`(`request('/project-roots/bind', 'POST', { origin, projectRoot })`→`BindProjectRootResponseSchema.safeParse`).

### 문서 참조
- `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md:656-660` `/project-roots` API 행·`:660` `POST /project-roots/bind` 계약 행.

### 데이터
- 데몬 기존 영속 파일 `~/.csspicker/project-roots.json`(`0600`)에 `source: 'manual-binding'` 항목으로 저장·덮어쓰기. 신규 저장소·스키마·마이그레이션 없음.

## 4. 기능 요구사항 (FR-n)

- **FR-1 자동 고정 호출**: CLI는 모든 dev 실행(Vite/generic/`-- <dev-command>` 3분기 포함)에서 `handle.url` 루프백 host 검증 통과 후·ready/script 출력과 `openBrowserFn` 호출 이전에 데몬 `POST /project-roots/bind`를 호출한다. 요청 본문은 `{ origin: <handle.url 기준 Origin>, projectRoot: <targetDir 절대 경로> }`이며, 기존 고정이 있으면 항상 CLI 경로로 덮어쓴다(D-02). Origin 정규화는 데몬의 `normalizeOriginKey`가 수행한다.
- **FR-2 테스트 가능한 주입 훅**: 자동 고정 호출은 `RunCliDeps`의 기존 주입 패턴(`xxxFn ?? 기본 구현`)에 따라 주입 가능한 함수로 구성한다. 기본 구현은 `DAEMON_HOST`(`127.0.0.1`)·`endpoint.port`·`endpoint.token`·`[TOKEN_HEADER]` 헤더로 호출하며, 성공/실패 결과를 반환해 호출부가 분기할 수 있게 한다.
- **FR-3 실패 시 경고 후 계속**: 자동 고정이 HTTP 4xx/5xx·네트워크 오류·예외로 실패해도 dev를 중단하지 않는다. stderr에 경고 1줄을 출력하고 기존 흐름(ready/script 출력, 브라우저 열기, `waitForDevClose`, `return 0`)을 그대로 수행한다(D-03). 경고·오류 출력에 `endpoint.token` 원문을 포함하지 않는다.
- **FR-4 적용 제외 조건**: `dryRun`·승인 거부(`!approval.proceed`)·`init`/`uninstall`/`mcp`/`daemon` 명령·비루프백 dev host 종료 경로에서는 자동 고정을 호출하지 않는다. 끄기 옵션 플래그는 추가하지 않는다(D-04, D-05).

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 보안**: 페어링 토큰(`endpoint.token`)을 로그·stdout·stderr·커밋·경고 메시지에 남기지 않는다(AGENTS.md 보안 불변 규칙). 요청은 `Host: 127.0.0.1:<port>`와 `[TOKEN_HEADER]`(`x-csspicker-token`)로 인증한다.
- **NFR-2 의존 방향·계약 불변**: `packages/shared` ← `daemon`·`mcp-server`·`embed` 단방향 유지, `packages/shared`·`packages/daemon`·`packages/embed` 변경 0. 데몬 내부 저장소 직접 조작·스키마 변경 금지, 기존 루트 해석 우선순위(수동 바인딩 > 포트 cwd > workspaceRoot 교차 확인)와 INT-20261217-182318 가드(데몬 `process.cwd()` 사용 금지, 홈 디렉터리·파일시스템 루트·홈 조상 확정 금지, 모호 후보 자동 선택 금지)를 유지한다.
- **NFR-3 TS·의존성 제약**: `enum`·`namespace` 금지(`as const` 유니언), `import type`, Node 대상 상대 경로 import `.js` 확장자(`NodeNext`), 신규 외부 의존성 금지, named export 기본.
- **NFR-4 인코딩·검증·환경**: 모든 텍스트 파일 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space 들여쓰기. 단일 패키지 수정 검증은 `pnpm --filter csspicker test`, `packages/shared` 수정 없음. 2026-12-17 사용자 화면에서 '고정된 프로젝트 루트'가 `http://127.0.0.1:5173 → D:\dev-Joy\teraplan`, `고정 해제`, `/path/to/project`, `경로로 재고정`으로 표시됨(Windows 네이티브·WSL↔Windows 환경). 루트 스크립트는 `pnpm csspicker`(=`node packages/cli/dist/bin.js`).

## 6. 인터페이스 · 데이터 스키마

### 확정 (기존 계약 재사용)
- 엔드포인트: `POST http://127.0.0.1:<endpoint.port>/project-roots/bind`
- 요청 헤더: `Content-Type: application/json`, `Host: 127.0.0.1:<port>`, `x-csspicker-token: <endpoint.token>` (`TOKEN_HEADER`, `packages/shared/src/constants.ts:12`)
- 요청 본문(`BindProjectRootRequestSchema`, `packages/shared/src/schemas/http.ts:146-150`): `{ "origin": string, "projectRoot": string }`
  - `origin`: `handle.url`(예: `http://localhost:5173/`) — 데몬이 `normalizeOriginKey`로 `http://127.0.0.1:5173` 정규화
  - `projectRoot`: `targetDir` 절대 경로
- 성공 응답 `200`(`BindProjectRootResponseSchema`): `{ "binding": ProjectRootBinding }` — `origin`, `projectRoot`(realpath), `source: 'manual-binding'`, `updatedAt`
- 실패 응답 `400`(`invalid` 헬퍼 `packages/daemon/src/routes/project-roots.ts:26-29`): `{ "error": "invalid-request", "issues": [{ "code": "custom", "path": ["origin"|"projectRoot"], "message": string }] }`
- 인증 실패: Host/Origin 불일치 403, 토큰 불일치 401 (`packages/daemon/src/security.ts:107-139`)
- 영속: `~/.csspicker/project-roots.json`(`0600`) `ManualBindingStore.set` 동일 origin 덮어쓰기 + `persist` + `notify` (`packages/daemon/src/root/manual-bindings.ts:57,80-95,114-131`)

### 초안 (구현 시 확정)
- `RunCliDeps` 신규 선택 필드명(예: `bindProjectRootFn?`)과 반환 타입(성공/실패 discriminated union 또는 `{ ok: boolean }`) — 내부 구현 세부로 공개 계약 변경 아님.
- 경고 문구 접두사 `[csspicker]` 1줄 형식(토큰 마스킹 포함).

## 7. 예외 · 엣지 케이스

- **기존 고정 존재**: 데몬 `ManualBindingStore.set`이 동일 origin 키를 덮어쓴다(D-02). UI '고정 해제' 후 재실행 시에도 다시 고정된다.
- **400 경로 가드 거부**: 데몬이 `normalizeOriginKey` null·비루프백 Origin·비존재/비절대 디렉터리·`isFallbackEligibleCwd` false(빈 문자열, `C:` 드라이브 상대, UNC 루트, 파일시스템 루트, 홈 디렉터리 및 홈 조상 등)를 400으로 반환하면 CLI는 경고 1줄 출력 후 dev 계속(D-03).
- **네트워크·HTTP 오류**: fetch reject, 연결 실패, 비 2xx, JSON 파싱 실패 모두 경고 1줄 후 dev 계속. 경고에 `endpoint.token`을 포함하지 않는다.
- **비루프백 dev URL**: `handle.url` hostname이 `localhost`/`127.0.0.1`/`[::1]`이 아니거나 URL 파싱 실패 시 기존처럼 `handle.close()` 후 `return 1`하며 자동 고정은 호출하지 않는다(`packages/cli/src/cli.ts:322-345`).
- **`dry-run`·승인 거부**: `!approval.proceed` 반환(`packages/cli/src/cli.ts:251-262`)으로 자동 고정 지점에 도달하지 않는다.
- **비 dev 명령**: `runDev` 밖(`init`/`uninstall`/`mcp`/`daemon`)에서는 호출하지 않는다.
- **dev 시작 실패**: `ensureDaemonFn`/`startViteFn`/`startGenericFn` 예외로 `:315-320`에서 반환되면 자동 고정 미호출.
- **persist 실패**: 데몬 `ManualBindingStore.persist`는 실패를 경고 로그로 흡수하고 `set`은 성공 반환(`packages/daemon/src/root/manual-bindings.ts:89-95`)하므로 CLI는 정상 성공으로 처리한다.
- **기존 항목 재검증**: `manual.onChange` 구독→`schedule(originKey)`→`runOnce`가 기존 pending/claimed 항목을 재검증하고 `change:revalidated`를 emit하며 대상 0건이면 no-op(`packages/daemon/src/root/project-root-revalidator.ts:37-90,123-125`).
- **멱등성**: dev 재실행 시 동일 origin·projectRoot 재요청은 덮어쓰기만 수행한다.
- **보안 불변**: 요청·경고·테스트 캡처 출력 어디에도 토큰 원문이 나타나지 않아야 한다(`packages/cli/src/cli.test.ts:143-271`의 기존 토큰 미노출 단언 패턴).

## 8. 수용 기준 (AC-n)

- **AC-1 dev 3분기 공통 자동 고정**: Vite(`startViteFn`), custom `-- <dev-command>`(`startGenericFn`), default generic(`detectGenericFn`→`startGenericFn`) 경로 모두에서 루프백 검증 통과 후·ready 출력 전에 자동 고정이 1회 호출되고, 전달 인자가 `handle.url`과 `targetDir`이다.
- **AC-2 실패 시 경고 후 정상 진행**: 자동 고정이 400 응답 또는 네트워크 오류를 반환해도 stderr에 경고 1줄만 출력되고, `CSSPicker ready:` 출력·`openBrowserFn` 호출·`waitForDevClose`·최종 반환값 `0`이 유지되며 stdout/stderr에 `endpoint.token` 원문이 없다.
- **AC-3 제외 조건 미호출**: 비루프백 host(`http://0.0.0.0:5173/`)에서는 자동 고정 미호출(기존 close·`return 1`·ready 미출력 유지), `dry-run`·승인 거부에서도 자동 고정 미호출, 끄기 옵션 없음(기존 `formatHelp` 옵션 외 신규 옵션 없음).
- **AC-4 검증 통과**: `pnpm --filter csspicker test`와 `pnpm --filter csspicker typecheck`가 Exit 0, 기존 데몬 `POST /project-roots/bind`·재검증 회귀 테스트 통과, `packages/cli` 외(`packages/shared`·`packages/daemon`·`packages/embed`) 변경 diff 0건.

## 9. 가정과 리스크

### 가정
- 데몬은 CLI와 동일 실행 환경에서 구동되며 `targetDir`은 데몬 `resolveExistingDirectory`/`isFallbackEligibleCwd`를 통과하는 실존 절대 디렉터리다.
- 데몬 `POST /project-roots/bind`는 공유 스키마·라우트 변경 없이 재사용 가능하다(D-06).
- WSL↔Windows 크로스 OS에서 경로 해석 차이로 400이 발생할 수 있으나 D-03에 따라 경고 후 dev는 계속된다.

### 리스크
- 자동 고정 실패가 조용히 지나쳐 사용자가 고정 누락을 인지하지 못할 수 있음 → 경고 1줄을 계속 출력.
- 데몬 HTTP 호출 추가로 `runDev` 테스트가 실제 네트워크에 의존하지 않도록 주입 훅으로 격리해야 함(FR-2).
- 경고 메시지에 오류 객체를 통째로 출력하면 토큰이 노출될 수 있음 → 메시지·상태 코드 중심으로 출력하고 토큰 비노출 테스트 추가.
- `fetch` 호출 시 `Origin` 헤더를 붙이지 않고 `Host: 127.0.0.1:<port>`·토큰 헤더를 사용하므로 데몬 `authorizeCredentials`의 허용 경로(origin 미존재 + master token)를 유지해야 함.

### 11범주 인계 대조표

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `intent.md:36` `- 원 요구:` | §1 | §2 Step 3 | 기록 |
| ② 문제·영향 | `intent.md:13-15` `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `intent.md:17-20` `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `intent.md:22-24` `## 영향` + `- 참조:` `intent.md:43-65` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `intent.md:26-33` `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `intent.md:37-42` `- D-01:`~`- D-06:` | §1·§9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `intent.md:66` `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `intent.md:37-42` 폐기 대안 (`--no-pin`, CLI 전용 라우트 등) | §6·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `intent.md:67` `- 환경·재현:` | §5·§9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `intent.md:70-71` `## 미해결 질문`(없음) + `intent.md:26-33` 전제 | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `intent.md:68` `- 인계 지시:` | §1·§9 | §3·§6 | 기록 |

모의 독해: 새 세션이 spec.md·plan.md만으로 `packages/cli/src/cli.ts`의 `runDev` 수정 지점(`:345` 이후·`:347` 이전), 호출 계약(`POST /project-roots/bind`, 헤더·본문), 실패 처리, 테스트 명령 `pnpm --filter csspicker test`를 재구성 가능 — 통과.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
