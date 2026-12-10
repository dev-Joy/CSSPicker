# Result: 3D 레이어 별도 창 다중 모니터 위치 복원
- Intent: [INT-20261209-165954](intent.md) | 완료일: 2026-12-10 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 저장된 창 bounds 를 SidePanel workArea 로 클램핑하지 않고 `windows.create` 에 그대로 전달해 다른 모니터 위치·크기가 재오픈 시 복원된다(복원 정책 B).
- 생성 후 `windows.get` 으로 실제 배치를 1회 대조해 브라우저가 창을 옮긴 경우(모니터 분리 등)에만 새 bounds 를 저장하고, 조회·저장 실패는 창 열기 결과에 영향을 주지 않는다.
- 신규 권한·`packages/shared`·메시지 계약 변경 0건, storage 는 여전히 4필드 단일 쓰기 경로(`saveWindowBounds`)만 사용한다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/layer-3d/window-bounds.ts` | 수정 (+20/−0) | `restoreWindowBounds` 신규 — 유효·최소크기 이상이면 저장 좌표 그대로, 아니면 `clampWindowBounds` 폴백 (clamp 무변경) |
| `packages/extension/lib/background/detached-window.ts` | 수정 (+24/−2) | 복원 계산 교체 + `usedSaved` + `windows.get` 대조(`sameBounds`)·1회 저장, `windows.update` 좌표 호출 0건 |
| `packages/extension/entrypoints/background.ts` | 수정 (+1/−0) | deps 에 `get: (windowId) => browser.windows.get(windowId)` 배선 |
| `packages/extension/lib/layer-3d/window-bounds.test.ts` | 수정 (+55/−0) | `restoreWindowBounds` 5케이스 |
| `packages/extension/lib/background/detached-window.test.ts` | 수정 (+108/−12) | `get` mock·기존 `:356` 케이스 계약 갱신·get 5케이스 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 교차 검증(변경 5파일·단일 패키지·optional deps) |
| 정적 분석·린트 | Pass | `npx oxfmt --check` exit 0, `npx oxlint` exit 0 (변경 5파일) |
| 타입 검사 | Pass | `pnpm --filter @csspicker/extension typecheck` exit 0, 루트 `pnpm typecheck` exit 0 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` exit 0 (Test Files 118 passed / Tests 906 passed), 대상 2파일 38 passed |
| 빌드·매니페스트 | Pass | `pnpm --filter @csspicker/extension build` exit 0, `[verify-manifest] ok`(권한 정확히 4개) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 다중 모니터 환경 부재 — Playwright 단일 디스플레이, Tier 2 비필수) | zAgent-code-tester 보고 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음(배포·계약 자산 경로 변경 0건) / 인코딩 Pass(UTF-8 No BOM·CR 0) | 오케스트레이터 실행 로그 |
| 정합성 게이트 | `조건부-실행` / 근거: §A 4호, 저위험 ①(파일 5개)·③(FR 8+AC 9=17) 미충족, 하드 조건 ①~⑤ 미해당 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 비차단 3건(AC-02 둘째 절 간접 검증 · `usedSaved` 조건 동치 재구현 · 문서 라인 참조 시프트 → 87건 정정 완료) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 다중 모니터 실환경 수동 확인(선택), AC-02 최소 크기 하한 전용 테스트(선택)
- 알려진 제약: Playwright 단일 디스플레이로 다중 모니터 시나리오 자동 검증 불가 / 롤백: `git revert <커밋>`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: 저장소에 `docs/works/` 미존재 — 임의 생성 금지) · 커밋/PR: `- (미확정)`
