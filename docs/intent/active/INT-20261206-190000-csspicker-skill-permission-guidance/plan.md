# Plan: z_skill_csspicker 에이전트 편집 권한 확인 모드 권장·허용 경로 프로젝트 한정 안내 추가
- Intent: [INT-20261206-190000](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**
- **근거**: 수정 분량은 단일 스킬 문서(`zAgentSet/src/skills/z_skill_csspicker/SKILL.md`)와 워크로그(`WORKS.md`·`WORKS_HISTORY.md`)에 국한되어 런타임 코드 빌드·E2E 영향은 없다. 그러나 ① 외부 `[배포·계약 자산 경로]`(`zAgentSet/src/skills/`)에 실질 운영 보안 정책을 추가하고 ② `INT-20261206-005538 D-06`·`INT-20261204-014558` 연동 계약과의 정합성을 교차 검증해야 하며 ③ `zAgentSet/AGENTS.md:116-119`에 따라 `§A` `필수(하드)` 2-pass 게이트가 강제되므로 Tier 1 Fast-path를 적용하지 않고 Tier 2로 산정한다.

## 2. 실행 순서 (Steps)
1. **Step 1 — 사전 상태 및 병행 작업 범위 확인**
   - 대상: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md:14-31`, `zAgentSet` git 워킹 트리
   - 작업: 원본 `SKILL.md` 최신 상태(실측 144줄)와 `:25`(`순수 데이터 규칙` 끝) 직후 삽입 위치를 확인하고, `INT-20261204-014558 T-08` 후속(`zAgentSet` 스킬·`README.md:205` 문구·`update.sh --dry-run` 점검)과 동일 작업 단위로 묶어 진행할지 확인한다.
   - 검증: `SKILL.md` 실측 줄 수 및 삽입 지점 일치 확인.
   - 롤백: 읽기 전용 단계(롤백 불필요).
2. **Step 2 — `z_skill_csspicker/SKILL.md` 운영 보안 안내 추가 (`zAgentSet` 저장소)**
   - 대상: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md:25-26` (`zAgent-code-implementer` 위임)
   - 작업: `## 1. 핵심 정책` `:25` 직후에 **실행 환경 권장(운영 보안)** 항목(2~4줄)을 추가해 `spec.md` §4 FR-1~FR-4 및 §6 필수 의미 4요소(편집 권한 확인 모드 권장, 권한 확인 생략 모드 시 가드 우회 경고, 허용 경로 `workspaceRoot` 프로젝트 한정 및 데몬 격리와의 구분, 하네스 중립·`HITL 없음` 양립, `note`·`rawCss`·`styleRequest` 포괄)를 반영한다. 하네스 전역 배포본(`/Users/dev-juhee/.gemini/config/skills/z_skill_csspicker/SKILL.md`)은 직접 편집하지 않는다.
   - 검증: `git -C /Users/dev-juhee/dev-Joy/zAgentSet diff src/skills/z_skill_csspicker/SKILL.md`로 최소 diff 및 기존 `:1-25`, `:26-144` 무변경 확인.
   - 롤백: `git -C /Users/dev-juhee/dev-Joy/zAgentSet checkout -- src/skills/z_skill_csspicker/SKILL.md`.
3. **Step 3 — `zAgentSet` 워크로그 기록**
   - 대상: `/Users/dev-juhee/dev-Joy/zAgentSet/docs/works/WORKS.md`, `/Users/dev-juhee/dev-Joy/zAgentSet/docs/works/WORKS_HISTORY.md` (`zAgentSet/AGENTS.md:41-42`)
   - 작업: `src/skills/z_skill_csspicker/SKILL.md` 변경 요지와 관련 Intent(`INT-20261206-190000`, 병행 시 `INT-20261204-014558 T-08`)를 기록한다.
   - 검증: `git -C /Users/dev-juhee/dev-Joy/zAgentSet diff docs/works/`로 기록 형식 확인.
   - 롤백: `git -C /Users/dev-juhee/dev-Joy/zAgentSet checkout -- docs/works/WORKS.md docs/works/WORKS_HISTORY.md`.
4. **Step 4 — 정적 · 배포 dry-run · 정합성 2-pass 검증**
   - 대상: `zAgentSet` 변경 파일 + `CSSPicker` 문서 (`zAgent-code-tester` → `zAgent-conformance-reviewer` 2-pass)
   - 작업:
     - `zAgentSet/src/skills/z_skill_csspicker/SKILL.md`의 YAML frontmatter·UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행 검증.
     - `bash /Users/dev-juhee/dev-Joy/zAgentSet/update.sh --dry-run` 실행(호스트 직접 `Sync` 금지, `zAgentSet/AGENTS.md:125-130`).
     - `CSSPicker` 루트에서 `node scripts/verify-docs.mjs` 실행.
     - `zAgent-conformance-reviewer` 2-pass로 `spec.md` §8 AC-1~AC-6 대조.
   - 검증: 전 검증 명령 Exit 0, 2-pass 정합성 판정 `PASS`(또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`).
   - 롤백: 실패 시 `zAgent-code-implementer` 회귀 수정(세션 합산 루프 상한 3회).
5. **Step 5 — 전역 배포 안내(승인 시) 및 `CSSPicker` Intent 완료 전이**
   - 대상: `CSSPicker` `docs/intent/planned/INT-20261206-190000-csspicker-skill-permission-guidance/`
   - 작업: 사용자 명시 승인이 있는 경우에만 Hyper-V VM 선검증 후 전역 `Sync`를 수행한다(`zAgentSet/AGENTS.md:125-130`). 구현·검증 완료 후 사용자 확인을 거쳐 `result.md` 생성 및 `done/` 전이·`INDEX.md` 재작성을 수행한다.
   - 검증: `node scripts/verify-docs.mjs` 통과 및 `INDEX.md` 정합 확인.
   - 롤백: `git revert` 또는 `done/` → `active/` 복원.

## 3. Intent 태스크 매핑
`intent.md` `## 작업`은 현재 `T-01` 1건(`착수 시 분해 예정`)만 등록되어 있으며, 구현 착수(`planned` → `active`) 시 아래 분해안을 적용한다.

| Intent 태스크 | 상태 | Plan Step 매핑 | 착수 시 권장 분해 |
| :--- | :---: | :--- | :--- |
| `T-01 [P2] (착수 시 분해 예정)` | `[ ]` | Step 1 ~ Step 5 전체 | `T-01`: `SKILL.md` 운영 보안 안내 추가(Step 1~2) / `T-02`: `zAgentSet` 워크로그 기록(Step 3) / `T-03`: 인코딩·`--dry-run`·정합성 2-pass 검증(Step 4) / `T-04`: 전역 배포 안내 및 완료 전이(Step 5) |

- **병행 작업 연계 (`intent.md` `- 인계 지시:`)**: `INT-20261204-014558 T-08` 후속(`zAgentSet` 스킬 수정·`README.md:205` 문구·`update.sh --dry-run` 점검)과 intent 취소·병합 없이 동일 작업 단위로 묶어 진행 가능하다.

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ② 배포·계약 자산 경로 실질 정책 변경·④ 보안 신호 / 방식: 2-pass
- **정적 · 문서 검증 (`zAgent-code-tester`)**:
  1. `CSSPicker` 저장소: `node scripts/verify-docs.mjs` → `r1=0 r2=0 r3=0 r4=0 r5=0` (Exit 0).
  2. `zAgentSet` 저장소: `src/skills/z_skill_csspicker/SKILL.md` UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·YAML frontmatter 유지 확인.
  3. `zAgentSet` 배포 사전 검증: `bash /Users/dev-juhee/dev-Joy/zAgentSet/update.sh --dry-run` Exit 0 (호스트 전역 쓰기 0건).
  4. 하네스 전역 배포본(`/Users/dev-juhee/.gemini/config/skills/z_skill_csspicker/SKILL.md`) 무단 수동 편집 없음 확인.
- **정합성 검증 (`zAgent-conformance-reviewer`, 2-pass)**:
  - `spec.md` §8 AC-1~AC-6 전 항목 `파일:라인` 증거 대조 → `PASS` 또는 비차단 근거 1줄이 기재된 `PASS_WITH_NOTES`.
- **단위 · 브라우저 테스트**: 해당 없음(프롬프트 문서 정책 추가 전용, 비런타임·비F-E; `intent.md` `환경·재현: (해당 사항 없음)`).

## 5. 리스크 · 파급
- **외부 저장소 경계 (`zAgentSet` ↔ `CSSPicker`)**: `SKILL.md`·워크로그 수정과 커밋은 `zAgentSet` 저장소 소관이므로 두 저장소의 변경 범위와 커밋 단위를 명확히 분리한다(`INT-20261204-014558` 범위 밖·전제 및 `D-01` 승격 단위 준수).
- **전역 쓰기 격리 위반 방지 (`zAgentSet/AGENTS.md:125-130`)**: 호스트에서 `--dry-run` 없이 `update.sh`/`scripts/sync.sh sync`를 실행하지 않으며, 전역 반영은 사용자 명시 승인 및 Hyper-V VM 선검증 절차를 따른다.
- **선행 intent 미구현 상태와의 양립 (`INT-20261206-005538` `planned`)**: 현행 `SKILL.md`에 `styleRequest` 절차가 아직 없으므로 `note`·`rawCss`·`styleRequest`를 함께 포괄해 `005538` 구현 전후 모두 문맥이 자연스럽도록 유지한다.
- **기존 정책(`SKILL.md:27` `HITL 없음`)과의 혼선 방지**: 스킬 오케스트레이션 질문 생략과 하네스 권한 확인 모드의 계층 차이를 명시해 오해를 차단한다.
- **기각 접근**: 특정 하네스 제품 CLI 플래그·GUI 경로 하드코딩(`SKILL.md:29` 하네스 중립 위반), `D-06` 가드 동작 자체 수정(범위 밖)은 채택하지 않는다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: SKILL.md(144줄) 최신 상태 · 014558 T-08 병행 여부 확인"] --> S2["Step 2: zAgentSet/src/skills/z_skill_csspicker/SKILL.md 운영 보안 안내 추가"]
  S2 --> S3["Step 3: zAgentSet WORKS.md · WORKS_HISTORY.md 기록"]
  S3 --> S4["Step 4: 인코딩 · update.sh --dry-run · verify-docs.mjs 검증"]
  S4 --> G1{"zAgent-conformance-reviewer 2-pass PASS?"}
  G1 -- "FAIL (루프 <= 3회)" --> S2
  G1 -- "PASS" --> S5["Step 5: 완료 보고 · 승인 시 VM 검증 후 전역 Sync · done 전이"]
```
