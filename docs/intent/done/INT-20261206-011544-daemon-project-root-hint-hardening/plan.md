# Plan: 페이지 유래 절대경로 힌트로 projectRoot 조작 가능 — 경로 위조 방어 보강
- Intent: [INT-20261206-011544](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T14:55:00+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거: ① 보안 경계(경로 위조·프로젝트 밖 파일 편집 차단), ② 데몬 `projectRoot` 결정 우선순위 변경이 파이프라인 후보·보호 판정·앵커 검증 전체에 파급, ③ 격리 필터 포함 규칙 변경이 MCP 조회·선점(`routes/changes.ts:64`·`:92`) 결과를 바꾸는 행동 변경(E-5 기존 포함 → 제외), ④ core-contract spec §6.6.1·§6.6.5 행동 기술 갱신 동반.
- 하드 게이트 후보 신규 경로: 없음(`packages/daemon`·`docs/intent` 한정, `[배포·계약 자산 경로]` 해당 없음).
- 교차 검증: 구현 착수 시 `zAgent-code-planner`가 재산정한다(상향만 허용).

## 2. 실행 순서 (Steps)
| Step | 내용 | 대상 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| 0 | 원 요구·환경 확인: 착수 순서(본 intent → INT-20261206-005538) 재확인, 실제 공격 재현 미수행 전제 확인 | — | intent `## 제약` 착수 순서 확인 | 해당 없음 |
| 1 | **계약 문서 선갱신(AGENTS.md §4.2 순서)** — core-contract spec §6.6.1 평가 우선순위를 `수동 바인딩 > 포트 cwd(루트 내부 힌트 정밀화) > workspaceRoot 교차 확인`으로, §6.6.5 1항(같거나 하위만)·3항(미지정 시 루트 밖·미확정 절대경로 항목 제외) 갱신. shared 스키마 변경 0건(spec §6.4 판단 근거) | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | `node scripts/verify-docs.mjs` Exit 0 | `git checkout -- <파일>` |
| 2 | **재현 테스트 선작성(실패 확인)** — FR-6: 홈 `/Users/v` `.git`·`package.json`, 포트 cwd `/Users/v/proj`, 힌트 `file:///Users/v/.ssh/config`, cwdQuery null 변형. resolver·격리 필터·pipeline 경유 AC-1~AC-4 단언 | `packages/daemon/src/root/project-root-resolver.test.ts`, `packages/daemon/src/isolation/workspace-isolation-filter.test.ts`, `packages/daemon/src/pipeline/change-pipeline.test.ts` | `pnpm --filter @csspicker/daemon test` → 신규 케이스 **실패** 확인(기록) | 테스트 파일 원복 |
| 3 | **resolver 재정렬** — FR-1~FR-3·spec §6.1: `project-root-resolver.ts:195` 우선순위 변경, `fromAbsoluteHints`에 기준 루트 인자·`isWithinRoot` 이중 판정 추가, 상단 우선순위 주석 갱신. 기존 테스트 `project-root-resolver.test.ts:37` 기대값 갱신·AC-5 회귀 케이스 추가 | `packages/daemon/src/root/project-root-resolver.ts`(+test) | `pnpm --filter @csspicker/daemon test` | `git checkout -- <파일>` |
| 4 | **격리 필터 포함 규칙 + OS 경로 정규화** — FR-4·NFR-7: `workspace-isolation-filter.ts:147`의 `\|\| isWithinRoot(root, projectRoot)` 제거, 주석 갱신. 기존 테스트 `workspace-isolation-filter.test.ts:100` 기대값 갱신(AC-6) + Windows/macOS 대소문자 비구분·UNC/WSL `isWithinRoot` 경계 테스트 추가 | `packages/daemon/src/isolation/workspace-isolation-filter.ts`, `packages/daemon/src/path/path-candidates.ts`(+test) | `pnpm --filter @csspicker/daemon test` | `git checkout -- <파일>` |
| 5 | **MCP 노출 차단 + 보조 필드 strip/redact(D-05)** — FR-5·spec §6.3 A: `apply` 두 분기에 ① `location.file` 루트 밖 / reason `path-outside-project-root` / 미지정 분기 미확정 절대경로 `location.file` 항목 전체 제외, ② `location.file` 정상 + `componentChain[].file`·`rawFile`에만 루트 밖 절대경로 혼재 시 해당 보조 필드의 루트 밖 경로만 strip/redact. 스토어 불변 + POST 응답 `reason: 'path-outside-project-root'` 보존(`INT-20261206-130548` TTL/우선 축출 큐 DoS 방어 연계) | `packages/daemon/src/isolation/workspace-isolation-filter.ts`(+test) | Step 2 재현 테스트 전부 **통과**, AC-3·AC-4(`rawFile`·`componentChain[].file` 누출 0건 및 정상 항목 오탐 차단 0건) | `git checkout -- <파일>` |
| 6 | **사이드패널 차단 안내 UI(FR-8, D-04)** — `QueueItemRow.tsx`에 `verification.reason === 'path-outside-project-root'` 기반 `"루트 밖 경로 — MCP 전달 차단됨(Undo로 정리)"` 안내 표시 추가 및 단위 테스트 작성 | `packages/extension/components/QueueItemRow.tsx`(+`QueueItemRow.test.tsx`) | `pnpm --filter @csspicker/extension test` (AC-10) | `git checkout -- <파일>` |
| 7 | **전수 검증** — Tier 3 DoD(§4) 실행, shared diff 0건 확인(AC-7) | 저장소 전체 | §4 명령 전부 Exit 0 | 실패 Step으로 회귀 |

## 3. Intent 태스크 매핑
| intent 태스크 | plan Step | FR / AC |
| :--- | :--- | :--- |
| T-01 [P1] (착수 시 분해 예정 — 005538보다 먼저 완료, D-02) | Step 0~7 전체 | FR-1~FR-8 / AC-1~AC-10 |
- 착수 시 T-01을 Step 단위(재현 테스트 / resolver / 격리 필터 / MCP 차단 / 문서 동기화)로 분해할 수 있다(`zAgent-intent-manager` 갱신, `updated_at` 불변).
- 인계 지시 반영: 재현 테스트(실패 확인) → resolver → 격리 필터 → MCP 노출 차단 순서(Step 2→3→4→5).

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ④ 보안(경로 위조·프로젝트 밖 파일 편집 경계) · ① Tier 3 / 방식: 2-pass
- 패키지 단위: `pnpm --filter @csspicker/daemon test` · `pnpm --filter @csspicker/extension test`
- 전수(Tier 3): `pnpm test` · `pnpm typecheck` · `pnpm lint` · `pnpm format:check` · `pnpm build`
- shared 수정 시(현 계획상 0건): `pnpm test` · `pnpm typecheck` 필수(AGENTS.md §4.7) — 발생 시 spec §6.4 재검토 트리거 선행.
- 문서: `node scripts/verify-docs.mjs` Exit 0(Step 1 이후).
- 브라우저 검증: `QueueItemRow.tsx` 차단 항목 안내 표시 소형 UI 변경(FR-8) 포함 → Tier 3 브라우저 검증 체인(`ego-browser` → `Aside MCP` → `Playwright`)으로 콘솔 에러 0건·안내 렌더링 확인(환경 제약 시 단위 테스트 `QueueItemRow.test.tsx` 통과 및 미수행 사유 보고).
- 재현 증거: Step 2 실패 출력과 Step 5 이후 통과 출력을 `zAgent-code-tester` 원시 출력으로 보존(환경·재현 대체 근거).

## 5. 리스크 · 파급
- **결정 반영**: D-01(별도 intent), D-02(P1·005538 선행), D-03(포트 cwd 일치 시에만 힌트 허용 — 폐기 대안: 힌트 완전 제거), D-04(MCP 차단 유지 + `QueueItemRow.tsx` 안내 UI 편입·`INT-20261206-130548` 큐 DoS TTL/우선 축출 연계·`INT-20261204-014558` E-9 정합), D-05(보조 필드 `componentChain[].file`·`rawFile` 루트 밖 경로만 strip/redact로 오탐 방지·유출 0 동시 달성), spec §6.3 A 채택·B(마스킹+편집 금지 표시) 기각.
- **파급**: MCP 소비자 응답 감소(E-5 하위 패키지 workspaceRoot, R-4 workspaceRoot 미지정 시 미확정 절대경로 항목) — 보안 우선으로 수용, core spec §6.6.5에 명문화(Step 1).
- **cwd 조회 불가 환경**: 절대경로 힌트 즉시 확정 상실(R-3) — workspaceRoot 지정 조회의 교차 확정으로 대체.
- **계약 변경 발견 리스크**: 신규 reason·경고 코드·필드 필요 시 즉시 중단 → core-contract spec §6 선갱신 Step 삽입 후 shared 반영(AGENTS.md §4.2).
- **범위 밖·전제**: Origin·Host·토큰·렌더링 이스케이프 변경 없음, `server.ts:158` extensionIds 기본 null은 참고만, 공격 시나리오는 추정·미재현(Step 2로 확인).
- **선후 의존**: INT-20261206-005538(styleRequest) 구현은 본 intent 완료 후 착수(D-02).
- **미확정·가정**: spec §9 A-1(포트 cwd 신뢰 소스)·A-2(정상 힌트는 cwd 루트 내부).

## 6. 실행 흐름
```mermaid
flowchart TD
  S0[Step 0 착수 순서·전제 확인] --> S1[Step 1 core spec 6.6.1·6.6.5 선갱신<br/>shared 변경 0건]
  S1 --> S2[Step 2 공격 재현 테스트 작성<br/>실패 확인]
  S2 --> S3[Step 3 resolver 재정렬<br/>포트 cwd 내부 힌트만 채택]
  S3 --> S4[Step 4 격리 필터 같거나 하위만]
  S4 --> S5[Step 5 루트 밖 항목 MCP 차단·보조 필드 strip/redact]
  S5 --> S6[Step 6 QueueItemRow 차단 안내 UI]
  S6 --> S7[Step 7 전수 검증 Tier 3]
  S7 -->|실패| S3
  S7 -->|통과| G["정합성 게이트 필수(하드) 2-pass"]
  G --> N[INT-20261206-005538 착수 가능]
```
