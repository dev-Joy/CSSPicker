# Spec: 페이지 유래 절대경로 힌트로 projectRoot 조작 가능 — 경로 위조 방어 보강
- Intent: [INT-20261206-011544](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T14:55:00+09:00

## 1. 개요
- 원 요구: 보안 점검(2026-12-06) 항목 2 "파일 경로 위조"가 '부분' 판정 → 별도 intent로 분리 합의(intent `- 원 요구:` 2줄, D-01).
- 문제 요지: 페이지(React 디버그 정보)가 보낸 절대경로 힌트가 데몬 `projectRoot` 결정에 최우선 적용되고(`project-root-resolver.ts:195`), 격리 필터는 상위 루트 포함을 허용하며(`workspace-isolation-filter.ts:147`), 루트 밖 경로는 경고만 붙은 채 원본 절대경로로 MCP까지 전달된다(`change-pipeline.ts:221`). 결과적으로 에이전트가 프로젝트 밖 파일(예: `~/.ssh/config`)을 편집 대상으로 받을 수 있다.
- 목표: ① `projectRoot`는 신뢰 소스(dev 서버 포트 cwd 조회 → workspace cross-check)로 결정하고 페이지 힌트는 포트 cwd 루트 내부일 때만 채택(D-03), ② 격리 필터는 `projectRoot`가 `workspaceRoot`와 같거나 하위일 때만 포함, ③ 루트 밖 경로 항목은 MCP 응답·선점에서 제외(§6.3 확정), ④ 공격 시나리오 재현 테스트로 회귀 방지.
- 우선순위·순서: P1, INT-20261206-005538(styleRequest)보다 먼저 구현·완료한다(D-02).
- 인계: 착수 시 공격 시나리오 재현 테스트(실패 확인)를 먼저 작성한 뒤 resolver → 격리 필터 → MCP 노출 차단 순으로 수정한다(intent `- 인계 지시:`).

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `packages/daemon/src/root/project-root-resolver.ts` 우선순위 재정렬·힌트 채택 조건(FR-1~FR-3).
  - `packages/daemon/src/isolation/workspace-isolation-filter.ts` 상위 루트 포함 규칙 제거·루트 밖 항목 제외·보조 필드(`componentChain[].file`·`rawFile`) strip/redact(FR-4·FR-5, D-05).
  - `packages/extension/components/QueueItemRow.tsx`에 `verification.reason === 'path-outside-project-root'` 기반 "루트 밖 경로 — MCP 전달 차단됨(Undo로 정리)" 안내 표시(소형 UI 태스크 편입, FR-8, D-04).
  - 위 모듈들과 `change-pipeline.ts`의 단위 테스트 갱신·공격 시나리오 재현 테스트 신설(FR-6).
  - core-contract 행동 기술 동기화: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.6.1(평가 우선순위)·§6.6.5(격리 필터 1·3항) 문구 갱신(FR-7, 스키마 변경 아님) 및 `INT-20261204-014558` E-9 계약·`INT-20261206-130548` 큐 DoS 방어(TTL/우선 축출) 연계(FR-5·§6.3).
- **Out-of-scope**
  - Origin·Host·토큰 인증, 렌더링 이스케이프(이미 보호됨 — `security.ts:36`·`:42-43`·`:65-68`, `server.ts:237-249`, `ws-hub.ts:63-76`, `port-allocator.ts:29`, shared `constants.ts:2` DAEMON_HOST; extension innerHTML 계열 0건). 변경 없음.
  - `extensionIds` 기본 null(`server.ts:158`) 시 임의 확장 Origin 통과(토큰 필요) — 참고 기록만.
  - `packages/shared` 스키마·코드 목록 변경(§6.4 판단 근거), `packages/mcp-server` 변경(`daemon-client.ts`는 workspaceRoot 전달만 — 수정 불필요).
  - Extension UI 전면 개편(단, `QueueItemRow.tsx` 차단 항목 안내 소형 UI는 In-scope FR-8로 편입), INT-20261206-005538(styleRequest) 구현.

## 3. 영향 시스템 · 모듈 · 데이터
> 모든 `경로:라인`은 2026-12-06 작성 시점에 실제 파일에서 ±0행 재확인했다(드리프트 정정 1건 — 아래 `daemon-client.ts` 줄 주석).

| 경로:라인 | 확인한 사실 | 본 spec 관련 |
| :--- | :--- | :--- |
| `packages/daemon/src/root/project-root-resolver.ts:195` | `fromAbsoluteHints(input.absolutePathHints ?? []) ??` — 힌트가 포트 cwd(`:196`)·cross-check(`:197`)보다 먼저 평가 | FR-1 |
| `packages/daemon/src/root/project-root-resolver.ts:114-131` | `fromAbsoluteHints` — 실존 힌트를 realpath 후 `findWorkspaceRoot`로 상향 탐색해 `absolute-path-walkup` 확정 | FR-2 |
| `packages/daemon/src/root/project-root-resolver.ts:134-155` | `fromPortQuery` — 포트 cwd realpath → `findWorkspaceRoot`, originKey 단위 TTL 캐시 | FR-1·FR-2 |
| `packages/daemon/src/root/project-root-resolver.ts:157-176` | `fromWorkspaceCrossCheck` — `relativePath` 단일 후보일 때만 확정(우선순위 최하) | FR-3 |
| `packages/daemon/src/root/workspace-root.ts:46-83` | 상향 탐색: `pnpm-workspace.yaml` → `package.json` workspaces → `.git`(발견 시 중단) → 최근접 `package.json` | 공격 전제(홈 `.git`) |
| `packages/daemon/src/isolation/workspace-isolation-filter.ts:147` | `if (isWithinRoot(projectRoot, root) \|\| isWithinRoot(root, projectRoot))` — 상위 루트 포함 | FR-4 |
| `packages/daemon/src/isolation/workspace-isolation-filter.ts:60-80` | `normalizeWorkspaceRoot` — 상대경로 거부, realpath 디렉터리만 | 불변 |
| `packages/daemon/src/isolation/workspace-isolation-filter.ts:130-135` | workspaceRoot 미지정 시 전체 반환 + `workspace-root-not-provided` 경고 | FR-5 |
| `packages/daemon/src/path/path-candidates.ts:31-38` | `isWithinRoot(realPath, realRoot)` — 첫 인자가 둘째 인자와 같거나 하위면 true | FR-4 판정식 |
| `packages/daemon/src/path/path-candidates.ts:122-129` | `existingRealpathWithin` — 후보 realpath가 루트 내부일 때만(보호됨) | 불변 |
| `packages/daemon/src/pipeline/change-pipeline.ts:221` | `: normalized.path` — 단일 후보·비보호가 아니면 원본(절대)경로를 `location.file`에 유지 | FR-5 |
| `packages/daemon/src/pipeline/change-pipeline.ts:383-385` | `judgeProtection` 결과 `protected` 시 `PROTECTED_AREA_WARNING` 경고만 부착 | FR-5 |
| `packages/daemon/src/pipeline/change-pipeline.ts:396-399` | 후보 0건 + (`..` 포함 또는 protected) → `reason = 'path-outside-project-root'` | FR-5 판정 키 |
| `packages/daemon/src/pipeline/change-pipeline.ts:286-289` | `stripDefinitionLocation` — Extension 값 폐기(보호됨) | 불변 |
| `packages/daemon/src/pipeline/change-pipeline.ts:362` | `reverseMap(resolution, target.location, local)` — 소스맵 루프백 한정(보호됨) | 불변 |
| `packages/daemon/src/path/bundler-path-normalizer.ts:74-90` | HTTP URL 정규화, `:81` `safeDecode(url.pathname)`, `:85-86` `/@fs/` 접두 → 절대경로 분류 | 힌트 유입 경로 |
| `packages/daemon/src/routes/changes.ts:46-47` | `pipeline.process(item)` → `store.add(changes)` — 거부 분기 없음 | 저장은 유지(§6.3) |
| `packages/daemon/src/routes/changes.ts:64`·`:92` | 선점·조회 모두 `isolation.apply(..., workspaceRoot)` 경유 | FR-5 적용 지점 |
| `packages/shared/src/schemas/mcp.ts:9` | `workspaceRoot: z.string().optional()` | 변경 없음 |
| `packages/shared/src/schemas/verification.ts:6`·`:9` | `'absolute-path-walkup'`·`'workspace-root-cross-check'` source 값 실존 | 재사용 |
| `packages/shared/src/schemas/codes.ts:14` | `'path-outside-project-root'` reason 값 실존 | 재사용 |
| `packages/mcp-server/src/daemon-client.ts:264` | `if (args.workspaceRoot !== undefined) {` — 실제 전달 대입은 다음 줄 `:265` `query.set('workspaceRoot', args.workspaceRoot)` (intent 참조 `:264` "그대로 전달"을 ±0 재확인 후 정정 기록) | 변경 없음 |
| `packages/daemon/src/root/project-root-resolver.test.ts:37` | 기존 테스트 `priority: manual > absolute walkup > port cwd > workspaceRoot cross-check` | FR-1로 기대값 변경 |
| `packages/daemon/src/isolation/workspace-isolation-filter.test.ts:100` | 기존 테스트 `includes confirmed items with the same or nested projectRoot ...` | FR-4로 기대값 변경 |
| `packages/extension/components/QueueItemRow.tsx` | 사이드패널 큐 행 렌더링 컴포넌트(`verification.reason` 안내 미표시) | FR-8(`path-outside-project-root` 안내 표시) |

- 데이터: `PendingChange`(`reactTarget.location.file`·`rawFile`, `verification.projectRoot`·`reason`·`rootResolutionSource`) — 필드 추가·삭제 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (우선순위 재정렬)**: `resolve()`의 평가 순서를 `수동 바인딩 > 포트 리스닝 프로세스 cwd(힌트 정밀화 포함, FR-2) > workspaceRoot 교차 확인 > unresolved`로 바꾼다(`project-root-resolver.ts:195` 변경). 비로컬 Origin은 기존대로 수동 바인딩만(E-07).
- **FR-2 (힌트 채택 조건 — 포트 cwd 일치 시에만, D-03)**: 포트 cwd 루트 `R`이 확정된 경우에만 절대경로 힌트를 본다. 힌트 realpath가 `isWithinRoot(hintReal, R)`이고 그 `findWorkspaceRoot` 결과 `H`가 `isWithinRoot(H, R)`이면 `projectRoot = H`(`source: 'absolute-path-walkup'`), 그 외(루트 밖·실존 안 함·탐색 실패)는 힌트를 무시하고 `projectRoot = R`(`source`는 포트 조회 결과값)로 확정한다. 힌트가 `R` 밖으로 루트를 넓히는 경우는 0건이어야 한다.
- **FR-3 (cwd 조회 불가 환경)**: 포트 cwd 결과가 null(조회 실패·마커 없음)이면 힌트를 루트 결정에 사용하지 않고 `fromWorkspaceCrossCheck`로 대체하며, 그마저 실패하면 `unresolved`. 미확정 항목은 MCP 조회 시 기존 `crossConfirm`(workspaceRoot 하위 실존 + 앵커 재검증)으로만 확정된다.
- **FR-4 (격리 필터 상위 루트 포함 제거)**: `projectRoot` 확정 항목은 `isWithinRoot(projectRoot, root)`(같거나 하위)일 때만 포함한다(`workspace-isolation-filter.ts:147`의 `|| isWithinRoot(root, projectRoot)` 제거).
- **FR-5 (루트 밖 경로 항목 MCP 노출 차단 및 보조 필드 strip/redact — §6.3·D-05 확정안)**: `isolation.apply`는 workspaceRoot 지정·미지정 두 분기 모두에서 다음 규칙을 적용한다 — ① **항목 전체 제외**: (a) `verification.reason === 'path-outside-project-root'`, (b) 확정 항목 중 `location.file`이 절대경로이고 `verification.projectRoot` 밖인 항목, (c) workspaceRoot 미지정 분기의 미확정 항목 중 `location.file`이 절대경로인 항목. ② **보조 필드 strip/redact(D-05)**: `location.file`은 정상(루트 내부)이나 `componentChain[].file`·`rawFile` 등 보조 필드에만 루트 밖 절대경로(모노레포/pnpm 스토어/외부 패키지 조상 등)가 섞인 경우 항목 전체를 차단하지 않고 **해당 보조 필드의 루트 밖 경로만 strip/redact**한 사본을 MCP 응답에 포함한다. 결과적으로 MCP 응답 직렬화 본문 전체(`location.file`·`rawFile`·`componentChain[].file` 포함)에 루트 밖 원본 절대경로가 포함되지 않으면서도 정상 항목 오탐 차단을 방지한다. 제외 항목은 스토어에서 삭제하지 않되(Extension 표시·Undo `DELETE /changes/:id` 정리 유지), 스토어 `pending` 영구 방치·큐 상한(1000개) 영구 점유(큐 DoS)를 막기 위해 `QueueItemRow.tsx` 안내 표시(FR-8)와 `INT-20261206-130548`의 짧은 TTL(예: 10분) 자동 정리 또는 큐 상한 도달 시 우선 축출(evict)을 연계한다(D-04). 조회(`GET /changes/pending`)·선점(`POST /changes/claim`) 동일 적용(`routes/changes.ts:64`·`:92`).
- **FR-6 (공격 시나리오 재현 테스트)**: 메모리 fs/fake cwdQuery로 다음을 재현한다 — 홈 `/Users/v`에 `.git`(및 `package.json`) 존재, 포트 cwd = `/Users/v/proj`(자체 `.git`), 페이지 힌트 `file:///Users/v/.ssh/config`. 수정 전 실패(projectRoot가 `/Users/v`), 수정 후 AC-1~AC-4 통과. cwd 조회 불가 변형(cwdQuery → null)도 포함한다.
- **FR-7 (행동 기술 동기화)**: core-contract spec §6.6.1 평가 우선순위 문구와 §6.6.5 1항(포함 관계)·3항(미지정 시 제외 규칙)을 FR-1~FR-5에 맞춰 코드 수정 전에 갱신한다(shared 스키마 변경 0건 — §6.4). 또한 `INT-20261204-014558` E-9 계약(`path-outside-project-root` 데몬 사전 차단 + 스킬 판정 #2 방어적 유지)과의 정합을 유지한다(D-04).
- **FR-8 (사이드패널 차단 항목 안내 UI — D-04)**: `packages/extension/components/QueueItemRow.tsx`에서 `verification.reason === 'path-outside-project-root'`인 항목에 `"루트 밖 경로 — MCP 전달 차단됨(Undo로 정리)"` 안내를 표시한다(POST 응답의 `verification.reason` 보존 활용).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1**: AGENTS.md §4.6 보안 불변 규칙 유지 — `127.0.0.1` 바인딩, 페어링 토큰 비노출, `~/.csspicker/runtime.json` `0600`.
- **NFR-2**: 데몬 작업 디렉터리(cwd)는 어떤 단계에서도 사용하지 않는다(기존 NFR-03, `project-root-resolver.ts` 상단 주석).
- **NFR-3**: 신규 의존성 0건, Node 내장 모듈만. `packages/shared` 런타임 의존성 불변(zod 외 없음).
- **NFR-4**: 크래시 금지 — 힌트 realpath·stat 예외는 힌트 무시로 처리한다.
- **NFR-5**: 포트 cwd 조회 캐시(originKey 단위 TTL)는 유지하며 힌트 판정은 캐시된 `R`에 대해 매 요청 수행한다(힌트별 결과 캐시 금지 — 힌트가 캐시 키를 오염시키지 않도록).
- **NFR-6**: 인코딩 UTF-8 No BOM·LF, 2-space(AGENTS.md §2). TS 규약 §4.3(`as const`·`import type`·`.js` 확장자) 준수.
- **NFR-7 (OS 대소문자·경로 정규화)**: Windows/macOS 대소문자 비구분 파일시스템(`C:\Users\V\proj` vs `c:\users\v\proj`, `/Users/V/proj` vs `/users/v/proj`)과 UNC(`\\wsl$\...`, `\\server\share\...`)/WSL 경로(`/mnt/c/...`)에서 `isWithinRoot`가 대소문자·구분자·드라이브 문자 차이로 오판(정상 경로 거부 또는 루트 밖 허용)하지 않도록 정규화 및 경계 테스트로 검증한다.
- **환경·재현**: 실제 공격 재현 미수행(intent `- 환경·재현:`) — 착수 시 홈 디렉터리 `.git` 조건 재현 테스트(FR-6)로 대체한다. 실제 홈 디렉터리는 사용하지 않고 메모리 fs/임시 디렉터리만 사용한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 resolver 결정 알고리즘 — [확정: D-03]
```text
resolve(input):
  originKey 없음 → unresolved(non-local-origin)
  manual 있음 → manual-binding
  port 없음(비루프백) → unresolved(non-local-origin)
  R = fromPortQuery(originKey, port)          // 캐시 유지
  if R:
    for hint in absolutePathHints:
      real = realpath(hint)  (실존·절대경로·예외 시 skip)
      if !isWithinRoot(real, R.projectRoot): skip
      H = findWorkspaceRoot(real)
      if H && isWithinRoot(H, R.projectRoot): return { projectRoot: H, source: 'absolute-path-walkup' }
    return R
  return fromWorkspaceCrossCheck(workspaceRoot, relativePath) ?? unresolved
```
- `ProjectRootResolveInput`·`ProjectRootResolution` 타입 시그니처 불변. `fromAbsoluteHints`는 기준 루트 인자를 받도록 내부 변경한다.
- 폐기 대안: 힌트 완전 제거(cwd 조회 실패 환경에서 기능 상실 — D-03 폐기 대안), 힌트 우선 유지 후 사후 검증(우선순위 역전 잔존).

### 6.2 격리 필터 포함 규칙 — [확정]
- 확정 항목: `isWithinRoot(change.verification.projectRoot, root)`만 포함.
- 미확정 항목: 기존 `crossConfirm` 유지(하위 실존 + 앵커 `exact`/`anchored`).

### 6.3 루트 밖 경로 항목 처리 — [확정: 권장안 A "MCP 노출 차단" + D-05 보조 필드 strip/redact]
- **채택 A (차단 + D-05 정교화)**: ① `location.file`이 루트 밖이거나 `verification.reason === 'path-outside-project-root'`(FR-5 ① (a)~(c))이면 항목 전체를 `isolation.apply` 결과에서 제외한다. ② 반면 `location.file`은 정상(루트 내부)이고 `componentChain[].file`·`rawFile` 등 보조 필드에만 루트 밖 절대경로(모노레포/pnpm 스토어/외부 패키지 조상)가 섞인 경우에는 항목을 차단하지 않고 **해당 보조 필드의 루트 밖 경로만 strip/redact**한 사본을 반환한다(D-05). 근거: ① 기존 reason 값 `'path-outside-project-root'`(`codes.ts:14`)와 기존 필터 지점(`routes/changes.ts:64`·`:92`)만으로 구현 가능해 shared 계약 변경 0건, ② 에이전트에게 루트 밖 원본 절대경로가 도달할 경로가 사라져 프롬프트 인젝션·오편집 여지 0, ③ 모노레포·외부 패키지 조상이 포함된 정상 항목의 오탐 차단을 방지.
- **기각 B (location.file 마스킹 + 편집 금지 표시)**: 편집 금지 플래그 신설이 `PendingChange` 스키마 변경(shared §4.2 선갱신·MCP 소비자 대응)을 요구하고, 에이전트가 플래그를 무시할 위험도 남는다.
- 저장(`routes/changes.ts:46-47`)은 유지 — POST 응답은 요청자(Extension) 자신의 데이터이므로 마스킹하지 않으며, `verification.reason === 'path-outside-project-root'`를 그대로 반환해 `QueueItemRow.tsx`에서 "루트 밖 경로 — MCP 전달 차단됨(Undo로 정리)" 안내 표시(FR-8) 및 Undo 정리가 가능하도록 한다(D-04). 또한 스토어에 잔존하는 `path-outside-project-root` 차단 항목이 `INT-20261206-130548`의 pending 큐 상한(1000개)을 영구 점유하는 큐 DoS를 방지하기 위해 짧은 TTL(예: 10분) 자동 정리 또는 큐 상한 도달 시 우선 축출(evict)을 `INT-20261206-130548`과 연계한다. `INT-20261204-014558` E-9 계약은 데몬 사전 차단(MCP 미반환)을 기준 동작으로, 스킬 #2 판정을 방어적 2차 경계로 정합한다.

### 6.4 shared 계약 — [확정: 변경 불필요]
- 판단 근거: source 값(`verification.ts:6`·`:9`)·reason 값(`codes.ts:14`)·경고 코드 목록·`mcp.ts:9` `workspaceRoot` 인자를 모두 기존 그대로 재사용하고, 응답 스키마 필드 추가·삭제가 없다. 따라서 AGENTS.md §4.2의 "core-contract spec §6 선갱신 → shared 반영" 절차의 shared 반영 단계는 발생하지 않으며, 행동 기술 문구만 FR-7로 선갱신한다.
- 재검토 트리거: 구현 중 신규 경고 코드·reason·필드가 필요해지면 즉시 중단하고 core-contract spec §6 선갱신 Step을 추가한다(plan §5 리스크).

## 7. 예외 · 엣지 케이스
- **E-1**: 포트 cwd = 모노레포 루트, 힌트 = 하위 패키지 파일 → `H`가 `R`과 같거나 하위이므로 채택(정상 경로 보존).
- **E-2**: 힌트가 `R` 밖(예: `/Users/v/.ssh/config`) → 힌트 무시, `projectRoot = R`. 이후 후보 0건 + protected 판정으로 `reason: 'path-outside-project-root'`(`change-pipeline.ts:396-399`) → FR-5 (a)로 MCP 제외.
- **E-3**: 힌트가 symlink로 `R` 밖을 가리킴 → realpath 기준 판정이므로 무시.
- **E-4**: 포트 cwd 조회 불가 + 절대경로 힌트만 존재 → `unresolved`(relativePath 없음). MCP 조회 시 workspaceRoot 하위 실존할 때만 교차 확정, workspaceRoot 미지정이면 FR-5 (c)로 제외.
- **E-5**: MCP 소비자의 workspaceRoot가 `projectRoot`의 하위 패키지(예: 모노레포 루트 확정 + 하위 패키지에서 에이전트 실행) → FR-4로 제외됨(기존 포함 → 변경). 회피는 소비자가 루트 workspaceRoot를 전달하거나 수동 바인딩 사용. §9 R-2.
- **E-6**: 수동 바인딩이 홈 디렉터리 등 넓은 루트 → 사용자 명시값이므로 최우선 유지(범위 밖, 사용자 책임).
- **E-7**: 비로컬 Origin → 기존대로 수동 바인딩만, crossConfirm 제외.
- **E-8**: 힌트 realpath·stat 권한 거부 → 다음 힌트(크래시 금지, NFR-4).
- **E-9 (OS 대소문자·UNC/WSL 경로)**: Windows/macOS 대소문자 비구분 파일시스템에서 드라이브 문자·경로 대소문자가 다른 동일 루트 비교(예: `C:\Repo` vs `c:\repo\src\App.tsx`), 또는 UNC(`\\wsl$\Ubuntu\home\u\proj`)·WSL(`/mnt/c/...`) 경로 비교 시 `isWithinRoot`가 루트 경계 접두사 오판(`/proj` vs `/proj-evil` 포함)이나 대소문자 오판을 일으키지 않아야 한다(NFR-7).
- **금지**: 데몬 cwd 폴백, 힌트로 `R` 밖 루트 확정, 루트 밖 원본 절대경로(`location.file`·`rawFile`·`componentChain[].file` 포함)의 MCP 응답 포함.

## 8. 수용 기준 (AC-n)
- **AC-1**: FR-6 시나리오(홈 `.git` + 포트 cwd `/Users/v/proj` + 힌트 `file:///Users/v/.ssh/config`)에서 `projectRoot`가 `/Users/v`로 결정되지 않는다(`/Users/v/proj`).
- **AC-2**: 같은 시나리오의 cwd 조회 불가 변형에서 `projectRoot`가 `/Users/v`가 아니다(`unresolved` 또는 cross-check 결과).
- **AC-3**: 해당 항목이 workspaceRoot `/Users/v/proj`·`/Users/v/other` 등 다른 workspaceRoot 조회·선점 결과에 포함되지 않는다.
- **AC-4**: workspaceRoot 지정·미지정 모두에서 MCP 응답(`GET /changes/pending`·`POST /changes/claim`) 직렬화 전체에 루트 밖 원본 절대경로(`/Users/v/.ssh/config` 등)가 포함되지 않음을 단언한다 — ① `location.file`이 루트 밖이면 항목 전체 제외, ② `location.file`은 정상이고 `componentChain[].file`·`rawFile` 등 보조 필드에만 루트 밖 절대경로가 섞인 경우 항목은 포함하되 해당 보조 필드의 루트 밖 경로만 strip/redact됨을 단언(D-05).
- **AC-5**: 포트 cwd 루트 내부 힌트는 채택된다(E-1 회귀 테스트, `source: 'absolute-path-walkup'`).
- **AC-6**: `projectRoot`가 workspaceRoot의 상위인 확정 항목은 제외되고, 같거나 하위인 항목은 포함된다(기존 테스트 `workspace-isolation-filter.test.ts:100` 기대값 갱신). Windows/macOS 대소문자 비구분·UNC/WSL 경로 `isWithinRoot` 경계 테스트(E-9·NFR-7) 통과.
- **AC-7**: `packages/shared` diff 0건, 신규 의존성 0건.
- **AC-8**: `pnpm --filter @csspicker/daemon test`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` 모두 Exit 0.
- **AC-9**: core-contract spec §6.6.1·§6.6.5 문구가 FR-1~FR-5와 일치하고 `node scripts/verify-docs.mjs` Exit 0.
- **AC-10**: `QueueItemRow.test.tsx`에서 `verification.reason === 'path-outside-project-root'` 항목에 `"루트 밖 경로 — MCP 전달 차단됨(Undo로 정리)"` 안내가 표시됨을 단언(FR-8).

## 9. 가정과 리스크
- **결정 이력**
  - D-01: 별도 intent 분리(005538과 독립 결과·별도 모듈) / 폐기 대안: 005538에 포함.
  - D-02: P1·INT-20261206-005538보다 먼저 구현(styleRequest는 경로 위조 차단 선행 필요, 사용자 HITL 2026-12-06) / 폐기 대안: P2 유지.
  - D-03: 힌트는 포트 cwd 일치 시에만 허용, cwd 조회 불가 시 workspace cross-check 대체(본 spec §6.1에서 확정) / 폐기 대안: 힌트 완전 제거.
  - D-04: `path-outside-project-root` MCP 차단 유지 + `QueueItemRow.tsx` 안내 UI 편입(FR-8)·`INT-20261206-130548` 큐 DoS 방어(TTL/우선 축출) 연계·`INT-20261204-014558` E-9 계약 정합 / 폐기 대안: 스토어 자동 삭제, 안내 UI 외부 방치, 또는 MCP 노출 유지.
  - D-05: 보조 필드(`componentChain[].file`·`rawFile`) 루트 밖 절대경로 strip/redact — `location.file` 정상 + 보조 필드만 루트 밖인 경우 항목 차단 대신 보조 필드 경로만 제거해 오탐 방지·유출 0 동시 달성 / 폐기 대안: 보조 필드 루트 밖 경로 발견 시 항목 전체 차단.
  - spec 결정: 루트 밖 항목은 MCP 노출 차단(A) 채택, 마스킹(B) 기각(§6.3).
- **가정**
  - A-1: dev 서버 포트 리스닝 프로세스 cwd는 페이지가 위조할 수 없는 신뢰 소스다(로컬 OS 조회).
  - A-2: 정상 사용에서 페이지 힌트는 dev 서버 cwd 루트 내부 파일을 가리킨다(Vite `/@fs/` 외부 패키지 링크는 예외적이며 E-2와 같이 처리).
- **리스크**
  - R-1: 공격 시나리오는 추정·미재현(intent `- 범위 밖·전제:`) — FR-6 테스트로 수정 전 실패를 먼저 확인한다.
  - R-2: FR-4로 "모노레포 루트 확정 + 하위 패키지 workspaceRoot" 조합이 기존 포함 → 제외로 바뀐다(E-5). 사용자 영향은 MCP 조회 누락이며 보안 우선으로 수용.
  - R-3: cwd 조회 불가 환경(권한·OS 미지원)에서 절대경로 힌트만 있는 항목의 즉시 확정이 사라진다(D-03 수용 비용) — workspaceRoot 지정 조회로 교차 확정 가능.
  - R-4: FR-5 (c)로 workspaceRoot 미지정 소비자에게 미확정 절대경로 항목이 보이지 않는다 — 경고 `workspace-root-not-provided`는 유지되므로 소비자가 workspaceRoot를 전달하도록 유도된다.
  - R-5: 구현 중 shared 계약 변경 필요성 발견 시 §6.4 재검토 트리거(중단 → core-contract spec §6 선갱신).
- **환경·재현**: 실제 공격 재현 미수행, 재현 테스트로 대체(§5).
- **모의 독해 1줄**: 새 세션이 spec/plan만으로 재현 테스트 작성 → resolver(§6.1) → 격리 필터(§6.2·§6.3) → core spec 문구 동기화 순서와 검증 명령을 추가 질의 없이 실행 가능 — 판정: 통과.

### 인계 충실성 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` 2줄 | §1 | §2 Step 0 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과`(AC 포함) | §4 FR-1~FR-8·§8 AC-1~AC-10 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 …` + `- 참조:` | §3(±0행 재확인, `daemon-client.ts` 정정 1건) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(§4.6·§4.2·착수 순서) | §5 NFR-1~NFR-7·§7 금지 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-05:` | §9 결정 이력 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` 3건 | §2 Out-of-scope·§9 R-1 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | D-01~D-03 폐기 대안 | §6.1·§6.3 기각 B·§7 금지 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 환경·재현·§9 | §2 Step 0·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(전부 `[x]`)·`## 제약` | §6 [확정]·§9 A-1~A-2·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` 2건 | §1·§9 모의 독해 | §3·§6 | 통과 |

## 10. 미해결 질문 (Open questions)
- (해당 사항 없음 — intent 미해결 질문 1건은 2026-12-06 HITL로 확정, cwd 조회 불가 처리는 §6.1에서 확정)
