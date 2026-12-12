---
id: INT-20261211-214413
title: 루트 표식 없는 폴더의 단일 HTML projectRoot 미확정 보강
status: done
priority: P2
created: 2026-12-11
updated: 2026-12-12
updated_at: 2026-12-11T21:47:57+09:00
---

# Intent: 루트 표식 없는 폴더의 단일 HTML projectRoot 미확정 보강

## 문제 (Problem)
- 루트 표식(.git·package.json·pnpm-workspace.yaml)이 없는 폴더에서 정적 서빙한 단일 HTML은 daemon이 projectRoot를 확정하지 못해 `unresolved`가 되고, workspaceRoot 지정 조회(workspace-isolation-filter)에서 제외된다(R-N1).
- 그 결과 MCP(`list_pending_changes`)로 해당 변경을 소비할 수 없다. 영향 사용자: 빌드 도구·git 없이 단일 HTML로 작업하는 사용자.

## 제안 결과 (Proposed outcome)
- (D-02 확정: ③ 둘 다) ① 표식 부재 시 포트 cwd 디렉터리 자체를 루트로 쓰는 제한적 폴백(신뢰 소스 기반, 추측 금지 원칙 정합, 홈·파일시스템 루트 및 그 상위 cwd 차단) + ② 폴백 불가 시 확장/`z_skill_csspicker`에 "루트 표식(git init 등) 필요" 안내 추가.
- 달성 시 표식 없는 폴더의 단일 HTML 변경이 workspaceRoot 지정 조회에 포함되거나(①), 사용자가 표식 필요성을 안내받아 스스로 해소할 수 있다(②).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 빌드 도구·git 없이 단일 HTML을 정적 서버로 서빙해 CSSPicker를 사용하는 사용자, MCP로 변경을 소비하는 에이전트.
- 시스템: `packages/daemon`의 루트 해석(`root/workspace-root.ts`, `root/project-root-resolver.ts`)·격리 필터(`isolation/workspace-isolation-filter.ts`), 안내 채택 시 확장 UI·`z_skill_csspicker`.

## 제약 (Constraints)
- projectRoot는 신뢰 소스(포트 cwd·cross-check)로만 확정한다(INT-20261206-011544 D-03, 추측 금지). cwd 폴백은 이 원칙과 양립 가능하나 홈 상위 루트 노출 리스크(같은 파일 :69)를 재검토해야 한다(예: cwd가 홈 디렉터리·/ 인 경우 차단 여부).
- 공유 계약(`packages/shared`) 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 선행 갱신한다(AGENTS.md §4.2).
- 검증: `pnpm --filter @csspicker/daemon test` (shared 변경 시 `pnpm test`·`pnpm typecheck`).
- 해결 방식은 ③ 둘 다로 확정(D-02), 홈 디렉터리·파일시스템 루트(/, C:\) 및 그 상위 cwd는 폴백 금지(unresolved 유지)+안내.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 비React 단일 HTML: 루트 표식(.git·package.json·pnpm-workspace.yaml) 없는 폴더의 index.html을 정적 서빙하면 daemon이 projectRoot를 확정하지 못해 unresolved 항목이 workspaceRoot 조회(workspace-isolation-filter)에서 제외됨(R-N1) — daemon 루트 해석 보강 또는 안내 필요 — 출처: INT-20261211-140648 정합성 리뷰(2026-12-11) (출처: IDEA-20261211-205305)
- D-01: INBOX 승격 1건 = 1 intent로 생성하며 해결 방식은 미확정 상태로 둔다 — 근거: 원 요구가 "daemon 루트 해석 보강 또는 안내"로 택1을 열어 둠 / 폐기 대안: 생성 시점에 ①/② 중 하나를 임의 확정.
- D-02: 해결 방식은 ③ 둘 다 — 표식 부재 시 포트 cwd 디렉터리를 루트로 제한적 폴백하되 홈 디렉터리·파일시스템 루트(/, C:\) 및 그 상위 cwd는 폴백 금지(unresolved 유지), 폴백 불가 시 확장/`z_skill_csspicker`에 루트 표식(git init 등) 필요 안내 노출 — 근거: grill_me 답변(2026-12-11) / 폐기 대안: cwd 폴백만 / 안내만 / 넓은 cwd 무차단.
- 참조: `packages/daemon/src/root/workspace-root.ts:47-91` findWorkspaceRoot → `pnpmRoot ?? workspacesRoot ?? gitRoot ?? nearestPackageJson` (:90), 전무 시 null, cwd 폴백 없음
- 참조: `packages/daemon/src/root/project-root-resolver.ts:138-158` fromPortQuery (null 시 :150-153), fromWorkspaceCrossCheck :161-180, 실패 시 UNRESOLVED :204 (정의 :51)
- 참조: `packages/daemon/src/isolation/workspace-isolation-filter.ts:452-454` crossConfirm에서 source==='unresolved' → null 제외; :515-547 workspaceRoot 지정 시 crossConfirm 통과 필수; :494-512 생략 시 전체 반환
- 참조: `packages/daemon/src/isolation/workspace-isolation-filter.test.ts:244-257` "(b) known limitation: excludes an unresolved-location item without a confirmed projectRoot" — 폴백 도입 시 갱신 대상
- 참조: `docs/intent/done/INT-20261211-140648-non-react-single-html-support/result.md:19,24` 결정 A3 "daemon 격리 한계 테스트 고정", :43 후속 후보 R-N1; spec.md:41 daemon "로직 변경 없음", spec.md:25 단일 HTML이 projectRoot 내부 전제
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md:525` 전부 실패 시 unresolved, :561 미확정은 교차 확정 시에만 포함·"추측 금지"
- 참조: INT-20261206-011544 `intent.md:21,46` D-03 "projectRoot는 신뢰 소스(포트 cwd·cross-check)로만", 같은 파일 :69 홈 상위 루트 노출 리스크
- 범위 밖·전제: React/빌드 프로젝트 경로 해석 로직 변경 없음. INT-20261211-140648 시점에는 daemon "로직 변경 없음"·격리 한계 테스트 고정(A3)으로 의도적으로 남긴 한계다.
- 환경·재현: 표식 없는 임시 폴더에 index.html → 정적 서버(예: `npx serve`)로 서빙 → 확장에서 변경 큐잉 → workspaceRoot 지정 조회 시 해당 항목 미포함.
- 인계 지시: 먼저 `## 미해결 질문` 2건(해결 방식·과도하게 넓은 cwd 차단)을 확정한 뒤 `z_skill_intent_to_specplan`으로 spec/plan을 작성한다. 폴백 채택 시 위 참조 라인 현존 여부를 재확인하고 `workspace-isolation-filter.test.ts:244-257` 기대값 갱신을 계획에 포함한다.
- 관련: INT-20261211-140648 (출처 intent)

## 미해결 질문 (Open questions)
- [x] 해결 방식: ① cwd 폴백 ② 안내만 ③ 둘 다 — 중 무엇으로 할지 → 답변: ③ 둘 다 — daemon이 포트 cwd 디렉터리를 루트로 제한적 폴백 + 폴백 불가 시 확장/z_skill_csspicker에 루트 표식(git init 등) 필요 안내 (2026-12-11)
- [x] 폴백 채택 시 홈 디렉터리·파일시스템 루트(/, C:\) 등 과도하게 넓은 cwd는 차단할지 → 답변: 차단+안내 — 홈 디렉터리·파일시스템 루트(/, C:\) 및 그 상위는 폴백 금지(unresolved 유지) + 안내 문구 노출 (2026-12-11)

## 작업 (Tasks)
- [x] T-01 [P0] 계약 SSOT 선행 — 코어 계약 spec §6.6.1 폴백 1줄 + §6.6.5 정합 1줄(Step 1), 이어 `packages/shared` `ProjectRootResolutionSourceSchema`에 `'port-cwd-fallback'` 추가(Step 2) (2026-12-12)
- [x] T-02 [P0] `packages/daemon/src/root/cwd-root-guard.ts` 신규 — spec §6.2 8단계·§6.3 시그니처 `isFallbackEligibleCwd` (depends: T-01) (2026-12-12)
- [x] T-03 [P0] `cwd-root-guard.test.ts` — 차단 3형태(파일시스템 루트·홈·홈 조상)·경계 허용 케이스 (depends: T-02) (2026-12-12)
- [x] T-04 [P1] `fromPortQuery` 폴백 분기 + `homeDir`·`runtime` 주입 배선(`server.ts`) (depends: T-02) (2026-12-12)
- [x] T-05 [P1] resolver 테스트 기대값 2케이스 분리(폴백 확정/차단 유지) (depends: T-04) (2026-12-12)
- [x] T-06 [P1] 격리 필터 기대값 갱신(`workspace-isolation-filter.test.ts:244-257`)·`changes.test` 유지 확인 (depends: T-05) (2026-12-12)
- [x] T-07 [P2] 확장 항목 배지·안내문 + 컴포넌트 테스트 (depends: T-01) (2026-12-12)
- [x] T-08 [P2] `z_skill_csspicker` 1줄 안내(저장소 밖, `git status` 무영향) (depends: T-07) (2026-12-12)
- [x] T-09 [P0] 전체 DoD 검증(plan §4 명령) (depends: T-03·T-06·T-08) (2026-12-12)

## 결과
- 루트 표식이 없을 때 포트 cwd를 제한적 폴백(`'port-cwd-fallback'`)으로 확정하고, 홈·파일시스템 루트·홈 조상은 가드로 차단해 `unresolved`를 유지했다. 확장 배지·안내문과 `z_skill_csspicker` 1줄 안내를 병행했다.
- 검증: shared 181·daemon 538·extension 727·mcp-server 49 실패 0, E2E core 33 passed·`ui-shadcn` 1 passed, 정합성 `필수(하드)` 2-pass + 재판정 2회 `PASS_WITH_NOTES`. 완료일: 2026-12-12
- 상세: [result.md](result.md)
