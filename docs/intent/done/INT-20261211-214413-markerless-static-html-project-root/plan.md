# Plan: 루트 표식 없는 폴더의 단일 HTML projectRoot 미확정 보강
- Intent: [INT-20261211-214413](intent.md) | Tier: 3 | 작성일: 2026-12-12
- Intent updated_at: 2026-12-11T21:47:57+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거: ① daemon **경로 해석 코어**(`packages/daemon/src/root/project-root-resolver.ts:138-159`, `packages/daemon/src/root/workspace-root.ts:47-90`) 변경으로 projectRoot 확정 결과가 모든 소비자(파이프라인·앵커 캐시·격리 필터·MCP)에 파급 ② **보안 신호** — 홈 디렉터리·파일시스템 루트 노출 경계 변경(§A 「경로·계약·보안 신호는 Tier 산정보다 우선」) ③ **shared 공개 계약 변경 확정** — §10 Q1=(b)로 `ProjectRootResolutionSource`(`packages/shared/src/schemas/verification.ts:4-11`)에 `'port-cwd-fallback'`을 추가하므로 6종 → 7종 계약 확장(코어 계약 spec §6.6.1 선행 갱신 필수) ④ **확장 F-E 변경 확정** — Q3=(d)로 `packages/extension/components/`에 항목 배지·안내문을 추가해 브라우저 검증 필요.
- **하향 불가**: ③·④가 모두 확정되어 shared 변경 0건 + 문서만 조합이 성립하지 않는다. 보안 신호 ②도 남으므로 §A 판정은 `필수(하드)` 고정이다(구현 착수 시 `zAgent-code-tester`가 실제 diff로 재확인하되 상향만 가능).
- **하드 게이트 후보**: `~/.zAgentSet/skills/z_skill_csspicker/`(저장소 밖 배포 자산 성격) 수정은 본 저장소 diff·CI 범위 밖이므로 해당 저장소 규칙(인코딩 No BOM·LF, 별도 `sync` 배포)을 별도 적용한다.

## 2. 실행 순서 (Steps)
| Step | 내용 | 대상 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **계약 SSOT 선행 갱신**: 코어 계약 spec §6.6.1(536~546행 구간) 확정 순서 절에 "표식 루트 부재 시 포트 cwd `'port-cwd-fallback'` 폴백, 홈·루트·홈 조상은 제외" 1줄 + §6.6.5 교차 확정 절과의 정합 1줄(교차 확정 규칙 완화 아님) + §6.1.5(§6.1.5 + 216행) `ProjectRootResolutionSource` 코드 블록 7종 동기화(`'wsl-bridge-cwd'` 다음·`'workspace-root-cross-check'` 앞 — `packages/shared/src/schemas/verification.ts`와 순서 일치) | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.6.1·§6.6.5·§6.1.5 | `rg -n "port-cwd-fallback" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` ≥1건, `node scripts/verify-docs.mjs` 위반 증가 0 | `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` |
| 2 | **shared enum 확장**: `ProjectRootResolutionSourceSchema`에 `'port-cwd-fallback'` 추가(기존 6종 순서·의미 불변, `as const` 유니언 유지) | `packages/shared/src/schemas/verification.ts:4-11` | `rg -n "port-cwd-fallback" packages/shared/src` ≥1건, `pnpm test`·`pnpm typecheck` exit 0(shared 변경 → 전체) | `git checkout -- packages/shared/src/schemas/verification.ts`(Step 1도 함께 원복) |
| 3 | **가드 모듈 + 테스트**: spec §6.2 8단계·§6.3 시그니처로 `isFallbackEligibleCwd(cwd, { fs, homeDir, runtime })` 구현 — (a) 실경로 비교는 `isWithinRoot`·`asRealPath`(`packages/daemon/src/path/path-candidates.ts:89`, `:96-110`) 재사용(`caseInsensitive: runtime === 'win32'`) + 비절대 경로 선거부, (b) `toRuntimePath` 정규화·`WINDOWS_DRIVE_PREFIX`/`UNC_PATH_PREFIX`/`ABSOLUTE_WINDOWS_PATH` 준용. 차단 3형태(파일시스템 루트·홈·홈 조상) + 경계 허용 케이스 | `packages/daemon/src/root/cwd-root-guard.ts`(신규), `cwd-root-guard.test.ts`(신규) | `pnpm --filter @csspicker/daemon test` — AC-2·AC-8 전부 통과 | 신규 파일 2건 삭제 |
| 4 | **resolver 폴백 연결 + 테스트 기대값**: `fromPortQuery`에서 표식 루트 우선, 없을 때만 가드 통과 cwd를 `projectRoot`로 확정(§6.1), `source = 'port-cwd-fallback'`. `homeDir`·`runtime`을 **필수 옵션**으로 추가하고 조립부(`packages/daemon/src/server.ts:201-206`)에서 주입한다. 기존 `null` 경로(`UNRESOLVED` 유지) 보존. resolver 테스트를 "일반 디렉터리 = 폴백 확정 / 홈·루트 = unresolved" 2케이스로 분리. **파급(필수 동시 수정)**: 옵션이 필수화되므로 `createProjectRootResolver` 호출부 **8곳** = `server.ts:201-206` 1곳 + `project-root-resolver.test.ts:37·233·312` 3곳 + `change-pipeline.test.ts:116·296·464·897` 4곳을 같은 Step에서 갱신해야 하며, 누락 시 `pnpm typecheck`가 실패한다 | `packages/daemon/src/root/project-root-resolver.ts:138-159`, `:14-16`(주석 1줄), `packages/daemon/src/server.ts:201-206`, `project-root-resolver.test.ts:142-153`, `change-pipeline.test.ts` 4곳 | `pnpm --filter @csspicker/daemon test` — AC-1·AC-3(표식 트리 회귀 0), `pnpm typecheck` exit 0(호출부 8곳 누락 0 확인) | `git checkout -- packages/daemon/src/root/ packages/daemon/src/server.ts packages/daemon/src/pipeline/change-pipeline.test.ts` |
| 5 | **격리 필터 기대값(필터 로직 무변경)**: 폴백 확정 항목이 `isConfirmed`(`packages/daemon/src/isolation/workspace-isolation-filter.ts:55-62`)→`isWithinRoot`(`:526-539`) 경로로 포함되고 형제 루트에서는 제외됨을 고정. 기존 (b)는 `projectRoot` 부재로 **제외 기대값 유지 + 제목만 완화**(`'(b) excludes an item without a confirmed projectRoot (filter-level behavior)'`), 포함 경로는 **신규 (c) 케이스**(`rootResolutionSource: 'port-cwd-fallback'` + `projectRoot: <root>`)로 추가 | `packages/daemon/src/isolation/workspace-isolation-filter.test.ts:244-257`(필요 시 `:187-202`), `packages/daemon/src/routes/changes.test.ts:848-860`은 유지 확인 | `pnpm --filter @csspicker/daemon test` — AC-4, `:848-860` 무변경 통과 확인 | 테스트 파일 `git checkout` |
| 6 | **확장 항목 배지·안내문 + 테스트**: `StatusBadge`에 `data-badge="project-root-unresolved"` 배지, `QueueItemRow`에 `data-warning="project-root-unresolved"` + `role="status"` 안내문(spec §6.5 문구 [초안]) 추가. 판별은 `verification?.rootResolutionSource === 'unresolved'`(신규 데몬 필드 0). 확정 항목 미노출 테스트 동반 | `packages/extension/components/StatusBadge.tsx:48-73`, `packages/extension/components/QueueItemRow.tsx:94-109`, 대응 `*.test.tsx` | `pnpm --filter @csspicker/extension test` — AC-6, 브라우저에서 안내 노출·콘솔 에러 0건 | `git checkout -- packages/extension/components/` |
| 7 | **스킬 문서 안내(저장소 밖)**: `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md` E-11 슬롯(`:28`, `:39` 경고 배지 1줄 목록, `:69-79`)과 `references/exceptions.md:15`(`:16` E-12 인접)에 "루트 표식 필요" 1줄 추가. **본 저장소 커밋 대상 아님** — zAgentSet 자산 규약(No BOM·LF, 별도 `sync`) 준수, 완료 보고에 명시 | `~/.zAgentSet/skills/z_skill_csspicker/` | `rg -n "git init" ~/.zAgentSet/skills/z_skill_csspicker/` ≥1건, 본 저장소 `git status --porcelain`에 해당 경로 0건 — AC-7 | zAgentSet 저장소 git으로 복구 |
| 8 | **전체 DoD 검증**: §4 명령 일괄 실행 + 문서 린트 baseline 증가 0 확인 | 전체 | plan §4 명령 전부 exit 0 | 실패 Step으로 회귀 |

## 3. Intent 태스크 매핑
- 착수 시 `T-01`~`T-09`로 분해 완료 — 아래 분해 제안 표는 intent `## 작업 (Tasks)`의 실제 번호와 일치한다.
- 분해 제안(우선순위·선후 관계 포함):

| 제안 태스크 | 내용 | Steps | 우선순위 | 선행 |
| :--- | :--- | :--- | :--- | :--- |
| T-01 | 코어 계약 spec §6.6.1 폴백 1줄 + §6.6.5 정합 1줄, 이어 `packages/shared` `'port-cwd-fallback'` enum 추가 | Step 1·2 | P0 | — |
| T-02 | `cwd-root-guard.ts` 신규(8단계 판정, 시그니처) | Step 3 | P0 | T-01 |
| T-03 | `cwd-root-guard.test.ts` — 차단 3형태·경계 허용 | Step 3 | P0 | T-02 |
| T-04 | `fromPortQuery` 폴백 분기 + `homeDir`·`runtime` 주입 배선 | Step 4 | P1 | T-02 |
| T-05 | resolver 테스트 기대값 2케이스 분리(폴백 확정/차단 유지) | Step 4 | P1 | T-04 |
| T-06 | 격리 필터 (b) 제외 기대 유지·제목 완화 + 신규 (c) `'port-cwd-fallback'` 케이스 추가(`:244-257`), `changes.test` 유지 확인 | Step 5 | P1 | T-05 |
| T-07 | 확장 배지·안내문 + 컴포넌트 테스트 | Step 6 | P2 | T-01 |
| T-08 | `z_skill_csspicker` 1줄(저장소 밖, `git status` 무영향) | Step 7 | P2 | T-07 |
| T-09 | 전체 DoD 검증(§4 명령) | Step 8 | P0 | T-03·T-06·T-08 |

## 4. 검증 계획 (DoD)
- **게이트**: `필수(하드)` / 근거: ① Tier 3 · ② 공개 계약 변경(`ProjectRootResolutionSource`) / 방식: **2-pass** / 미검증: 해당 없음.
- **daemon**: `pnpm --filter @csspicker/daemon test` (`"test": "vitest run"`), `pnpm --filter @csspicker/daemon typecheck` (`"typecheck": "tsc --noEmit"`), `pnpm --filter @csspicker/daemon build` (`"build": "tsc -p tsconfig.build.json"`).
- **extension**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`(패키지 스크립트 존재 시), 확장 e2e 해당 시 `pnpm e2e` 계열 실행(부재 시 사유 기록).
- **전체(shared 변경 → 필수)**: `pnpm test`(=`pnpm -r test`)·`pnpm typecheck`·`pnpm lint`(=`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)·`pnpm format:check` exit 0 (AGENTS.md §4.7).
- **문서 린트**: `node scripts/verify-docs.mjs` — baseline `r1=0 r2=0 r3=1 r4=6 r5=0`(위반 3건은 본 intent·형제 intent의 `intent.md` 기존 표기)에서 **증가 0**, spec/plan r4 위반 0건 유지.
- **회귀 고정**: ① 표식 있는 트리에서 기존 resolver 단언 전부 통과(AC-3) ② `packages/daemon/src/routes/changes.test.ts:848-860`(cwd null → unresolved) 무변경 통과 ③ `packages/daemon/src/isolation/workspace-isolation-filter.test.ts:204-242` documentTarget (a) 케이스 유지.
- **보안 확인**: 홈·홈의 조상·`/`·`C:\`·`C:`·UNC 단독이 projectRoot로 확정되는 경로 0건(AC-2·AC-8 단위 테스트).
- **브라우저 검증(확장 F-E — 필수)**: Tier 3 — 도구 우선순위 ego-browser → Aside MCP → 프로젝트 E2E(Playwright). 표식 없는 단일 HTML 페이지에서 pick → 배지·안내문 노출·콘솔 에러 0건(AC-6). 도구 미가용 시 `pnpm --filter @csspicker/extension test`로 대체하고 미수행 사유를 기록한다.
- **저장소 밖 자산**: Step 7은 `rg` 1건 + `git status --porcelain` 무영향으로만 검증(AC-7). 배포 `sync`는 zAgentSet 규약 절차로 별도 수행.
- **환경·재현**: macOS 로컬 + 표식 없는 임시 폴더·`index.html`·`npx serve`. win32/WSL 실측은 해당 환경에서만 가능(미제공 시 "미수행(사유)" 기록).

## 5. 리스크 · 파급
- **문제·영향(②)**: 표식 없는 폴더의 단일 HTML 변경은 현재 `unresolved`로 workspaceRoot 지정 조회에서 전량 제외 — MCP 소비 경로가 끊긴다.
- **제약·불변(⑤)**: 신뢰 소스는 `CwdQuery`만(데몬 `process.cwd()` 금지, NFR-03). 코어 계약 spec §6.6.1 "모두 실패 → unresolved(추측 금지)"·§6.6.5 "exact/anchored일 때만 교차 확정, 추측 금지"는 **완화하지 않는다** — 폴백은 별도 신뢰 소스(포트 cwd)의 확정이며, 교차 확정 규칙은 그대로 둔다. `homeDir`는 주입값만 사용한다.
- **결정·기각(⑥⑧)**: D-02 ③(둘 다) 채택. S-2 Q1=(b) 신규 값 `'port-cwd-fallback'`(기각: `'port-process-cwd'` 재사용 — 의미 오독, `'absolute-path-walkup'` 재사용 — 의미 불일치). S-3 Q2=(c) (a)+(b) 병행(기각: (a)만 — 형식 혼용 미탐, (b)만 — 실경로 비교 미탐). S-4 Q3=(d) 항목 배지 + 스킬 문서(기각: 전역 notice — 일시적, 문서만 — 즉시성 부족). 기타 기각: cwd 폴백만, 안내만, 넓은 cwd 무차단, cwd 항상 우선(표식 루트 우선순위 회귀).
- **계약 순서**: `'port-cwd-fallback'`은 공개 계약 추가 값이므로 **Step 1(코어 spec §6.6.1) → Step 2(shared enum)** 순서를 뒤집으면 AGENTS.md §4.2 위반이다(AC-5).
- **파급**: 폴백으로 확정된 항목은 `verification.projectRoot`가 채워져 앵커 캐시 키(`packages/daemon/src/cache/anchor-result-cache.ts:40` `projectRoot ?? ''`)가 분기되고, `isConfirmed` 확정 항목 경로를 타므로 `crossConfirm` 호출이 줄어든다(성능상 이득, 동작상 동일 결과). 격리 필터·파이프라인·MCP 코드 변경은 0건(신규 enum 값 자동 통과).
- **테스트 의미 변경**: `packages/daemon/src/root/project-root-resolver.test.ts:142-153`은 "표식 없는 cwd → unresolved"를 의도적으로 고정한 단언이므로, 기대값 변경 diff는 리뷰에서 명시 승인 대상이다(무단 완화 금지).
- **win32 리스크**: `deriveRootFromCommandLine`은 실제 cwd가 아니라 `\node_modules\` 앞부분 유도값이며 `'C:'`를 반환할 수 있다(`packages/daemon/src/root/os-adapters/win32.ts:70-72`). §6.2 단계 2(realpath 이전)에서 결정적으로 차단하고 Step 3 테스트에 고정한다.
- **호환성**: MCP·HTTP 응답 `rootResolutionSource`에 새 값이 나타난다 — 소비자는 `'unresolved'`만 특별 취급하므로 하위 호환이나, 값 열거를 문서화한 `z_skill_csspicker`(Step 7)를 함께 갱신한다.
- **저장소 밖 자산**: Step 7은 본 저장소 diff·CI·§A 리뷰 범위 밖 → 완료 보고에 별도 명시하고 `git status` 무영향만 확인한다.
- **확장 F-E**: Step 6은 번들 변경이므로 브라우저 검증(또는 확장 단위 테스트) 없이는 DoD 미충족이다(R-8).
- **미해결**: 없음 — §10 Q1~Q3 모두 답변 확정(2026-12-12). 잔여 잠정 항목은 구현 형태(`[초안]` 표기)뿐이며 착수 시 `zAgent-code-planner`가 확정한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  G[Spec/Plan Gate 통과] --> S1[Step 1 코어 계약 spec §6.6.1·§6.6.5 선행 갱신]
  S1 --> S2[Step 2 shared enum port-cwd-fallback 추가]
  S2 --> S3[Step 3 cwd-root-guard 8단계 + 테스트]
  S3 --> S4[Step 4 fromPortQuery 폴백 분기 + resolver 테스트 기대값]
  S4 --> S5[Step 5 격리 필터 (b) 유지·(c) 추가 244-257]
  S5 --> S6[Step 6 확장 배지·안내문 + 컴포넌트 테스트]
  S6 --> S7[Step 7 z_skill_csspicker 1줄 저장소 밖]
  S7 --> S8[Step 8 DoD: daemon·extension·전체 test·typecheck·lint·format·브라우저]
  S8 --> R[zAgent-conformance-reviewer 2-pass]
```
