# Spec: z_skill_csspicker claimToken·renew_changes 계약 동기화
- Intent: [INT-20261208-210352](intent.md) | Status: planned | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T21:31:49+09:00

## 1. 개요
- **문제**: INT-20261206-185959(v0.1.81)로 `claimed` 항목의 `mark_changes_applied`·`release_changes`가 `claimToken` 필수가 되었으나(불일치·누락 `409 claim-token-mismatch`, 다건 원자 거부), 스킬 `z_skill_csspicker`는 토큰 없이 호출하도록 안내해 실사용 시 409가 발생한다. 장기 작업 연장 도구 `renew_changes`(기본 claim 타임아웃 `7200000`ms = 2h)도 스킬에 안내가 없다.
- **목표**: 스킬이 `list_pending_changes({ claim: true })` 응답의 `claimToken`을 보관해 `mark_changes_applied`·`release_changes`·`renew_changes`에 전달하고, 장기 작업 시 `renew_changes`로 claim을 유지하며, 409 발생 시 처리 경로를 갖도록 **최소 수정**한다.
- **수정 대상(단일 파일)**: zAgentSet 저장소 `src/skills/z_skill_csspicker/SKILL.md`(배포본 `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md`·`~/.claude/skills/z_skill_csspicker/SKILL.md`는 2026-12-08 현재 원본과 바이트 동일 — `diff -q` 무차이 실측). CSSPicker 저장소 코드 변경 없음.
- **계약 SSOT**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4·§6.5(스킬은 이름 인용·요약만, 재정의 금지).

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. 스킬 §1 도구 표: `list_pending_changes` 출력에 `claimToken?`·`claimedAt?`, `mark_changes_applied`·`release_changes` 입력에 `claimToken?`(claimed 항목 포함 시 필수), `renew_changes` 행 신설(도구 5종).
2. 스킬 S2 조회·선점: `claimToken` 보관 지시.
3. 스킬 S4 반영·검증 위임: 장기 작업 `renew_changes` 호출 안내.
4. 스킬 S5 결과 표시: `mark_changes_applied`·`release_changes` 호출에 `claimToken` 전달.
5. 스킬 §5: E-7·`중단 시 해제` 문단의 `release_changes` 호출에 `claimToken` 전달, 409 `claim-token-mismatch` 처리 행(E-13) 신설.
6. 스킬 §6 보고 형식: `renew_changes` 연장 결과 1줄, 토큰 비노출 문구에 `claimToken` 포함.
7. 스킬 상단 `공유 계약 (SSOT, 이름 인용만)` 인용에 `INT-20261206-185959`와 코어 spec `§6.4.4` 이름 추가(재정의 없음).
8. zAgentSet `scripts/sync.sh`를 통한 전역 배포 및 배포본 동일성 확인.

### Out-of-scope
- CSSPicker 저장소 코드(`packages/daemon`·`packages/mcp-server`·`packages/shared`·`packages/extension`) 변경.
- 스킬 frontmatter `description`(트리거 어휘)·라우팅·실행 순서 재구성·`references/` 분리 — 후행 zAgentSet INT-20261208-211542 담당.
- 권한 안내(INT-20261206-190000, done) 범위 병합 — 별도 진행 확정(intent `## 미해결 질문` 답변).
- 스킬 §3 판정 7규칙·§4 반영 규칙·§7 비교 이력 변경.
- renew 주기 타이머·백그라운드 heartbeat 구현(스킬은 프롬프트 전용 — 호출 시점 안내만).

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 수정 대상 — `src/skills/z_skill_csspicker/SKILL.md` (zAgentSet, 179행, 2026-12-08 실측 ±0행)
| 위치 | 현행 원문 요지 | 변경 필요 |
| :--- | :--- | :--- |
| `SKILL.md:12` | `공유 계약 (SSOT, 이름 인용만)` — 코어 `INT-20261204-014556` spec §6.1.2·§6.1.6·§6.1.8·§6.1.9·§6.1.10·§6.5 인용 | `§6.4.4`·`INT-20261206-185959` 이름 인용 추가 |
| `SKILL.md:17` | `list_pending_changes` 출력 `{ changes, warnings? }` | 출력에 `claimToken?`(선점 ≥ 1건일 때만)·`claimedAt?` |
| `SKILL.md:18` | `mark_changes_applied` 입력 `{ ids: string[] (0개 허용), skipped?: [{ id, reason }] }` | `claimToken?` 추가 |
| `SKILL.md:19` | `release_changes` 입력 `{ ids }` (멱등) | `claimToken?` 추가 |
| `SKILL.md:20` 다음 | (없음) | `renew_changes` 행 신설 |
| `SKILL.md:21` | 오류 형식 — 구조화 `code` 3종 → E-1 | 409는 구조화 `code`가 아닌 오류 텍스트(`claim-token-mismatch` 포함) → E-13 분기 1구절 |
| `SKILL.md:36` | 비밀 보호 — `runtime.json`·`pairing-token` 경로만 언급 | `claimToken` 값 비노출 추가 |
| `SKILL.md:44` | S2 조회·선점 — `list_pending_changes({ workspaceRoot: <현재 작업 루트 절대경로>, claim: true })` … `선점 id 전체 보존` | `claimToken` 보관 추가 |
| `SKILL.md:46` | S4 반영·검증 위임 — implementer → tester, Fail → 전역 규칙 5 루프 | 위임 직전 `renew_changes` 안내 |
| `SKILL.md:47` | S5 결과 표시 — `mark_changes_applied({ ids: <applied ∧ Pass>, skipped: <…> })` → `release_changes({ ids })` | 두 호출에 `claimToken` 전달 |
| `SKILL.md:132` | E-2 — claim 타임아웃 `7200000`ms 진단 | 변경 없음(선점 0건이면 `claimToken` 생략 — 참고만) |
| `SKILL.md:137` | E-7 — `release_changes({ ids })`, 실패 시 `7200000`ms 폴백 | `claimToken` 전달 |
| `SKILL.md:142` 다음 | (E-12가 마지막 행) | E-13 행 신설 |
| `SKILL.md:144` | `중단 시 해제` — `release_changes({ ids })`, 해제 불가 시 `7200000`ms | `claimToken` 전달 |
| `SKILL.md:151-152` | 보고 `- 표시:`·`- 해제:` 줄 | `- 연장:` 줄 추가, 409 실패 표기 |
| `SKILL.md:166` | 토큰·`pairing-token`·`runtime.json` 비출력 | `claimToken` 명시 |

### 3.2 계약 근거 — CSSPicker 저장소 (읽기 전용, ±0행 실측)
- `packages/mcp-server/src/tools.ts:47` — `list_pending_changes` description: claim 시 `claimToken`(선점 ≥ 1건일 때만)·`claimedAt` 반환, `mark_changes_applied`·`release_changes`·`renew_changes`에 전달하라는 문구.
- `packages/mcp-server/src/tools.ts:64` — `mark_changes_applied`: claimed id 포함 시 `claimToken` 전달, 누락·불일치 시 요청 전체 거부(`409 claim-token-mismatch`).
- `packages/mcp-server/src/tools.ts:106` — `release_changes`: 멱등, `claimToken` 전달, 누락·불일치 시 요청 전체 거부(409).
- `packages/mcp-server/src/tools.ts:116-124` — `renew_changes` 등록, `:119` description "Call periodically for long tasks, before the claim timeout (default 2h) elapses", 반환 `{ renewedIds, notFoundIds, claimedAt }`.
- `packages/shared/src/schemas/mcp.ts:22` (`MarkChangesAppliedArgsSchema.claimToken` optional), `:29` (`ReleaseChangesArgsSchema.claimToken` optional), `:33-36` (`RenewChangesArgsSchema` `ids` min 1·`claimToken` min 1 필수), `:92-93` (`McpListPendingResultSchema` `claimToken?`·`claimedAt?`).
- `packages/shared/src/schemas/mcp.ts:39-43` — `MCP_ERROR_CODES` = `daemon-not-running`·`daemon-unreachable`·`daemon-token-mismatch` 3종(409용 구조화 코드 없음).
- `packages/shared/src/schemas/http.ts:63`·`:77`·`:87`·`:95-98`·`:139-142` — Claim/Applied/Release/Renew 요청·응답, `ClaimTokenMismatchErrorSchema` `{ error: 'claim-token-mismatch', message }`.
- `packages/mcp-server/src/daemon-client.ts:215-227` — 409 + `ClaimTokenMismatchErrorSchema` 일치 시 `DaemonRequestError` 고정 문구 `... (claim-token-mismatch): claimToken does not match the current claim for one or more ids; no changes were made`(토큰 미포함)로 전파 → MCP 도구는 구조화 `code` JSON이 아닌 오류 텍스트로 반환.
- `packages/daemon/src/change-store.ts:176-183` — `ownsAll`: 미존재·비-`claimed` 항목은 토큰 검사 제외, `claimed`는 `tokensEqual` 일치 필수.
- `packages/shared/src/constants.ts:13` — `CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000`(환경변수 `CSSPICKER_CLAIM_TIMEOUT_MS`로 재정의 가능 — `packages/daemon/src/config.ts:60-65`).
- 코어 spec `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4(claim/applied/release/renew 엔드포인트 표·소유 검증·409·원자 거부·토큰 비반향), §6.5(MCP 도구 계약·renew·409 전파), §6.3(타임아웃 기준 시각 = 최근 claim 또는 renew 시각, 재-claim 시 새 토큰), §7 E-23(claim 고아·renew 연장).
- `docs/intent/done/INT-20261206-185959-claim-heartbeat-extension-api/spec.md` §7(renew `ids` 빈 배열·`claimToken` 누락 → `400`), §확정 결정 D-02(토큰 로그 비노출), §9.2 리스크 1(스킬 동기화 필요), §10 Q1~Q3(Q1 Extension 강제 해제 토큰 불요·Q2 pending 직접 전이 토큰 불요·Q3 409 원자 거부); `result.md` §잔여 리스크 및 후속(후속 INT-20261208-210352 등록).

### 3.3 배포 경로 — zAgentSet
- `scripts/sync.sh:124` — `for mod in ['prompts', 'roles', 'skills', 'mcp']:` → `src/skills/`를 `~/.zAgentSet/skills/`로 복사 배포. 루트 래퍼 `update.sh:7` → `"${SCRIPT_DIR}/scripts/sync.sh" sync "$@"`.
- zAgentSet `AGENTS.md:134` — `src/skills/` 수정 시 인코딩 검사 → VM 격리 검증 → 호스트 sync 반영. `AGENTS.md:133` — 호스트 실배포는 VM 통과 후 **또는 사용자의 명시적 호스트 반영 지시 시**.
- 데이터: 스키마·저장 데이터 변경 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-01 (도구 표 동기화)**: §1 도구 표가 5종을 반영한다 — `list_pending_changes` 출력 `{ changes, warnings?, claimToken?, claimedAt? }`(`claimToken`은 선점 ≥ 1건일 때만), `mark_changes_applied` 입력 `{ ids, skipped?, claimToken? }`, `release_changes` 입력 `{ ids, claimToken? }`, 신설 `renew_changes` 입력 `{ ids (1개 이상), claimToken }` → 출력 `{ renewedIds, notFoundIds, claimedAt }`. `claimed` 항목이 포함되면 `claimToken` 필수, 누락·불일치 시 요청 전체 원자 거부(409)임을 1구절로 명시한다.
- **FR-02 (S2 토큰 보관)**: S2 조회·선점에서 응답 `claimToken`을 선점 id 목록과 함께 세션 내에만 보관하도록 지시한다(파일·보고·위임 프롬프트 기록 금지).
- **FR-03 (S5 토큰 전달)**: S5의 `mark_changes_applied` 호출과 미표시 선점 id `release_changes` 호출 모두 보관한 `claimToken`을 전달한다.
- **FR-04 (E-7·중단 시 해제 토큰 전달)**: E-7과 `중단 시 해제` 문단의 `release_changes` 호출이 `claimToken`을 전달한다.
- **FR-05 (renew 안내)**: S4에서 각 `zAgent-code-implementer`·`zAgent-code-tester` 위임 직전(루프 재위임 포함)에 미표시 선점 id 전체로 `renew_changes({ ids, claimToken })`를 호출하도록 안내한다. 근거: 기준 시각은 최근 claim/renew 시각이며 기본 타임아웃 `7200000`ms(재정의 가능). `renewedIds`·`notFoundIds`는 S6 보고 `- 연장:` 줄에 집계하고, `notFoundIds` ≠ ∅ 처리는 §10 Q1 확정안을 따른다.
- **FR-06 (409 처리 E-13)**: `mark_changes_applied`·`release_changes`·`renew_changes` 오류 텍스트에 `claim-token-mismatch`가 포함되면 E-13으로 분기한다 — 상태 변경 0건임을 보고, 토큰 재시도·재-claim·토큰 생략 재호출 금지, 소스 반영은 유지, 미표시 id 목록과 해제 수단(사이드패널 [강제 해제] 또는 claim 타임아웃 `7200000`ms 복귀)을 안내한다. §1 오류 형식 줄에 "409는 구조화 `code`가 아닌 오류 텍스트로 전달 → E-13" 1구절을 추가한다.
- **FR-07 (토큰 비노출)**: §1 비밀 보호와 §6 비출력 문구에 `claimToken` 값을 명시해 보고·로그·위임 프롬프트·파일에 출력하지 않도록 한다.
- **FR-08 (SSOT 이름 인용)**: 상단 `공유 계약 (SSOT, 이름 인용만)`에 코어 spec `§6.4.4`와 `INT-20261206-185959`를 이름으로만 추가하고 계약을 재정의하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (최소 diff)**: §3.1 표의 위치 외 문구·포맷·§3 판정 규칙·§4 반영 규칙·§7·frontmatter를 변경하지 않는다(후행 INT-20261208-211542와의 충돌 면 최소화).
- **NFR-02 (인코딩)**: UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행 유지(zAgentSet `AGENTS.md:39`).
- **NFR-03 (보안)**: `claimToken`·`pairing-token`·`runtime.json` 내용은 어떤 산출물에도 기록하지 않는다(INT-20261206-185959 D-02).
- **NFR-04 (하위 호환)**: `claim: true` 선점 0건(E-2)이면 `claimToken`이 없으므로 이후 호출이 발생하지 않는다. pending 직접 전이는 토큰 불요(Q2)이나 스킬은 S2에서 항상 `claim: true`로 선점하므로 정상 흐름에서 토큰을 항상 전달한다.
- **NFR-05 (배포 동일성)**: 배포 후 `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md`가 `src/` 원본과 바이트 동일해야 한다.

## 6. 인터페이스 · 데이터 스키마
- **[확정 — 코어 spec §6.5·tools.ts 인용, 재정의 아님]** 스킬 §1 도구 표 목표 형태(문구는 구현 시 최소 수정 원칙으로 조정 가능):
  | 도구 | 입력 | 출력 |
  | :--- | :--- | :--- |
  | `list_pending_changes` | `{ limit?, workspaceRoot?, claim? }` — `claim: true`면 데몬 `POST /changes/claim`으로 선점 | `{ changes, warnings?, claimToken?, claimedAt? }` — `claimToken`은 선점 ≥ 1건일 때만 |
  | `mark_changes_applied` | `{ ids: string[] (0개 허용), skipped?: [{ id, reason }], claimToken? }` — claimed id 포함 시 `claimToken` 필수 | `{ appliedIds, skippedIds, notFoundIds }` |
  | `release_changes` | `{ ids, claimToken? }` (멱등) — claimed id 해제 시 `claimToken` 필수 | `{ releasedIds, notFoundIds }` |
  | `renew_changes` | `{ ids (1개 이상), claimToken }` — claim 연장(상태 전이 없음) | `{ renewedIds, notFoundIds, claimedAt }` |
- **[확정]** 409 오류 텍스트 식별자: `claim-token-mismatch`(`daemon-client.ts:225` 고정 문구, 토큰 미포함). 구조화 `code` 3종(`mcp.ts:39-43`)과 별개.
- **[초안]** §6 보고 형식 추가 줄: `- 연장: renew_changes 호출 k회 (renewed r건 / notFound m건) | 없음` 및 `- 해제:` 실패 표기에 `| 409 claim-token-mismatch(E-13) → 사이드패널 강제 해제 또는 claim 타임아웃 복귀 대기`.
- **[초안]** E-13 행 요지: 상황 = mark/release/renew 오류 텍스트에 `claim-token-mismatch`(409, 요청 전체 원자 거부·상태 변경 0건) / 처리 = 토큰 재시도·재-claim·토큰 생략 재호출 금지, 소스 반영 유지, 미표시 id 목록 보고 + 사이드패널 [강제 해제] 또는 claim 타임아웃 `7200000`ms 복귀 안내.

## 7. 예외 · 엣지 케이스
| 케이스 | 처리 |
| :--- | :--- |
| 선점 0건(`claimToken` 생략) | 기존 E-2 그대로 — 토큰 관련 호출 없음 |
| S2 이후 `claimToken` 유실(컨텍스트 절단 등) | 토큰 없이 호출하면 409 → E-13. 토큰 추측·재-claim 금지 |
| `mark_changes_applied` 409 | 요청 전체 거부(상태 변경 0건) → E-13. 이미 반영된 소스는 유지(E-8과 동일 원칙) |
| `release_changes` 409(E-7·중단 시 해제·S5) | E-13 — 재해제 시도 없이 사이드패널 [강제 해제](Extension 출처는 토큰 불요, Q1) 또는 `7200000`ms 타임아웃 복귀 안내 |
| `renew_changes` 409 | E-13 — 해당 배치 소유 상실로 보고, 반영 진행 여부는 E-13 처리(중단·미표시 보고) |
| `renew_changes` `notFoundIds` ≠ ∅ (claim 타임아웃 만료로 `pending` 복귀 또는 종결) | §10 Q1 확정안 적용 |
| `renew_changes` `ids` 빈 배열 | 호출 생략(스키마 `min(1)` — 빈 배열·토큰 누락은 `400`, 185959 spec:156) |
| claim 타임아웃 재정의(`CSSPICKER_CLAIM_TIMEOUT_MS`) | 스킬은 실제 값을 알 수 없으므로 시간 기반이 아닌 위임 경계 기반 renew(FR-05)로 대응 |
| 데몬 구조화 오류(`daemon-*`) | 기존 E-1 유지 |

## 8. 수용 기준 (AC-n)
- **AC-01 (FR-01)**: `rg -n 'renew_changes' src/skills/z_skill_csspicker/SKILL.md`가 §1 도구 표 행을 포함해 1건 이상, `rg -n '^\| \`(mark_changes_applied|release_changes)\`' SKILL.md` 두 행 모두 `claimToken` 포함, `list_pending_changes` 행 출력에 `claimToken?` 포함.
- **AC-02 (FR-02)**: S2 조회·선점 행에 `claimToken` 보관 지시 포함.
- **AC-03 (FR-03·FR-04)**: `rg -n 'release_changes\(\{ ids \}\)' SKILL.md` 0건, `rg -n 'mark_changes_applied\(\{' SKILL.md`의 모든 호출 예시에 `claimToken` 포함; S5·E-7·`중단 시 해제` 3곳의 `release_changes` 호출에 `claimToken` 포함.
- **AC-04 (FR-05)**: S4 행(또는 직속 하위 bullet)에 위임 직전 `renew_changes({ ids, claimToken })` 호출 안내 존재, §6 보고 형식에 `- 연장:` 줄 존재.
- **AC-05 (FR-06)**: §5 표에 `E-13` 행이 있고 `claim-token-mismatch` 문자열·재시도 금지·소스 유지·[강제 해제]/`7200000`ms 안내를 포함; §1 오류 형식 줄에 E-13 분기 구절 존재.
- **AC-06 (FR-07·NFR-03)**: §1 비밀 보호와 §6 비출력 문구에 `claimToken` 포함, 문서 내 64자 hex 등 실제 토큰 값 0건.
- **AC-07 (FR-08)**: 상단 공유 계약 인용에 `INT-20261206-185959`·`§6.4.4` 존재.
- **AC-08 (NFR-01)**: `git -C <zAgentSet> diff --stat`이 `src/skills/z_skill_csspicker/SKILL.md` 1파일만 표시하고 §3 판정·§4 반영·§7·frontmatter 구간 diff 0행.
- **AC-09 (NFR-02)**: BOM 0바이트(`head -c3` ≠ `EF BB BF`), CR 0건(`grep -c $'\r'` = 0), 파일 끝 개행 존재, 마크다운 표 열 수 일치(§1 3열·§5 3열).
- **AC-10 (NFR-05)**: 배포(§10 Q2 확정 경로) 후 `diff -q src/skills/z_skill_csspicker/SKILL.md ~/.zAgentSet/skills/z_skill_csspicker/SKILL.md` 무차이.
- **AC-11 (범위)**: CSSPicker 저장소 `git diff --stat -- packages/` 0건.
- **AC-12 (게이트)**: `zAgent-conformance-reviewer` 2-pass `PASS` 또는 비차단 근거 1줄 `PASS_WITH_NOTES`.

## 9. 가정과 리스크
### 9.1 가정
- **A-01**: 스킬은 프롬프트 전용으로 타이머가 없으므로 renew는 시간 주기가 아닌 위임 경계(implementer·tester 위임 직전) 호출로 안내한다. 단일 위임이 `7200000`ms를 넘는 경우는 범위 밖(잔여 리스크).
- **A-02**: 409 오류는 MCP 도구에서 `isError` + 고정 문구 텍스트로 전달되며, 스킬은 문자열 `claim-token-mismatch` 포함 여부로 판정한다(`daemon-client.ts:215-227`).
- **A-03**: intent `## 배경 · 결정 · 참조`의 스킬 라인 번호는 "2026-12-08 기준 부근 값"으로 명시되어 있으며, 실측 결과 `:18-19` 일치, `:43`→실제 S2 조회·선점 `:44`(`:43`은 S2 전제 검증), `:133`→실제 E-7 `:137`, `:140`→실제 `중단 시 해제` `:144`로 드리프트가 있다. 본 spec §3.1은 실측값을 사용한다(intent는 수정 금지 — 드리프트 기록만).

### 9.2 리스크
- **R-01 (후행 대규모 개편 충돌)**: 같은 SKILL.md를 zAgentSet INT-20261208-211542(라우팅·실행 순서 개편·`references/` 분리, planned)가 후행으로 대규모 수정 예정이며, 211542 intent는 본 intent 반영본을 기준선으로 삼는다고 명시(211542 intent 문서의 참조 항목). 따라서 본 작업은 claimToken/renew 최소 수정만 수행하고 먼저 커밋·배포를 완료해야 한다(211542 선착수 금지).
- **R-02 (저장소 교차)**: intent는 CSSPicker 저장소에 있으나 수정은 zAgentSet 저장소 `src/skills/`에서 발생한다. 커밋은 zAgentSet에서, intent 진행 기록은 CSSPicker에서 각각 수행한다.
- **R-03 (배포 절차)**: zAgentSet `AGENTS.md:133-134`는 `src/skills/` 수정 시 VM 격리 검증 후 호스트 sync를 요구하나, 호스트는 macOS(Hyper-V 미가용)이다 — §10 Q2.
- **R-04 (renew notFound 처리)**: claim 만료 후 다른 소비자가 재-claim한 id를 S5 `mark_changes_applied`에 포함하면 배치 전체가 409로 거부된다 — §10 Q1.
- **R-05 (단일 위임 장기화)**: 한 번의 위임이 2h를 넘으면 경계 기반 renew로는 만료를 막지 못한다(A-01, 저빈도).

### 9.3 인계 충실성 대조 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구 | `## 배경 · 결정 · 참조` 원 요구 | §1 | §2 | 통과 |
| ② 문제·목표 | `## 문제`·`## 제안 결과` | §1·§4 | §1 | 통과 |
| ③ 결정(D-n) | D-01(별도 후속 intent·P1), 미해결 질문 답변(190000 별도 진행) | §2 Out-of-scope | §5 | 통과 |
| ④ 코드 참조(`경로:라인`) | 참조 4줄(SKILL.md:18-19·43·133·140) | §3.1(실측 ±0행 재확인, 드리프트 A-03 기록) | §2 | 통과 |
| ⑤ 영향 시스템 | `## 영향 사용자 및 시스템` | §3 | §5 | 통과 |
| ⑥ 제약 | `## 제약`(계약 SSOT·§A 3호 ②·토큰 비노출·인코딩) | §1·§5·§2 | §1·§4 | 통과 |
| ⑦ 범위 밖·전제 | CSSPicker 코드 변경 없음·스킬 문서만 | §2 Out-of-scope | §5 | 통과 |
| ⑧ 환경·재현 | v0.1.81 + 현행 S5 `mark_changes_applied({ ids })` → `409 claim-token-mismatch` | §1·§7 | §4 | 통과 |
| ⑨ 인계 지시 | 질문 확정 → specplan → 스킬 수정(§1 도구 표·S2·S5·E-7·중단 시 해제·renew 안내) | §2 In-scope | §2·§3 | 통과 |
| ⑩ 미확정·가정 | 미해결 질문 1건(답변 완료) | §9.1·§10 | §5 | 통과 |
| ⑪ 관련 intent | INT-20261206-185959·INT-20261206-190000 (+후행 INT-20261208-211542) | §2·§3.2·§9.2 | §5 | 통과 |
- **원문 보존**: `7200000`ms·`409 claim-token-mismatch`·`list_pending_changes({ workspaceRoot, claim: true })`·`v0.1.81`·도구 5종 명칭 원문 유지.
- **`경로:라인` 재실존**: §3의 모든 `경로:라인`은 2026-12-08 실측 ±0행 확인.
- **모의 독해 판정**: 새 세션이 spec §3.1 표와 §6 목표 형태, plan §2 Step만으로 수정 위치·문구·검증 명령을 특정할 수 있음 — 통과(단, §10 2건 확정 필요).

## 10. 미해결 질문 (Open questions)
- [x] **Q1 (`renew_changes` `notFoundIds` ≠ ∅ 처리)**: renew 결과 `notFoundIds`에 든 id(claim 만료로 `pending` 복귀 또는 다른 소비자 재-claim 가능)를 S5에서 어떻게 다룰지? *(권장: 해당 id는 반영을 계속하되 S5 `mark_changes_applied`·`release_changes` 대상에서 제외하고 `claim 상실` id로 보고 — 타 소비자 재-claim 시 배치 전체 409 원자 거부를 피함. 대안: 그대로 포함하고 409 발생 시 E-13)* → 답변: 권장안 — 해당 id는 소스 반영 유지, S5 `mark_changes_applied`·`release_changes` 대상에서 제외하고 `claim 상실` id로 보고 (2026-12-08)
- [x] **Q2 (배포 경로)**: zAgentSet `AGENTS.md:133-134`는 `src/skills/` 수정 후 Hyper-V VM 격리 검증 → 호스트 sync를 요구하나 현재 호스트는 macOS다. 배포를 어떻게 수행할지? *(권장: 정적 검증(인코딩·`bash -n`)과 `./update.sh --dry-run` 후 사용자 명시 호스트 반영 지시로 `./update.sh`(= `scripts/sync.sh sync`) 실행 및 배포본 `diff -q` 확인 — `AGENTS.md:133` "사용자의 명시적 호스트 반영 지시" 경로)* → 답변: 권장안 — 정적 검증·`./update.sh --dry-run` 선행, 사용자 명시 호스트 반영 지시 시 `./update.sh` 실행 후 배포본 `diff -q` 확인 (2026-12-08)
