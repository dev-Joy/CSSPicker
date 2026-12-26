# Spec: daemon·mcp-server·cli 중복 인프라 유틸 단일화
- Intent: [INT-20261225-003525](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:25+09:00

## 1. 개요
- **원 요구**: `[P2] daemon·mcp-server·cli 간 중복 핵심 인프라 유틸(logger/비밀 마스킹, runtime-file/isPidAlive, sendJson) 단일 SSOT화 — packages/daemon, mcp-server, cli, shared (2026-12-24 종합 진단)` (출처: `IDEA-20261224-114759`).
- **배경 및 문제**: 로거·비밀 마스킹, 런타임 경로/파일 읽기·`isPidAlive`, `sendJson`이 `packages/daemon`, `packages/mcp-server`, `packages/cli`에 각각 중복 정의되어 있으며 보안 관련 동작(비밀 마스킹, `nosniff`, `headersSent` 방어)이 패키지마다 미세하게 어긋나 있다. 한쪽만 수정할 경우 타 패키지의 보안·안정성 동작이 드리프트될 위험이 있다.
- **전제 정정 (`D-01`)**: `packages/cli`에는 로거가 없고 비밀 마스킹(`packages/cli/src/redact.ts` `redactTokenShapes`)만 존재하며, `packages/mcp-server`에는 `sendJson`이 없다.
- **공유 위치 확정**: Node/런타임 비의존 **주입식 순수 함수·구조적 인터페이스**를 `packages/shared` 루트 export(`.`)에 단일 SSOT로 두고, 각 Node 패키지(`daemon`·`mcp-server`·`cli`)는 기존 공개 API·에러 계약·출력 포맷을 유지하는 얇은 Node 바인딩 어댑터만 둔다(선정 근거·기각 대안은 §6·§9 참조).
- **선행·병행 유의**: `packages/mcp-server/src/runtime-discovery.ts`는 관련 intent `INT-20261225-003527`과 공통 수정 대상이므로 두 intent를 동시 수정하지 않고 순차 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- **비밀 마스킹 SSOT**: `REDACTED = '[REDACTED]'`, 등록값 치환(`redactSecrets`), 64자 hex 토큰 패턴 치환(`redactTokenShapes`, `/\b[0-9a-f]{64}\b/gi`)을 `packages/shared`로 단일화하고 `daemon`·`mcp-server`·`cli`에서 재사용한다.
- **로거 SSOT**: `LOG_LEVELS` 및 `createSharedLogger`(접두어·`secrets`·출력 `sink` 주입식)를 `packages/shared`로 단일화하고, `daemon`(`packages/daemon/src/logger.ts`, `[csspicker-daemon]`, `packages/daemon/src/index.ts` re-export 유지)과 `mcp-server`(`packages/mcp-server/src/logger.ts`, `[csspicker-mcp]`)가 얇은 바인딩으로 재사용한다.
- **PID 생존 확인 SSOT**: `KillFn` 및 `checkPidAlive(pid, kill)` 순수 로직을 `packages/shared`로 단일화하고, `daemon`·`mcp-server`·`cli`가 이를 가져다 쓴다.
- **런타임 경로·파싱 SSOT**: 기존 `packages/shared`의 `RuntimeFileSchema`·`RUNTIME_FILE_NAME`과 연계해 런타임 디렉터리·파일·페어링 토큰 파일 경로 조합 및 JSON 파싱/검증 순수 헬퍼를 `packages/shared`에 단일화하고, `daemon`(비동기 `FsDeps`·`null` 반환)·`mcp-server`(동기·사유별 `McpToolError` 반환)·`cli`(`readLocalDaemon`)가 각자의 I/O·에러 계약을 유지한 채 재사용한다.
- **JSON HTTP 응답 SSOT**: `BASE_RESPONSE_HEADERS`(`no-store`·`nosniff`) 및 `sendJson`(구조적 응답 인터페이스 기반, `headersSent` 방어·`nosniff`·핵심 헤더 보호 통합)을 `packages/shared`로 단일화하고, `daemon`(`packages/daemon/src/http/json.ts`)과 `cli`(`packages/cli/src/http-utils.ts`)에서 재사용한다.
- **중복 선언 제거 및 회귀 검증**: `scripts/verify-invariants.mjs`의 `no-duplicate-shared-schema` 위반이 0건이 되도록 이관 대상의 로컬 동명 선언을 동일 변경 내에서 제거하고, 전체 `pnpm test`·`pnpm typecheck` 및 불변성 검증을 통과시킨다.

### Out-of-scope
- 유틸의 신규 기능 추가(예: 구조화 JSON 로깅 도입, 새 CLI/MCP 옵션 추가 등).
- 각 패키지의 기존 공개 API 시그니처·출력 형식(로그 접두어, 에러 타입, 반환값 계약) 변경.
- `.oxlintrc.json` 의존성 규칙 완화, `packages/shared/package.json` subpath export 신설, 신규 워크스페이스 패키지(`@csspicker/node-utils` 등) 추가.
- `INT-20261225-003527` 범위의 `runtime-discovery.ts` 기능 변경.

## 3. 영향 시스템 · 모듈 · 데이터
| 모듈 / 파일 | 실존 위치 (경로 · 심볼) | 현재 상태 및 변경 내용 |
| :--- | :--- | :--- |
| `packages/shared` | `packages/shared/src/index.ts`, `packages/shared/package.json`, `packages/shared/tsconfig.json` | 현재 exports `.` 단일, `zod: ^4.6.7` 단독, `"lib": ["es2023", "dom"]`, `"types": []`, `node:`/`process.` 0건. 순수 유틸 모듈(비밀 마스킹·로거·PID·런타임 경로/파싱·JSON 응답) 신규 추가 및 `src/index.ts` named export |
| `packages/daemon` 로거 | `packages/daemon/src/logger.ts` (`LOG_LEVELS`, `REDACTED = '[REDACTED]'`, `createLogger`, `redact`, `[csspicker-daemon]`), `packages/daemon/src/index.ts` | `@csspicker/shared`의 `createSharedLogger`·`REDACTED`·`LOG_LEVELS` 기반 얇은 Node 바인딩(`process.stderr.write`, `[csspicker-daemon]`)으로 전환, `index.ts` re-export 유지, 동명 로컬 선언 제거 |
| `packages/daemon` 로그 스트림 | `packages/daemon/src/runner/log-stream.ts` `redactSecrets`, `packages/daemon/src/runner/runner-service.ts`의 `redactSecrets` import | `REDACTED` import 및 `redactSecrets` 로컬 구현을 `@csspicker/shared` import로 전환하고, `runner-service.ts`의 import 원천도 `./log-stream.js`에서 `@csspicker/shared`로 변경(빠진 호출부 추가 — 현재 코드 기준 교정(회귀 방지)) |
| `packages/mcp-server` 로거 | `packages/mcp-server/src/logger.ts` (`REDACTED`, `createLogger`, `redact`, `[csspicker-mcp]`) | `@csspicker/shared`의 `createSharedLogger`·`REDACTED` 기반 얇은 Node 바인딩(`process.stderr.write`, `[csspicker-mcp]`)으로 전환, 동명 로컬 선언 제거 |
| `packages/cli` 마스킹 | `packages/cli/src/redact.ts` `redactTokenShapes`, 호출부 `packages/cli/src/daemon.ts`·`packages/cli/src/generic-dev.ts` | `redactTokenShapes`(`/\b[0-9a-f]{64}\b/gi`) 구현을 `@csspicker/shared`로 이전, `cli/src/redact.ts`는 shared re-export 한 줄로 바꿔 호출부(`daemon.ts`, `generic-dev.ts`)를 그대로 둔다(동명 로컬 선언 제거) |
| `packages/daemon` 런타임/PID | `packages/daemon/src/runtime-file.ts` (`runtimeDirPath`, `runtimeFilePath`, `readRuntimeFile`, `KillFn`, `isPidAlive`), `packages/daemon/src/token.ts` (`pairingTokenFilePath`) | 경로 조합·파싱·PID 확인·`KillFn`을 `@csspicker/shared`로 위임, `token.ts`는 절대경로 오류를 유지하며 `resolvePairingTokenFilePath`에 위임(빠진 호출부 추가 — 현재 코드 기준 교정(회귀 방지)), 비동기 `FsDeps`·`null` 반환·`kill` DI 계약 유지 |
| `packages/mcp-server` 런타임/PID | `packages/mcp-server/src/runtime-discovery.ts` (`isPidAlive`, `runtimeDirPath`, `runtimeFilePath`, `pairingTokenFilePath`, `loadRuntime`) | 경로 조합·파싱·`isPidAlive`를 `@csspicker/shared`로 위임하고 비공개 `runtimeDirPath`는 절대경로 검사만 하는 `assertAbsoluteHome`으로 대체, 동기 읽기 및 사유별 `McpToolError` 반환 계약 유지 (`INT-20261225-003527`과 순차 작업) |
| `packages/cli` 런타임/PID | `packages/cli/src/daemon.ts` (`isPidAlive`, `readLocalDaemon`) | 비공개 `isPidAlive` 로컬 구현 제거 후 `@csspicker/shared` 위임, `readLocalDaemon`의 경로/파싱을 공유 유틸로 위임 |
| `packages/daemon` HTTP JSON | `packages/daemon/src/http/json.ts` (`BASE_RESPONSE_HEADERS`, `sendJson`) | `@csspicker/shared`의 `BASE_RESPONSE_HEADERS`·`sendJson`으로 위임(`headersSent` 방어 추가, `nosniff` 및 핵심 헤더 보호 유지) |
| `packages/cli` HTTP JSON | `packages/cli/src/http-utils.ts` (`sendJson`, `headersSent`이면 `destroy()` 후 반환) | `@csspicker/shared`의 `sendJson`으로 위임(`headersSent` 방어 유지 + `nosniff`·핵심 헤더 보호 상향 통일) |
| 번들·린트·불변성 검증(무수정 검증 대상) | `packages/embed/scripts/build-embed.mjs`·`packages/cli/scripts/build.mjs`의 shared alias, `.oxlintrc.json`의 import 제한 규칙, `scripts/verify-invariants.mjs`의 `sharedExportNames`·`scanDuplicateSharedSchema` | `/^@csspicker\/shared$/` → `packages/shared/src/index.ts` alias, `shared`의 `zod` 외 import 금지, `@csspicker/shared/*` subpath 금지, `no-duplicate-shared-schema` 규칙을 무변경 상태로 통과해야 함 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (비밀 마스킹 단일화)**: `packages/shared`가 `REDACTED = '[REDACTED]'`, `redactSecrets(text, secrets)`, `redactTokenShapes(text)`(`/\b[0-9a-f]{64}\b/gi`)를 단일 정의·export하고, `daemon`·`mcp-server`·`cli`의 모든 마스킹 경로(`logger.ts`, `runner/log-stream.ts`, `runner/runner-service.ts`, `cli/src/redact.ts`, `cli/src/daemon.ts`, `cli/src/generic-dev.ts`)가 이를 사용한다.
- **FR-2 (로거 코어 단일화)**: `packages/shared`가 `LOG_LEVELS`와 주입식 `createSharedLogger`(접두어, `secrets` 목록, 출력 `sink` 주입, `debug` 메서드 지원)를 단일 정의·export한다. `daemon`은 `[csspicker-daemon]` 접두어와 `process.stderr.write`를 바인딩해 기존 `packages/daemon/src/index.ts` re-export 및 `debug`/`secrets` 동작을 유지하고, `mcp-server`는 `[csspicker-mcp]` 접두어와 `process.stderr.write`를 바인딩해 기존 출력을 유지한다.
- **FR-3 (PID 생존 확인 단일화)**: `packages/shared`가 `KillFn` 타입과 `checkPidAlive(pid, kill)` 순수 함수를 단일 정의·export한다. `daemon`(`runtime-file.ts`, 기존 `kill` DI 기본값 `process.kill`), `mcp-server`(`runtime-discovery.ts`), `cli`(`daemon.ts`)는 로컬 중복 구현을 제거하고 공유 `checkPidAlive`를 호출한다. `daemon`·`mcp-server`의 공개 `isPidAlive`는 위임만 하는 선언으로 유지한다.
- **FR-4 (런타임 경로·파싱 단일화)**: `packages/shared`가 `RUNTIME_FILE_NAME`·`RuntimeFileSchema` 기반의 순수 경로 세그먼트 조합(`resolveRuntimeDirPath`, `resolveRuntimeFilePath`, `resolvePairingTokenFilePath` — `join` 함수 주입)과 순수 JSON 파싱·스키마 검증 헬퍼(`parseRuntimeFileContent`)를 제공한다. `daemon/src/runtime-file.ts`(비동기 `FsDeps`·`null` 반환), `mcp-server/src/runtime-discovery.ts`(동기·사유별 `McpToolError` 반환), `cli/src/daemon.ts`(`readLocalDaemon`)는 기존 반환·에러 계약을 유지한 채 이를 사용한다.
- **FR-5 (`sendJson` 단일화 및 보안 정합성 확보)**: `packages/shared`가 `BASE_RESPONSE_HEADERS`(`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`)와 구조적 응답 인터페이스(`JsonResponseTarget`) 기반 `sendJson`을 단일 정의·export한다. `sendJson`은 ① `res.headersSent`이면 `res.destroy()` 후 반환하고 ② `TextEncoder`로 UTF-8 `Content-Length`를 계산하며 ③ `X-Content-Type-Options: nosniff`를 항상 포함하고 ④ `extraHeaders`가 핵심 헤더(`Content-Type`, `Content-Length`, `X-Content-Type-Options`)를 덮어쓰지 못하도록 보호한다. `daemon/src/http/json.ts`와 `cli/src/http-utils.ts`가 이를 사용한다.
- **FR-6 (동명 로컬 선언 동시 제거)**: `packages/shared/src/index.ts`에 export되는 모든 심볼에 대해 5개 패키지(테스트 파일 포함)의 동명 로컬 선언을 동일 변경 내에서 제거하거나 non-colliding 어댑터 명칭/직접 re-export로 정리하여 `scripts/verify-invariants.mjs`의 `no-duplicate-shared-schema` 위반이 0건이 되도록 한다. 이 가드는 `shared/src/index.ts`의 여러 줄 export만 읽어 한 줄 export 이름은 검사하지 않으므로, 위반 0건만으로 증명하지 않고 동명 선언 grep(`plan.md` §4)을 함께 실행한다(현재 코드 기준 교정(회귀 방지)).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (패키지 의존 방향 및 번들 무결성 — `AGENTS.md §4-1`)**: `packages/shared`는 `zod` 외 런타임 의존성과 `node:*`·`process.` 참조를 0건으로 유지한다(`packages/shared/tsconfig.json` `"lib": ["es2023", "dom"]`, `"types": []` 무변경). `packages/embed` 빌드가 `/^@csspicker\/shared$/` → `packages/shared/src/index.ts` alias로 묶을 때 Node 내장 모듈 오류가 발생하지 않아야 한다.
- **NFR-2 (린트·모노레포 규칙 준수)**: `.oxlintrc.json`(5개 패키지 전체 `@csspicker/shared/*` subpath 금지, `shared`의 `zod` 외 import 금지, `embed`의 Node 내장 금지, `mcp-server`/`cli`의 `@csspicker/daemon` import 금지)를 규칙 수정 없이 통과한다.
- **NFR-3 (TS 문법 및 파일 규약 — `AGENTS.md §2, §4-3, §4-4, §4-5`)**: `enum`·`namespace` 금지(`as const` 유니언 사용), 타입 전용 `import type`, Node 패키지 상대 경로 `.js` 확장자, named export 기본, `kebab-case.ts` 파일명, UTF-8 No BOM·순수 LF·2-space 들여쓰기를 준수한다.
- **NFR-4 (보안 불변 규칙 — `AGENTS.md §4-6`)**: 페어링 토큰 등 비밀값이 로그·stdout·에러 메시지에 평문 노출되지 않아야 하며(`redactSecrets`·`redactTokenShapes`), 기존 `0600` 권한·`127.0.0.1` 바인딩 규약을 훼손하지 않는다.
- **NFR-5 (실행 환경 및 검증 기준)**: 기준 환경은 `node >=22.12`, `pnpm@10.26.1`, 루트 `package.json` `0.1.234`, 기준 커밋 `0679905`(intent 기재 시점 `06d96d3`)이며, `packages/shared` 수정에 따라 `AGENTS.md §4-7` 전체 `pnpm test`·`pnpm typecheck`와 불변성 검증·빌드를 통과해야 한다.

## 6. 인터페이스 · 데이터 스키마
> 구분: **확정** (공유 위치: `packages/shared` 루트 export `.` 내 순수 주입식 유틸; `.oxlintrc.json`·`tsconfig.json`·번들러 설정 무변경 조건을 유일하게 만족).

### 6.1 비밀 마스킹 (`packages/shared/src/redact.ts`)
```ts
export const REDACTED = '[REDACTED]' as const;

export function redactSecrets(text: string, secrets: readonly string[]): string;
export function redactTokenShapes(text: string): string; // /\b[0-9a-f]{64}\b/gi → REDACTED
```
- `redactSecrets`: 빈 문자열(`''`) 시크릿은 무시하고, 등록된 시크릿은 길이 내림차순으로 치환(부분 문자열 선치환 방지)해 `REDACTED`로 바꾼다.

### 6.2 로거 (`packages/shared/src/logger.ts`)
```ts
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogSink = (line: string) => void;
export type LogMeta = Readonly<Record<string, unknown>>;

export interface SharedLoggerOptions {
  readonly prefix: string;       // 예: '[csspicker-daemon]', '[csspicker-mcp]'
  readonly secrets?: readonly string[];
  readonly sink: LogSink;        // 호출부가 process.stderr.write 등 주입
}

export interface SharedLogger {
  debug(message: string, meta?: LogMeta): void;
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  addSecret(secret: string): void;
}

export function createSharedLogger(options: SharedLoggerOptions): SharedLogger;
```
- **현재 코드 기준 교정(회귀 방지)**: `LOG_LEVELS`는 객체가 아니라 기존 배열을 유지한다. 메서드는 `...args`가 아니라 기존 `(message, meta?: LogMeta)`이며 `addSecret`은 필수다. `level` 옵션은 현재 없는 필터링 기능이라 두지 않는다(§2 기능 추가 금지).
- 출력은 `${prefix} ${level}: ${message}${suffix}`이며, meta를 직렬화(`serializeMeta` 이전)한 뒤 마스킹한다.
- 각 패키지가 공개 타입 `Logger`를 유지하므로 shared 타입 이름은 `SharedLogger`다. `daemon`은 `type Logger = SharedLogger`, `mcp-server`는 `type Logger = Omit<SharedLogger, 'debug'>`로 둔다.
- **네이밍 주의 (`no-duplicate-shared-schema` 대응)**: `packages/daemon/src/logger.ts`와 `packages/mcp-server/src/logger.ts`가 기존 공개 함수명 `createLogger`를 유지해야 하므로, `packages/shared`는 `createSharedLogger`로 export하고 각 패키지의 `createLogger`가 `createSharedLogger`에 `prefix`와 `sink`를 바인딩한다. (`REDACTED`·`LOG_LEVELS`는 `shared`에서 직접 import 및 필요 시 `export { REDACTED, LOG_LEVELS } from '@csspicker/shared'` re-export만 수행해 로컬 재선언 0건을 유지한다.)

### 6.3 PID 생존 확인 및 런타임 경로·파싱 (`packages/shared/src/runtime-util.ts`)
```ts
export type KillFn = (pid: number, signal: 0) => unknown;

export function checkPidAlive(pid: number, kill: KillFn): boolean;

export type PathJoinFn = (...segments: string[]) => string;

export function resolveRuntimeDirPath(homeDir: string, join: PathJoinFn): string;
export function resolveRuntimeFilePath(homeDir: string, join: PathJoinFn): string;
export function resolvePairingTokenFilePath(homeDir: string, join: PathJoinFn): string;

export type RuntimeParseResult =
  | { readonly ok: true; readonly data: RuntimeFile }
  | { readonly ok: false; readonly reason: 'invalid_json' | 'invalid_schema' };

export function parseRuntimeFileContent(raw: string): RuntimeParseResult;
```
- **어댑터 전략**: `daemon`의 `runtimeDirPath`/`runtimeFilePath`/`pairingTokenFilePath`/`isPidAlive`와 `mcp-server`의 `runtimeFilePath`/`pairingTokenFilePath`/`isPidAlive`는 기존 호출 시그니처의 선언을 유지하고 내부만 shared에 위임한다. `mcp-server`의 비공개 `runtimeDirPath`는 유지하지 않는다. 절대경로 검사만 `assertAbsoluteHome`으로 남기고, 경로 조합은 `resolveRuntimeFilePath`·`resolvePairingTokenFilePath`가 맡는다. `cli/src/daemon.ts`의 비공개 `isPidAlive`는 삭제하고 `checkPidAlive`를 직접 호출한다.
- **현재 코드 기준 교정(회귀 방지)**: shared export 이름은 `checkPidAlive`로 확정한다. `isPidAlive`로 두면 위 선언과 `no-duplicate-shared-schema`가 충돌한다.
- **현재 코드 기준 교정(회귀 방지)**: `RuntimeParseResult`에 `error`를 두지 않는다. 쓰는 곳이 없고 `JSON.parse` 오류 문구에 파일 내용이 섞일 수 있어 `reason`만 반환한다.
- **구현 시 규칙**: `shared/src/index.ts` export 이름과 같은 로컬 `function`/`const`/`type` 선언을 다른 패키지에 두지 않는다(`export { ... } from '@csspicker/shared'` re-export는 허용).

### 6.4 HTTP JSON 응답 (`packages/shared/src/http-json.ts`)
```ts
export const BASE_RESPONSE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
});

export interface JsonResponseTarget {
  readonly headersSent: boolean;
  writeHead(statusCode: number, headers: Record<string, string | number>): unknown;
  end(body: string): unknown;
  destroy(): unknown;
}

export function sendJson(
  res: JsonResponseTarget,
  statusCode: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): void;
```
- `sendJson` 내부 구현:
  1. `if (res.headersSent) { res.destroy(); return; }` — 현재 코드 기준 교정(회귀 방지): CLI의 기존 동작이며, 단순 반환은 응답을 매달리게 할 수 있다.
  2. `const payload = JSON.stringify(body);`
  3. `const contentLength = new TextEncoder().encode(payload).byteLength;` (Node `Buffer` 미사용, 브라우저/DOM·Node 22 공용)
  4. 헤더 병합 시 `extraHeaders`의 대소문자 무관 충돌 키(`content-type`, `content-length`, `x-content-type-options`)를 필터링하고 `BASE_RESPONSE_HEADERS` → 필터링한 `extraHeaders` → `Content-Type`·`Content-Length` 순서로 병합해(`nosniff`는 `BASE_RESPONSE_HEADERS` 값이 그대로 남는다) 핵심 헤더 덮어쓰기를 차단한다. `Cache-Control`은 지금처럼 `extraHeaders`로 덮어쓸 수 있다.
  5. `res.writeHead(statusCode, headers); res.end(payload);`
- **현재 코드 기준 교정(회귀 방지)**: `BASE_RESPONSE_HEADERS`는 기존 값인 `no-store` + `nosniff`를 유지하고 `Content-Type`은 `sendJson` 안에서 넣는다. `Content-Type`으로 바꾸면 `no-store`가 사라지고, 이 상수를 펼쳐 쓰는 `routes/screenshots.ts`도 영향을 받는다.
- `packages/daemon/src/http/json.ts`와 `packages/cli/src/http-utils.ts`는 `@csspicker/shared`의 `sendJson`(`daemon`은 `BASE_RESPONSE_HEADERS`도)을 re-export해 기존 호출부 import를 그대로 둔다(로컬 동명 선언 제거).

## 7. 예외 · 엣지 케이스
- **E-1 (`checkPidAlive` 오류 코드 분기)**: `pid <= 0` 또는 정수가 아닌 값은 `kill` 호출 전 `false` 반환. `kill(pid, 0)` 호출 시 에러 없으면 `true`, `err.code === 'EPERM'`이면 프로세스가 존재하므로 `true`, `err.code === 'ESRCH'` 또는 기타 오류는 `false` 반환(기존 `daemon`/`mcp-server`/`cli` 동작과 일치 확인).
- **E-2 (`redactSecrets` 빈 값·중복·부분 일치)**: `secrets`에 `''`가 포함되면 무한 치환·문자 사이 삽입 위험이 있으므로 반드시 무시한다. 짧은 시크릿이 긴 시크릿의 부분 문자열일 때 긴 시크릿이 먼저 치환되도록 길이 내림차순 정렬 후 치환한다.
- **E-3 (`redactTokenShapes` 경계 조건)**: 정확히 64자 hex 경계(`\b[0-9a-f]{64}\b`, 대소문자 무관 `gi`)만 치환하고 63자·65자 hex 문자열은 오탐 치환하지 않는다.
- **E-4 (`sendJson` 이미 전송된 응답 및 대소문자 헤더 충돌)**: `res.headersSent === true`일 때 `writeHead`/`end`를 호출하지 않고 `destroy()` 후 반환한다(예외 미발생, 현재 코드 기준 교정(회귀 방지)). `extraHeaders`에 `'content-type'`(소문자) 또는 `'X-Content-Type-Options'`가 들어와도 핵심 보안/콘텐츠 헤더가 덮어씌워지지 않는다.
- **E-5 (`parseRuntimeFileContent` 손상 JSON vs 스키마 불일치)**: `JSON.parse` 실패(`invalid_json`)와 `RuntimeFileSchema.safeParse` 실패(`invalid_schema`)를 구분해 반환함으로써, `daemon`은 둘 다 `null`로, `mcp-server`는 사유별 `McpToolError`로 기존 계약을 무손실 재현할 수 있다.
- **E-6 (`no-duplicate-shared-schema` 테스트 파일 포함 검출)**: `scripts/verify-invariants.mjs`의 `scanDuplicateSharedSchema`는 5개 패키지의 테스트 파일까지 스캔한다. 테스트 코드에 `shared/src/index.ts` export와 동명의 로컬 선언(`const REDACTED = ...`, `function sendJson(...)` 등)이 남지 않도록 함께 점검한다.
- **E-7 (`embed` 번들 환경 호환)**: `packages/shared`에 추가된 모든 코드는 `TextEncoder`·표준 ES2023 API만 사용하며 `Buffer`, `process`, `node:*`를 일절 참조하지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1 (비밀 마스킹 단일화)**: `REDACTED`, `redactSecrets`, `redactTokenShapes`의 구현이 `packages/shared`에만 존재하고, `daemon`·`mcp-server`·`cli`는 이를 import해 사용하며 기존 마스킹 테스트(등록값 치환 + 64자 hex 치환 + 빈 시크릿 방어)가 모두 통과한다.
- **AC-2 (로거 단일화 및 출력 보존)**: `createSharedLogger` 코어가 `packages/shared`에만 존재하고, `daemon`(`[csspicker-daemon]`, `debug`/`secrets` 지원, `packages/daemon/src/index.ts` re-export)과 `mcp-server`(`[csspicker-mcp]`)의 기존 로거 동작·접두어·테스트가 무변경 통과한다.
- **AC-3 (PID 확인 및 런타임 경로·파싱 단일화)**: `checkPidAlive` 로직과 런타임 경로 조합·JSON 파싱 코어가 `packages/shared`에만 존재하고, `daemon`(비동기 `FsDeps`·`null`·`kill` DI), `mcp-server`(동기·`McpToolError`), `cli`(`readLocalDaemon`)의 기존 계약과 테스트가 모두 통과한다.
- **AC-4 (`sendJson` 보안 통합)**: `sendJson`·`BASE_RESPONSE_HEADERS`가 `packages/shared`에만 존재하고, `daemon`과 `cli` 양쪽 모두에서 `headersSent` 방어(`destroy()` 후 반환) + `Cache-Control: no-store` + `X-Content-Type-Options: nosniff` + 핵심 헤더(`Content-Type`/`Content-Length`/`X-Content-Type-Options`) 덮어쓰기 차단이 단위 테스트로 검증된다.
- **AC-5 (의존성·번들·불변성 규칙 무변경 통과)**: `.oxlintrc.json`, `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/embed/scripts/build-embed.mjs`, `packages/cli/scripts/build.mjs` 변경 없이 `packages/shared/src` 내 `node:`/`process.` 참조 0건, 린트(oxlint) Exit 0, `scripts/verify-invariants.mjs`(`no-duplicate-shared-schema` 포함) Exit 0, 동명 선언 grep 결과 `packages/shared`만 검출, `embed`·`cli` 빌드 성공을 확인한다.
- **AC-6 (전체 워크스페이스 검증 통과)**: `pnpm typecheck` 및 `pnpm test`가 모노레포 전체에서 Exit 0으로 통과한다.

## 9. 가정과 리스크
### 설계 결정 및 기각 대안
- **채택(권장 → 확정): `packages/shared` 순수 주입식 유틸 + 각 패키지 얇은 Node 바인딩**
  - 근거: `AGENTS.md §4-1`, `.oxlintrc.json`, `packages/shared/tsconfig.json`(`"lib": ["es2023", "dom"]`, `"types": []`), `embed`/`cli` 번들러 alias(`/^@csspicker\/shared$/`)를 1줄도 변경하지 않고 중복 4종을 모두 단일화할 수 있다.
- **기각 대안 1 (`@csspicker/shared/node` subpath export)**: `.oxlintrc.json`가 5개 패키지 전체에서 `@csspicker/shared/*` subpath import와 `shared`의 `node:*` import를 금지하며, `shared/package.json`·`tsconfig.json`·번들러 alias를 연쇄 수정해야 하므로 기각.
- **기각 대안 2 (신규 `@csspicker/node-utils` 워크스페이스 패키지)**: 패키지·tsconfig·린트·빌드·불변성 스크립트 확장 등 아키텍처 변경 범위가 과도해 KISS/YAGNI 및 사전 승인 원칙에 비추어 기각.

### 가정
- `packages/cli/src/http-utils.ts`의 호출부 중 `extraHeaders`로 `Content-Type`이나 `Content-Length`를 의도적으로 덮어쓰는 기존 동작은 없다고 가정한다(구현 착수 시 `zAgent-code-planner`/`zAgent-code-implementer`가 호출부 전수 확인).
- `daemon/src/logger.ts`와 `mcp-server/src/logger.ts`의 로그 포맷 차이는 접두어(`[csspicker-daemon]` vs `[csspicker-mcp]`) 및 `debug`/`secrets` 옵션 유무뿐이며, 공통 포맷으로 통합해도 기존 테스트가 통과한다고 가정한다.

### 리스크 및 대응
- **R-1 (`INT-20261225-003527`과의 `runtime-discovery.ts` 충돌)**: 두 intent가 동일 파일(`packages/mcp-server/src/runtime-discovery.ts`)을 수정한다. 대응: 반드시 한 intent를 완료(커밋/머지)한 뒤 다른 intent를 착수한다.
- **R-2 (`no-duplicate-shared-schema` 오탐/충돌)**: `shared/src/index.ts`에 `createLogger`·`isPidAlive`·`runtimeFilePath` 같은 기존 패키지 공개 심볼명을 그대로 export하면, 각 패키지의 얇은 래퍼 선언이 불변성 검사에 걸린다. 대응: `shared` 내부 코어 심볼은 비충돌 명칭(`createSharedLogger`, `checkPidAlive`, `resolveRuntimeDirPath`, `resolveRuntimeFilePath`, `resolvePairingTokenFilePath`)을 쓰거나, 직접 re-export로 로컬 선언을 0건으로 만든다.
- **R-3 (`sendJson` `extraHeaders` 동작 변화)**: `cli`에서 `nosniff` 추가 및 핵심 헤더 덮어쓰기 차단이 기존 테스트 스냅샷과 충돌할 수 있다. 대응: 구현 시 `cli`의 `http-utils` 호출부·테스트를 먼저 확인하고 보안 상향 기대값에 맞춰 단위 테스트를 보강한다.

### 인계 충실성 대조표 (11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261224-114759`) | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` (`nosniff`, `headersSent`, 마스킹 어긋남) | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` (정의 단일화·기존 출력/접두어 유지) | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·코드 위치 | `## 영향` + `- 참조:` (6건) + `zAgent-researcher` 실존 확인 | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`AGENTS.md §4-1`, `§4-7`, `no-duplicate-shared-schema`, `embed` alias) | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (`cli` logger 없음·`mcp-server` `sendJson` 없음) + 공유 위치 2대안 기각 | §1·§9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (기능 추가·공개 API 변경 금지) | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` + 공유 위치 후보 3종 비교·네이밍 충돌 회피 | §6·§7·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`→`0679905`, `0.1.234`, `pnpm@10.26.1`, `node >=22.12`, `pnpm test`, `pnpm typecheck`) | §5·§9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`)·`## 제약`(공유 위치 spec 확정) | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (공유 위치 선결정, `INT-20261225-003527` 순차 진행, Spec/Plan Gate 선행) | §1·§9 | §3·§6 | 기록 |

- **새 세션 모의 독해 판정**: 통과 — 본 `spec.md`와 `plan.md`만으로 공유 위치(`packages/shared` 순수 주입식 유틸), 대상 파일의 심볼 위치, 불변성 제약(`no-duplicate-shared-schema`·`.oxlintrc.json`), `INT-20261225-003527` 순차 제약 및 전체 검증 명령(`pnpm test`·`pnpm typecheck`)을 추가 맥락 없이 즉시 실행 가능하다.

## 10. 미해결 질문 (Open questions)
- 없음
