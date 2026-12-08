# Plan: z_skill_csspicker 에이전트 편집 권한 확인 모드 권장·허용 경로 프로젝트 한정 안내 추가
- Intent: [INT-20261206-190000](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-08T18:55:00+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)**
- **근거**: `zAgentSet/AGENTS.md` §5에서 Tier 3은 `[배포·계약 자산 경로]`의 **실질 규칙·계약·스크립트·설정 변경**으로 정의되며, 본 변경은 `zAgentSet/src/skills/z_skill_csspicker/SKILL.md` `## 1. 핵심 정책`에 **새 운영 보안 정책**(편집 권한 확인 모드 권장·권한 확인 생략 모드 경고·허용 경로 프로젝트 한정)을 추가하는 **실질 규칙 변경**이다(문구·오타·포맷 보정인 비시맨틱 보정에 해당하지 않는다).
- **동일 클래스 선례**: 같은 파일(`src/skills/z_skill_csspicker/SKILL.md`)을 수정한 `TASK_113`·`TASK_115`·`TASK_116`은 모두 Tier 3으로 산정·기록되었다(`zAgentSet/docs/works/WORKS.md` `TASK_113`·`TASK_115`·`TASK_116` 항목).
- **`§A` 게이트 불변**: 경로·보안 신호가 Tier 산정보다 우선한다는 판정 축에 따라 `필수(하드)` ②(배포·계약 자산 경로 실질 정책 변경)·④(보안 신호) / 2-pass는 Tier 상향과 무관하게 그대로 유지된다.
- **정정: 2차 반증 검토(2026-12-08)에서 Tier 2 → Tier 3 상향(SSOT §5 근거)** — 종전 서술이 스스로 "실질 운영 보안 정책"이라 명시하면서 Tier 2를 적용한 자기모순을 해소했다.

## 2. 실행 순서 (Steps)
1. **Step 1 — 사전 상태 및 병행 작업 범위 확인**
   - 대상: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md:14-37`, `zAgentSet` git 워킹 트리
   - 작업: 원본 `SKILL.md` 최신 상태(현행 179줄)와 `:27`(`순수 데이터 규칙` 블록 종료) 직후 삽입 위치를 확인하고, `INT-20261204-014558 T-08` 후속(`zAgentSet` 스킬·`zAgentSet/README.md` §4 「새 MCP 서버 추가하기」 MCP 5종 문구·`update.sh --dry-run` 점검)과 동일 작업 단위로 묶어 진행할지 확인한다.
   - 검증: `SKILL.md` 실측 줄 수 및 삽입 지점 일치 확인.
   - 롤백: 읽기 전용 단계(롤백 불필요).
2. **Step 2 — `z_skill_csspicker/SKILL.md` 운영 보안 안내 추가 (`zAgentSet` 저장소)**
   - 대상: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md:27` 뒤 · `:32` 앞 (`zAgent-code-implementer` 위임)
   - 작업: `## 1. 핵심 정책` `:27` 직후(`:28-31`, 4줄)에 **실행 환경 권장(운영 보안)** 항목을 추가해 `spec.md` §4 FR-1~FR-4 및 §6 필수 의미 4요소(편집 권한 확인 모드 권장, 권한 확인 생략 모드 시 가드 우회 경고, 허용 경로 `workspaceRoot` 프로젝트 한정 및 데몬 격리와의 구분, 하네스 중립·`HITL 없음` 양립, `note`·`rawCss`·`styleRequest` 포괄)를 반영한다. 하네스 전역 배포본(`/Users/dev-juhee/.gemini/config/skills/z_skill_csspicker/SKILL.md`)은 직접 편집하지 않는다. 단, `## 1. 핵심 정책`에 `- **실행 환경 권장 (운영 보안)**:` 블록이 **이미 존재하면 중복 삽입하지 않고 건너뛴다**(멱등 가드 — 재실행·부분 반영 복구 시 무변경).
   - 검증: `git -C /Users/dev-juhee/dev-Joy/zAgentSet diff src/skills/z_skill_csspicker/SKILL.md`로 최소 diff 및 기존 `:1-27`, `:32-179` 무변경 확인.
   - 롤백: `git -C /Users/dev-juhee/dev-Joy/zAgentSet checkout -- src/skills/z_skill_csspicker/SKILL.md`.
3. **Step 3 — `zAgentSet` 워크로그 기록**
   - 대상: `/Users/dev-juhee/dev-Joy/zAgentSet/docs/works/WORKS.md`, `/Users/dev-juhee/dev-Joy/zAgentSet/docs/works/WORKS_HISTORY.md` (`zAgentSet/AGENTS.md` §2.5)
   - 작업: `src/skills/z_skill_csspicker/SKILL.md` 변경 요지와 관련 Intent(`INT-20261206-190000`, 병행 시 `INT-20261204-014558 T-08`)를 기록한다.
   - 검증: `git -C /Users/dev-juhee/dev-Joy/zAgentSet diff docs/works/`로 기록 형식 확인.
   - 롤백: `git -C /Users/dev-juhee/dev-Joy/zAgentSet checkout -- docs/works/WORKS.md docs/works/WORKS_HISTORY.md`.
4. **Step 4 — 정적 · 배포 dry-run · 정합성 2-pass 검증**
   - 대상: `zAgentSet` 변경 파일 + `CSSPicker` 문서 (`zAgent-code-tester` → `zAgent-conformance-reviewer` 2-pass)
   - 작업:
     - `zAgentSet/src/skills/z_skill_csspicker/SKILL.md`의 YAML frontmatter·UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행 검증.
     - `bash /Users/dev-juhee/dev-Joy/zAgentSet/update.sh --dry-run` 실행(호스트 직접 `Sync` 금지, `zAgentSet/AGENTS.md` §5.1).
     - `CSSPicker` 루트에서 `node scripts/verify-docs.mjs` 실행.
     - `zAgent-conformance-reviewer` 2-pass로 `spec.md` §8 AC-1~AC-6 대조.
   - 검증: 전 검증 명령 Exit 0, 2-pass 정합성 판정 `PASS`(또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`).
   - 롤백: 실패 시 `zAgent-code-implementer` 회귀 수정(세션 합산 루프 상한 3회).
5. **Step 5 — 전역 배포 안내(승인 시) 및 `CSSPicker` Intent 완료 전이**
   - 대상: `CSSPicker` `docs/intent/active/INT-20261206-190000-csspicker-skill-permission-guidance/`
   - 작업: 사용자 명시 승인이 있는 경우에만 Hyper-V VM 선검증 후 전역 `Sync`를 수행한다(`zAgentSet/AGENTS.md` §5.1). 구현·검증 완료 후 사용자 확인을 거쳐 `result.md` 생성 및 `done/` 전이·`INDEX.md` 재작성을 수행한다.
   - 검증: `node scripts/verify-docs.mjs` 통과 및 `INDEX.md` 정합 확인.
   - 롤백: `git revert` 또는 `done/` → `active/` 복원.

## 3. Intent 태스크 매핑
`intent.md` `## 작업`은 착수 시 아래 분해안대로 `T-01`~`T-04`로 분해·적용되었으며(T-01·T-02·T-03 완료 / T-04 사용자 확인 대기), Plan Step과의 매핑은 다음과 같다.

| Intent 태스크 | 상태 | Plan Step 매핑 |
| :--- | :---: | :--- |
| `T-01 [P2]` `zAgentSet/src/skills/z_skill_csspicker/SKILL.md` 운영 보안 안내 추가 | `[x]` 완료 | Step 1~2 |
| `T-02 [P2]` `zAgentSet` 워크로그(`WORKS.md`·`WORKS_HISTORY.md`) 기록 | `[x]` 완료 | Step 3 |
| `T-03 [P2]` 인코딩·`update.sh --dry-run`·`verify-docs.mjs`·정합성 2-pass 검증 | `[x]` 완료 | Step 4 |
| `T-04 [P2]` 전역 배포 안내 및 완료 전이(사용자 확인 후) | `[ ]` 사용자 확인 대기 | Step 5 |

- **병행 작업 연계 (`intent.md` `- 인계 지시:`)**: `INT-20261204-014558 T-08` 후속(`zAgentSet` 스킬 수정·`zAgentSet/README.md` §4 「새 MCP 서버 추가하기」 MCP 5종 문구·`update.sh --dry-run` 점검)과 intent 취소·병합 없이 동일 작업 단위로 묶어 진행 가능하다.

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ② 배포·계약 자산 경로 실질 정책 변경·④ 보안 신호 / 방식: 2-pass
- **Tier 3 DoD 적용 (본 저장소 특화)**: `zAgentSet`은 빌드 시스템·런타임 코드·`*.md` 자산 대상 단위 테스트가 없는 프롬프트·스킬 자산 저장소이며(`tools/tests/`·`scripts/tests/`는 설치·동기화 엔진 전용으로 본 마크다운 변경에 신호가 없다), Tier 3 DoD의 전체 빌드·정적 분석·테스트는 `zAgentSet/AGENTS.md` §2.4 인코딩(UTF-8 No BOM·순수 LF·`ensure-bom.ps1 -Check`) + YAML frontmatter 파싱(`ruby -ryaml`) + `bash scripts/sync.sh sync --dry-run` Exit 0 + `§A` `필수(하드)` 2-pass로 충족한다.
- 위 검증 집합은 동일 클래스 Tier 3 선례 `TASK_113`·`TASK_115`·`TASK_116`이 사용한 것과 동일하다(`zAgentSet/docs/works/WORKS.md` `TASK_113`·`TASK_115`·`TASK_116` 항목).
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
- **전역 쓰기 격리 위반 방지 (`zAgentSet/AGENTS.md` §5.1)**: 호스트에서 `--dry-run` 없이 `update.sh`/`scripts/sync.sh sync`를 실행하지 않으며, 전역 반영은 사용자 명시 승인 및 Hyper-V VM 선검증 절차를 따른다.
- **선행 intent 구현 완료 상태와의 양립 (`INT-20261206-005538` `done`)**: 현행 `SKILL.md`에 `styleRequest` 절차가 이미 반영되어 있으므로 `note`·`rawCss`·`styleRequest`를 함께 포괄해 구현 전후 모두 문맥이 자연스럽도록 유지한다.
- **기존 정책(`SKILL.md:33` `HITL 없음`)과의 혼선 방지**: 스킬 오케스트레이션 질문 생략과 하네스 권한 확인 모드의 계층 차이를 명시해 오해를 차단한다.
- **기각 접근**: 특정 하네스 제품 CLI 플래그·GUI 경로 하드코딩(`SKILL.md:35` 하네스 중립 위반), `D-06` 가드 동작 자체 수정(범위 밖)은 채택하지 않는다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: SKILL.md(179줄) 최신 상태 · 014558 T-08 병행 여부 확인"] --> S2["Step 2: zAgentSet/src/skills/z_skill_csspicker/SKILL.md 운영 보안 안내 추가"]
  S2 --> S3["Step 3: zAgentSet WORKS.md · WORKS_HISTORY.md 기록"]
  S3 --> S4["Step 4: 인코딩 · update.sh --dry-run · verify-docs.mjs 검증"]
  S4 --> G1{"zAgent-conformance-reviewer 2-pass PASS?"}
  G1 -- "FAIL (루프 <= 3회)" --> S2
  G1 -- "PASS" --> S5["Step 5: 완료 보고 · 승인 시 VM 검증 후 전역 Sync · done 전이"]
```
