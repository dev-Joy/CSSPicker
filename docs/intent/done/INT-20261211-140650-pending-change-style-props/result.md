# Result: 변경 내역에 스타일 결정 props 전달
- Intent: [INT-20261211-140650](intent.md) | 완료일: 2026-12-12 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `PendingChange`에 선택 필드 `styleProps`(allowlist `variant`·`size`·`sx` + `componentName`)를 추가하고, extension MAIN world Fiber `memoizedProps` 수집 → `EditContextResult` → SidePanel Draft → `POST /changes` 전달 흐름을 연결했다(계약 SSOT §6.1.6 선행 갱신).
- 데몬은 무해석 통과(코드 변경 0), MCP `list_pending_changes`에 원본 그대로 노출되며 description의 page-derived 데이터 목록에 `styleProps`를 정적 문구로 추가했다. 커밋 `09c7e05`, VERSION `0.1.167`.
- 검증: `pnpm test` 4패키지 실패 0·`typecheck`/`format:check` exit 0·E2E core 33 passed·정합성 `필수(하드)` 2-pass + 재판정 2회 PASS.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 (+24/−3) | 계약 SSOT §6.1.6에 `styleProps` 필드·`StylePropsSchema`·D-05 데이터 목록을 shared 코드보다 먼저 반영 |
| `packages/shared/src/schemas/style-props.ts` | 신규 (+70) | `STYLE_PROPS_ALLOWED_KEYS`·`STYLE_PROPS_LIMITS`·`StylePropsSchema`(`z.json()` sx·superRefine 상한) 정의 |
| `packages/shared/src/schemas/pending-change.ts` | 수정 (+2) | `PendingChangeBaseSchema`에 `styleProps` optional 추가(omit 미포함·refine 계수 제외) |
| `packages/shared/src/index.ts` | 수정 (+8) | `style-props` 공개 export 블록 추가 |
| `packages/shared/src/schemas/{style-props,pending-change,mcp,http}.test.ts` | 신규/수정 (+184) | AC-2·AC-3·AC-8 — allowlist strip·부재 통과·`EMPTY_CHANGE_MESSAGE` 거부 고정 |
| `packages/extension/lib/main-world/style-props.ts` | 신규 (+113) | `collectStyleProps` — allowlist 키만 정규화, 비직렬화·초과 `sx`는 키 전체 생략 |
| `packages/extension/lib/main-world/{install,edit-context}.ts` | 수정 (+6) | `fiber` 기준 수집 결과를 `EditContextResult`에 조건부 spread(층 재선택 포함) |
| `packages/extension/lib/messages/{types,schemas}.ts` | 수정 (+9) | `readonly styleProps?: StyleProps` 추가 + `parseEditContextResult` `safeParse` 성공 시에만 포함 |
| `packages/extension/entrypoints/sidepanel/draft-from-context.ts` | 신규 (+78) | `draftFromContext` 분리 및 `context.styleProps` 조건부 복사 |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 (+1/−68) | `draftFromContext`를 모듈로 이관하고 호출로 축소 |
| `packages/extension/lib/edit-store/{types,provider}.ts(x)` | 수정 (+5) | `EditItem.styleProps?`·`draftInputOf` 조건부 spread·`resendOf` 명시 복사 |
| `packages/extension/lib/fiber/find-fiber.ts`·`lib/main-world/fiber-tree.ts` | 수정 (+1/−1 each) | 잔존 3D 참조 주석을 `memoizedProps` 사용 목적에 맞게 갱신(동작 영향 0) |
| `packages/daemon/src/routes/changes.test.ts`·`src/pipeline/change-pipeline.test.ts` | 수정 (+50) | `POST /changes`→`GET /changes/pending` 왕복 `styleProps` deep-equal 고정(데몬 코드 무변경) |
| `packages/mcp-server/src/tools.ts`(+`pending-view.test.ts`·`tools.test.ts`) | 수정 (+36/−1) | description page-derived 데이터 목록에 `styleProps` 정적 추가·`toMcpPendingChange` 보존 테스트 |
| `e2e/`(`playwright.core.config.ts`·`tests/core/mui-portal.spec.ts`·`support/{draft,extension}.ts`·`README.md`·`cross-os-matrix.md`) | 수정 (+33/−7) | MUI 프로젝트 `CORE_PROJECTS` 편입·`styleProps.variant === 'outlined'` 시나리오·E2E 헬퍼 |
| `docs/intent/active/INT-20261211-140650-pending-change-style-props/{intent,spec,plan}.md` | 신규/이동 | 본 intent 명세·계획·태스크 분해(`T-02`~`T-05`) |
| `CHANGELOG.md`·`VERSION`·`VERSION_HISTORY.md`·`package.json` | 수정 (+19/−4) | 릴리스 `0.1.167` 기재 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `zAgent-code-planner`(Tier 3 교차 검증, `z.json()` 가용성·경로:라인 실측) |
| 정적 분석·린트 | Pass(비차단) | `pnpm lint` exit 1 — `lint:invariants` 16 pass/0 fail, `verify-docs` r1=0 r2=0 r3=1 r4=6 r5=0(사전 존재 문서 `INT-20261211-214413`·`214414` 위반, baseline 대비 증가 0) / `pnpm format:check` exit 0(419 files) / `pnpm typecheck` exit 0 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/shared test` exit 0(16 files/180 tests) · `pnpm test` exit 0(shared 180·daemon 526·extension 725·mcp-server 49, 실패 0) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e:core` exit 0(**33 passed**, MUI 프로젝트 포함) · `npx playwright test --project=mui` exit 0(2 passed) · 콘솔/페이지 오류 0건(fixture-smoke 3+1) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 배포 자산 경로 변경 없음 — 본 저장소 코드/문서 변경만, UTF-8 No BOM·LF 확인) | 오케스트레이터 로그 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 · ② 공개 계약 변경(`PendingChange`·`StylePropsSchema`) / 방식: 2-pass + 재판정 2회 / 미검증: 해당 없음 | §A 판정 기록 |
| zAgent-conformance-reviewer | **PASS**(최종) | 2차 반증 검증에서 차단 2건 검출(AC-11 MUI 미실행 → `CORE_PROJECTS` 편입, e2e 문서 스테일 → 3줄 정정) 후 재판정 PASS |

## 잔여 리스크 및 후속
- 후속 intent 후보: ① `e2e/README.md:37` `--ignore-workspace 3종` 표기 스테일(이번 diff 이전부터 존재) ② spec §3·plan Step 6의 `App.tsx:198-241` 라인 인용 드리프트(이력 인용 예외로 기능 영향 0) ③ `verify-docs` baseline 위반 문서(`INT-20261211-214413`·`INT-20261211-214414`) 정리.
- 알려진 제약: `win32`과 무관. `sx` 값 내부의 개발자 비밀은 allowlist가 키 이름 기준이므로 수집될 수 있으나 D-05(페이지 유래 데이터) 허용 범위다. / 롤백: `git revert 09c7e05`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미존재로 미기록(사유: 순수 intent 관리는 `INDEX.md`로 완결) · 커밋/PR: `09c7e05`(`feat: 변경 내역에 스타일 결정 props 전달`, VERSION `0.1.167`)
