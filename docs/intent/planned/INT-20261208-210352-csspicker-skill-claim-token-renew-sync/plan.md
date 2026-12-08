# Plan: z_skill_csspicker claimToken·renew_changes 계약 동기화
- Intent: [INT-20261208-210352](intent.md) | Tier: 2 | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T21:31:49+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: 변경 파일 1개(zAgentSet `src/skills/z_skill_csspicker/SKILL.md`)·단일 모듈이나, 스킬 실행 절차의 MCP 호출 계약(입력 인자·예외 분기 E-13·renew 호출 시점)을 바꾸는 실질 규칙 변경이므로 Tier 1(비시맨틱 교정) 불가. 전역 구조·다중 모듈 영향 없음 → Tier 3 아님.
- **하드 게이트**: 변경 경로가 `[배포·계약 자산 경로]` `src/skills/`이고 실질 규칙·계약 변경이므로 Tier와 무관하게 `~/.zAgentSet/prompts/AGENTS.md §A` 3호 ② `필수(하드)` 확정(1·2·4호 배제).
- **설계 단계**: Tier 2이므로 `zAgent-code-planner` 필수(spec §3.1·§6 목표 형태를 입력으로 문구 확정).

## 2. 실행 순서 (Steps)
| Step | 내용 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- |
| S0 | 선행 확인: spec §10 Q1·Q2 확정, zAgentSet `git status`에서 `src/skills/z_skill_csspicker/SKILL.md` 미변경·INT-20261208-211542 미착수 확인 | `git -C ~/dev-Joy/zAgentSet status --short -- src/skills/z_skill_csspicker` 출력 0줄 | - |
| S1 | `zAgent-code-planner`: spec §3.1 위치별 최종 문구 확정(Q1 확정안 반영) | 설계 산출물에 §3.1 16개 위치 모두 매핑 | - |
| S2 | implementer: `SKILL.md:12` 공유 계약 인용에 `§6.4.4`·`INT-20261206-185959` 추가, `:17-19` 도구 표 `claimToken` 반영, `:20` 뒤 `renew_changes` 행 신설, `:21` 오류 형식에 E-13 분기 구절, `:36` 비밀 보호에 `claimToken` (FR-01·FR-06·FR-07·FR-08) | AC-01·AC-07 `rg` | `git checkout -- src/skills/z_skill_csspicker/SKILL.md` |
| S3 | implementer: `:44` S2 `claimToken` 보관, `:46` S4 위임 직전 `renew_changes({ ids, claimToken })`, `:47` S5 `mark_changes_applied`·`release_changes`에 `claimToken` (FR-02·FR-03·FR-05) | AC-02·AC-03·AC-04 `rg` | 동일 |
| S4 | implementer: `:137` E-7·`:144` 중단 시 해제 `release_changes`에 `claimToken`, `:142` 뒤 E-13 행 신설 (FR-04·FR-06) | AC-03·AC-05 | 동일 |
| S5 | implementer: `:151-152` 보고 형식에 `- 연장:` 줄·409 실패 표기, `:166` 비출력 문구에 `claimToken` (FR-05·FR-07) | AC-04·AC-06 | 동일 |
| S6 | tester(Tier 2): 인코딩(BOM 0·CR 0·EOF 개행)·표 열 수·AC-01~AC-09·AC-11 `rg`/`git diff --stat` | 전 명령 exit 0·기대 건수 | 실패 시 implementer 루프(합산 3회) |
| S7 | conformance-reviewer 2-pass(1차 순방향 → 2차 반증 전용) | AC-12 `PASS`/근거 있는 `PASS_WITH_NOTES` | FAIL 시 수정 루프 |
| S8 | 배포(Q2 확정 경로, 권장: `./update.sh --dry-run` → 사용자 지시 후 `./update.sh`) 및 배포본 `diff -q` | AC-10 | 재배포 또는 이전 커밋 재sync |
| S9 | zAgentSet 커밋(사용자 지시 시), CSSPicker intent 진행 기록·`done` 전이는 사용자 확인 후 | - | `git revert` |

## 3. Intent 태스크 매핑
| T-NN | 내용 | Step | FR |
| :--- | :--- | :--- | :--- |
| T-01 | 스킬 §1 도구 표에 `claimToken` 입력·`renew_changes` 도구 반영 | S2 | FR-01·FR-07·FR-08 |
| T-02 | S2 `claimToken` 보관 → S5·E-7·중단 시 해제에서 `mark_changes_applied`·`release_changes`에 전달 | S3·S4 | FR-02·FR-03·FR-04 |
| T-03 | 장기 작업 시 `renew_changes` 주기 호출 안내 및 409 `claim-token-mismatch` 오류 처리 추가 | S3·S4·S5 | FR-05·FR-06·FR-07 |
- 공통 검증·배포: S6~S8(태스크 외 DoD).

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ② `[배포·계약 자산 경로]` `src/skills/` 실질 규칙·계약 변경 / 방식: 2-pass
- **정적·인코딩(zAgentSet `AGENTS.md:39`·`:134`)**: `head -c3 SKILL.md | xxd`(BOM 없음), `grep -c $'\r' SKILL.md` = 0, `tail -c1 SKILL.md | xxd` = `0a`.
- **내용 AC**: spec AC-01~AC-07 `rg` 명령(작업 디렉터리 `~/dev-Joy/zAgentSet`).
- **범위**: `git -C ~/dev-Joy/zAgentSet diff --stat` = SKILL.md 1파일(AC-08), `git -C ~/dev-Joy/CSSPicker diff --stat -- packages/` = 0(AC-11).
- **배포**: `./update.sh --dry-run` exit 0 → (Q2 확정 시) `./update.sh` exit 0 → `diff -q src/skills/z_skill_csspicker/SKILL.md ~/.zAgentSet/skills/z_skill_csspicker/SKILL.md` 무차이(AC-10).
- **선택 실측(인프라 가용 시)**: CSSPicker v0.1.81 데몬 기동 상태에서 스킬 흐름으로 `list_pending_changes({ workspaceRoot, claim: true })` → `renew_changes` → `mark_changes_applied`/`release_changes`(토큰 전달) 409 0건 확인. 데몬 미가용 시 `미수행(사유: 인프라 미제공)`.
- **완료 조건**: tester Pass + conformance 2-pass `PASS`/근거 있는 `PASS_WITH_NOTES` + 배포본 동일.

## 5. 리스크 · 파급
- **후행 개편(R-01)**: zAgentSet INT-20261208-211542가 본 반영본을 기준선으로 같은 SKILL.md를 대규모 개편 예정 — 최소 diff 유지, 본 작업 커밋·배포 완료 전 211542 착수 금지.
- **저장소 교차(R-02)**: 수정·커밋은 zAgentSet, intent 문서·진행 기록은 CSSPicker. 결정 경계: 190000(권한 안내)은 done·별도 진행 확정(병합 없음), 185959는 계약 SSOT 제공자(done).
- **배포 절차(R-03)**: macOS 호스트에서 VM 선검증 불가 — spec §10 Q2 확정 필요.
- **409 배치 거부(R-04)**: renew `notFoundIds` 처리 — spec §10 Q1 확정 필요.
- **파급**: 스킬 사용자(오케스트레이터) 동작만 변경, CSSPicker 런타임·계약 불변. 롤백은 zAgentSet `git revert` 후 재sync.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[S0 선행 확인: §10 Q1·Q2 확정, 211542 미착수] --> B[S1 planner 문구 확정]
  B --> C[S2 §1 도구 표·SSOT 인용·비밀 보호]
  C --> D[S3 S2 보관·S4 renew·S5 토큰 전달]
  D --> E[S4 E-7·중단 시 해제·E-13]
  E --> F[S5 §6 보고 형식]
  F --> G{S6 tester Pass?}
  G -- 아니오 --> C
  G -- 예 --> H{S7 conformance 2-pass PASS?}
  H -- 아니오 --> C
  H -- 예 --> I[S8 update.sh dry-run → 배포 → diff -q]
  I --> J[S9 커밋·intent 기록 → 211542 착수 가능]
```
