# Plan: CLI dev 실행 시 프로젝트 루트 자동 고정
- Intent: [INT-20261217-230445](intent.md) | Tier: 2 | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T23:54:58+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **Tier 2 (Standard)**: `packages/cli` 단일 모듈 내 로직 추가(원자적 Step 5개, 예상 변경 2~3파일: `packages/cli/src/cli.ts`·`packages/cli/src/cli.test.ts`, 필요 시 신규 헬퍼 1파일 가능). `packages/shared`·`packages/daemon`·`packages/embed` 변경 0, DB/공개 스키마 변경 0, 브레이킹 변경 0, 배포·계약 자산 경로(`src/prompts`·`src/roles`·`src/skills`·`src/mcp`·`config/`·`scripts/`·루트 래퍼) 해당 없음, 보안·인증 변경 없음(기존 `x-csspicker-token` 헤더·`127.0.0.1` Host 재사용, 로그 비노출). 기존 `RunCliDeps` 주입 패턴과 데몬 기존 `POST /project-roots/bind` 계약을 그대로 재사용하므로 Tier 1로 보기에는 다중 지점·테스트 추가가 필요해 Tier 2로 산정한다.
- 설계 단계(`zAgent-code-planner`) 필수: Tier 2. 구현(`zAgent-code-implementer`) 필수. 테스트(`zAgent-code-tester`) 표준 확인(`pnpm --filter csspicker test`, `pnpm --filter csspicker typecheck`).

## 2. 실행 순서 (Steps)

### Step 1 — 자동 고정 호출 헬퍼 추가
- 대상: `packages/cli/src/cli.ts`(또는 `packages/cli/src/` 내 신규 kebab-case 헬퍼 파일).
- 내용: `DAEMON_HOST`(`packages/shared/src/constants.ts:2`)·`TOKEN_HEADER`(`packages/shared/src/constants.ts:12`)를 사용해 `POST http://${DAEMON_HOST}:${port}/project-roots/bind`를 `fetch`로 호출하는 함수 구현. 요청 헤더 `Content-Type: application/json`·`[TOKEN_HEADER]: token`, 본문 `{ origin, projectRoot }`. 2xx 성공/비 2xx/네트워크 예외를 구분한 결과를 반환하되 예외를 밖으로 던지지 않고 흡수한다. 실패 메시지에 토큰 원문을 넣지 않는다. `packages/cli/src/daemon.ts:199-202`의 `fetch`+`TOKEN_HEADER` 패턴을 따른다.
- 검증: `pnpm --filter csspicker typecheck`.
- 롤백: `git checkout -- <변경 파일>` (신규 파일은 삭제).

### Step 2 — `RunCliDeps` 주입 훅 연결
- 대상: `packages/cli/src/cli.ts:31-51` `RunCliDeps`, `runDev` 상단 기본값 바인딩(`packages/cli/src/cli.ts:158-166` 패턴).
- 내용: 선택 필드(예: `bindProjectRootFn?`)를 추가하고 `runDev`에서 `deps.bindProjectRootFn ?? <기본 구현>`으로 바인딩. 기존 공개 CLI 옵션·`formatHelp` 변경 없음(D-05).
- 검증: `pnpm --filter csspicker typecheck`.
- 롤백: `git checkout -- packages/cli/src/cli.ts`.

### Step 3 — `runDev` 자동 고정 호출 삽입
- 대상: `packages/cli/src/cli.ts:345` 이후·`:347` 이전(루프백 host 검증 통과 후, `CSSPicker ready:` 출력·`openBrowserFn(handle.url)` 이전).
- 내용: `origin: handle.url`, `projectRoot: targetDir`(절대화 경로, `packages/cli/src/cli.ts:168-178`)로 주입된 자동 고정 함수를 1회 호출. 실패 시 `deps.stderr.write`로 `[csspicker]` 접두사 경고 1줄만 출력하고 계속 진행(D-03, 토큰 비노출). 기존 `dry-run`·승인 거부 조기 반환(`packages/cli/src/cli.ts:251-262`), 비루프백 종료(`:328-345`), dev 시작 실패(`:315-320`) 경로는 건드리지 않아 자동 고정이 호출되지 않음을 보장한다.
- 검증: `pnpm --filter csspicker typecheck`.
- 롤백: `git checkout -- packages/cli/src/cli.ts`.

### Step 4 — CLI 단위 테스트 추가
- 대상: `packages/cli/src/cli.test.ts`(기존 `baseDeps` `:21-31`·`fakeDevHandle` `:33-45`·dev 테스트 `:143-271`·비루프백 테스트 `:462-487` 패턴 재사용).
- 내용:
  - Vite/generic(`-- <dev-command>` 포함) 경로에서 자동 고정이 1회 호출되고 `origin`·`projectRoot`가 `handle.url`·`targetDir`인지, ready 출력 전에 호출되는지 확인.
  - 기존 고정 덮어쓰기는 데몬 `set` 계약으로 커버되므로 CLI는 호출 성공 시 덮어쓰기 요청을 그대로 보내는지 확인.
  - 자동 고정 실패(400/네트워크 예외) 시 경고 1줄·`CSSPicker ready:` 출력·`openBrowserFn` 호출·반환값 `0`·토큰 미노출 확인.
  - 비루프백(`http://0.0.0.0:5173/`)·`--dry-run`·승인 거부 시 자동 고정 미호출 확인.
  - 실제 네트워크 미사용을 위해 주입 훅으로 스텁 처리.
- 검증: `pnpm --filter csspicker test`.
- 롤백: `git checkout -- packages/cli/src/cli.test.ts`.

### Step 5 — 전체 검증 및 회귀 확인
- 내용: `pnpm --filter csspicker test`, `pnpm --filter csspicker typecheck` 실행. 데몬 bind·재검증 회귀는 기존 `packages/daemon/src/routes/project-roots.test.ts:239-311` 등 기존 테스트로 확인하고 데몬·shared·embed diff 0건을 확인한다. 변경 파일 UTF-8 No BOM·순수 LF·파일 끝 개행 확인.
- 롤백: 전체 Step 역순 `git checkout -- <변경 파일>`.

## 3. Intent 태스크 매핑

| Intent 태스크 | Plan Step | 비고 |
| :--- | :--- | :--- |
| `T-01 [P2] 자동 고정 호출 헬퍼 추가` | Step 1 — 자동 고정 호출 헬퍼 추가 | `intent.md` `## 작업 (Tasks)` T-01 기준 |
| `T-02 [P2] RunCliDeps 주입 훅 연결` | Step 2 — `RunCliDeps` 주입 훅 연결 | `intent.md` `## 작업 (Tasks)` T-02 기준 |
| `T-03 [P2] runDev 자동 고정 호출 삽입` | Step 3 — `runDev` 자동 고정 호출 삽입 | `intent.md` `## 작업 (Tasks)` T-03 기준 |
| `T-04 [P2] CLI 단위 테스트 추가` | Step 4 — CLI 단위 테스트 추가 | `intent.md` `## 작업 (Tasks)` T-04 기준 |
| `T-05 [P2] 전체 검증 및 회귀 확인` | Step 5 — 전체 검증 및 회귀 확인 | `intent.md` `## 작업 (Tasks)` T-05 기준 |

## 4. 검증 계획 (DoD)

- **게이트**: `게이트: 조건부-실행 / 근거: §A 4호 Tier 2 — 미충족 저위험 조건 ③ (FR 4건 + AC 4건 = 8건 > 3건; 예상 변경 파일 2~3개·단일 모듈 packages/cli, 조건 ①·② 충족 예상) / 방식: 1-pass`
- **완료 조건 (Tier 2)**: `pnpm --filter csspicker test` 및 `pnpm --filter csspicker typecheck` 통과(Exit 0), 각 Step 검증·AC-1~AC-4 충족.
- **정적 분석**: `pnpm --filter csspicker typecheck` (`packages/cli/package.json:14-18` scripts).
- **단위·통합 테스트**: `pnpm --filter csspicker test`. 데몬 회귀는 기존 `project-roots.test.ts` 테스트로 확인(데몬 변경 0).
- **보안 확인**: 테스트 캡처 stdout/stderr에 `endpoint.token` 원문 미포함 단언.
- **범위 확인**: `git diff --stat`에서 변경 경로가 `packages/cli/` 한정, `.bak` 0건, 인코딩 UTF-8 No BOM·순수 LF.
- **정합성 게이트**: `조건부-실행` 1-pass `PASS` 또는 비차단 근거 1줄이 기재된 `PASS_WITH_NOTES` 수신 후 완료.

## 5. 리스크 · 파급

- **데몬 인증·Host 제약**: 요청은 `127.0.0.1:<port>` Host와 `x-csspicker-token` 헤더가 필요하다(`packages/daemon/src/security.ts:50-59,107-139`, `packages/daemon/src/server.ts:385-402`). `Origin` 헤더 없이 master token으로 호출해야 403/401을 피한다.
- **경로 가드 400**: 데몬 `isFallbackEligibleCwd`(`packages/daemon/src/root/cwd-root-guard.ts:20-60`)가 홈·홈 조상·파일시스템 루트·비실존 경로를 거부하므로 일부 실행에서 자동 고정이 400으로 실패할 수 있다 → D-03 경고 후 계속으로 한정, dev 중단 금지.
- **크로스 OS 경로**: Windows 네이티브·WSL↔Windows에서 CLI `targetDir` 경로 문자열이 데몬 realpath 검증과 불일치할 수 있다 → 실패는 경고 1줄로 흡수, 사용자가 수동 재고정 가능.
- **토큰 노출**: 오류 로그에 토큰이 섞이지 않도록 메시지·상태 코드만 출력하고 테스트로 단언한다.
- **범위 밖 회귀 금지**: 기존 루트 해석 우선순위·격리 규칙·`packages/shared`/`packages/daemon`/`packages/embed` 변경 금지(D-06). 폐기 대안(UI 입력란 자동 채움, `--no-pin`, CLI 전용 라우트)은 채택하지 않는다.
- **기존 항목 재검증**: 성공한 bind는 데몬 `manual.onChange` 구독→`runOnce`→`change:revalidated` 경로를 자동 트리거한다(`packages/daemon/src/root/project-root-revalidator.ts:37-90,123-125`). 데몬 동작 변경 없음.
- **테스트 격리**: 실제 데몬/네트워크 없이 `RunCliDeps` 주입으로 검증해야 하며, 기존 `cli.test.ts` 패턴을 유지한다.

## 6. 실행 흐름

```mermaid
flowchart TD
  A[csspicker / csspicker dev 실행] --> B[targetDir 절대화·검증]
  B --> C{Vite/generic/custom dev 시작}
  C --> D[ensureDaemon으로 endpoint.port·token 확보]
  D --> E[dev 3분기: generic / Vite / default generic]
  E --> F{handle.url hostname 루프백?}
  F -- 아니오 --> G[handle.close 후 formatEnvironmentFailure·return 1]
  F -- 예 --> H[자동 고정 호출: POST /project-roots/bind]
  H --> I{성공 200?}
  I -- 예 --> J[ready·script 출력]
  I -- 아니오 --> K[stderr 경고 1줄, 토큰 비노출]
  K --> J
  J --> L{--no-open?}
  L -- 아니오 --> M[openBrowserFn handle.url]
  L -- 예 --> N[waitForDevClose]
  M --> N
  N --> O[return 0]
  B -. dry-run/승인 거부 .-> X[return approval.exitCode, 자동 고정 미호출]
```
