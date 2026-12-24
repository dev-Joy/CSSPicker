# Result: Pick 중 패널 클릭이 뒤 페이지 요소를 선택하는 문제 수정
- Intent: [INT-20261224-223232](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- Pick 중에 패널을 마우스·Space·Enter로 조작하면 해당 버튼이 실행되고 뒤 페이지 요소는 선택되지 않는다. 'Pick 끄기'는 선택 없이 Pick만 끈다.
- 패널 위에서는 뒤 요소 강조가 사라지고, 패널 우클릭은 층 목록을 열지 않으며, 패널 입력란의 ↑/↓도 막지 않는다. Escape 취소와 페이지 요소 선택은 그대로다.
- 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 0회)다. `pnpm lint`는 다른 intent 문서의 위반 때문에 exit 1이다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/overlay/controller.ts` | 수정 | 자기 UI 이벤트 통과, 패널 진입 시 hover 정리, 패널 입력란 ↑/↓ 통과 |
| `packages/embed/lib/overlay/controller.test.ts` | 수정 | 단위 테스트 U-1~U-10 추가 |
| `e2e/tests/ui/pick-panel-passthrough.spec.ts` | 신규 | 실제 마우스·키보드로 E-1~E-7을 확인하는 e2e 7건 |

- 원인은 `onClick`이 이벤트 출처를 보지 않고 문서 캡처 단계에서 전파를 끊은 것이다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 1~4) |
| 수정 전 재현 | 확인 | 수정 전 U-1·U-2·U-4·U-5·U-6·U-8, E-1~E-4 실패 → 수정 후 통과(구현자 보고) |
| 타입 검사 | Pass | typecheck exit 0, `typecheck:e2e` exit 0 |
| 린트 | Fail(exit 1, 이번 변경과 무관) | `pnpm lint` 중 `verify-docs`의 `no-line-ref` 위반 4건: 커밋 `a16ea63`의 INT-20261225-003522(2건)·003523(1건)·003527(1건). oxlint·invariants는 exit 0 |
| 포맷 | Fail(exit 1, 기존 문제) | `format:check`가 지적한 11개 파일은 모두 이번에 바꾸지 않은 파일 |
| 빌드·번들 | Pass | build exit 0, 번들 `565,211B → 565,473B`(상한 `583,680B`, 여유 `18,207B`) |
| 단위·통합 테스트 | Pass | embed 단위 테스트 1,196건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright 전체 e2e 76건(22.7분), 관련 e2e 11건 통과 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(2개 모듈)·③(FR 7건 + AC 9건 = 16건) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 비차단 근거는 아래 NOTE |

### 비차단 NOTE
- 층 메뉴가 열린 상태의 패널 우클릭(spec §9 S-2)은 자동 테스트가 없고 코드로만 확인했다.
- 페이지 자체 Shadow DOM 요소를 Pick하는 경우는 자동 검증이 없다.
- 데몬이 연결된 상태에서의 재현은 확인하지 않았다.
- 신규 e2e에는 콘솔 오류 단언이 없다.

## 잔여 리스크 및 후속
- **후속 필요(이번 범위 밖)**: INT-20261225-003522·003523·003527 문서의 줄번호 참조를 고쳐야 `pnpm lint`가 통과한다.
- **관련 후속 intent**: INT-20261224-130821과 INT-20261225-011037은 `controller.ts` 라인을 인용하므로 착수 때 라인을 다시 확인한다.
- **알려진 제약**: 위 NOTE의 미검증 항목 4건.
- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
