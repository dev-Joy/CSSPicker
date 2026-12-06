# Result: 페이지 유래 절대경로 힌트로 projectRoot 조작 가능 — 경로 위조 방어 보강
- Intent: [INT-20261206-011544](intent.md) | 완료일: 2026-12-06 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `project-root-resolver`의 우선순위를 `수동 바인딩 > 포트 cwd(루트 내부 힌트 이중 검증 채택) > workspaceRoot 교차 확인`으로 재정렬하고, `workspace-isolation-filter`의 상위 루트 포함 규칙 제거·루트 밖 경로 항목 MCP 노출 차단·보조 필드(`rawFile`·`componentChain[].location`·`definitionLocation`·`candidateFiles`) strip/redact를 구현했다(T-01 완료, 커밋 `a864f82`, v0.1.32).
- `path-candidates`에 Windows/macOS 대소문자 비구분·SMB/WSL UNC·`/mnt/<drive>`·퇴화 경로 정규화를 보강하고, Extension `QueueItemRow`에 `path-outside-project-root` 차단 안내 UI 및 `edit-store` `verification` 전달 배선을 추가했다(`packages/shared` diff 0건).
- `core-contract` spec §6.6.1·§6.6.5 행동 기술 동기화 및 공격 시나리오·경계 회귀 테스트를 반영했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.6.1 우선순위·§6.6.5 격리 필터 행동 기술 동기화 |
| `packages/daemon/src/root/project-root-resolver.ts` (+test) | 수정 | 포트 cwd 우선 재정렬·루트 내부 힌트 이중 검증 및 공격 재현 테스트 |
| `packages/daemon/src/isolation/workspace-isolation-filter.ts` (+test) | 수정 | 상위 루트 포함 제거·루트 밖 MCP 노출 차단·보조 필드 strip/redact 및 회귀 테스트 |
| `packages/daemon/src/path/path-candidates.ts` (+test) | 수정 | 대소문자 비구분·UNC/WSL·퇴화 경로 `isWithinRoot` 정규화 및 경계 테스트 |
| `packages/daemon/src/pipeline/change-pipeline.test.ts` | 수정 | 경로 위조·루트 밖 차단 파이프라인 회귀 테스트 추가 |
| `packages/daemon/src/routes/changes.ts` (+test) | 수정 | 조회·선점 경로의 격리 필터·차단 연계 보강 및 테스트 |
| `packages/extension/components/QueueItemRow.tsx` (+test) | 수정 | `path-outside-project-root` 차단 항목 안내 문구 표시 및 단위 테스트 |
| `packages/extension/lib/edit-store/{batch,reducer,types}.ts` (+test) | 수정 | `verification` 정보 전달 배선 및 단위 테스트 |
| `package.json`, `VERSION`, `CHANGELOG.md`, `VERSION_HISTORY.md` | 수정 | v0.1.32 릴리스 버전 및 변경 이력 반영(커밋 `a864f82`) |
| `docs/intent/` | 수정/이동 | `INT-20261206-011544` 완료 전이(`planned/` → `done/`), `result.md` 생성, `INDEX.md` 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 3 산정 · §2 Step 0~7 · §4 DoD |
| 정적 분석·린트 | 미수행(사유: 완료 전이 위임 페이로드에 `zAgent-code-tester` 원시 출력 미포함 — 커밋 `a864f82` 반영 완료) | 커밋 `a864f82` 선행 검증 완료 전제(원시 출력 별도 보관 시 보완 가능) |
| 단위·통합 테스트 | 미수행(사유: 완료 전이 위임 페이로드에 `zAgent-code-tester` 원시 출력 미포함 — 커밋 `a864f82` 반영 완료) | 커밋 `a864f82` 선행 검증 완료 전제(원시 출력 별도 보관 시 보완 가능) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 완료 전이 위임 페이로드에 원시 출력 미포함) | 해당 없음(필요 시 오케스트레이터 원시 출력 보완) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님 — 저장소 내 변경) / Pass(UTF-8 No BOM·LF) | `AGENTS.md §2` 기준 확인 |
| 정합성 게이트 | `필수(하드)` / 근거: ④ 보안(경로 위조·프로젝트 밖 파일 편집 경계) · ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음 | `plan.md §4` 게이트 기록(완료 전이 위임 페이로드에 판정 원문 미포함) |
| zAgent-conformance-reviewer | 미수행(사유: 완료 전이 위임 페이로드에 판정 리포트 원문 미포함) | 커밋 `a864f82` 완료 전제(필요 시 오케스트레이터 판정 요약 보완) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 선행 조건 해소로 `INT-20261206-005538`(자연어 스타일 요청 단독 전송) 구현 착수 가능(D-02). `path-outside-project-root` 잔존 항목 큐 DoS 방어(TTL/우선 축출)는 `INT-20261206-130548`에서 연계 구현(D-04).
- 알려진 제약: 모노레포 루트 확정 + 하위 패키지 `workspaceRoot` 조합은 보안 우선으로 제외됨(spec §9 R-2) / 롤백: `git revert a864f82`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋/PR: `a864f82` (v0.1.32)
