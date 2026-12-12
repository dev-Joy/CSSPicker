# Result: 루트 표식 없는 폴더의 단일 HTML projectRoot 미확정 보강
- Intent: [INT-20261211-214413](intent.md) | 완료일: 2026-12-12 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 루트 표식(.git·package.json·pnpm-workspace.yaml)이 없을 때 포트 cwd 디렉터리를 제한적 폴백으로 확정하고, 계약 enum에 `'port-cwd-fallback'`을 신규 추가했다.
- `cwd-root-guard`가 파일시스템 루트·홈·홈 조상 cwd를 차단해 `unresolved`를 유지하며, 폴백 불가 시 확장 배지·안내문과 `z_skill_csspicker` 1줄 안내를 노출한다.
- 정합성 게이트 `필수(하드)` 2-pass + 재판정 2회 `PASS_WITH_NOTES`(차단 0). 커밋 미실행.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.5 `ProjectRootResolutionSource` 7종 동기화 + §6.6.1 폴백 1줄 + §6.6.5 정합 1줄(교차 확정 규칙 완화 없음) |
| `packages/shared/src/schemas/verification.ts` (+`verification.test.ts`) | 수정 | `ProjectRootResolutionSourceSchema` 6종 → 7종(`'port-cwd-fallback'`) 및 테스트 |
| `packages/daemon/src/root/cwd-root-guard.ts` | 신규 | `isFallbackEligibleCwd` 8단계 판정·차단 3형태(파일시스템 루트·홈·홈 조상) |
| `packages/daemon/src/root/cwd-root-guard.test.ts` | 신규 | 차단 3형태·경계 허용·win32 `'C:'` 선차단 케이스 고정 |
| `packages/daemon/src/root/project-root-resolver.ts` (+`project-root-resolver.test.ts`) | 수정 | `fromPortQuery` 폴백 분기(`source='port-cwd-fallback'`)·`homeDir`·`runtime` 필수 옵션화, 테스트 2케이스 분리 |
| `packages/daemon/src/server.ts` | 수정 | resolver 조립부에 `homeDir`·`runtime` 주입 |
| `packages/daemon/src/pipeline/change-pipeline.test.ts` | 수정 | 필수 옵션화 파급 호출부 4곳 갱신 |
| `packages/daemon/src/isolation/workspace-isolation-filter.test.ts` | 수정 | (b) 제외 기대 유지·제목 완화 + 신규 (c) `'port-cwd-fallback'` 포함 케이스 |
| `packages/extension/components/StatusBadge.tsx` (+`StatusBadge.test.tsx`) | 수정 | `rootResolutionSource === 'unresolved'` 시 `data-badge="project-root-unresolved"` `루트 미확정` 배지 |
| `packages/extension/components/QueueItemRow.tsx` (+`QueueItemRow.test.tsx`) | 수정 | `data-warning` + `role="status"` 안내문(루트 표식 필요) 및 확정 항목 미노출 테스트 |
| `e2e/tests/ui/project-root-unresolved.spec.ts` | 신규 | 표식 없는 단일 HTML에서 배지·안내문·확정 항목 0건 대조(AC-6 브라우저 증거) |
| `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md`·`references/exceptions.md` | 수정(저장소 밖) | "루트 표식(git init 등) 필요" 1줄 안내 — 본 저장소 커밋 대상 아님 |

- 저장소 내 15파일(수정 12·신규 3) + 저장소 밖 2파일(각 1줄, 미커밋) + 이 intent 문서 3종(`spec.md`·`plan.md`·`intent.md`).

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 교차검증(호출부 8곳 파급 식별·`'C:'` 선차단·guard 입력 realpath) |
| 정적 분석·린트 | Pass(비차단) | `pnpm lint` exit 1 — baseline `r1=0 r2=0 r3=1 r4=6 r5=0` 대비 증가 0, oxlint 경고 1(미수정 `RangeInput.test.tsx`), `lint:invariants` OK / `pnpm typecheck` 0 / `pnpm --filter @csspicker/extension typecheck` 0 / `pnpm typecheck:e2e` 0 / `pnpm format:check` 0(421 files) |
| 단위·통합 테스트 | Pass | shared 181 · daemon 538 · extension 727 · mcp-server 49 (실패 0), `pnpm test` exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e:core` 33 passed / `ui-shadcn` `project-root-unresolved.spec.ts` 1 passed(`--repeat-each=2` 2 passed: 배지 `루트 미확정`·`data-warning`+`role="status"`+`git init`, 확정 항목 0건 대조) / `daemon-429-notices.spec.ts` 1 passed / 콘솔·페이지 에러 0건 |
| 전역 배포(sync/Status)·인코딩 | 배포 미수행(사유: 배포 자산 경로 변경 없음 — 저장소 밖 스킬 1줄은 zAgentSet `sync` 절차 별도) / 인코딩 Pass | 오케스트레이터 실행 로그 — 변경 18파일 UTF-8 No BOM·CR 0·EOF 개행 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 · ② `packages/shared` 공개 계약 변경 + 코어 계약 SSOT 변경 / 방식: 2-pass + 재판정 2회 / 미검증: 해당 없음 | §A 매트릭스 판정 기록 |
| zAgent-conformance-reviewer | **PASS_WITH_NOTES**(최종 3회차) | 1차 FAIL(D-1 §6.1.5 enum 미동기화) → 수정 → 2차 FAIL(AC-6 브라우저 증거 부재) → e2e 1건 신설 → 재판정 PASS_WITH_NOTES(차단 0, 비차단 NOTE는 본 plan §3 번호 정합으로 해소) |

## 잔여 리스크 및 후속
- 후속 intent 후보: ① win32/WSL 실환경 cwd 실측(`INT-20261211-214414` planned 연계) ② spec §3 코드 라인 인용이 구현 후 +6~21행 드리프트(이력 예외로 보존) ③ 가드 단계 2·3·5·6 동등 변이(방어 중복, 단계별 고정 미증명)
- 알려진 제약: `unresolved` 전건에 안내가 노출되어 `non-local-origin` 등에도 "git init" 문구가 표시된다(계약상 의도) / 롤백: `git revert <이번 커밋 해시>`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 커밋: (미확정) · 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 순수 intent 완료 전이 시점에 커밋 미실행)
