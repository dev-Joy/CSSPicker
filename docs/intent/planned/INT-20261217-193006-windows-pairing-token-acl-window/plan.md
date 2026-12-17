# Plan: Windows에서 pairing-token ACL 적용 전 상속 ACE 노출 창 제거
- Intent: [INT-20261217-193006](intent.md) | Tier: 2 | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T19:56:00+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 단일 패키지(`packages/daemon`) 내 다중 파일(`runtime-file.ts`·`file-permissions.ts`·`server.ts` + 테스트 3~5개) 보안 수정, 공개 계약(`@csspicker/shared`·HTTP·runtime.json 필드) 변경 없음, 구조 개편·마이그레이션 없음.
- 교차 검증: zAgent-code-planner가 §10 Q-1~Q-5 확정 결과로 재산정, zAgent-code-tester가 실제 diff로 교차 검증(모듈 확산 시 상향).
- 하드 게이트 후보: 아니오(`packages/daemon/src/*`는 `[배포·계약 자산 경로]` 비해당, `scripts/` 수정 불요). 단 보안 신호로 §4 `필수(하드)`.

## 2. 실행 순서 (Steps)
- **Step 0 — 착수 전 확인** (spec §1·§10)
  - spec §10 Q-1~Q-5 확정 여부 확인(미확정 시 착수 금지). `git status --short -- packages/daemon`으로 동시 세션 변경(`server.ts`·`root/*`·`routes/project-roots.ts`) 확인 후 작업트리 기준 라인 재확인(spec §3 `server.ts`는 HEAD 9a948f0 기준).
  - baseline: `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/daemon typecheck`, `pnpm lint`(verify-docs r4 기존 위반 2건 — 타 intent `INT-20261217-182318` 문서, 본 diff 밖) 결과 기록.
  - 검증: baseline 기록. 롤백: 해당 없음(쓰기 0).
- **Step 1 — 디렉터리 ACL 함수** (FR-4, AC-3)
  - `packages/daemon/src/file-permissions.ts`에 디렉터리용 소유자 전용 ACL(인자 `[dirPath, '/inheritance:r', '/grant:r', `${user}:(OI)(CI)F`]`, 수동 명령 `icacls "<dir>" /inheritance:r /grant:r "<user>:(OI)(CI)F"`) 추가. 기존 `applyOwnerOnlyAcl` 동작 불변.
  - `file-permissions.test.ts`에 win32 인자·비-win32 no-op·실패·사용자 미상 케이스 추가(`:17`, `:25-40`, `:42-52`, `:54-60` 패턴 준용).
  - 검증: `pnpm --filter @csspicker/daemon test`. 롤백: `git checkout -- packages/daemon/src/file-permissions.ts packages/daemon/src/file-permissions.test.ts`.
- **Step 2 — 임시 파일 ACL 후 rename** (FR-1·FR-2·FR-3·FR-6, AC-1·AC-2·AC-5)
  - `runtime-file.ts` `writePrivateFileAtomic`에 선택 인자 `aclDeps: AclDeps = {}` 추가, `:52` chmod 이후·`:53` rename 이전에 `applyOwnerOnlyAcl(tmp, aclDeps)` 호출(실패 무시, throw 금지). fs `*Sync` 직접 사용 금지(NFR-3). Q-1이 (B)면 옵션 플래그로 적용 대상 한정.
  - `runtime-file.test.ts` `:47-78` recorder에 win32 주입 케이스(`acl:tmp` 포함 6항목) 추가, 비-win32 기대값 `:71-77` 유지, ACL 실패 시 rename·resolve 케이스 추가.
  - 검증: `pnpm --filter @csspicker/daemon test`·`typecheck`. 롤백: `git checkout -- packages/daemon/src/runtime-file.ts packages/daemon/src/runtime-file.test.ts`.
- **Step 3 — 기동 시 디렉터리 ACL·토큰 재사용 경로** (FR-5, AC-4, spec §7 E-3)
  - Q-5 확정안대로 `server.ts`에 배치(권장 (A): `loadOrCreatePairingToken` 직전 `ensureRuntimeDir` + 디렉터리 ACL, 직후 pairing-token 파일 ACL, 모두 listen 이전). 실패 처리는 Q-2 확정안(권장: `logger.warn` + command, 토큰 값 미포함). 기존 `:428-436` 루프 유지.
  - 기동 순서 검증 테스트(주입 recorder) 추가 또는 불가 시 코드 순서 검토 결과 기록.
  - 검증: `pnpm --filter @csspicker/daemon test`. 롤백: `git checkout -- packages/daemon/src/server.ts`(동시 세션 변경 보존 위해 본 Step hunk만 되돌림 — `git restore -p`).
- **Step 4 — 테스트 win32 가드 및 조건부 실기 테스트** (FR-8·FR-9, AC-6·AC-7)
  - Q-4 확정 범위에 `if (process.platform !== 'win32')` 가드(`agent-config-store.test.ts:46-48` 선례) 추가.
  - `process.platform === 'win32'` 조건부(`it.runIf`) 실기 테스트 신설: 임시 홈에 `writePrivateFileAtomic` 후 `icacls` 출력 `(I)` 0건·사용자 `(F)`, 디렉터리 `(I)` 0건·`(OI)(CI)(F)` 단정. 비-win32 skip 확인.
  - 검증: `pnpm --filter @csspicker/daemon test`(비-win32에서 skip 표시). 롤백: 해당 테스트 파일 `git checkout --`.
- **Step 5 — 정적·전체 검증** (AC-9)
  - `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/daemon typecheck`, `pnpm lint`(baseline 외 신규 위반 0, `lint:invariants` `no-daemon-request-sync-fs` 통과).
  - 실패 시 원인 보고 후 Step 1~4 루프(합산 3회 상한).
- **Step 6 — Windows 실기·icacls 재측정** (FR-8·FR-10, AC-6·AC-8)
  - 보존 clone `D:\e2e\csp-win`에 변경 반영 → PowerShell 5.1 via WSL interop에서 `pnpm --filter @csspicker/daemon test`(win32 실기 테스트 실행 확인).
  - 모 intent spec §7 E-7 수동 기동 절차(동일 임시 `USERPROFILE`로 데몬 수동 기동)로 기동 직후(~400ms)·+2s 시점 `icacls` on `.csspicker`·`pairing-token`·`runtime.json`·`project-roots.json`(존재 시) 기록. `<HOST>\<USER>` 마스킹, 토큰 값 미기록.
  - 장비 미가용 시: `미수행(사유: Windows 장비 미가용)`으로 보고하고 done 전이 보류(HITL).
  - 롤백: 해당 없음(측정만).

## 3. Intent 태스크 매핑
- intent `T-01 [P1] (착수 시 분해 예정)` → 착수 시 아래로 분해 권장:
  - Step 1 → 디렉터리 ACL 함수·테스트
  - Step 2 → 임시 파일 ACL 후 rename·테스트
  - Step 3 → 기동 시 디렉터리 ACL·토큰 재사용 경로 ACL
  - Step 4 → win32 가드·조건부 실기 테스트
  - Step 5~6 → 검증·Windows icacls 재측정·기록
- 인계 지시(intent `- 인계 지시:`) ①·② 완료 상태, 다음은 spec §10 Q-1~Q-5 확정 → 구현 착수(사용자 명시 지시 후).

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ④ 보안(pairing-token ACL) / 방식: 2-pass
- `pnpm --filter @csspicker/daemon test` exit 0 (AC-1~AC-7, 비-win32에서 win32 실기 테스트 skip)
- `pnpm --filter @csspicker/daemon typecheck` exit 0
- `pnpm lint` — baseline(verify-docs r4 기존 위반 2건, 타 intent 문서) 외 신규 위반 0, `lint:invariants` 통과
- `packages/shared` 무변경이므로 루트 `pnpm test`·`pnpm typecheck`는 선택(AGENTS.md §4-7)
- Windows: win32 조건부 실기 테스트 Pass + icacls 재측정(AC-8) 결과를 result.md에 기록(마스킹·토큰 미기록), 권장: `e2e/cross-os-matrix.md:46` icacls 관측 줄에 재측정 결과 주석 추가
- 정합성: zAgent-conformance-reviewer 2-pass(1차 순방향 → 2차 반증 전용) `PASS` 또는 근거 있는 `PASS_WITH_NOTES`

## 5. 리스크 · 파급
- R-1 요청 경로 동기 icacls(Q-1 (A) 채택 시): Windows에서 project-roots.json persist 중 이벤트 루프 블로킹 — 저빈도 경로로 수용, 지연이 관측되면 후속 intent로 비동기화.
- R-2 Windows CI 부재: 실기 검증은 Step 6 수동 실행에 의존 — 장비 미가용 시 done 보류.
- R-3 동시 세션 충돌: `server.ts`(라인 +1/+17 드리프트)·`root/*`·`routes/project-roots.ts` 동시 변경 중 — Step 3은 hunk 단위로 최소 수정, manual-bindings 호출부 무수정.
- R-4 디렉터리 `/inheritance:r` 하위 파일 영향(spec A-2, 미검증 추론): project-roots.json 등 보호되지 않은 파일의 상속 재전파 동작을 Step 6에서 실측.
- R-5 rename DACL 보존(spec A-1): win32 실기 테스트로 확인, 실패 시 rename 후 최종 파일 ACL 재적용으로 보강(설계 회귀).
- 파급: 외부 소비자(`packages/cli/src/daemon.ts:167-174`, `packages/mcp-server/src/runtime-discovery.ts:42-53`)는 동일 사용자 읽기로 영향 없음. POSIX 동작 불변(FR-6). 범위 밖: INT-20261217-193005·INT-20261217-193007, 타 사용자 노출 재현.
- 결정 반영: 결정 ①(임시 파일 ACL 후 rename)·②(디렉터리 ACL)·③(재현 생략, AC로 대체), intent D-01(결함별 분리).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 0 착수 확인: spec §10 Q-1~Q-5 확정·baseline] -->|미확정| Z[(대기)]
  A -->|확정| B[Step 1 디렉터리 ACL 함수 + 테스트]
  B --> C[Step 2 writePrivateFileAtomic: chmod → ACL tmp → rename]
  C --> D[Step 3 server 기동: 디렉터리 ACL·토큰 ACL을 listen 이전 배치]
  D --> E[Step 4 win32 가드 + it.runIf win32 실기 테스트]
  E --> F[Step 5 daemon test·typecheck·lint]
  F -->|실패| C
  F -->|통과| G[Step 6 D:\e2e\csp-win 실기 테스트 + icacls 재측정]
  G -->|장비 미가용| H[미수행 보고·done 보류]
  G -->|상속 ACE 0건| I[정합성 2-pass → result.md]
```
