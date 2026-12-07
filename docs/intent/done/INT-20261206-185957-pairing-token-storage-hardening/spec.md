# Spec: 페어링 토큰 chrome.storage.local 저장·setAccessLevel 미호출 보강
- Intent: [INT-20261206-185957](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- **배경 및 원 요구**: `[IDEA-20261206-130617]`(출처: 성능·보안·최적화 점검 S4, 2026-12-06 / 심각도 낮음, `docs/intent/_ideas/INBOX.md`에서 2026-12-06 승격)에 따라 페어링 토큰을 `chrome.storage.local`에 저장하고 `setAccessLevel`을 호출하지 않아 content script에서 토큰 접근이 가능할 수 있는 보안 취약점을 보강한다.
- **코드베이스 실측 결과**:
  - `packages/extension/lib/daemon-client/pairing-store.ts`는 `StorageLike` 추상화를 통해 저장하며(`:39` `await storage.set({ [PAIRING_STORAGE_KEY]: { port: pairing.port, token: pairing.token } });`), 실제 런타임 바인딩은 `packages/extension/entrypoints/background.ts:23-25`와 `packages/extension/entrypoints/sidepanel/App.tsx:451-453` 2곳에서 `browser.storage.local`을 주입하고 있다.
  - 5개 엔트리포인트(`background.ts`, `sidepanel/App.tsx`, `pair.content.ts`, `content.ts`, `main-world.content.ts`) 중 content script 3종은 코드상 `chrome.storage`를 직접 읽지 않으나, `chrome.storage.local`의 Chrome 기본 `AccessLevel`이 `TRUSTED_AND_UNTRUSTED_CONTEXTS`이므로 `LOCAL_MATCHES` 주입 content script가 `chrome.storage.local.get('csspicker.pairing')`을 호출할 수 있는 구조다.
  - 반면 `chrome.storage.session`은 기본 `AccessLevel`이 `TRUSTED_CONTEXTS`(확장 페이지·Service Worker 전용)이며, `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`를 명시 호출하면 content script(`UNTRUSTED_CONTEXTS`)의 접근을 원천 차단한다.
  - 페어링 UX 실측 결과, TTY 복사형이 아니라 `csspicker-daemon`(`packages/daemon/src/bin.ts:106-112`, `startup-banner.ts:20-32`) 및 `csspicker-daemon pair`(`packages/daemon/src/bin.ts:17-20,67-81`, `pair-cli.ts:20-98`)가 1회용 `http://127.0.0.1:<port>/pair?code=<code>` URL(TTL 60초)을 TTY stdout에 1회 출력하고 `pair.content.ts`가 DOM에서 자동 수령해 SW로 전달하는 구조다.
- **목표 및 인계 흐름**: 페어링 토큰 저장소를 `browser.storage.session`으로 전환하고 `TRUSTED_CONTEXTS`를 명시하며, 업그레이드 사용자의 기존 `chrome.storage.local` 잔류 평문 토큰을 1회 정리하고 코어 E2E 하네스(INT-20261204-014558 D-09)를 동기화한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. Extension 런타임 페어링 저장소 바인딩을 `browser.storage.local`에서 `browser.storage.session`으로 전환(`packages/extension/entrypoints/background.ts:23-25`, `packages/extension/entrypoints/sidepanel/App.tsx:451-453`).
2. `background.ts` 기동 시 `browser.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` 명시 호출(예외 방어 포함).
3. 업그레이드 사용자의 기존 `chrome.storage.local['csspicker.pairing']` 잔류 평문 토큰 1회 정리(`background.ts` 기동 시 best-effort `browser.storage.local.remove(PAIRING_STORAGE_KEY)`).
4. 관련 주석(`pairing-store.ts:3`, `constants.ts:11`, `connection.ts:163`, `wxt.config.ts:6`, `memory-storage.ts:3`) 및 단위 테스트(`App.test.tsx:60-66`, 초기화 헬퍼 단위 테스트) 정합화.
5. 코어 E2E 하네스(INT-20261204-014558 D-09) 토큰 주입·조회 경로 및 타입 선언(`e2e/fixtures/stack.ts:74,113,187`, `e2e/tests/ui/pairing.spec.ts:7,14`, `e2e/support/chrome-globals.d.ts:16-22`)을 `chrome.storage.session`으로 전환(D-02).

### Out-of-scope 및 전제
1. `packages/shared`, `packages/daemon`, `packages/mcp-server`의 공유 계약·토큰 발급/검증 로직 변경 없음.
2. 페어링 UX 전면 개편(이미 1회용 URL 자동 수령 방식이므로 TTY 복사형 재페어링 UX 개선은 불필요).
3. `manifest.permissions` 변경 없음(`packages/extension/wxt.config.ts:11`의 `'storage'` 권한이 `storage.session`을 포함, `packages/extension/scripts/verify-manifest.mjs:20-28` 기준 유지).
4. SidePanel의 장수명 WebSocket 호스트(`packages/extension/entrypoints/sidepanel/App.tsx:445-470`, `packages/extension/lib/daemon-client/connection.ts:18`)를 Service Worker로 이관하는 아키텍처 변경은 §10 미해결 질문 확정 전까지 범위 밖으로 둔다(MV3 SW 장수명 WS 불가 §6.4.1 제약, SidePanel은 `TRUSTED_CONTEXTS`에 포함).
5. `intent.md`의 초기 전제("content script 접근 가능 여부는 미확인")는 코드 실측으로 해소되었다(코드상 직접 접근 0건이나 `storage.local` 기본 `AccessLevel`로 인해 접근 가능한 구조 → `storage.session` 전환 확정).

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 및 검증 대상 (`경로:라인` 실측)
| 경로:라인 | 역할 및 현재 상태 | 변경 방향 |
| :--- | :--- | :--- |
| `packages/extension/entrypoints/background.ts:23-25` | Service Worker(Trusted Context) `browser.storage.local.get/set/remove` 바인딩 | `browser.storage.session`으로 전환, 기동 시 `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` 호출 및 기존 `browser.storage.local.remove(PAIRING_STORAGE_KEY)` best-effort 1회 정리 |
| `packages/extension/entrypoints/sidepanel/App.tsx:451-453` | Extension Page(Trusted Context) `createDaemonConnection`용 `browser.storage.local.get/set/remove` 바인딩 (`:445-470`, `:472-490`, `:837-843`, `:1128-1137`) | `browser.storage.session`으로 전환(§10 권장안 기준, 장수명 WS·`PairingBanner` 흐름 유지) |
| `packages/extension/entrypoints/sidepanel/App.test.tsx:60-66` | Fake `browser.storage.local` 목 객체 | `browser.storage.session` 목 객체로 전환 |
| `packages/extension/lib/daemon-client/pairing-store.ts:3,6-10,12,14-27,29-33,35-40,42-44` | `StorageLike` 추상화 기반 `isPairing`/`loadPairing`/`savePairing`/`:39`/`clearPairing` (`:3` 주석에 `chrome.storage.local` 기재) | 로직 무변경, `:3` 주석 `chrome.storage.session`으로 갱신 |
| `packages/extension/lib/constants.ts:11-12` | `PAIRING_STORAGE_KEY = 'csspicker.pairing' as const;` (`:11` 주석에 `chrome.storage.local` 기재) | 키 상수 유지, `:11` 주석 갱신 |
| `packages/extension/lib/daemon-client/connection.ts:14,18,48,163,171,298` | 장수명 WS·포트 프로브(`:18` MV3 SW WS 호스트 금지 §6.4.1, `:163` 주석 `chrome.storage.local`, `:171` `savePairing`, `:298` `loadPairing`) | 로직 무변경, `:163` 주석 갱신 |
| `packages/extension/wxt.config.ts:6,11-12` | `:6` 주석 `chrome.storage.local`, `:11` `manifest.permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`, `:12` `host_permissions: [...LOCAL_MATCHES]` | 권한 유지, `:6` 주석 갱신 |
| `packages/extension/lib/testing/memory-storage.ts:1,3,4-18` | `createMemoryStorage()` 테스트 유틸(`:3` 주석 `chrome.storage.local`) | 로직 무변경, `:3` 주석 갱신 |
| `e2e/fixtures/stack.ts:74,113,187` | 코어 E2E 하네스(INT-20261204-014558 D-09): `:74` `chrome.storage.local.get`, `:113` 에러 메시지 `'pairing content script did not save chrome.storage.local pairing'`, `:187` `await chrome.storage.local.set({ [key]: { port, token } });` | `chrome.storage.session` 조회/주입 및 `:113` 에러 메시지 갱신 |
| `e2e/tests/ui/pairing.spec.ts:7,14` | `chrome.storage.local.get` 페어링 검증 | `chrome.storage.session.get`으로 전환 |
| `e2e/support/chrome-globals.d.ts:16-22` | `ChromeLike.storage`에 `local`만 선언됨 | `session` 영역 타입 선언 추가 |

### 비변경 참조 모듈 (회귀 확인 대상)
- `packages/extension/lib/background/message-router.ts:4,37,76-108,101,116-135,126`: `PAIR_TOKEN` → `sender.url` 검증 → `daemonFetch('/health')` → `savePairing` → `PAIRING_UPDATED`, `DAEMON_REQUEST` → `loadPairing` → `daemonFetch` (`StorageLike` 주입 유지).
- `packages/extension/lib/daemon-client/daemon-fetch.ts:2,29`, `packages/extension/lib/edit-store/daemon-adapter.ts:67-153` (`:74-79` `DAEMON_REQUEST`).
- `packages/extension/entrypoints/pair.content.ts:10-24` (`lib/pairing/read-pair-token.ts:29-59`), `packages/extension/entrypoints/content.ts:14-72`, `packages/extension/entrypoints/main-world.content.ts:13-25`: 모두 `chrome.storage` 접근 0건·데몬 호출 0건.
- `packages/extension/lib/chrome/pairing-auto.ts:29-72`, `packages/extension/components/PairingBanner.tsx:13-66`: 재페어링 60초 `waiting` 및 타임아웃 시 `csspicker-daemon pair` 안내 유지.
- `packages/extension/scripts/verify-manifest.mjs:20-28`: `manifest_version === 3`·`storage` 권한 필수 검증 유지.
- 기존 단위 테스트: `packages/extension/lib/daemon-client/pairing-store.test.ts:7-15,17-21,23-28`, `packages/extension/lib/daemon-client/connection.test.ts:2,31,133`, `packages/extension/lib/background/message-router.test.ts:3,13,124,134,156,177,182,192,206,212,224`.
- 공통 자산 재사용(`docs/code-asset-index/COMPONENTS.md`, 2026-12-04 23:34:41, 202건): `loadPairing`, `savePairing`, `clearPairing`, `isPairing`, `Pairing`, `StorageLike`, `createDaemonConnection`, `handleRuntimeMessage`, `readPairToken`, `createMemoryStorage`를 신규 구현 없이 그대로 재사용한다.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (저장소 `browser.storage.session` 전환)**: `packages/extension/entrypoints/background.ts:23-25`와 `packages/extension/entrypoints/sidepanel/App.tsx:451-453`의 `StorageLike` 바인딩을 `browser.storage.local`에서 `browser.storage.session`으로 교체한다. 저장 키(`PAIRING_STORAGE_KEY = 'csspicker.pairing'`)와 저장 값 스키마(`Pairing`)는 유지한다.
- **FR-2 (`TRUSTED_CONTEXTS` 접근 수준 명시)**: `background.ts` 기동 시 `browser.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`를 호출하여 content script(`UNTRUSTED_CONTEXTS`)의 세션 저장소 접근을 명시적으로 차단한다.
- **FR-3 (기존 `chrome.storage.local` 잔류 평문 토큰 1회 정리)**: 업그레이드 사용자의 `chrome.storage.local`에 남아 있을 수 있는 기존 `'csspicker.pairing'` 평문 토큰을 `background.ts` 기동 시 best-effort로 `browser.storage.local.remove(PAIRING_STORAGE_KEY)` 호출해 정리한다. 정리 실패 시 예외를 삼켜 확장 초기화·페어링을 차단하지 않으며, 어떠한 로그에도 토큰 값을 출력하지 않는다.
- **FR-4 (신뢰 컨텍스트 페어링·재페어링 흐름 유지)**: `pair.content.ts` → `PAIR_TOKEN` → `background.ts`(`savePairing`) → `PAIRING_UPDATED` → `sidepanel/App.tsx`(`connectionRef.current?.start()`) → `loadPairing` 및 `DAEMON_REQUEST` 흐름이 `storage.session`에서 동일하게 동작해야 한다. 브라우저 재시작으로 세션 저장소가 비워지면 `daemon.pairing === 'required'`로 전환되어 `PairingBanner`가 60초 `waiting` 및 타임아웃 시 `csspicker-daemon pair` 안내를 표시해야 한다.
- **FR-5 (코어 E2E 하네스 및 타입 동기화)**: `e2e/fixtures/stack.ts:74,113,187`, `e2e/tests/ui/pairing.spec.ts:7,14`, `e2e/support/chrome-globals.d.ts:16-22`를 `chrome.storage.session` 기준으로 수정해 코어 E2E 테스트가 정상 동작하도록 한다.
- **FR-6 (주석 및 단위 테스트 정합화)**: `pairing-store.ts:3`, `constants.ts:11`, `connection.ts:163`, `wxt.config.ts:6`, `memory-storage.ts:3` 주석을 `chrome.storage.session` 기준으로 갱신하고, `App.test.tsx:60-66` 목 객체 갱신 및 `setAccessLevel`·레거시 키 정리 초기화 헬퍼에 대한 단위 테스트를 추가한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (보안 불변 — `AGENTS.md §4.6`)**: 페어링 토큰을 로그·stdout·에러 메시지·커밋에 절대 노출하거나 기록하지 않는다.
- **NFR-2 (런타임·의존성 제약 — `AGENTS.md §4.1`)**: `packages/extension`은 Node 내장 모듈을 import하지 않는다. 신규 외부 패키지(`@types/chrome` 등)를 설치하지 않고 기존 `@wxt-dev/browser@0.3.9` 내장 타입(`SessionStorageArea`, `setAccessLevel`)을 사용한다.
- **NFR-3 (TS 문법·코드 컨벤션 — `AGENTS.md §4.3~4.5`)**: `erasableSyntaxOnly`(`enum`·`namespace` 금지), `verbatimModuleSyntax`(`import type`), named export(WXT entrypoint 제외), 파일 명명(`kebab-case.ts` / `PascalCase.tsx`)을 준수한다.
- **NFR-4 (인코딩·줄바꿈 — `AGENTS.md §2`)**: 모든 텍스트 파일은 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 유지한다.
- **NFR-5 (용량·초기화 비차단)**: `SessionStorageArea` 용량 한도(`QUOTA_BYTES: 10485760`, 10MB) 대비 페어링 객체는 수백 바이트 미만이며, `background.ts` 기동 시 `setAccessLevel` 및 `storage.local.remove`는 비동기 best-effort로 실행해 메시지 리스너 등록을 지연·차단하지 않는다.
- **NFR-6 (검증 환경·명령)**: `wxt: ^0.21.5`, `@wxt-dev/module-react: ^1.2.2`, `@wxt-dev/browser@0.3.9` 환경에서 `pnpm --filter @csspicker/extension test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e:core`가 통과해야 한다.

## 6. 인터페이스 · 데이터 스키마
### 확정 계약 (변경 없음)
- **`Pairing`** (`packages/extension/lib/daemon-client/pairing-store.ts:12`):
  ```ts
  export type Pairing = { readonly port: number; readonly token: string };
  ```
- **`StorageLike`** (`packages/extension/lib/daemon-client/pairing-store.ts:6-10`):
  ```ts
  export interface StorageLike {
    get(key: string): Promise<Record<string, unknown>>;
    set(items: Record<string, unknown>): Promise<void>;
    remove(key: string): Promise<void>;
  }
  ```
- **`PAIRING_STORAGE_KEY`** (`packages/extension/lib/constants.ts:12`): `'csspicker.pairing' as const`
- **WXT 브라우저 세션 저장소 API** (`node_modules/.pnpm/@wxt-dev+browser@0.3.9/node_modules/@wxt-dev/browser/src/gen/index.d.ts:10729-10730,10783-10786,10794-10799,10816`):
  - `browser.storage.session`: `SessionStorageArea` (`get`, `set`, `remove`, `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`).

### 확정 변경 스키마 (E2E 타입)
- **`ChromeLike.storage`** (`e2e/support/chrome-globals.d.ts:16-22`):
  - 기존 `local` 선언에 더해 동일한 `get`/`set`/`remove` 시그니처를 갖는 `session` 영역을 추가한다.

### 초안 인터페이스 (구현 시 세부 서명 조정 가능)
- **세션 저장소 초기화 헬퍼** (`packages/extension/lib/background/pairing-storage-init.ts` 또는 `background.ts` 내부 추출 함수):
  ```ts
  export interface SessionAccessLevelStorage {
    setAccessLevel?: (accessOptions: { accessLevel: 'TRUSTED_CONTEXTS' | 'TRUSTED_AND_UNTRUSTED_CONTEXTS' }) => Promise<void>;
  }
  export interface LegacyLocalStorage {
    remove(key: string): Promise<void>;
  }
  export async function hardenPairingStorage(
    sessionStorage: SessionAccessLevelStorage,
    localStorage: LegacyLocalStorage,
  ): Promise<void>;
  ```
  - `setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })`와 `localStorage.remove(PAIRING_STORAGE_KEY)`를 각각 독립 `try/catch`로 실행하여 어느 한쪽 실패가 다른 쪽이나 SW 초기화를 중단시키지 않도록 보장한다.

## 7. 예외 · 엣지 케이스
- **E-1 (`setAccessLevel` 미지원 또는 reject)**: 테스트 목 객체나 제한된 환경에서 `sessionStorage.setAccessLevel`이 `undefined`이거나 reject될 경우, 예외를 전파하지 않고 초기화를 계속 진행한다.
- **E-2 (레거시 `storage.local` 키 부재 또는 remove 실패)**: 신규 설치 환경에서는 `storage.local['csspicker.pairing']`이 없으므로 `remove`는 no-op으로 완료되어야 하며, 스토리지 오류 발생 시에도 best-effort로 무시하고 SW 초기화를 계속한다.
- **E-3 (브라우저 완전 종료 후 재시작)**: `chrome.storage.session`은 메모리 기반 세션 저장소이므로 브라우저 재시작 시 자동 초기화된다. 재시작 후 `loadPairing`은 `null`을 반환하고, 사용자는 `PairingBanner` 안내에 따라 `csspicker-daemon pair`의 1회용 URL(TTL 60초)로 자동 재페어링한다(트레이드오프 수용).
- **E-4 (Service Worker 유휴 종료 후 재기동)**: MV3 Service Worker가 유휴 상태로 종료되었다가 이벤트로 재기동되어도 브라우저 세션이 살아 있으면 `chrome.storage.session`의 페어링 정보는 유지된다. 재기동 시 `hardenPairingStorage`가 재호출되더라도 `setAccessLevel`·`local.remove` 모두 멱등하게 동작해야 한다.
- **E-5 (content script의 `storage.session` 접근 시도)**: `TRUSTED_CONTEXTS` 설정으로 인해 `content.ts`·`pair.content.ts` 등 content script(`UNTRUSTED_CONTEXTS`)는 `chrome.storage.session`에 접근할 수 없다.
- **E-6 (손상된 저장 값·`port: 0`)**: `isPairing`(`pairing-store.ts:14-27`)이 손상된 객체·잘못된 포트를 거부해 `null`을 반환하며, 에러 메시지에 토큰을 노출하지 않는다(`pairing-store.test.ts:17-28`).

## 8. 수용 기준 (AC-n)
- **AC-1 (저장소 전환 완료)**: `packages/extension/entrypoints/background.ts`와 `packages/extension/entrypoints/sidepanel/App.tsx`가 페어링 읽기/쓰기/삭제에 `browser.storage.session`을 사용하며, 런타임 코드에서 `PAIRING_STORAGE_KEY`를 `browser.storage.local.get` 또는 `set`으로 접근하는 경로가 0건이다.
- **AC-2 (`TRUSTED_CONTEXTS` 명시 호출 검증)**: `background.ts` 초기화 시 `browser.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`가 호출되며, 정상 호출과 미지원/reject 방어 동작이 단위 테스트로 검증된다.
- **AC-3 (레거시 평문 토큰 1회 정리 검증)**: `background.ts` 초기화 시 `browser.storage.local.remove('csspicker.pairing')`가 호출되며, 기존 잔류 키 삭제 및 `remove` reject 시 비차단 동작이 단위 테스트로 검증된다.
- **AC-4 (단위 테스트·타입·린트·빌드 통과)**: `pnpm --filter @csspicker/extension test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`가 모두 Exit Code 0으로 통과한다.
- **AC-5 (코어 E2E 하네스·테스트 통과)**: `pnpm typecheck:e2e` 및 `pnpm test:e2e:core`가 Exit Code 0으로 통과하며, `e2e/fixtures/stack.ts`와 `e2e/tests/ui/pairing.spec.ts`가 `chrome.storage.session` 기준으로 페어링 주입·검증을 수행한다.
- **AC-6 (보안·컨벤션 불변)**: 변경 diff에 페어링 토큰 로그/stdout 노출 0건, Node 내장 모듈 import 0건, 신규 외부 패키지 설치 0건, `verify-manifest.mjs` 통과, UTF-8 (No BOM)·순수 LF 준수를 충족한다.

## 9. 가정과 리스크
### 결정 기록 승계 및 리스크
- **D-01**: INBOX 승격(IDEA-20261206-130617 1건 = 1 intent).
- **D-02**: INT-20261204-014558 D-09 코어 E2E 하네스(`chrome.storage.local` 직접 주입) 수정 포함(폐기 대안: E2E 하네스 파급 확인만).
- **확정된 보강 방식 (`intent.md` 미해결 질문 답변)**: `storage.session` 전환 + `setAccessLevel('TRUSTED_CONTEXTS')` 명시, 브라우저 재시작 시 재페어링 감수(폐기 대안: `storage.local` 유지 후 접근 제한 — `storage.local`은 content script 접근 차단 불가).
- **리스크 R-1 (SidePanel WS 호스트 해석 충돌 — §10 등재)**: `intent.md` 답변에 "데몬 호출을 background(service worker) 전용으로 한정"이 포함되었으나, 코드베이스 실측상 SidePanel(`sidepanel/App.tsx:445-470`, `connection.ts:18`)은 MV3 SW 장수명 WS 불가 제약(§6.4.1) 때문에 장수명 WS·포트 프로브를 직접 호스트한다. SidePanel은 `TRUSTED_CONTEXTS`에 속하므로 `storage.session` 전환만으로 content script 접근 차단이 완결된다. §10에서 최종 범위를 확정해야 한다.
- **리스크 R-2 (Playwright Chromium E2E `storage.session` 호환성)**: MV3 Service Worker evaluate 컨텍스트에서 `chrome.storage.session.set/get` 동작을 `pnpm test:e2e:core` 실행으로 실측 검증해야 한다.
- **리스크 R-3 (브라우저 재시작 시 재페어링)**: 브라우저 완전 종료 시 세션 저장소가 초기화되나, 기존 1회용 URL 자동 수령(`csspicker-daemon pair`, TTL 60초) 및 `PairingBanner` 안내로 UX 마찰을 최소화한다.

### 인계 충실성 대조표 (11범주)
| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (IDEA-20261206-130617, S4 2026-12-06, 심각도 낮음) | §1 | §2 | 반영 완료 |
| ② 문제·영향 | `## 문제` (`pairing-store.ts:39`, `storage.local`, `setAccessLevel` 미호출) | §1·§2 | §5 | 반영 완료 |
| ③ 제안 결과 | `## 제안 결과` (`storage.session`+`setAccessLevel('TRUSTED_CONTEXTS')`, 신뢰 컨텍스트 한정) | §4(FR-1~FR-6)·§8(AC-1~AC-6) | §3 | 반영 완료 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (`pairing-store.ts:39`, INT-20261204-014558 D-09, `pair.content.ts`) | §3(±0행 재실존 표) | §2(Step 1~6) | 반영 완료 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (AGENTS.md §4.6 토큰 비노출, §4.1 Node import 금지, 재시작 재페어링 트레이드오프, §4.7 테스트, UTF-8 No BOM·LF) | §5(NFR-1~NFR-6)·§7(E-3) | §4·§5 | 반영 완료 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`, `- D-02:` | §9 | §5 | 반영 완료 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (content script 접근 여부 미확인 전제 → 실측 해소) | §2 | §5 | 반영 완료 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:` 폐기 대안 + `## 미해결 질문` 답변(`storage.local` 기각) | §6·§7·§9 | §5 | 반영 완료 |
| ⑨ 환경·재현 | `- 환경·재현:` (실측 재현 없음 → WXT/브라우저·검증 명령 실측 보강) | §5(NFR-6)·§9 | §2·§4 | 반영 완료 |
| ⑩ 미확정·가정 | `## 미해결 질문` 답변의 SW 전용 문구 vs §6.4.1 실측 충돌 | §9(R-1)·§10 | §1·§5 | 반영 완료 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (접근 여부 확인 → 보강 방식 확정 → specplan → 구현) | §1·§9(모의 독해) | §3·§6 | 반영 완료 |

- **모의 독해 판정**: 통과 — 새 세션이 `intent.md` 없이 `spec.md`·`plan.md`만으로 변경 대상 `경로:라인`(±0행)·`storage.session` 전환 및 레거시 키 정리 규칙·검증 명령·§10 미해결 결정 1건을 즉시 파악하고 구현을 계획할 수 있음.

## 10. 미해결 질문 (Open questions)
- [x] **SidePanel 장수명 WS 호스트 유지 여부 (`intent.md` 답변 "데몬 호출을 background(service worker) 전용으로 한정" vs 코드베이스 실측 §6.4.1)**: 코드 실측 결과 단발 HTTP(`lib/edit-store/daemon-adapter.ts:67-153` → `DAEMON_REQUEST`)는 이미 `background.ts` 경유이며, content script 3종(`pair.content.ts`, `content.ts`, `main-world.content.ts`)은 데몬 호출·스토리지 접근이 0건이다. 반면 `sidepanel/App.tsx:445-470`은 MV3 Service Worker 장수명 WS 불가 제약(`connection.ts:18`, §6.4.1)으로 인해 `createDaemonConnection`으로 WS·포트 프로브를 직접 호스트하며, SidePanel은 Extension Page로서 `TRUSTED_CONTEXTS`에 포함된다. 어느 방안을 채택할지 확정 필요. → 답변: 방안 A — SidePanel 장수명 WS 호스트 유지(§6.4.1 준수) + `storage.session`/`TRUSTED_CONTEXTS`로 content script만 원천 차단 (Tier 2, 현행 아키텍처 유지) (2026-12-06)
  - **권장안 (A)**: SidePanel의 장수명 WS 호스트를 §6.4.1대로 유지하고, `browser.storage.session` + `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`로 content script(`UNTRUSTED_CONTEXTS`)만 원천 차단한다(Tier 2, 현행 아키텍처·안정성 유지).
  - **대안 (B)**: SidePanel의 `storage.session` 직접 읽기까지 제거하고 WS/포트 프로브를 offscreen document 또는 SW 경유로 이관한다(Tier 3 아키텍처 변경, MV3 SW 유휴 종료 대응 설계 추가 필요).
