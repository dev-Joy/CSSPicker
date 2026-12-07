# Plan: 페어링 토큰 chrome.storage.local 저장·setAccessLevel 미호출 보강
- Intent: [INT-20261206-185957](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **산정 근거**:
  - 변경 범위가 `packages/extension` 내부 저장소 바인딩·초기화 헬퍼·주석/단위 테스트와 `e2e/` 테스트 하네스(INT-20261204-014558 D-09)에 국한된다.
  - `packages/shared`, `packages/daemon`, `packages/mcp-server`의 공유 스키마·HTTP/WS 프로토콜·토큰 발급 로직은 변경하지 않는다.
  - 단, 페어링 토큰 저장소 및 접근 수준 변경은 보안·인증·자격증명 영역이므로 정합성 게이트(`~/.zAgentSet/prompts/AGENTS.md §A`)는 Tier와 무관하게 `필수(하드)` 2-pass를 적용한다(§4 참조).
  - **상향 조건**: `spec.md §10` 미해결 질문에서 대안(B)(SidePanel WS 호스트의 offscreen/SW 이관)이 채택되면 아키텍처 변경에 해당하므로 **Tier 3 (Strict)**로 상향 재산정한다.

## 2. 실행 순서 (Steps)
### Step 1. Service Worker 세션 저장소 전환 및 초기화 보안 강화 (`background.ts`)
- **대상**: `packages/extension/entrypoints/background.ts:23-25`, (신규 선택) `packages/extension/lib/background/pairing-storage-init.ts`
- **작업**:
  1. `hardenPairingStorage(sessionStorage, localStorage)` 헬퍼를 작성하여 `sessionStorage.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })`와 `localStorage.remove(PAIRING_STORAGE_KEY)`를 각각 독립 `try/catch` best-effort로 실행한다(토큰·오류 민감정보 비노출).
  2. `background.ts:23-25`의 `StorageLike` 바인딩을 `browser.storage.local`에서 `browser.storage.session`으로 교체하고, SW 기동 시 `void hardenPairingStorage(browser.storage.session, browser.storage.local)`를 비동기 실행한다.
- **검증**: `pnpm --filter @csspicker/extension test` 및 `pnpm --filter @csspicker/extension typecheck`
- **롤백**: `git checkout -- packages/extension/entrypoints/background.ts` 및 신규 헬퍼 파일 삭제.

### Step 2. SidePanel 저장소 바인딩 전환 (`sidepanel/App.tsx`)
- **대상**: `packages/extension/entrypoints/sidepanel/App.tsx:451-453`
- **작업**: `createDaemonConnection`에 주입하는 `StorageLike` 어댑터를 `browser.storage.local.get/set/remove`에서 `browser.storage.session.get/set/remove`로 교체한다(`spec.md §10` 권장안 A 기준).
- **검증**: `pnpm --filter @csspicker/extension test` 및 `pnpm --filter @csspicker/extension typecheck`
- **롤백**: `git checkout -- packages/extension/entrypoints/sidepanel/App.tsx`

### Step 3. 주석 정합화 (`chrome.storage.local` → `chrome.storage.session`)
- **대상**:
  - `packages/extension/lib/daemon-client/pairing-store.ts:3`
  - `packages/extension/lib/constants.ts:11`
  - `packages/extension/lib/daemon-client/connection.ts:163`
  - `packages/extension/wxt.config.ts:6`
  - `packages/extension/lib/testing/memory-storage.ts:3`
- **작업**: 위 5곳의 `chrome.storage.local` 언급 주석을 `chrome.storage.session` 기준으로 최소 수정한다(로직·상수·권한 무변경).
- **검증**: `pnpm lint` 및 `git diff` 육안 확인.
- **롤백**: `git checkout -- packages/extension/lib packages/extension/wxt.config.ts`

### Step 4. 단위 테스트 갱신 및 신규 테스트 작성
- **대상**: `packages/extension/entrypoints/sidepanel/App.test.tsx:60-66`, (신규) `packages/extension/lib/background/pairing-storage-init.test.ts`
- **작업**:
  1. `App.test.tsx:60-66`의 Fake `browser.storage.local` 목 객체를 `browser.storage.session`으로 갱신한다.
  2. `hardenPairingStorage` 단위 테스트를 작성해 ① `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` 호출 ② `setAccessLevel` 미지원/reject 시 비차단 ③ `localStorage.remove('csspicker.pairing')` 호출 ④ `localStorage.remove` reject 시 비차단 4개 시나리오를 검증한다.
  3. 기존 `pairing-store.test.ts:7-28`, `connection.test.ts:2,31,133`, `message-router.test.ts` 회귀 통과를 확인한다.
- **검증**: `pnpm --filter @csspicker/extension test`
- **롤백**: `git checkout -- packages/extension/entrypoints/sidepanel/App.test.tsx` 및 신규 테스트 파일 삭제.

### Step 5. 코어 E2E 하네스 및 타입 선언 전환 (INT-20261204-014558 D-09, D-02)
- **대상**:
  - `e2e/support/chrome-globals.d.ts:16-22`
  - `e2e/fixtures/stack.ts:74,113,187`
  - `e2e/tests/ui/pairing.spec.ts:7,14`
- **작업**:
  1. `e2e/support/chrome-globals.d.ts:16-22`의 `ChromeLike.storage`에 `session` 영역(`get`/`set`/`remove`)을 추가한다.
  2. `e2e/fixtures/stack.ts:74`(`chrome.storage.local.get`)와 `:187`(`chrome.storage.local.set`)을 `chrome.storage.session`으로 변경하고, `:113` 에러 메시지를 `'pairing content script did not save chrome.storage.session pairing'`으로 갱신한다.
  3. `e2e/tests/ui/pairing.spec.ts:7,14`의 `chrome.storage.local.get`을 `chrome.storage.session.get`으로 변경한다.
- **검증**: `pnpm typecheck:e2e` 및 `pnpm test:e2e:core`
- **롤백**: `git checkout -- e2e/`

### Step 6. 전체 검증·빌드 및 정합성 게이트 실행
- **대상**: 저장소 전체 검증 스크립트 및 정합성 리뷰
- **작업**: §4 검증 명령 전체 실행 → `zAgent-conformance-reviewer` 2-pass 정합성 검증 수행 → 완료 보고.
- **검증**: 모든 검증 명령 Exit Code 0 + `zAgent-conformance-reviewer` 2-pass `PASS` (또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`).
- **롤백**: 문제 발생 시 해당 Step으로 회귀(최대 3회 수정 루프).

## 3. Intent 태스크 매핑
| Intent 태스크 | 매핑 Step | 설명 |
| :--- | :--- | :--- |
| `T-01 [P2]` (착수 시 분해 예정) | Step 1, Step 2, Step 3, Step 4 | `background.ts`·`sidepanel/App.tsx` `storage.session` 전환, `setAccessLevel('TRUSTED_CONTEXTS')`, 레거시 `storage.local` 1회 정리, 주석·단위 테스트 정합화 |
| `T-02 [P2]` INT-20261204-014558 D-09 코어 E2E 하네스 토큰 주입 경로를 보강 방식(`storage.session`)에 맞춰 수정 (`depends: T-01`) | Step 5, Step 6 | `e2e/support/chrome-globals.d.ts`, `e2e/fixtures/stack.ts`, `e2e/tests/ui/pairing.spec.ts` `storage.session` 전환 및 코어 E2E·통합 검증 |

## 4. 검증 계획 (DoD)
- `게이트: 필수(하드) / 근거: ④ 보안·인증·자격증명 / 방식: 2-pass`
- **단위·정적·빌드 검증 명령**:
  1. `pnpm --filter @csspicker/extension test`
  2. `pnpm typecheck`
  3. `pnpm lint`
  4. `pnpm build` (`packages/extension/scripts/verify-manifest.mjs` 검증 포함)
- **코어 E2E 검증 명령**:
  5. `pnpm typecheck:e2e`
  6. `pnpm test:e2e:core`
- **완료 조건 (Definition of Done)**:
  - 위 6개 검증 명령이 모두 Exit Code 0으로 통과한다.
  - `zAgent-conformance-reviewer` 2-pass 판정이 `PASS` 또는 비차단 근거 1줄이 기재된 `PASS_WITH_NOTES`다.
  - `AGENTS.md §2`(UTF-8 No BOM·순수 LF) 및 `§4.6`(페어링 토큰 로그·stdout·커밋 비노출) 위반이 0건이다.

## 5. 리스크 · 파급
| 리스크 / 파급 | 영향 | 대응 및 완화 |
| :--- | :--- | :--- |
| **§10 미해결 질문(SidePanel WS 호스트 범위)** | 대안(B) 선택 시 MV3 SW 유휴 종료 대응 및 offscreen/SW 프록시 설계로 범위 확대(Tier 3 상향) | 구현 착수 전 `z_skill_grill_me`로 §10 권장안(A) 확정 후 진행 |
| **코어 E2E 하네스 회귀 (D-02)** | `e2e/fixtures/stack.ts`가 `chrome.storage.local`에 직접 주입해 `storage.session` 전환 시 E2E 실패 | Step 5에서 `stack.ts`·`pairing.spec.ts`·`chrome-globals.d.ts` 동시 전환 및 `pnpm test:e2e:core` 실측 |
| **업그레이드 사용자 잔류 평문 토큰** | 기존 `chrome.storage.local['csspicker.pairing']`이 디스크에 잔존할 수 있음 | Step 1에서 SW 기동 시 best-effort `browser.storage.local.remove(PAIRING_STORAGE_KEY)` 1회 정리 |
| **브라우저 재시작 시 재페어링** | `storage.session`은 브라우저 종료 시 초기화됨 | 기존 1회용 URL 자동 수령(`csspicker-daemon pair`, TTL 60초) 및 `PairingBanner` 안내로 복구 |
| **롤백 전략** | 변경이 `packages/extension` 및 `e2e/`에 국한됨 | 문제 발생 시 `git checkout`으로 단일 커밋 단위 즉시 원복 가능(데몬·공유 스키마 무영향) |

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["§10 미해결 질문 확정 (HITL)"] --> S1["Step 1: background.ts storage.session 전환 + setAccessLevel + local.remove"]
  S1 --> S2["Step 2: sidepanel/App.tsx storage.session 전환"]
  S2 --> S3["Step 3: 주석 5곳 정합화"]
  S3 --> S4["Step 4: App.test.tsx 갱신 + 초기화 헬퍼 단위 테스트"]
  S4 --> S5["Step 5: E2E 하네스·타입·pairing.spec.ts storage.session 전환"]
  S5 --> S6["Step 6: extension test / typecheck / lint / build / typecheck:e2e / test:e2e:core"]
  S6 --> G{"zAgent-conformance-reviewer 2-pass"}
  G -->|PASS| Done["완료 보고"]
  G -->|FAIL| S1
```
