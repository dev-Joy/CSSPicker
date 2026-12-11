# Result: TanStack Start SSR fixture 및 좌표 역매핑 검증
- Intent: [INT-20261211-140649](intent.md) | 완료일: 2026-12-11 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- TanStack Start SSR fixture(`examples/tanstack-start-react19-vite8`, `@tanstack/react-start ^1.170.1`·vite `^8.4.2`·react `19.3.1`·Tailwind v4)를 신설하고 E2E fixture 등록을 5종으로 확장했다.
- 클릭 좌표가 원본 소스 파일로 역매핑됨을 파일 단위로 검증했다(remap `src/components/SubscribeButton.tsx:9:7`, `warnings: none`).
- 검증: `pnpm test` 1,406 passed·`tanstack-start` 3 passed·코어 회귀 31 passed(기준선 동일), 게이트 `조건부-실행` 1-pass PASS_WITH_NOTES.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `examples/tanstack-start-react19-vite8/**` | 신규(13파일) | TanStack Start SSR fixture 앱(`@tanstack/react-start ^1.170.1`·vite `^8.4.2`·react `19.3.1`·Tailwind v4) |
| `e2e/tests/core/tanstack-resolution.spec.ts` | 신규 | 클릭 좌표 → 원본 파일 역매핑 파일 단위 단언 |
| `e2e/fixtures/fixture-registry.ts` | 수정 | fixture 등록 4종 → 5종 확장 |
| `e2e/global-setup.ts` | 수정 | 신규 fixture 빌드·기동 대상 등록 |
| `e2e/scripts/install-fixtures.mjs` | 수정 | 신규 fixture 설치 경로 추가 |
| `e2e/playwright.config.ts` | 수정 | `tanstack-start` project 등록 |
| `THIRD_PARTY_NOTICES.md` | 수정 | 신규 fixture 의존 라이선스 고지 추가 |
| `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md` | 수정 | fixture 4종 → 5종 문구 동기화 |
| `docs/intent/INDEX.md` | 수정 | intent 등록 행 반영 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | 스캐폴딩·등록 4지점·E2E 단언 명세 — [plan.md](plan.md) S-01~S-11 |
| 정적 분석·린트 | Pass(신규 위반 0건) | `pnpm typecheck` Exit 0 / `pnpm typecheck:e2e` Exit 0 / `pnpm format:check` Exit 0 / `pnpm lint` Exit 1(oxlint 0 error·invariants 16/16·verify-docs `r4=6` — 전부 기존, 이번 diff 신규 위반 0건) |
| 단위·통합 테스트 | Pass | `pnpm test` Exit 0 — 170 files / 1,406 passed(shared 156·extension 685·daemon 519·mcp-server 46) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e --project=tanstack-start` 3 passed, remap `src/components/SubscribeButton.tsx:9:7 (debugStack+sourcemap, exact)`, `warnings: none`; 코어 회귀 `pnpm test:e2e:core` 31 passed(기준선 31과 동일) |
| 전역 배포(sync/Status)·인코딩 | Pass(배포 비대상) | 배포 자산(`src/**`·`scripts/**`·`config/**`) 무변경 / UTF-8 No BOM·LF 확인 Pass |
| 정합성 게이트 | `조건부-실행` / 근거: Tier 2·변경 파일 20+(저위험 ① 미충족, 배포 자산·계약 변경 0) / 방식: 1-pass + 재판정 1회 + 사용자 승인 예외 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 비차단 근거: 코어 10개·고지 15종(`THIRD_PARTY_NOTICES.md:37-57`)·인용 24건 ±0행·회귀 diff 0, 잔여 NOTE는 본 diff가 만들지 않은 사전 드리프트 문구 |

## 잔여 리스크 및 후속
- 후속 intent 후보: ① zAgentSet `src/skills/z_skill_csspicker/references/edit-rules.md`의 fixture 목록 갱신(외부 저장소) ② `014558/spec.md` 사전 드리프트(ui 스펙 11→10개, `:77` 고지 종수, `:332` 버전 표기) ③ Vite 8 `vite:command-lock`으로 잔존 dev 서버 시 기동 실패(순차 실행에는 영향 없음).
- 알려진 제약: fixture 기동은 순차 실행 전제(Vite 8 `vite:command-lock`) / 롤백: `git revert c36e0a5`(fixture·E2E 등록 제거)

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 저장소에 존재하지 않음) · 커밋/PR: `c36e0a5`(구현)·`0773443`(릴리스 v0.1.159)
