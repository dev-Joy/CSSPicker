# Result: SidePanel 슬라이더·세그먼트 브라우저 실측 E2E 검증
- Intent: [INT-20261209-162739](intent.md) | 완료일: 2026-12-10 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 신규 `e2e/tests/ui/slider-segment.spec.ts` 389줄 1파일(테스트 2건)로 pick → 고급 옵션 펼침 → 슬라이더 3회 순차 + 5회 동기 burst → computed style·프리뷰 CSS 반영 → 큐 행 수 불변·`POST /changes` 0건 → 전송 1회 후 최종값 1건을 실 Chromium + MV3 확장 + 실 데몬에서 실측했다.
- `packages/**` diff 0행, `e2e/support/**`·Playwright config·fixture 레지스트리 변경 0건 — 신규 spec 1파일 + 본 intent 문서가 전부다.
- `ui-shadcn` 18 passed(0 failed)·단독 3회 연속 pass(retries 0)·`typecheck:e2e`·`lint` exit 0, 정합성 `조건부-실행` 1-pass + 재판정 1회 **PASS_WITH_NOTES**(커밋 `8e8c0b2`, v0.1.134).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/tests/ui/slider-segment.spec.ts` | 신규(389줄) | 시나리오 A = 슬라이더 미리보기 실시간 반영·큐 미기록·전송 최종값 1건 / 시나리오 B = 세그먼트 선택 전환(조건부) |
| `docs/intent/done/INT-20261209-162739-sidepanel-slider-browser-e2e/spec.md` | 신규(같은 커밋) | FR 11건·AC 13건·셀렉터·관측 계약 10항목 |
| `docs/intent/done/INT-20261209-162739-sidepanel-slider-browser-e2e/plan.md` | 신규(같은 커밋) | Tier 2 산정·S-01~S-06 실행·검증 계획(게이트 등급 포함) |
| `CHANGELOG.md`·`VERSION` | 수정 | v0.1.133 → v0.1.134, 릴리스 노트 1건 |
| `docs/intent/done/INT-20261209-162739-sidepanel-slider-browser-e2e/result.md` | 신규 | 본 완료 기록(done 전이) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2로 설계 생략 불가 — plan §1이 변경 범위·계약 영향·리스크 3축을, plan §2가 S-01~S-06 원자 단계를 확정 |
| 정적 분석·린트 | Pass | `pnpm typecheck:e2e` exit 0 / `pnpm lint` exit 0(`oxlint` 15 tests pass, `verify-invariants` 위반 0건, `verify-docs` r1~r5=0 · draft=7 baseline) |
| 단위·통합 테스트 | 미수행(Tier 2 브라우저 실측이 본 회차의 검증 수단 — 제품 코드 변경 0건으로 단위 회귀 대상 없음) | `git diff --stat -- packages/` 0행 |
| 브라우저 검증(ego→Aside→Playwright) | Pass — Playwright 경로로 확정(D-01) | headed Chromium + MV3 확장 + 실 데몬; 아래 원시 결과 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `~/.zAgentSet` 배포·계약 자산 경로 변경 0건) / 인코딩 Pass | 신규 spec: BOM 없음(선두 3바이트 `696d70`), CR 0·tab 0, EOF `0a`, 2-space |
| 정합성 게이트 | 조건부-실행 / 근거: §A 4호(Tier 2) — 저위험 3조건 ③ 미충족(FR 11 + AC 13 = 24 > 3) / 방식: 1-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 비차단 근거: `verify-docs` `draft=7`은 미수정 타 intent(`docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/` spec 6 + plan 1) 소관 baseline이며 본 intent 신규 위반 0(r1~r5=0), `draft`는 경고 전용 |

### AC-1~AC-13 충족 매트릭스
| # | 판정 | 실측 근거 |
| :--- | :--- | :--- |
| AC-1 | 충족 | 신규 spec이 `e2e/tests/ui/slider-segment.spec.ts`로 존재하고 `ui-shadcn` project에서 수집·실행됨(결과 요약에 `[ui-shadcn] › …slider-segment.spec.ts` 2행 출력). `e2e/playwright*.config.ts`·fixture 레지스트리 diff 0행 |
| AC-2 | 충족 | `[aria-label="편집 패널"]` visible 단언 + `openAdvancedOptions` 후 `[data-advanced-content="true"]` visible 단언(두 시나리오 모두) |
| AC-3 | 충족 | 행 루트 `[data-property]` 내 enabled `input[type="range"]`를 동적 수집하고, `min`·`max`·`step` 유한성 + `step > 0` + `max > min` + 단위(px·rem·%) + `CSS.supports`를 통과한 후보만 채택. 후보 0건이면 진단 메시지와 함께 실패하므로 통과 = 후보 ≥ 1 |
| AC-4 | 충족 | 3회 순차 주입 각 회차마다 `expect.poll`로 pick 대상 computed style을 주입값(px·rem 환산, % 는 증가)으로 확인 + 프리뷰 CSS에 `property: value+unit` 포함 확인. 고정 sleep 0건 |
| AC-5 | 충족 | 동일 JS 태스크에서 native setter + `input` 5회 연속 주입(rAF 1프레임 1회 합치기 경로) 후 최종값만 computed style·프리뷰 CSS에 반영되고, 순차 3회 + burst 중간 4개 값은 프리뷰 CSS에 잔존하지 않음을 단언 |
| AC-6 | 충족 | pick 직후 draft 1건을 기준선으로 잡고(E-3) 3회 순차 주입 후·burst 후 `[aria-label="배치 큐"] [data-change-id]` 행 수가 기준선과 동일함을 단언 |
| AC-7 | 충족 | SW `fetch`를 카운트 전용으로 래핑해 `POST … /changes` 호출 수 0을 단언하고 `finally`에서 원복, 원복 후 래핑 키 잔존 0을 단언(중복 설치 시 즉시 실패 가드 포함) |
| AC-8 | 충족 | `sendPending` 1회 → 본문 `/\d+건을 전송했습니다\./` 매칭 → MCP `list_pending_changes`(claim) 결과가 **1건**이고 `clientChangeId`가 로컬 draft와 일치, `changes` 1건의 `after`가 최종 주입값(`${finalValue}${unit}`)과 일치 |
| AC-9 | 충족 — **분기 B(그룹 존재·실측 경로) 확정** | `--reporter=json` 실행에서 두 테스트 `annotations: []`(부재 annotation 미발생), `stats expected:2 skipped:0 unexpected:0 flaky:0` → `[role="group"][aria-label$=" 선택지"]` 그룹이 존재해 클릭 후 `aria-pressed="true"` 전환 + computed style·프리뷰 CSS 일치 단언이 실제로 실행됨 |
| AC-10 | 충족 | `pnpm test:e2e --project=ui-shadcn` 18 passed / 0 failed(34.8s), retries 0, 신규 spec 2 시나리오 포함 |
| AC-11 | 충족 | `pnpm typecheck:e2e` exit 0, `pnpm lint` exit 0 |
| AC-12 | 충족 | `git diff --stat -- packages/` 0행, 커밋 `8e8c0b2` 변경 파일은 `e2e/tests/ui/slider-segment.spec.ts` + intent 문서 + `CHANGELOG.md`·`VERSION`·`package.json` |
| AC-13 | 충족 | 신규 spec 실측 — UTF-8 No BOM(선두 `696d70`), CR 0건, tab 0건, EOF 개행(`0a`), 2-space 들여쓰기 |

### 검증 원시 결과(명령·종료 코드)
| 명령 | 결과 |
| :--- | :--- |
| `pnpm build` | exit 0 (preflight 최신성 통과 전제) |
| `pnpm test:e2e e2e/tests/ui/slider-segment.spec.ts --project=ui-shadcn` ×3 | **2 passed / 0 failed** (5.7s · 4.2s · 4.3s), 회차별 retries 0 |
| `pnpm test:e2e --project=ui-shadcn` | **18 passed / 0 failed (34.8s)** — 신규 spec 2행 포함, 기존 실패 수 baseline 대비 증가 0 |
| `pnpm typecheck:e2e` | exit 0 |
| `pnpm lint` | exit 0 — `verify-docs` `r1=0 r2=0 r3=0 r4=0 r5=0 draft=7`(baseline) |
| `pnpm test:e2e e2e/tests/ui/slider-segment.spec.ts --project=ui-shadcn --reporter=json` | **2 passed (6s)**, `expected:2 / skipped:0 / unexpected:0 / flaky:0`, 두 테스트 `annotations: []` |
| 인코딩(`e2e/tests/ui/slider-segment.spec.ts`) | No BOM · CR 0 · EOF 개행 · tab 0 · 389줄 |
| 전이 시점 재확인(2026-12-10) | `--project=ui-shadcn` **18 passed (34.0s)** · 단독 `--reporter=json` **2 passed (5.4s)** · `typecheck:e2e` / `lint` / `node scripts/verify-docs.mjs` exit 0 — 기록 수치와 동일 결과 |

### 수정 루프 이력 (2회)
- **1회차**
  - D-1 셀렉터 strict mode 위반: `input[aria-label="프리뷰"]` 정확 일치로 해소(행 토글 `<changeId> 프리뷰`와 충돌 제거).
  - D-2 문서 줄번호 참조 어긋남: `verify-docs` r4 3건 → 0건으로 정정.
- **2회차**
  - D-1 명령 표기: 파일 인자를 앞에, `--project=ui-shadcn` 등호 형태로 통일(Playwright 1.65 탐욕 파싱 회피).
  - D-2 Status 표기: spec 헤더 Status 값을 실제 상태와 일치시킴.
  - D-3 E-1 진단 메시지: 후보 0건 실패 시 `[data-selection-summary]` 요약 + 발견 행 목록을 메시지에 포함.
  - D-4 FR-5 문면: 순차 3회 주입과 동일 JS 태스크 5회 burst를 분리해 서술(코드와 문면 일치).
  - 전건 해소 후 재판정 `PASS_WITH_NOTES`.

## 잔여 리스크 및 후속
- 후속 intent 후보: `verify-docs` `draft=7`(미수정 타 intent `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/` spec 6 + plan 1)은 본 intent 귀책이 아니며 해당 intent 소관에서 처리한다. 경고 전용이므로 `node scripts/verify-docs.mjs`는 exit 0이다(전이 시점 실측).
- 알려진 제약: ① 단독 실행 3회 원시 로그는 `${TMPDIR}` 임시 경로에만 존재하고 영속 저장하지 않았다(요약 수치만 본 문서에 기록) ② `intent.md` §제약의 `pnpm test:e2e:core` 문구는 사용자 결정(2026-12-10)으로 원문 유지 — 실제 검증 명령은 `pnpm test:e2e --project=ui-shadcn`이며, `CORE_PROJECTS`에 `ui-shadcn`이 없어 core 실행은 신규 spec을 돌리지 않는다(정정 근거: spec §9 R-1·plan §4-2).
- 롤백: `git revert 8e8c0b2`(신규 spec·문서 단일 커밋) 또는 `git checkout -- e2e/` + 신규 파일 삭제.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 본 저장소에 `docs/works/` 미운영 — 실측 확인) · 커밋: `8e8c0b2`(main, v0.1.133 → v0.1.134, `CHANGELOG.md`·`VERSION` 동일 커밋)
