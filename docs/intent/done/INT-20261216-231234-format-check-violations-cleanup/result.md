# Result: pnpm format:check 기존 위반 23개 파일 일괄 정리
- Intent: [INT-20261216-231234](intent.md) | 완료일: 2026-12-17 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `pnpm format`으로 기존 `pnpm format:check` 위반 23개 파일(cli 7·daemon 1·embed 14·scripts 1)을 포맷 전용 커밋 `7d3012a`(`style: 기존 format:check 위반 23개 파일 일괄 포맷 정리`, 23 files changed, 94 insertions(+), 102 deletions(-))으로 정리해 `pnpm format:check` exit 0을 달성했다(동작 변경 0).
- Tier 2 검증(`pnpm format:check`·`pnpm typecheck`·`pnpm test`·`pnpm test:scripts`·embed `build`·재포맷 멱등성 exit 0, `-w --ignore-blank-lines` 잔여 hunk 포맷 토큰뿐) 및 정합성 게이트 `필수(하드)` 2-pass `PASS_WITH_NOTES`(신규 결함 0)를 통과했다.
- `pnpm lint`의 선행 baseline 실패 2건(무관 기존 결함)은 D-03으로 baseline 예외 명문화했고, 포맷 기인 신규 실패 0(`verify-invariants` 18/18·`lint:invariants` pass·active 문서 신규 위반 0)을 확인했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/cli/src/**` (7파일: `cli.test.ts`, `cli.ts`, `daemon.ts`, `environment.test.ts`, `environment.ts`, `init.test.ts`, `uninstall.test.ts`) | 수정 | oxfmt 포맷 전용 정리(로직·네이밍 변경 0) |
| `packages/daemon/src/ws-hub.test.ts` | 수정 | oxfmt 포맷 전용 정리(로직 변경 0) |
| `packages/embed/**` (14파일: `components/HoverPinToggle.test.tsx`, `components/PreviewEmulationToggle.tsx`, `embed/InspectorPanel.tsx`, `embed/auth-client.test.ts`, `embed/auth-client.ts`, `embed/config.test.ts`, `embed/config.ts`, `embed/connection.test.ts`, `embed/connection.ts`, `embed/constants.ts`, `embed/direct-runtime.test.ts`, `embed/direct-runtime.ts`, `embed/styles.css`, `scripts/build-embed.mjs`) | 수정 | oxfmt 포맷 전용 정리(빌드 스크립트·CSS 포함, 로직 변경 0) |
| `scripts/verify-invariants.test.mjs` | 수정 | oxfmt 포맷 전용 정리(invariant 텍스트 매칭 회귀 0) |
| `docs/intent/done/INT-20261216-231234-format-check-violations-cleanup/**` | 신규/이동 | `intent.md`·`spec.md`·`plan.md`·`result.md` 완료 전이(`active/` → `done/`) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정(cli/daemon/embed/scripts 23파일·4모듈)·§2 Step 1~5·§4 게이트 근거 |
| 정적 분석·린트 | Pass(승인 baseline 예외 2건 제외) | `zAgent-code-tester`: `pnpm lint` exit 1은 착수 전 HEAD `bf6d914`부터 존재하는 무관 선행 결함 2건 — ① `packages/embed/components/RangeInput.test.tsx:98:18` oxlint `no-setter-return` warning(단독 exit 0, 후속은 verify-docs), ② `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/spec.md` 97·105·113·139행 `[no-line-ref]` 4건. 두 파일 모두 HEAD와 SHA-256 동일·diff 밖. `lint:invariants` 18/18 pass·`verify-invariants` 위반 0·active 문서 신규 위반 0(`verify-docs` r4=4) |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm format:check` exit 0(546 files), `pnpm typecheck` exit 0(6/6), `pnpm test` exit 0(shared 214·vite-plugin 10·daemon 654·embed 887·cli 106·mcp-server 55), `pnpm test:scripts` exit 0(verify-invariants 18/18·verify-docs 6/6·release 27/27), `pnpm --filter @csspicker/embed build` exit 0(`inspector.iife.js` 523868 bytes, css 16056), `pnpm format` 재실행 추가 diff 0, `git diff -w --ignore-blank-lines` 잔여 hunk는 포맷 토큰뿐(의미 변경 0) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비F-E·포맷 전용 변경으로 동작 변경 0) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님) · 인코딩 Pass | UTF-8 No BOM·순수 LF·끝 개행 확인(`docs/intent/` 4파일), `packages`·`scripts` 변경 금지 준수 |
| 정합성 게이트 | 필수(하드) / 근거: ② scripts/verify-invariants.test.mjs 변경(scripts/ 배포 경로, 비시맨틱 예외는 마크다운 한정) / 방식: 2-pass / 미검증: 해당 없음(옵트아웃 아님) | 오케스트레이터 게이트 판정 기록(§A 매트릭스): 1차 순방향 `PASS_WITH_NOTES`·2차 반증 전용 `PASS_WITH_NOTES`, 신규 결함 0. 커밋 부분은 커밋 후 `git show --stat HEAD`로 23개 일치 확인 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 2-pass: 1차 순방향 `PASS_WITH_NOTES`·2차 반증 전용 `PASS_WITH_NOTES`, 신규 결함 0(D-03 baseline 예외 명문화로 AC-04 정합) |

## 잔여 리스크 및 후속
- 후속 intent 후보: `pnpm lint` 선행 실패 2건 정리 — ① `packages/embed/components/RangeInput.test.tsx:98:18` oxlint `no-setter-return` warning ② `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/spec.md` 97·105·113·139행 `[no-line-ref]`. CI/git 훅 `format:check` 강제(R-03)는 범위 밖 후속 후보.
- 알려진 제약: CI/git 훅에 `format:check` 강제 없음(R-03, 범위 밖 — 재발 가능), embed 파일 동시 수정 시 포맷 커밋과 충돌 가능(R-01). 작업 트리의 무관 변경(`README.md`, `docs/intent/INDEX.md`, `_ideas`, `cancel/` rename 등)은 커밋에 미혼입. / 롤백: `git revert 7d3012a` 또는 `git checkout 7d3012a~1 -- <23개 파일>`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 부재(미기록 사유: 활성 조건 미충족) · 커밋/PR: `7d3012a`(`style: 기존 format:check 위반 23개 파일 일괄 포맷 정리`)
- 출처·결정: 출처 intent `INT-20261216-151400`(done) · `IDEA-20261216-160710` · `D-01`(23개 전체 확정)·`D-02`(intent 승격)·`D-03`(AC-04 baseline 예외)
