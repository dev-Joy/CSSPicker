# Result: 비React 단일 HTML 지원
- Intent: [INT-20261211-140648](intent.md) | 완료일: 2026-12-11 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 비React 단일 HTML(index.html·Tailwind CDN·`<style>` 블록)에서 문서 좌표(`documentTarget`)를 생성·전달하는 흐름을 구현했다. shared `PendingChangeBaseSchema.documentTarget`은 optional로 추가해 브레이킹 0(reactTarget 필수 유지)이다.
- 코어 spec(INT-20261204-014556) §2·§6.1.6·§6.1.8(`document-target-unresolved`)·§6.1.9 우선 행·신규 §6.1.11을 선행 갱신한 뒤 shared·extension·mcp-server·E2E·저장소 밖 `z_skill_csspicker` 스킬까지 반영했다.
- 정합성 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES(차단 0). 커밋 미실행.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/shared/src/schemas/document-target.ts` (+`document-target.test.ts`) | 신규 | 문서 좌표 스키마 신설 |
| `packages/shared/src/schemas/pending-change.ts` (+`pending-change.test.ts`·`mcp.test.ts`) · `packages/shared/src/index.ts` | 수정 | `PendingChangeBaseSchema.documentTarget` optional 추가(브레이킹 0, reactTarget 필수 유지)·export |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 코어 spec §2·§6.1.6·§6.1.8(`document-target-unresolved`)·§6.1.9 우선 행·신규 §6.1.11 |
| `packages/extension/lib/document-target/` (build-unique-selector, collect-style-rules, collect-document-target + 각 test) | 신규 | 고유 selector 생성·style 규칙 수집·documentTarget 조립 |
| `packages/extension/lib/pick/run-pick.ts` (+test) · `entrypoints/main-world.content.ts` | 수정 | run-pick: fiberKey 'unknown'·top frame에서만 documentTarget 생성 |
| `packages/extension/entrypoints/sidepanel/App.tsx` · `lib/edit-store/types.ts` (+`types.test.ts`) · `lib/edit-store/provider.tsx` (+test) | 수정 | documentTarget 조건부 spread |
| `packages/mcp-server/src/tools.ts` (+`tools.test.ts`·`pending-view.test.ts`) | 수정 | tool description 정적 문구 |
| `packages/daemon/src/` 테스트 3종(isolation·pipeline·routes) | 수정 | daemon 로직 무변경·회귀 테스트(A3 격리 한계 테스트 고정) |
| `examples/single-html-static/` (index.html, pnpm-workspace.yaml) · `e2e/scripts/serve-static.mjs` · `e2e/playwright.config.ts` · `e2e/fixtures/fixture-registry.ts` · `e2e/tests/single-html/document-target.spec.ts` · `e2e/tests/ui/style-request.spec.ts` | 신규/수정 | E2E fixture·정적 서버·`single-html` 프로젝트·스펙 |
| `~/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/` (SKILL.md, references/judgement·edit-rules·write-guard·contracts·reporting) | 수정(저장소 밖) | 단일 HTML 문서 좌표 처리 반영 후 `./update.sh` sync 배포(미커밋) |

### 결정
- Q1 로컬 fixture(자동승인), Q2 스킬 포함, A1 git 원본+sync, A2 lint 기준선 판정+이 intent 2건 교정, A3 daemon 격리 한계 테스트 고정.

### 설계 이탈 및 구현 중 조정
- Tailwind 배너 텍스트 전체 검사(v3 배너 약 2241자 지점 실측), 이후 리뷰 NOTE-1로 정규식을 `/\/\*\s*!\s*tailwindcss v\d+\.\d+\.\d+\s*\|\s*MIT License/i`로 축소.
- fixture에 pnpm-workspace.yaml 추가.
- sidepanel App 테스트 생략(E2E로 대체).

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 3 · §2 Steps |
| 정적 분석·린트 | Pass (`pnpm lint` 기준선 NOTE) | `zAgent-code-tester` 보고: pnpm typecheck/typecheck:e2e/oxlint/lint:invariants/format:check exit 0 · verify-docs exit 1(기준선 r4 4건, 신규 0) → `pnpm lint` exit 1은 사전 존재 실패로 분리 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester` 보고: pnpm build/test exit 0 (shared 164, daemon 524, extension 707, mcp 47) |
| 브라우저 검증(ego→Aside→Playwright) | Pass (Playwright E2E로 대체) | `zAgent-code-tester` 보고: e2e single-html 1 passed, ui-shadcn 11 passed, 콘솔 에러 0 · ego-browser는 fixture 렌더만 |
| 전역 배포(sync/Status)·인코딩 | Pass | 저장소 밖 스킬 `./update.sh` sync 배포(미커밋) — sync로 playwright MCP 실행 방식 변경도 함께 배포됨 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 + 배포 자산 실질 변경 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (1차·2차 PASS_WITH_NOTES, 차단 0) | NOTE 후속 반영(정규식 축소·spec 정합)은 tester 회귀 Pass, 정합성 재리뷰는 미실시 |

## 잔여 리스크 및 후속
- 후속 intent 후보: R-N1(루트 표식 없는 폴더의 단일 HTML은 workspaceRoot 조회에서 제외) → `IDEA-20261211-205305`
- 알려진 제약: NFR-3(50ms) 미계측 · documentPath 하위 경로·퍼센트 인코딩 매핑 규칙 없음 · SVG camelCase 태그 selector 한계 · 브라우저 검증은 Playwright E2E로 대체(ego-browser는 fixture 렌더만)
- 알려진 제약: zAgentSet 원본에 무관 WIP(S7·exceptions.md·README.md) 혼재 → 커밋 시 분리 필요 · sync로 playwright MCP 실행 방식 변경 배포됨
- 롤백: 미커밋 상태이므로 `git checkout HEAD -- <경로>`·신규 파일 삭제로 복원, 스킬은 zAgentSet 원본 복원 후 `./update.sh` 재배포

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 — 기록 비활성 저장소) · 커밋/PR: - (미확정, 커밋 미실행)
