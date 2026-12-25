# Plan: npx 캐시 실행 서버의 프로젝트 루트 오도출 방어(Windows)
- Intent: [INT-20261225-003522](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:22+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **판정: Tier 2 (Standard)**
- **근거**:
  - 변경 대상이 단일 패키지(`@csspicker/daemon`) 내 `packages/daemon/src/root/os-adapters/win32.ts`와 `packages/daemon/src/root/os-adapters/win32.test.ts`에 국한된다.
  - `@csspicker/shared` 공유 계약·스키마 변경이나 배포 자산·DB 스키마 변경이 없다.
  - 다만 Windows 실측 결과(`D-01`)에 따른 패턴 설계 판단, `fromPortQuery` 이중 우회 차단, `wsl.ts:75` interop 재사용 파급, 기존 `pnpm dev`·`npm run dev`·`npx vite`·`next dev` 무회귀 검증이 필요하므로 Tier 1 Fast-path가 아닌 **Tier 2**로 산정한다.

## 2. 실행 순서 (Steps)
1. **Step 1 — Windows `npx serve` 실측 (`D-01` 선행, `FR-1`)**
   - 대상: Windows 네이티브 PowerShell 환경(비코드 실측).
   - 작업: 임시 정적 디렉터리에서 `npx serve`를 기동한 뒤 `win32.ts`의 `listenerProcessScript(port)`와 동일한 `Get-NetTCPConnection` → `Get-CimInstance Win32_Process` 파이프라인으로 `Name`·`CommandLine` 원문을 수집하고, `_npx\<hash>` 디렉터리 내 `package.json` 존재 여부와 현재 `deriveRootFromCommandLine` 반환값을 확인한다(가능하면 로컬 미설치 `npx vite`도 추가 확인).
   - 검증: 실제 `CommandLine` 문자열과 `_npx\<hash>\package.json` 유무가 기록됨(`AC-1`).
   - 롤백: 임시 실행 프로세스 종료(파일 변경 없음).

2. **Step 2 — npx 캐시 경로 차단 구현 (`FR-2`, `FR-3`, `FR-4`)**
   - 대상: `packages/daemon/src/root/os-adapters/win32.ts` (`deriveRootFromCommandLine`).
   - 작업: Step 1 실측 결과를 반영해 npx 캐시 경로 판별 헬퍼(예: 세그먼트 경계 기반 대소문자 무시 정규식)를 추가하고, `deriveRootFromCommandLine`에서 도출된 후보가 npx 캐시 경로에 해당하면 채택하지 않고 `continue`로 다음 인자를 검사하며 최종 유효 후보가 없으면 `null`을 반환하도록 수정한다. `WIN32_QUERY_TIMEOUT_MS = 5_000`, `queryWin32Listener`, `createWin32CwdQuery` 계약은 유지한다.
   - 검증: `deriveRootFromCommandLine`이 npx 캐시 CommandLine에 `null`을 반환하고, `fromPortQuery` (`project-root-resolver.ts`)가 `fromSourcePathHints`로 폴백함을 확인(`AC-2`, `AC-3`).
   - 롤백: `git checkout -- packages/daemon/src/root/os-adapters/win32.ts`.

3. **Step 3 — 실측 사례 및 경계 단위 테스트 추가 (`FR-5`, `AC-2`~`AC-4`)**
   - 대상: `packages/daemon/src/root/os-adapters/win32.test.ts` (`PNPM_VITE_CMD`·`NEXT_CHILD_CMD` 상수와 `command line helpers` 블록 주변).
   - 작업: Step 1에서 실측한 Windows `npx serve` CommandLine 문자열(익명화 필요 시 경로 구조·구분자 보존)을 상수로 기록하고 아래 테스트 케이스를 추가한다.
     - `deriveRootFromCommandLine` 및 `createWin32CwdQuery`에서 npx 캐시 CommandLine → `null` 반환(`AC-2`).
     - 사용자 지정 `npm_config_cache` 변형, 대소문자/슬래시 혼용, `--require=` 접두, 복수 인자 공존 케이스(`E-1`~`E-5`).
     - 일반 프로젝트명(`npx-demo`, `my_npx_app`) 및 기존 `PNPM_VITE_CMD`, `NEXT_CHILD_CMD`, `VITE_CMD`, 로컬 `npx vite`, `next` 정상 도출 무회귀(`AC-4`, `E-8`).
   - 검증: `pnpm --filter @csspicker/daemon test` 통과.
   - 롤백: `git checkout -- packages/daemon/src/root/os-adapters/win32.test.ts`.

4. **Step 4 — 데몬 단위 테스트 및 타입체크 최종 검증 (`NFR-4`, `AC-5`)**
   - 대상: `@csspicker/daemon` 패키지 전체(`win32.test.ts`, `wsl.test.ts`, `project-root-resolver.test.ts` 포함).
   - 작업: `pnpm --filter @csspicker/daemon test`와 `pnpm --filter @csspicker/daemon typecheck`를 실행해 전체 통과(Exit Code 0) 및 WSL interop·`fromPortQuery` 폴백 무회귀를 확인한다.
   - 검증: 두 명령 모두 Exit Code 0, 인코딩(UTF-8 No BOM·순수 LF) 위반 0건.
   - 롤백: 실패 시 `zAgent-code-implementer` 회귀(최대 3회 루프).

## 3. Intent 태스크 매핑
| Intent 태스크 | 상태 | 매핑 Step | 비고 |
| :--- | :---: | :--- | :--- |
| `T-01 [P2]` Windows CommandLine·도출 루트·`package.json` 유무 실측 | `[x]` | Step 1 | AC-1 |
| `T-02 [P2]` `win32.ts` npx 캐시 경로 차단 | `[x]` | Step 2 | AC-2, AC-3 |
| `T-03 [P2]` `win32.test.ts` 실측 사례·경계·무회귀 테스트 추가 | `[x]` | Step 3 | AC-2, AC-4, AC-5 |
| `T-04 [P2]` `@csspicker/daemon` test·typecheck 최종 검증 | `[x]` | Step 4 | AC-5 |

## 4. 검증 계획 (DoD)
- **정합성 게이트**: `게이트: 조건부-실행 / 근거: Tier 2 데몬 루트 해석 로직 변경(공유 계약·배포 자산 미수정) / 방식: 1-pass`
- **필수 검증 명령 (`AGENTS.md §4.7`)**:
  - `pnpm --filter @csspicker/daemon test` (Exit Code 0 — `win32.test.ts`, `wsl.test.ts`, `project-root-resolver.test.ts` 포함)
  - `pnpm --filter @csspicker/daemon typecheck` (Exit Code 0)
- **수용 기준 검증 매트릭스**:
  - `AC-1`: Step 1 Windows 실측 기록(실제 CommandLine 문자열·`_npx\<hash>\package.json` 여부) 확인.
  - `AC-2` · `AC-3` · `AC-4`: `win32.test.ts` 신규·기존 테스트 케이스 전체 통과.
  - `AC-5`: `test`·`typecheck` 통과 + UTF-8(No BOM)·순수 LF 확인.
- **실측 환경**: Step 1은 WSL2에서 `powershell.exe` interop으로 Windows 프로세스를 실행·조회해 실측할 수 있으며, 2026-12-25에 `npx serve`와 로컬 미설치 `npx vite`로 실측을 완료했다(두 경우 모두 npx 캐시 오도출 재현, `_npx\<hash>\package.json` 존재).

## 5. 리스크 · 파급
- **실측 불일치 리스크 (`D-01`, `spec.md §9 R-1`)**: 코드 판독 가정(`...\npm-cache\_npx\<hash>\node_modules\serve\build\main.js` → `...\npm-cache\_npx\<hash>`)과 실제 Windows CommandLine이 다를 수 있다. Step 1 실측을 구현보다 선행해 잘못된 정규식 도입을 방지한다.
- **정상 프로젝트 오차단 리스크 (`spec.md §5`, `§7 E-8`)**: `pnpm dev`·`npm run dev`·`npx vite`(로컬 설치)·`next dev` (`INT-20261217-193005 D-05`) 및 이름에 `npx`가 포함된 일반 프로젝트(`npx-demo`, `my_npx_app`)를 깨뜨릴 위험이 있다. 경로 세그먼트 경계 패턴과 회귀 테스트로 차단한다.
- **WSL interop 파급 (`packages/daemon/src/root/os-adapters/wsl.ts:75`)**: `createWslDaemonCwdQuery`가 `createWin32CwdQuery`를 재사용하므로 방어가 WSL interop에도 일관 적용된다. `wsl.test.ts` 전체 통과로 부작용 없음을 확인한다.
- **범위 이탈 방지**: `fromManual` 최우선 순서 불변, Linux·macOS 어댑터 및 `@csspicker/shared` 미변경, `INT-20261218-030507` `plan.md` §5 결정 근거의 기각안 `(a)` 비도입, 유사 ID `done/INT-20261218-030506`(선택자 이스케이프) 혼동 금지.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Gate 확인: Spec/Plan 최신성 일치"] --> S1["Step 1: Windows npx serve CommandLine 실측 (D-01)"]
  S1 --> D1{"실측에서 npx 캐시 오도출 재현?"}
  D1 -- "예" --> S2["Step 2: win32.ts deriveRootFromCommandLine 캐시 경로 차단"]
  D1 -- "아니오 / 패턴 상이" --> R1["실측 근거 기반 패턴 재조정 또는 범위 재판단"]
  R1 --> S2
  S2 --> S3["Step 3: win32.test.ts 실측 사례 및 경계·무회귀 테스트 추가"]
  S3 --> S4["Step 4: daemon test & typecheck 실행"]
  S4 --> C1["정합성 검증: 조건부-실행 1-pass"]
  C1 --> DONE["완료 보고 (active 유지, done 전이는 사용자 확인 후)"]
```
