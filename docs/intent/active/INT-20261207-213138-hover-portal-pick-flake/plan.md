# Plan: hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명
- Intent: [INT-20261207-213138](intent.md) | Tier: 2 | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T21:31:38+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: ① 변경 후보가 `e2e/` 단일 모듈(`e2e/support/ui.ts`·`e2e/tests/ui/hover-portal.spec.ts`, ≤3파일)의 하네스 국소 수정과 조사에 한정 ② 제품 코드(`packages/**`)·공유 계약·설정(`e2e/playwright.config.ts`) 무변경 ③ `[배포·계약 자산 경로]`(`src/`·`config/`·`scripts/`·루트 래퍼) 변경 0건 ④ 다만 원인 분류(설계 판단)와 공용 헬퍼 `pickFromSidePanel` 다중 호출처 영향이 있어 Tier 1 Fast-path 부적합.
- 상향 조건: 제품 원인 확정 후 사용자 승인으로 `packages/**` 수정이 추가되면 `zAgent-code-planner` 재산정(공유 계약 변경 시 Tier 3·§A 3호 검토).

## 2. 실행 순서 (Steps)
1. **S-01 기준 스냅샷**: `git rev-parse --short HEAD`, `git status --short`, `git diff --stat -- packages/`(AC-6 기준), `stat -f '%Sm' packages/extension/output/chrome-mv3/background.js` 기록. 검증: 4개 값 기록 존재. 롤백: 해당 없음(읽기 전용).
2. **S-02 빌드 기준 고정(H3 통제)**: 무관 dirty 변경(active intent `INT-20261206-190005`)을 건드리지 않도록 택1 — (a) `git worktree add <scratch>/hp-head HEAD` 후 해당 worktree에서 `pnpm install`·`pnpm build`·`pnpm e2e:setup`, (b) 현재 트리에서 `pnpm --filter @csspicker/extension build` 재빌드. 선택과 사유를 FR-1에 기록. 검증: `background.js` mtime > 대상 소스 최신 mtime. 롤백: (a) `git worktree remove`, (b) 재빌드만이므로 불필요.
3. **S-03 재현 측정(T-01)**: 전체 스위트 `pnpm test:e2e` 3회 + 단독 `pnpm exec playwright test --config=e2e/playwright.config.ts e2e/tests/ui/hover-portal.spec.ts --repeat-each=10` 1회. 필요 시 `--trace on`(CLI 플래그, 설정 diff 없음). 실행마다 spec §6 서식 1행 기록(FR-1 ①~⑦), 실패 시 `e2e/.artifacts` 스크린샷·trace 경로와 로그 원문 라인 인용. 검증: AC-1. 롤백: 해당 없음.
4. **S-04 계측·분류(T-01)**: e2e 측 임시 관측만 추가(예: hover-portal.spec.ts에 `stack.page.on('console')` 수집, pick 직후 `page.evaluate`로 picked 요소·`[data-cp-force-hover]` 수·overlay 상태 확인, `stack.sw.evaluate`로 `__e2eRelay.forwarded` 확인)해 spec §9 H1~H3 판별 → M1·M2 각각 `하네스`/`제품`/`환경`/`미확정` 분류. 검증: AC-2. 롤백: `git checkout -- e2e/tests/ui/hover-portal.spec.ts e2e/support/ui.ts`(계측 제거).
5. **S-05a 하네스 원인 → 최소 수정(T-02)**: `zAgent-code-implementer`에 위임해 `e2e/` 범위만 수정(기존 자산 `pickByRealClick` `e2e/support/extension.ts:203`·`activateTab` `e2e/support/extension.ts:93`·`activateFixtureTab` `e2e/support/ui.ts:122` 재사용 우선, `pickFromSidePanel` 시그니처 유지). 임시 계측 제거(AC-7). 검증: S-06. 롤백: `git checkout -- <수정 파일>`.
6. **S-05b 제품 원인 → 중단·승인 요청(T-02)**: `packages/**` 수정 0건으로 중단, 근거·`경로:라인`·제안 범위 보고(FR-5). 검증: AC-6·AC-8. 롤백: 해당 없음.
7. **S-05c 미확정 → 재개 조건 기록(T-02)**: 필요 관측·전제(`INT-20261207-213139` preflight 등) 기록, 계측 제거. quarantine은 사용자 확인 후에만. 검증: AC-8. 롤백: 계측 제거.
8. **S-06 검증(S-05a 경로)**: 전체 스위트 3회 연속 hover-portal pass(AC-3), 단독 `--repeat-each=10` 10/10(AC-4), 설정 diff 0줄(AC-5), `packages/` diff 스냅샷 동일(AC-6), `pnpm lint`·`pnpm typecheck` exit 0(AC-9). 실패 시 S-04로 회귀(규칙 5 합산 3회 상한).

## 3. Intent 태스크 매핑
| Task | 우선순위 | Steps | FR / AC |
| :--- | :--- | :--- | :--- |
| T-01 실패 모드별(`:40` pick·`:70` hover 배경) 재현 조건 고정 및 원인 분류 | P1 | S-01~S-04 | FR-1·FR-2·FR-3 / AC-1·AC-2·AC-7 |
| T-02 테스트 전용 최소 수정 또는 재개 조건 기록(제품 코드 필요 시 승인 요청) | P2 | S-05a·S-05b·S-05c·S-06 | FR-4·FR-5·FR-6 / AC-3~AC-9 |

- 참고: T-01 문구의 "`:40` pick"은 spec §1 정정 1에 따라 "`:40` force-hover 미출현(M1, 선행 pick 레이스는 원인 후보)"으로 해석한다(intent.md 무변경).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 ③ 미충족(FR 6·AC 9) / 방식: 1-pass
- 명령(실재 확인: 루트 `package.json:20` `"test:e2e": "playwright test --config=e2e/playwright.config.ts",`, Playwright 1.65.2 `--repeat-each <N>`·`--trace <mode>` 지원)
  - `pnpm test:e2e` (3회 연속, AC-3)
  - `pnpm exec playwright test --config=e2e/playwright.config.ts e2e/tests/ui/hover-portal.spec.ts --repeat-each=10` (AC-4)
  - `git diff -- e2e/playwright.config.ts e2e/playwright.core.config.ts` → 0줄 (AC-5)
  - `git diff --stat -- packages/` → S-01 스냅샷과 동일 (AC-6)
  - `pnpm lint`, `pnpm typecheck` → exit 0 (AC-9, `e2e/` 수정 시)
- 재현 환경(intent `환경·재현`): macOS(darwin), headed Chromium(`e2e/fixtures/browser.ts:45-47`), workers 1, `pnpm test:e2e`.
- 완료 기록: 재현 표·분류·검증 결과는 done 전이 시 `result.md` `## 검증 결과`에, 미해결 시 hold 전이 `## 보류 사유`(재개 조건)에 원문 인용(임시 로그 경로는 영구 보존 아님).
- Tier 2 DoD: 영향 모듈(e2e) 대상 실행 테스트 + 타겟 lint·typecheck 통과, §A 조건부-실행 `PASS` 또는 근거 있는 `PASS_WITH_NOTES`.

## 5. 리스크 · 파급
- R-1 재현율 저하로 측정 비용 증가 — 대응: 측정 횟수를 AC 근거(전체 3회·단독 10회)로 제한, 재현 0건 시 spec §7 E-2로 종료.
- R-2 하네스 대기 추가가 제품 레이스를 가림 — 대응: 대기 조건은 실사용자도 거치는 준비 상태(MAIN ready·content 수신)만 허용, 분류 근거 기록. D-01 폐기 대안(retry 횟수 상향)·전역 타임아웃 상향 금지 유지.
- R-3 `pickFromSidePanel` 공용 호출처(ui spec 다수) 회귀 — 대응: 시그니처 유지, 전체 스위트로 확인, 롤백 `git checkout -- e2e/support/ui.ts`.
- R-4 무관 dirty 변경·stale 빌드에 의한 측정 오염(H3) — 대응: S-02 기준 고정, `INT-20261207-213139` preflight와 범위 분리.
- R-5 임시 로그 유실 — 대응: 핵심 라인 원문 인용(spec NFR-2).
- 범위 밖·전제(intent): E2E 신규 시나리오·CI 도입 제외, 제품 코드 수정은 승인 전 범위 밖, `:40`/`:70` 제품 회귀 여부는 미확정 전제.
- 미해결 질문: intent·spec 모두 없음.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[S-01 기준 스냅샷] --> B[S-02 빌드 기준 고정]
  B --> C[S-03 재현 측정: 전체 3회 + 단독 repeat-each=10]
  C --> D{M1/M2 재현?}
  D -- 아니오 --> R[S-05c 재개 조건 기록]
  D -- 예 --> E[S-04 e2e 계측·H1~H3 분류]
  E --> F{분류 결과}
  F -- 하네스 --> G[S-05a e2e 최소 수정]
  F -- 제품 --> H[S-05b 수정 0건 중단·승인 요청]
  F -- 환경/미확정 --> R
  G --> I[S-06 검증 AC-3~AC-9]
  I -- 통과 --> J[완료 보고·result.md]
  I -- 실패 --> K{수정 요청 3회 소진?}
  K -- 아니오 --> E
  K -- 예 --> R
```
