# Spec: Windows에서 pairing-token ACL 적용 전 상속 ACE 노출 창 제거
- Intent: [INT-20261217-193006](intent.md) | Status: planned | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T19:56:00+09:00

## 1. 개요
- **문제**: Windows에서 데몬 기동 직후(~400ms) `pairing-token`이 상속 ACE 3개(`NT AUTHORITY\SYSTEM:(I)(F)`, `BUILTIN\Administrators:(I)(F)`, `<HOST>\<USER>:(I)(F)`) 상태로 존재하고, 같은 시점 `runtime.json`은 `<HOST>\<USER>:(F)` 단독, +2s 후 둘 다 사용자 F 단독이 된다. 데몬이 이미 리슨 중인데 토큰이 상속 ACL 상태인 시간 창이 있으며 `.csspicker` 디렉터리는 ACL 미적용(상속 `(OI)(CI)`)이다.
- **원인(코드 순서)**: 토큰 쓰기(`packages/daemon/src/server.ts:233`) → listen(`:416`) → runtime.json 쓰기(`:419-425`) → ACL 루프(`:428-436`, [runtime.json, pairing-token] 순 `applyOwnerOnlyAcl`). 원자적 쓰기(`packages/daemon/src/runtime-file.ts:41-61`)는 `writeFile mode 0600 → chmod → rename`이며 Windows의 chmod는 ACL을 바꾸지 않는다.
- **확정 방향(2026-12-17 미해결 질문 답변)**: ① 임시 파일에 소유자 전용 ACL 적용 후 rename(최종 경로에 상속 ACE 파일이 나타나지 않음 — 노출 창 0) ② `.csspicker` 디렉터리에도 생성·데몬 기동 시 소유자 전용 ACL 적용(디렉터리 내 다른 파일 영향 확인 포함, 이중 방어) ③ 노출 재현 생략 — 현 관측·코드 순서로 결함 확정, 대신 rename 후 최종 파일 상속 ACE 0건 Windows 테스트 + icacls 재측정을 AC로 둔다.
- **출처**: 모 intent [INT-20261211-214414](../../done/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md) T-06(결함 분리)·D-01, 대화 요청. 인계 지시: 미해결 질문 확정(완료) → 본 spec/plan → 구현 시 임시 파일 ACL(①)과 디렉터리 ACL(②)을 함께 적용.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `writePrivateFileAtomic`의 rename 직전(현 `runtime-file.ts:52`와 `:53` 사이) 임시 파일 소유자 전용 ACL 적용(win32 한정).
  - `.csspicker` 디렉터리 소유자 전용 ACL(상속 차단 + 하위 상속 `(OI)(CI)`) 적용 함수 신설 및 생성·기동 시 호출.
  - 테스트 주입을 위한 ACL deps 인자 추가, 단위 테스트 갱신·신설, `process.platform === 'win32'` 조건부 실기 테스트 신설.
  - 기존 mode 0600/0700 단정 테스트의 win32 가드(범위는 §10 Q-4).
  - Windows icacls 재측정(모 intent spec §7 E-7 수동 기동 절차 준용)과 결과 기록.
- **Out-of-scope**
  - 루트 해석 결함(INT-20261217-193005)·fixture pnpm 설치 결함(INT-20261217-193007).
  - 타 일반 사용자 노출 재현(결정 ③으로 생략).
  - POSIX(Linux/WSL/macOS) 권한 모델 변경, `packages/shared` 계약 변경, `scripts/` 수정, Windows CI 신설.
  - 이미 존재하는 다른 사용자 홈·레거시 경로 정리, `icacls` 이외 Win32 API(네이티브 애드온) 도입.

## 3. 영향 시스템 · 모듈 · 데이터
> `server.ts` 라인은 HEAD 9a948f0 기준이며, 동시 세션의 미커밋 변경으로 작업트리에서 +1/+17 드리프트가 있다(ACL·기동 순서 로직은 미변경). 그 외 라인은 HEAD 9a948f0 = 작업트리.

| 경로:라인 | 현재 사실 | 변경 |
| :--- | :--- | :--- |
| `packages/daemon/src/runtime-file.ts:12-13` | `RUNTIME_DIR_MODE = 0o700`, `PRIVATE_FILE_MODE = 0o600` | 유지 |
| `packages/daemon/src/runtime-file.ts:30-38` | `ensureRuntimeDir(homeDir, fs = nodeFsDeps)` — `:35` `fs.mkdir(dir, { recursive: true, mode: 0o700 })`, `:36` `fs.chmod(dir, 0o700)` | 유지(디렉터리 ACL 호출 위치는 §10 Q-5) |
| `packages/daemon/src/runtime-file.ts:41-61` | `writePrivateFileAtomic(homeDir, fileName, content, fs = nodeFsDeps)` — `:47` ensureRuntimeDir, `:48` target, `:49` tmp=`${fileName}.${process.pid}.tmp`, `:51` writeFile mode 0o600 flag 'w', `:52` chmod(tmp,0o600), `:53` rename(tmp,target), `:54-61` 실패 시 tmp unlink 후 rethrow | `:52`와 `:53` 사이 임시 파일 ACL 적용, ACL deps 인자 추가 |
| `packages/daemon/src/runtime-file.ts:65-81` | `writeRuntimeFile` → `:75` writePrivateFileAtomic | 간접 영향(자동 적용) |
| `packages/daemon/src/token.ts:35-47` | `:35-38` loadOrCreatePairingToken(homeDir,{fs?,rotate?}); `:40-45` rotate 아니면 기존 토큰 재사용(쓰기 없음); `:46` generatePairingToken(); `:47` writePrivateFileAtomic(homeDir, PAIRING_TOKEN_FILE_NAME, …) | 간접 영향(신규 생성 시 자동 적용). 재사용 경로는 §7 E-3 |
| `packages/daemon/src/server.ts:22` (HEAD) | import applyOwnerOnlyAcl | 유지(+ 디렉터리 ACL import, §10 Q-5) |
| `packages/daemon/src/server.ts:233,237` (HEAD) | 토큰 로드(rotate), logger.addSecret(token) | 기동 시 디렉터리 ACL·토큰 재사용 경로 ACL 배치 후보(§10 Q-5) |
| `packages/daemon/src/server.ts:416-436` (HEAD) | `:416` listenInRange, `:417` attachWsHub, `:419-425` writeRuntimeFile try(실패 시 정리 후 throw), `:428-436` ACL 루프(!ok면 `logger.warn('could not restrict file permissions; …',{command})`) | 유지(사후 재적용·경고 채널, §10 Q-1·Q-2) |
| `packages/daemon/src/file-permissions.ts:5-24` | `:5-9` ExecFileFn, `:11-15` AclDeps {execFile?, platform?, user?}, `:17-20` AclResult {ok, command?}, `:22-24` 기본 execFileSync(shell:false, stdio:'ignore') — 동기·이벤트 루프 블로킹 | 유지 |
| `packages/daemon/src/file-permissions.ts:27-53` | `:27-28` buildIcaclsCommand `icacls "<path>" /inheritance:r /grant:r "<user>:F"`; `:34` applyOwnerOnlyAcl(filePath, deps={}): AclResult; `:35-38` win32만 실행; `:39` user = deps.user ?? USERNAME ?? USER; `:40-42` 사용자 미상 {ok:false, command:'%USERNAME%'}; `:45-49` 인자 [filePath,'/inheritance:r','/grant:r',`${user}:F`]; `:51-53` 실패 시 throw 없이 {ok:false,command} | 디렉터리용 함수(또는 옵션) 신설 — `/grant:r USER:(OI)(CI)F` |
| `packages/daemon/src/root/manual-bindings.ts:82-87,90-95` | project-roots.json을 writePrivateFileAtomic으로 기록(ACL 없음), 요청 경로 persist 큐, 실패 warn 흡수 | 간접 영향(결정① 일괄 적용 시 요청 경로 동기 icacls — §10 Q-1) |
| `packages/daemon/src/runner/agent-config-store.ts:53-65,76-82` | writePrivateFileAtomic 후 `restrictAcl(path)` `:82`, 기본 applyOwnerOnlyAcl 주입 가능 | 중복 여부 §10 Q-3 |
| `packages/shared/src/constants.ts:16-19` | `:16` RUNTIME_DIR_NAME, `:17` runtime.json, `:18` project-roots.json, `:19` pairing-token (agent-config.json은 HEAD `:62`) | 변경 없음 |
| 외부 소비자 `packages/cli/src/daemon.ts:167-174`, `packages/mcp-server/src/runtime-discovery.ts:42-53` | 동일 사용자로 runtime.json·토큰 읽기 | 변경 없음(동일 사용자 F 유지로 회귀 없음) |
| 테스트 | `packages/daemon/src/file-permissions.test.ts:1-61`(`:17` darwin no-op, `:25-40` win32 인자, `:42-52` 실패, `:54-60` 사용자 미상); `packages/daemon/src/runtime-file.test.ts:24-32`(mode 검사, win32 가드 없음), `:47-78`(순서 recorder, 기대값 `:71-77`), `:80-91`(rename 실패 tmp 정리), `:130-252`(비동기 실패); `packages/daemon/src/token.test.ts:28-34`(mode 0600, win32 가드 없음); `packages/daemon/src/server.test.ts:76-80`(runtime 0600·dir 0700·token 0600, 기동 순서/ACL 호출 테스트 없음); `packages/daemon/src/runner/agent-config-store.test.ts:46-48`(`if (process.platform !== 'win32')` 가드 — 유일 선례) | 갱신·신설 |

- `.csspicker` 생성 지점은 `runtime-file.ts:35-36` 한 곳뿐이다. 내부 파일은 runtime.json·pairing-token·project-roots.json·agent-config.json 4종이며 로그·캐시는 `.csspicker`에 쓰지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (임시 파일 ACL 후 rename)**: `writePrivateFileAtomic`은 `fs.chmod(tmp, 0o600)` 이후·`fs.rename(tmp, target)` 이전에 임시 파일에 소유자 전용 ACL(`applyOwnerOnlyAcl(tmp, aclDeps)`)을 적용한다. win32 외 플랫폼은 no-op이다.
- **FR-2 (ACL deps 주입)**: `writePrivateFileAtomic`(및 필요 시 디렉터리 ACL 호출 경로)은 테스트에서 platform·execFile·user를 주입할 수 있는 선택 인자를 가진다. 기존 호출부(`token.ts:47`, `runtime-file.ts:75`, `manual-bindings.ts:82-87`, `agent-config-store.ts:76-81`)는 시그니처 변경 없이 컴파일·동작한다(기본값 사용).
- **FR-3 (ACL 실패 처리)**: 임시 파일 ACL 실패(`{ok:false}`)는 쓰기를 실패시키지 않는다(throw 금지, 현 파일 ACL 정책과 동일). 경고는 `server.ts:428-436` 사후 루프가 재시도·`logger.warn`으로 노출한다(정책 확정은 §10 Q-2).
- **FR-4 (디렉터리 소유자 전용 ACL)**: `file-permissions.ts`에 디렉터리용 소유자 전용 ACL 적용(인자 `[dirPath, '/inheritance:r', '/grant:r', `${user}:(OI)(CI)F`]`)을 신설한다. win32 외 no-op, 사용자 미상·실패 시 throw 없이 `{ok:false, command}`(수동 명령은 디렉터리용 문자열)를 반환한다.
- **FR-5 (디렉터리 ACL 호출 시점)**: 데몬 기동 시 pairing-token 쓰기·listen 이전에 `.csspicker` 디렉터리 존재를 보장하고 FR-4를 적용한다(생성 직후 포함). 실패 시 정책은 §10 Q-2, 호출 위치는 §10 Q-5.
- **FR-6 (POSIX 무회귀)**: Linux/WSL/macOS에서 `writeFile mode 0600 → chmod → rename` 순서·mode(디렉터리 0700, 파일 0600)·호출 횟수가 기존과 동일하다.
- **FR-7 (단위 테스트)**: 주입 platform `win32`에서 원자적 쓰기 순서가 `write:tmp:600 → chmod:tmp:600 → acl:tmp → rename:tmp->target`임을, ACL 실패 시에도 rename이 수행되고 throw가 없음을, 디렉터리 ACL 인자에 `(OI)(CI)F`가 포함됨을 검증한다. 주입 platform이 win32가 아니면 기존 기대값(`runtime-file.test.ts:71-77`)이 유지된다.
- **FR-8 (Windows 조건부 실기 테스트)**: `process.platform === 'win32'`에서만 실행되는 테스트(예: `it.runIf`)가 임시 홈에 `writePrivateFileAtomic`으로 파일을 쓴 뒤 `icacls <target>` 출력에 `(I)` 0건·현재 사용자 `(F)` 포함을, 디렉터리 icacls 출력에 `(I)` 0건·현재 사용자 `(OI)(CI)(F)` 포함을 단정한다.
- **FR-9 (기존 mode 테스트 win32 가드)**: mode 비트를 단정하는 기존 테스트에 `agent-config-store.test.ts:46-48` 선례와 같은 win32 가드를 추가한다(범위 §10 Q-4).
- **FR-10 (Windows icacls 재측정)**: 보존 clone `D:\e2e\csp-win`에서 모 intent spec §7 E-7 수동 기동 절차(동일 임시 `USERPROFILE`로 데몬 수동 기동)로 기동 직후(파일 생성 감지 ~400ms 이내)와 +2s 시점의 `pairing-token`·`runtime.json`·`.csspicker`·`project-roots.json`(존재 시) icacls를 기록한다. 사용자명·호스트명은 `<HOST>\<USER>`로 마스킹하고 토큰 값은 기록하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (보안 불변)**: AGENTS.md §4-6 — 페어링 토큰을 로그·stdout·커밋에 남기지 않음, `~/.csspicker/runtime.json` 권한 0600, 데몬 `127.0.0.1` 전용 바인딩 유지. ACL 경고·수동 명령에는 파일 경로만 포함한다.
- **NFR-2 (성능)**: icacls는 `execFileSync` 동기 호출로 이벤트 루프를 블로킹한다(`file-permissions.ts:22-24`). 기동 경로 추가 호출은 디렉터리 1회 + 파일 쓰기당 1회로 제한하고, 요청 경로(project-roots.json persist) 영향은 §10 Q-1에서 확정한다.
- **NFR-3 (불변 규칙 준수)**: `scripts/verify-invariants.mjs` 규칙 `no-daemon-request-sync-fs`(SYNC_FS_RE는 fs `*Sync`만 매칭)를 위반하지 않는다 — `runtime-file.ts`는 allowlist 밖이므로 fs `*Sync` 직접 사용 금지, `applyOwnerOnlyAcl` import·호출은 허용.
- **NFR-4 (패키지 경계·문법)**: `packages/daemon` 내부 변경만, `packages/shared` 무변경. `as const` 유니언·`import type`·상대 import `.js` 확장자(AGENTS.md §4-3), named export, 단위 테스트는 대상 옆 `*.test.ts`.
- **NFR-5 (환경·재현)**: 실측 기준 2026-12-17, HEAD 71a3a07, Windows 11 Home 10.0.26300 / Node v24.20.0, PowerShell 5.1 via WSL interop, clone `D:\e2e\csp-win`, 대조군 WSL Ubuntu-24.04 59/59 Pass. Windows 실기 테스트·CI는 없으므로 win32 조건부 테스트는 Windows 수동 실행으로 확인한다.

## 6. 인터페이스 · 데이터 스키마
- **확정**: 공개 계약(`@csspicker/shared` 스키마·HTTP 엔드포인트·runtime.json 필드) 변경 없음. 파일명·디렉터리명(`packages/shared/src/constants.ts:16-19`) 불변.
- **초안(구현 시 zAgent-code-planner 확정)**:
  - `writePrivateFileAtomic(homeDir, fileName, content, fs = nodeFsDeps, aclDeps: AclDeps = {}): Promise<string>` — 반환값(target 경로) 불변, 5번째 선택 인자 추가.
  - `applyOwnerOnlyDirAcl(dirPath: string, deps: AclDeps = {}): AclResult` (또는 `applyOwnerOnlyAcl(path, deps, { directory: true })` 옵션) — icacls 인자 `[dirPath, '/inheritance:r', '/grant:r', `${user}:(OI)(CI)F`]`, 수동 명령 `icacls "<dir>" /inheritance:r /grant:r "<user>:(OI)(CI)F"`.
  - 단위 테스트 recorder 기대값(win32 주입): `['mkdir:other:700','chmod:other:700','write:tmp:600','chmod:tmp:600','acl:tmp','rename:tmp->target']`.
- **용어**: "상속 ACE" = icacls 출력의 `(I)` 플래그 항목. "소유자 전용" = 상속 제거(`/inheritance:r`) + 현재 사용자 F 단독.
- **기각 접근**: 토큰·runtime 쓰기 직후(listen 이전) 최종 파일에 ACL 적용 단독안 — rename 후 ACL 전까지 최종 경로에 상속 ACE 창이 남아 결정 ①에 의해 기각.

## 7. 예외 · 엣지 케이스
- **E-1 (사용자 미상)**: `USERNAME`·`USER` 모두 없으면 `{ok:false, command:'%USERNAME%' 포함}` — 임시 파일은 상속 ACL 상태로 rename된다. 디렉터리 ACL(FR-4)이 성공했다면 상속 ACE는 사용자 단독으로 축소되며, 사후 루프가 경고한다.
- **E-2 (icacls 실패·부재)**: throw 없이 계속 진행(FR-3). rename 실패 시 기존 `:54-61` tmp unlink 후 rethrow 동작 유지.
- **E-3 (기존 토큰 재사용)**: `token.ts:40-45` rotate가 아니면 쓰기가 없어 FR-1이 적용되지 않는다. 구버전이 남긴 상속 ACL 토큰은 FR-5 디렉터리 ACL 재전파(추론) 또는 listen 이전 파일 ACL 재적용으로 보호해야 한다 — §10 Q-5.
- **E-4 (rename 시 ACL 보존)**: 동일 볼륨 rename은 파일 보안 설명자를 유지하고 `/inheritance:r`로 보호된 DACL은 대상 디렉터리 상속을 다시 받지 않는다(추론 — FR-8 실기 테스트로 확인).
- **E-5 (디렉터리 `/inheritance:r`의 하위 파일 영향)**: icacls가 디렉터리 DACL을 바꾸면 보호되지 않은 기존 하위 파일(project-roots.json 등)의 상속 ACE가 사용자 `(I)(F)` 단독으로 재전파될 것으로 추론되나 미검증 — FR-10에서 실측한다. 보호된 파일(pairing-token·runtime.json·agent-config.json)은 영향 없음(추론).
- **E-6 (임시 파일 잔존)**: 프로세스 비정상 종료로 `${fileName}.${pid}.tmp`가 남아도 ACL이 이미 적용됐거나(FR-1 이후) 디렉터리 ACL로 사용자 단독 상속이다.
- **E-7 (POSIX에서 ACL deps 주입 없음)**: 기본 platform이 win32가 아니면 icacls를 호출하지 않으며 recorder 기대값은 기존과 동일(FR-6).
- **E-8 (동시 세션 겹침)**: `server.ts`는 동시 세션 미커밋 변경과 겹친다(라인 드리프트). `root/*`·`routes/project-roots.ts`도 동시 변경 중이므로 manual-bindings 호출부는 수정하지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1**: 주입 platform `win32` 단위 테스트에서 원자적 쓰기 순서가 `write:tmp:600 → chmod:tmp:600 → acl:tmp → rename:tmp->target`이고 icacls 인자가 `[tmp, '/inheritance:r', '/grant:r', '<user>:F']`이다 (FR-1·FR-2·FR-7).
- **AC-2**: 주입 ACL이 `{ok:false}`(execFile throw 포함)여도 `writePrivateFileAtomic`은 rename을 수행하고 resolve한다 (FR-3).
- **AC-3**: 디렉터리 ACL 함수가 win32에서 `[dir, '/inheritance:r', '/grant:r', '<user>:(OI)(CI)F']`로 icacls를 호출하고, 비-win32에서 no-op `{ok:true}`, 사용자 미상·실패 시 `{ok:false, command}`를 반환한다 (FR-4).
- **AC-4**: 데몬 기동 시 디렉터리 ACL이 pairing-token 쓰기·listen 이전에 호출됨을 단위 테스트(주입 recorder) 또는 코드 순서 검토로 확인한다 (FR-5).
- **AC-5**: 비-win32에서 `runtime-file.test.ts` 순서 기대값(`:71-77` 기존 5항목)과 mode 0700/0600 단정이 그대로 통과한다 (FR-6).
- **AC-6**: `process.platform === 'win32'` 조건부 실기 테스트가 rename 후 최종 파일 icacls 출력의 `(I)` 0건·현재 사용자 `(F)` 포함, 디렉터리 `(I)` 0건·`(OI)(CI)(F)` 포함을 단정하며, 비-win32에서는 skip된다 (FR-8).
- **AC-7**: mode 비트 단정 테스트(§10 Q-4 확정 범위)가 win32 가드를 갖는다 (FR-9).
- **AC-8**: Windows icacls 재측정에서 기동 직후(~400ms)와 +2s 모두 `pairing-token`·`runtime.json`이 `<HOST>\<USER>:(F)` 단독·상속 ACE 0건, `.csspicker`가 상속 ACE 0건·`<HOST>\<USER>:(OI)(CI)(F)`이며, `project-roots.json`(존재 시) 결과가 기록된다. 토큰 값 미기록 (FR-10, NFR-1).
- **AC-9**: `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/daemon typecheck` exit 0, `pnpm lint`에서 baseline(verify-docs r4 기존 위반 2건, 타 intent) 외 신규 위반 0 (NFR-3·NFR-4).

## 9. 가정과 리스크
- **결정 기록**
  - intent D-01: 결함 3건(A 루트 해석 / 본 건 B pairing-token ACL 노출 창 / C fixture pnpm 설치 실패)을 각각 별도 intent로 분리 — 근거: 사용자 지시 / 폐기 대안: 단일 "Windows E2E 결함" intent.
  - 미해결 질문 답변(2026-12-17): ① 임시 파일 ACL 후 rename ② 디렉터리 생성·기동 시 소유자 전용 ACL(하위 파일 영향 확인) ③ 재현 생략 + AC에 Windows 테스트·icacls 재측정.
- **가정**
  - A-1: 동일 볼륨 rename은 DACL을 보존한다(E-4, AC-6으로 확인).
  - A-2: 디렉터리 `/inheritance:r` + `(OI)(CI)F` 적용 시 보호되지 않은 하위 파일은 사용자 단독 상속으로 재전파된다(E-5, 미검증 추론 — AC-8로 확인).
  - A-3: 외부 소비자(CLI·mcp-server)는 동일 사용자로 실행되므로 사용자 F 단독 ACL로 읽기 회귀가 없다.
- **리스크**
  - R-1: `writePrivateFileAtomic` 일괄 적용 시 manual-bindings 요청 경로(project-roots.json persist)에서 동기 `execFileSync(icacls)`가 실행되어 Windows 이벤트 루프를 블로킹한다(§10 Q-1).
  - R-2: Windows 실기 테스트·CI가 없어 회귀 감지가 수동 실행에 의존한다.
  - R-3: `server.ts` 동시 세션 변경과 충돌 가능 — 구현 시 작업트리 기준으로 라인 재확인.
  - R-4: 사후 ACL 루프(`server.ts:428-436`)와 agent-config-store `restrictAcl`이 중복 icacls를 유발(기능 무해, 기동 지연 증가).
- **(intent 링크 드리프트 — 모 intent done 이동)**: intent.md `## 배경 · 결정 · 참조`의 모 intent 링크가 `../../active/INT-20261211-214414-…`를 가리키나 실제 위치는 `docs/intent/done/INT-20261211-214414-windows-wsl-e2e-cross-verify/`이다. intent.md는 수정하지 않고 본 spec은 done 경로로 링크한다.
- **실측 참고**: `e2e/cross-os-matrix.md:43`(환경), `:46`(icacls 관측 ~400ms 상속 ACE 3개, +2s 단독). 모 intent spec §4 FR-5·§7 E-7·§8 AC-4, plan §2 Step 3 icacls 절차, result 잔여 리스크.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` 모 intent T-06·D-01 결함 분리 | §1 | §2 Step 0 | 일치 |
| ② 문제·영향 | `## 문제`·`## 영향 사용자 및 시스템` | §1·§3 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과`(기동 직후 상속 ACE 0·테스트·실측 확인) | §4 FR-1·4·5·8·10·§8 AC-1~8 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `- 참조:` 3줄(server·token·runtime-file·file-permissions) | §3(HEAD 9a948f0 ±0행, server 드리프트 명시) | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(§4-6·POSIX 무회귀·마스킹) | §5 NFR-1·3·4·§4 FR-6·10 | §4·§5 | 일치 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·미해결 질문 답변 3건 | §1·§9 결정 기록 | §1·§5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`(193005·193007 범위 밖, 타 사용자 노출 미확인) | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·표기·선호·기각 접근 | 미해결 질문 ①의 대안 3안, `<HOST>\<USER>` 마스킹 | §6 용어·기각 접근 | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:`·`- 환경·재현(개별):` | §1·§5 NFR-5·§4 FR-10 | §2 Step 6·§4 | 일치 |
| ⑩ 미확정·가정 | 미해결 질문(3건 확정), 노출 범위 미확인 | §9 A-1~3·R-1~4·§10 Q-1~Q-5 | §5 | 일치(조사로 Q-1~Q-5 신규 도출) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환 사실(HEAD 9a948f0)을 인용하고 `runtime-file.ts:12-13,30-38,41-61`, `file-permissions.ts:22-24,27-28,34-53`, `server.ts:233,237,416-436`(HEAD)을 작성 전 ±0행 재확인.
- **원문 보존**: `icacls "<path>" /inheritance:r /grant:r "<user>:F"`, `/grant:r USER:(OI)(CI)F`, `NT AUTHORITY\SYSTEM:(I)(F)`, `BUILTIN\Administrators:(I)(F)`, `<HOST>\<USER>:(I)(F)`, ~400ms, +2s, `0o700`, `0o600`, `${fileName}.${process.pid}.tmp`, `['mkdir:other:700','chmod:other:700','write:tmp:600','chmod:tmp:600','rename:tmp->target']`, HEAD 71a3a07·9a948f0, Windows 11 Home 10.0.26300, Node v24.20.0, PowerShell 5.1, `D:\e2e\csp-win`, WSL Ubuntu-24.04 59/59 Pass 원문 보존.
- **새 세션 모의 독해 판정**: 통과(조건부) — spec §3·§4·§6과 plan §2만으로 임시 파일 ACL·디렉터리 ACL·테스트·재측정을 수행할 수 있으나, ACL 적용 위치(Q-1)·실패 정책(Q-2)·기동 시 호출 위치(Q-5)는 §10 확정 후 착수.

## 10. 미해결 질문 (Open questions)
- [x] Q-1 ACL 적용 위치: (A) `writePrivateFileAtomic` 내부 일괄 — 모든 비밀 파일(project-roots.json 포함) 보호, 단 manual-bindings 요청 경로에서 동기 icacls 실행 / (B) 호출부 옵션 플래그로 token·runtime(+agent-config)만 적용 — 요청 경로 블로킹 없음, 단 project-roots.json은 디렉터리 ACL 상속에만 의존. 권장: (A) — 결정 ①의 "원자적 쓰기에서 rename 전 적용" 문언과 일치하고 비밀 파일 보호가 균일하며, project-roots.json persist는 사용자 조작 시에만 발생하는 저빈도 경로이고 win32 외 no-op이다(블로킹 비용은 R-1로 수용, 문제 시 비동기화는 후속 intent). → 답변: (A) `writePrivateFileAtomic` 내부 일괄 — rename 직전 ACL 적용으로 모든 비밀 파일(project-roots.json 포함) 균일 보호, 요청 경로 동기 icacls 비용은 R-1로 수용 (2026-12-17)
- [x] Q-2 ACL 실패 시 정책(파일·디렉터리): (A) warn 후 계속(현행 파일 ACL 정책과 동일, `server.ts:428-436` 사후 루프가 재시도·경고) / (B) 기동 실패(fail-closed). 권장: (A) — `USERNAME` 미설정·icacls 부재 환경에서 데몬 사용 불능을 피하고, 관측 범위(SYSTEM·Administrators·사용자)에서 타 일반 사용자 노출이 미확인이므로 경고 + 수동 명령 안내로 충분. → 답변: (A) warn 후 계속 — 현행 파일 ACL 정책과 동일하게 경고·수동 명령 안내, 데몬 기동은 유지 (2026-12-17)
- [x] Q-3 agent-config.json 사후 `restrictAcl`(`agent-config-store.ts:82`) 처리: (A) 유지 — 멱등·최소 diff, icacls 1회 중복 / (B) 제거 — 중복 제거, agent-config-store·테스트 수정 필요. 권장: (A) — 최소 변경 원칙, Q-1이 (B)로 확정되면 그대로 필요. → 답변: (A) 유지 — 멱등·최소 diff, icacls 1회 중복 수용 (2026-12-17)
- [x] Q-4 기존 mode 0600/0700 단정 테스트의 win32 가드 범위: (A) mode 단정 3곳(`runtime-file.test.ts:24-32`, `token.test.ts:28-34`, `server.test.ts:76-80`)에만 `agent-config-store.test.ts:46-48` 선례 가드 추가 / (B) daemon 테스트 전수 점검 후 일괄 / (C) 가드 미추가. 권장: (A) — win32 실행 시 실패가 확실한 단정만 최소 범위로 가드하고 POSIX 검증 강도는 유지. → 답변: (A) mode 단정 3곳만 — `agent-config-store.test.ts` 선례 가드를 3곳에만 추가, POSIX 검증 강도 유지 (2026-12-17)
- [x] Q-5 기동 시 디렉터리 ACL·기존 토큰 재사용 경로의 호출 위치: (A) `server.ts`에서 `loadOrCreatePairingToken` 직전에 `ensureRuntimeDir` + 디렉터리 ACL 1회, 직후 pairing-token 파일 ACL 1회(listen 이전), 기존 `:428-436` 루프 유지 / (B) `ensureRuntimeDir` 내부에서 디렉터리 ACL 적용 — 생성·기동 모두 커버되나 모든 쓰기마다 icacls 실행 / (C) 디렉터리 ACL만 기동 시 적용하고 재사용 토큰은 재전파(A-2)에 의존. 권장: (A) — 기동 1회로 비용을 제한하고 E-3(구버전이 남긴 상속 ACL 토큰)을 listen 이전에 확실히 닫으며, 재전파 추론(A-2)에 의존하지 않는다. → 답변: (A) `server.ts`에서 listen 전 1회 — `loadOrCreatePairingToken` 직전 `ensureRuntimeDir` + 디렉터리 ACL, 직후 pairing-token 파일 ACL, 기존 사후 루프 유지 (2026-12-17)
