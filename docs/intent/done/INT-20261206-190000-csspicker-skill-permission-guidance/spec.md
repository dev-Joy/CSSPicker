# Spec: z_skill_csspicker 에이전트 편집 권한 확인 모드 권장·허용 경로 프로젝트 한정 안내 추가
- Intent: [INT-20261206-190000](intent.md) | Status: active | 작성일: 2026-12-06
- Intent updated_at: 2026-12-08T18:55:00+09:00

## 1. 개요
- **목적**: `z_skill_csspicker` 스킬 원본(`/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md`, 현행 179줄)에 에이전트 실행 환경 운영 보안 안내("편집 권한 확인 모드 권장·허용 경로 프로젝트 한정")를 추가한다. 이를 통해 `styleRequest` 처리 및 일반 CSSPicker 변경 반영 시 프롬프트 수준 가드(`INT-20261206-005538 D-06` 등)가 우회되더라도 하네스 수준의 2차 방어선을 확보하도록 사용자를 안내한다.
- **원 요구 · 출처**: `docs/intent/_ideas/INBOX.md` `IDEA-20261206-130620`(출처: 성능·보안·최적화 점검 2026-12-06, 승격 2026-12-06) — "`styleRequest` 처리 에이전트가 권한 확인 생략 모드로 돌면 D-06 가드 우회 시 방어 수단 없음 → `z_skill_csspicker`(`INT-20261204-014558`)에 '편집 권한 확인 모드 권장·허용 경로 프로젝트 한정' 안내 추가".
- **문제 · 영향**: `styleRequest` 등 외부·사용자 유래 입력을 처리하는 에이전트가 권한 확인 생략 모드로 실행되거나 파일 쓰기 허용 경로가 프로젝트 외부까지 열려 있으면, D-06 가드 우회 시 대상 프로젝트 파일 시스템과 외부 경로를 보호할 2차 방어 수단이 없다. 영향 대상은 CSSPicker 변경을 반영하는 에이전트 운영자와 대상 프로젝트 파일 시스템이다.
- **선행 · 인계 맥락**: `INT-20261206-005538`은 작성 시점(2026-12-06) `planned`였으나 2026-12-07 `done`으로 전이되어 `styleRequest`·`userDesiredVisualResult` 문구가 현행 `SKILL.md`(179줄)에 이미 반영되어 있다(`styleRequest`가 `SKILL.md` 5개 행(`:30`, `:69`, `:70`, `:108`, `:109`)에 등장). 따라서 안내 문구는 `styleRequest` 단독 시나리오뿐 아니라 현행 CSSPicker 변경 반영 전반(`note`·`rawCss`·페이지 유래 텍스트 포함)에 적용되도록 배치하며, 구현 시 `INT-20261204-014558 T-08` 후속(`zAgentSet` 스킬 수정)과 intent 취소·병합 없이 동일 작업 단위로 묶어 진행할 수 있다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md` `## 1. 핵심 정책`에 다음 운영 보안 안내 항목 추가:
  1. 에이전트를 **편집 권한 확인 모드**로 실행할 것을 권장하고, 권한 확인 생략 모드로 실행할 경우 가드 우회 시 2차 방어 수단이 없음을 경고.
  2. 에이전트 실행 환경의 **허용 경로를 대상 프로젝트(`workspaceRoot`) 내부로 한정**할 것을 권장하고, 데몬/판정 수준 `workspaceRoot` 격리와의 역할 구분을 명시.
- `zAgentSet` 저장소 규약에 따른 후속 절차: `docs/works/WORKS.md`·`WORKS_HISTORY.md` 변경 이력 기록, UTF-8 No BOM·순수 LF 정적 검증, `update.sh --dry-run` 사전 검증.
- `CSSPicker` 저장소 문서 정합성 검증(`node scripts/verify-docs.mjs` 통과).

### Out-of-scope
- `INT-20261206-005538 D-06` 구조적 가드 자체의 설계·구현·변경(`userDesiredVisualResult` 노출, 길이 상한 500자·제어문자 제거, `url()`/`@import`/`image-set()` 차단 등).
- `z_skill_csspicker`의 MCP 도구 4종 계약, S1~S6 실행 절차, 판정 7규칙(`#1`~`#7`), scope·전략별 반영 규칙(§4), 예외 처리(E-1~E-12)의 로직 변경.
- 특정 하네스 제품 고유 CLI 플래그나 GUI 설정 방법의 제품 종속적 기술(하네스 중립 원칙 유지).
- 하네스 전역 배포본(`/Users/dev-juhee/.gemini/config/skills/z_skill_csspicker/SKILL.md`) 직접 수동 편집.
- 사용자 명시 승인 없는 호스트 전역 `update.sh` / `scripts/sync.sh sync` 실행(`zAgentSet/AGENTS.md` §5.1 전역 쓰기 격리).

### 전제
- `z_skill_csspicker` 원본 파일의 실제 편집·커밋·워크로그 기록은 외부 저장소 `/Users/dev-juhee/dev-Joy/zAgentSet` 소관이며, 본 저장소(`CSSPicker`)는 설계·연동 계약·검증만 소유한다(`INT-20261204-014558` `intent.md` 범위 밖·전제 정합).
- `D-06`은 `INT-20261206-005538` `intent.md` `## 제약` `D-06` styleRequest 구조적 가드 결정이다.

## 3. 영향 시스템 · 모듈 · 데이터
### 실존 파일 및 참조 (현행 179줄 기준)
- `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md:1-179` — `z_skill_csspicker` 원본 스킬(현행 179줄; 작성 시점 144줄 → `TASK_116`에서 175줄 → 본 intent +4줄 = 179줄. 참고: `INT-20261204-014558` 문서에는 119줄로 기재되어 있으나 실측 기준은 179줄).
  - `:14-37` `## 1. 핵심 정책` — 도구 4종 표(`:15-20`), 순수 데이터 규칙(`:23-27`; `userDesiredVisualResult` 하위 불릿 `:26-27`), **`:28-31` 신규 실행 환경 권장(운영 보안)**, 직접 수정 금지(`:32`), HITL 없음·증거 기반 최소 반영(`:33`), 표시 조건(`:34`), 하네스 중립(`:35`), 비밀 보호(`:36`), 범위 밖(`:37`). 작성 시점 편집 권한 확인 모드 권장·허용 경로 프로젝트 한정 문구 **0건** → 현행 **4줄(`:28-31`) 추가 완료**.
  - `:39-58` `## 2. 실행 절차` — S2 전제 검증(`:43`), S2 조회·선점(`:44`), S4 반영·검증 위임(`:46`), S4 위임 입력(`:57`). 기존 경로 제약은 데몬·판정 수준 `workspaceRoot` 격리만 다룸(`:43`, `:44`, `§3 #2`(`:66`), `E-9`(`:139`), `E-11`·`E-12`(`:141-142`)).
- `/Users/dev-juhee/.gemini/config/skills/z_skill_csspicker/SKILL.md`(전문, 현행 175줄) — 하네스 전역 배포본(본 intent 반영 전 원본과 동일, 직접 편집 금지).
- `/Users/dev-juhee/dev-Joy/zAgentSet/AGENTS.md` §2.2 — 3계층 배포(`zAgentSet/src` → `~/.zAgentSet` → 하네스 전역) 및 하네스 전역 수동 편집 금지.
- `/Users/dev-juhee/dev-Joy/zAgentSet/AGENTS.md` §2.4 — 스킬 표준 규격(YAML frontmatter + UTF-8 No BOM·LF).
- `/Users/dev-juhee/dev-Joy/zAgentSet/AGENTS.md` §2.5 — `src/` 변경 시 `docs/works/WORKS.md`·`WORKS_HISTORY.md` 기록 의무.
- `/Users/dev-juhee/dev-Joy/zAgentSet/AGENTS.md` §5 — Tier 1~3 기준(3번째 불릿: `[배포·계약 자산 경로]` 실질 규칙·계약 변경 시 `§A 3호(②) 필수(하드)` 2-pass 적용).
- `/Users/dev-juhee/dev-Joy/zAgentSet/AGENTS.md` §5.1 — 전역 쓰기 격리 원칙(호스트 직접 `Sync` 금지, Hyper-V VM 선검증 필수, 호스트에서는 `--dry-run`·인코딩 정적 검증만 허용; 「호스트 실배포 전환」 불릿의 사용자 명시 지시 시 예외).
- `/Users/dev-juhee/dev-Joy/CSSPicker/AGENTS.md` §1 + `/Users/dev-juhee/dev-Joy/CSSPicker/package.json` `scripts.lint` — 검증 명령(`pnpm lint` = `oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`), `/Users/dev-juhee/dev-Joy/CSSPicker/AGENTS.md` §2 — UTF-8 No BOM·순수 LF·파일 끝 개행·2-space 들여쓰기.
- `/Users/dev-juhee/dev-Joy/CSSPicker/scripts/verify-docs.mjs` `r4 no-line-ref` 규칙(`/(spec|plan|intent)\.md:\d+/`).

### 관련 Intent 문서
- `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/` (`status: planned`, `priority: P2`, 태스크 `7/8`, `T-08` 후속 확인 연계).
- `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/` (`status: done`, `priority: P2`, 2026-12-07 완료·`done/` 전이, `D-06` styleRequest 구조적 가드, `spec.md` `A-4` 가정 및 `R-3` 인계 대상).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (편집 권한 확인 모드 권장 및 생략 모드 경고)**: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md` `## 1. 핵심 정책`에 에이전트를 **편집 권한 확인 모드**(파일 수정·명령 실행 전 사용자 승인 모드)로 실행할 것을 권장하고, **권한 확인 생략 모드**로 실행할 경우 사용자·페이지 유래 입력(`note`·`rawCss`·`styleRequest` 등)으로 프롬프트 가드(`D-06` 등)가 우회될 때 파일 시스템 변조를 차단할 2차 방어 수단이 없음을 경고하는 문구를 추가한다.
- **FR-2 (에이전트 허용 경로 프로젝트 한정 안내)**: 동일 항목에 에이전트 실행 환경(하네스·샌드박스)의 파일 쓰기·명령 허용 경로를 대상 프로젝트 루트(`workspaceRoot`) 내부로 한정해 실행할 것을 권장하고, 이는 데몬·판정 수준의 `workspaceRoot` 격리(`S2`, `§3 #2`, `E-9`)와 별개인 실행 환경 차원의 2차 방어선임을 명시한다.
- **FR-3 (현행 스킬 반영 상태와의 정합)**: `INT-20261206-005538`은 **`done`**(2026-12-07)이며 `styleRequest`·`userDesiredVisualResult`는 **이미 `SKILL.md`에 반영되어 있다**(`styleRequest`가 `SKILL.md` 5개 행(`:30`, `:69`, `:70`, `:108`, `:109`)에 등장). 따라서 추가 안내 문구는 `note`·`rawCss`·`styleRequest` 등 현행 입력 전반에 대한 운영 보안 원칙으로 서술해 현행 반영 상태와 정합해야 하며, 선행(`005538` 미구현 시점)과 후행(현행 구현 완료) 양쪽에서 수정 없이 읽히도록 포괄한다.
- **FR-4 (기존 정책 양립 · 하네스 중립 유지)**: `SKILL.md:33`의 `HITL 없음 · 증거 기반 최소 반영`(스킬 오케스트레이션 단계에서 추가 질문을 묻지 않음)과 실행 환경 수준의 편집 권한 확인 모드 권장이 서로 모순되지 않도록 계층을 구분해 표현하며, 특정 하네스 제품명·CLI 플래그를 하드코딩하지 않는다(`SKILL.md:35` 하네스 중립).
- **FR-5 (외부 저장소 절차 및 배포 규격 준수)**: `zAgentSet` 저장소에서 `src/skills/z_skill_csspicker/SKILL.md`만 수정하고(`~/.gemini/config/skills/` 직접 수정 금지), `zAgentSet/AGENTS.md` §2.5에 따라 `docs/works/WORKS.md`·`WORKS_HISTORY.md`에 변경 이력을 기록하며, `zAgentSet/AGENTS.md` §5.1에 따라 호스트에서는 `--dry-run` 및 인코딩 정적 검증까지만 수행한다(전역 동기화는 사용자 명시 승인 시에만 수행).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (인코딩 · 줄바꿈 · 포맷)**: 수정되는 `zAgentSet/src/skills/z_skill_csspicker/SKILL.md`와 본 저장소 문서는 UTF-8 (No BOM)·순수 LF(CR 0건)·파일 끝 개행을 유지한다(`zAgentSet/AGENTS.md` §2.4, `CSSPicker/AGENTS.md` §2).
- **NFR-2 (최소 변경 · 컨텍스트 효율)**: `SKILL.md` 기존 구조(작성 시점 144줄 → 현행 179줄)의 YAML frontmatter(`:1-4`), 도구 표(`:15-20`), S1~S6(`:39-58`), 판정 7규칙(`:60-86`), §4~§7(`:88-179`)을 임의로 변경하지 않고 `## 1. 핵심 정책`에 1개 핵심 불릿(2~4줄 분량, 현행 `:28-31` 4줄)으로 간결하게 추가한다.
- **NFR-3 (보안 · 비밀 보호)**: 페어링 토큰·`runtime.json` 내부 값 등 민감 정보를 노출하지 않으며(`SKILL.md:36`), `D-06` 가드 동작을 약화·변경하지 않는다.
- **NFR-4 (정합성 게이트 준수)**: `zAgentSet/src/skills/`는 `[배포·계약 자산 경로]`이며 운영 보안 정책 변경이므로 구현 시 `§A 3호(②·④) 필수(하드)` 2-pass 정합성 검증을 통과해야 한다(`zAgentSet/AGENTS.md` §5).
- **NFR-5 (환경 · 재현)**: 별도 런타임·브라우저 재현 환경이 필요 없는 문서 정책 추가 건(`intent.md` `환경·재현: (해당 사항 없음)`). 검증은 정적 파일 검사(`node scripts/verify-docs.mjs`, UTF-8/LF 검사, `update.sh --dry-run`)로 완결한다.

## 6. 인터페이스 · 데이터 스키마
- **확정 — 런타임/MCP 계약 변경 없음**: MCP 도구 4종(`list_pending_changes`, `mark_changes_applied`, `release_changes`, `get_screenshot`), `packages/shared` 스키마, 데몬 HTTP API는 일체 변경하지 않는다.
- **확정 — 스킬 문서 삽입 규격 (`SKILL.md` `## 1. 핵심 정책`)**:
  - **삽입 위치**: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md` `순수 데이터 규칙` 블록 종료(`:27`) 직후, `- **직접 수정 금지**`(`:32`) 직전 = `:28-31`. 사용자·페이지 유래 데이터 방어 규칙 바로 아래에 실행 환경 2차 방어선을 배치해 문맥 응집도를 유지한다. 단, `## 1. 핵심 정책`에 `- **실행 환경 권장 (운영 보안)**:` 블록이 **이미 존재하면 중복 삽입하지 않고 건너뛴다**(멱등 가드 — 재실행·부분 반영 복구 시 무변경).
  - **필수 의미 4요소** (문체 미세 조정 허용, 의미 누락 금지):
    1. **편집 권한 확인 모드 권장**: 에이전트를 파일 편집·명령 실행 시 사용자 승인을 거치는 모드(편집 권한 확인 모드)로 실행할 것을 권장.
    2. **권한 확인 생략 모드 경고**: 권한 확인 생략 모드로 실행하면 `note`·`rawCss`·`styleRequest` 등 외부·사용자 유래 입력으로 프롬프트 가드(D-06 등)가 우회될 때 파일 시스템 변조를 막을 2차 방어 수단이 없음을 명시.
    3. **허용 경로 프로젝트 한정**: 에이전트 실행 환경의 파일 쓰기·실행 허용 경로를 대상 프로젝트 루트(`workspaceRoot`) 내부로 한정할 것을 권장(데몬·판정 수준 `workspaceRoot` 격리와 별도의 실행 환경 방어선).
    4. **하네스 중립 · `HITL 없음` 양립**: 스킬 절차 내 추가 질문 없음(`:33`)과 하네스 권한 확인 모드의 계층을 구분하고 특정 하네스 제품·플래그를 기입하지 않음(`:35`).
- **용어 · 표기 규약**: 원 요구(`IDEA-20261206-130620`)의 핵심 용어(`편집 권한 확인 모드`, `권한 확인 생략 모드`, `허용 경로 프로젝트 한정`, `workspaceRoot`)를 그대로 사용한다. 특정 하네스 고유 플래그명 하드코딩은 기각한다.

## 7. 예외 · 엣지 케이스
- **EC-1 (`SKILL.md:33` `HITL 없음`과의 오해 충돌)**: 스킬 절차의 `HITL 없음 · 증거 기반 최소 반영`과 `편집 권한 확인 모드 권장`이 상충하는 것처럼 읽힐 수 있다. → 스킬 오케스트레이션은 별도 확인 질문을 끼워 넣지 않되, 실제 파일 쓰기 직전의 승인은 에이전트 실행 환경(하네스)의 편집 권한 확인 모드에 위임하는 별개 계층임을 명확히 표현한다.
- **EC-2 (`INT-20261206-005538` 구현 완료 후 참조 정합)**: 작성 시점에는 `005538`이 `planned`여서 `SKILL.md` 본문에 `styleRequest` 필드가 없었으나, 2026-12-07 `done` 전이로 `styleRequest`·`userDesiredVisualResult`가 이미 반영되어 있다(`:69`·`:109` 등). → `note`·`rawCss` 등 현행 사용자·페이지 유래 입력을 기본 대상으로 적고 `styleRequest`를 함께 포괄해 구현 전후 모두 자연스럽게 읽히도록 하며, 추가 문구는 두 상태 어느 쪽에서도 유효함을 확인한다.
- **EC-3 (전역 쓰기 격리 위반 · 배포본 직접 편집)**: `zAgentSet/src` 대신 `~/.gemini/config/skills/z_skill_csspicker/SKILL.md`를 직접 편집하거나 승인 없이 호스트 `update.sh`를 실행하면 `zAgentSet/AGENTS.md` §2.2·§5.1 위반이다. → 원본 `src/`만 편집하고 호스트에서는 `--dry-run`·인코딩 검증만 수행한다.
- **EC-4 (`INT-20261204-014558 T-08` 후속과의 동시 편집)**: `014558 T-08` 후속과 동일 작업 단위로 묶어 진행할 때 `014558` 문서의 `119줄` 표기 드리프트에 영향받지 않고 실측 `179줄`(작성 시점 144줄)을 기준으로 편집한다.
- **EC-5 (데몬 `workspaceRoot` 격리와 실행 환경 허용 경로 혼동)**: `SKILL.md` S2(`:43-44`)·`§3 #2`(`:66`)·`E-9`(`:139`)·`E-11`·`E-12`(`:141-142`)의 `workspaceRoot` 검사가 이미 존재한다는 이유로 실행 환경 허용 경로 제한이 중복이라고 오해할 수 있다. → 데몬·판정은 MCP 조회·분류 단계의 1차 격리이고, 허용 경로 프로젝트 한정은 프롬프트 우회로 에이전트가 임의 경로에 직접 쓰기를 시도할 때를 차단하는 2차 방어선임을 명시한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md` `## 1. 핵심 정책`에 **편집 권한 확인 모드 권장** 및 **권한 확인 생략 모드 실행 시 가드 우회 방어 수단 부재 경고**가 명시되어 있다.
- **AC-2**: 동일 항목에 **에이전트 허용 경로를 대상 프로젝트(`workspaceRoot`) 내부로 한정**할 것을 권장하는 안내와 데몬 `workspaceRoot` 격리와의 역할 구분이 명시되어 있다.
- **AC-3**: 추가 문구가 특정 하네스 제품·CLI 플래그에 종속되지 않으며(`SKILL.md:35`), `SKILL.md:33` `HITL 없음 · 증거 기반 최소 반영`과 모순되지 않고, 현행 `SKILL.md`(179줄) 및 `INT-20261206-005538 D-06`(`styleRequest`) 양쪽과 정합한다.
- **AC-4**: `INT-20261206-005538 D-06` 가드 동작, MCP 도구 4종 계약, S1~S6 절차, 판정 7규칙, §4~§7 기존 규칙에 불필요한 변경이 없다(최소 diff).
- **AC-5**: `zAgentSet/src/skills/z_skill_csspicker/SKILL.md`가 YAML frontmatter·UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행을 유지하고, `zAgentSet/docs/works/WORKS.md`·`WORKS_HISTORY.md`에 변경 이력이 기록되며, 호스트 전역 `Sync` 없이 `update.sh --dry-run`이 오류 없이 통과하고 하네스 전역 배포본이 무단 수정되지 않았다.
- **AC-6**: 구현 단계에서 `§A` 정합성 게이트(`필수(하드)` 2-pass) `PASS`(또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`)를 획득하고, `CSSPicker` 저장소에서 `node scripts/verify-docs.mjs`가 `r1=0 r2=0 r3=0 r4=0 r5=0`으로 통과한다.

## 9. 가정과 리스크
### 가정
- **A-1**: `INT-20261206-005538`(현행 `done`, 2026-12-07 완료) `spec.md` `A-4` 가정 및 `R-3` 인계 방향대로, 운영 보안 안내는 소비자 스킬(`z_skill_csspicker`) 문서에서 담당한다.
- **A-2**: 본 intent는 `INT-20261206-005538` 구현 완료를 차단 의존성으로 삼지 않으며, `005538`은 이미 `done`으로 구현 완료되어 안내 문구는 현행 반영 상태와 독립적으로 유효하다(본 intent는 그 상태에서 이미 반영 완료).
- **A-3 (`D-01` 승격 결정 보존)**: `intent.md` `## 배경 · 결정 · 참조` `D-01`에 따라 `IDEA-20261206-130620` 1건 = 1 intent 원칙으로 생성되었으며 폐기 대안은 없다.

### 리스크
- **R-1 (외부 저장소 작업 · 배포 분리)**: 실제 파일 수정·커밋·워크로그는 외부 저장소(`zAgentSet`) 소관이므로 `CSSPicker` 문서와 커밋·배포 검증이 분리된다. 완화: `plan.md` §2에서 `zAgentSet` 작업과 `CSSPicker` 완료 전이를 분리하고 `INT-20261204-014558 T-08` 후속과 묶어 처리 가능하도록 안내한다.
- **R-2 (전역 배포 보류 중 일시적 드리프트)**: `zAgentSet/AGENTS.md` §5.1에 따라 호스트 직접 `Sync`를 보류하면 사용자 승인·VM 선검증 전까지 `zAgentSet/src`와 `~/.gemini/config/skills/` 간 일시적 차이가 남는다. 완화: `--dry-run` 결과와 수동 배포 절차를 완료 보고에 명시한다.
- **R-3 (프롬프트 비대화)**: `SKILL.md`에 장문 보안 설명을 넣으면 매 호출 컨텍스트 비용이 늘어난다. 완화: `## 1. 핵심 정책`에 1개 핵심 불릿(2~4줄)으로 압축한다.

### 인계 충실성 대조표 (11범주)
| 범주 | intent.md 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (`IDEA-20261206-130620`) | §1 | §2 | 반영 완료 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 반영 완료 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 반영 완료 |
| ④ 영향 시스템·참조 | `## 영향 사용자 및 시스템` + `- 참조:` | §3 (현행 179줄 기준 `SKILL.md`·`AGENTS.md` §2.2·§2.4·§2.5·§5·§5.1 참조) | §2 | 반영 완료 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 반영 완료 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `## 배경 · 결정 · 참조` `- D-01:` | §9 (`A-3`) | §5 | 반영 완료 |
| ⑦ 범위 밖·전제 | `## 배경 · 결정 · 참조` `- 범위 밖·전제:` | §2 | §5 | 반영 완료 |
| ⑧ 용어·표기·선호·기각 접근 | `## 배경 · 결정 · 참조` `- 원 요구:`·`- D-01:` + `SKILL.md:35` 하네스 중립 | §6·§7 | §5 | 반영 완료 |
| ⑨ 환경·재현 | `## 배경 · 결정 · 참조` `- 환경·재현: (해당 사항 없음)` | §5 (`NFR-5`)·§9 | §2·§4 | 반영 완료(해당 없음) |
| ⑩ 미확정·가정 | `## 미해결 질문` (`- 없음`)·`## 제약` | §9 (`A-1`~`A-3`)·§10 | §5 | 반영 완료 |
| ⑪ 다음 단계·인계 지시 | `## 배경 · 결정 · 참조` `- 인계 지시:` (2줄) | §1·§9(모의 독해) | §3·§6 | 반영 완료 |

- **새 세션 모의 독해 판정**: 통과 — 새 세션이 `spec.md`와 `plan.md`만으로 수정 대상 파일(`/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/SKILL.md:14-37`), 삽입 위치(`:27` 직후 = `:28-31`), 필수 문구 4요소, 외부 저장소 절차(`zAgentSet/AGENTS.md` §2.2·§2.4·§2.5·§5·§5.1), `INT-20261204-014558 T-08` 후속 연계 및 검증 명령(`--dry-run`, `node scripts/verify-docs.mjs`, `§A` 2-pass)을 추가 질문 없이 실행 가능함.

## 10. 미해결 질문 (Open questions)
- 없음
