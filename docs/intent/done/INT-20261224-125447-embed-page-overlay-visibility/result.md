# Result: 페이지 오버레이 하이라이트·레이어 메뉴 식별성 개선
- Intent: [INT-20261224-125447](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 하이라이트에 흰 외곽선을 더하고, hover(파랑 점선 2px)와 선택(주황 실선 3px, `선택됨 · ` 문구)을 구분했다. 선택 박스는 확정 후에도 남아 요소를 따라가며, 패널을 접거나 선택한 층이 화면 밖이면 사라진다.
- 라벨은 12px로 줄바꿈되어 전체가 보이고 화면 안에 놓인다. 층 메뉴 항목은 키보드 focus 외곽선을 표시한다.
- 정합성 판정은 재판정에서 `PASS_WITH_NOTES`(수정 요청 2회)다. `pnpm lint`는 다른 intent 문서의 기존 위반 때문에 exit 1이다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/overlay/highlight.ts` | 수정 | hover·선택 구분, 흰 외곽선, 라벨 12px 줄바꿈과 화면 안 배치 |
| `packages/embed/lib/overlay/layer-menu.ts` | 수정 | 항목 focus·blur 외곽선 |
| `packages/embed/lib/overlay/selection-highlight.ts` | 신규 | 확정 후 선택 박스 유지·추적 |
| `packages/embed/lib/overlay/controller.ts` | 수정 | `defaultLabelOf` export, 주석 정정 |
| `packages/embed/lib/messages/install-content.ts` | 수정 | 선택 박스 생성·표시·해제 연결 |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | 패널을 접거나 층이 화면 밖이면 선택 박스 해제 메시지 전송 |
| `packages/embed/lib/overlay/highlight.test.ts` | 수정 | 하이라이트 모양·라벨 사례 추가 |
| `packages/embed/lib/overlay/layer-menu.test.ts` | 수정 | focus 외곽선 사례 추가 |
| `packages/embed/lib/overlay/selection-highlight.test.ts` | 신규 | 선택 박스 추적·해제 단위 테스트 |
| `packages/embed/lib/messages/install-content.test.ts` | 수정 | 선택 박스 연결·정리 사례 추가, 선택자 수정 |
| `packages/embed/embed/InspectorPanel.test.tsx` | 수정 | 해제 메시지 전송 사례 추가 |
| `e2e/tests/ui/layer-cycling.spec.ts` | 수정 | 선택 박스 라벨 확인, 확정 후 표시·스크롤 추적 사례 추가 |
| `e2e/tests/ui/pick-panel-passthrough.spec.ts` | 수정 | hover 박스만 가리키도록 선택자 수정 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 1~6) |
| 타입 검사 | Pass | typecheck exit 0, `typecheck:e2e` exit 0 |
| 린트 | Fail(exit 1, 이번 변경과 무관) | `pnpm lint` 중 `verify-docs`의 기존 위반 4건: INT-20261225-003522(2건)·003523(1건)·003527(1건). oxlint 오류 0건(신규 경고 0건), invariants 위반 0건 |
| 포맷 | Fail(exit 1, 기존 문제) | `format:check`가 지적한 11개 파일은 모두 기존 위반이다. 이번에 수정한 `InspectorPanel.test.tsx`도 포함되지만 추가한 줄의 위반은 0건 |
| 빌드·번들 | Pass | build exit 0, 번들 `565,473B → 567,325B`(상한 `583,680B`, 여유 `16,355B`) |
| 단위·통합 테스트 | Pass | 단위 테스트 130파일 1,216건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | ego-browser·Aside 미가용으로 Playwright 사용. 전체 e2e 77건 통과(21.8분), 실측 결과는 아래 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 13개, `packages/embed`·`e2e` 2개 모듈)·③(FR 7건 + AC 9건 = 16건, 기준 ≤3건) 미충족 / 방식: 1-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | 1차 `FAIL` → 재판정 `PASS_WITH_NOTES` | 1차 사유는 `destroy` 테스트가 정리 누락을 잡지 못한 것(제품 결함 아님). 테스트를 보강하고 변이로 검출을 확인한 뒤 재판정 |

### 브라우저 실측 (Playwright)
- 4개 배경에서 hover 박스와 선택 박스가 모두 식별된다.
- 스크롤·크기 변경 후 선택 박스와 요소의 오차는 0px다.
- 219자 라벨이 480px 안에서 줄바꿈되고, 화면 네 모서리 요소의 라벨이 화면 안에 놓인다.
- 층 메뉴에서 focus와 hover가 동시에 표시된다. 콘솔 오류는 0건이다.

### 수정 요청 이력 (2회)
- oxlint 경고 1건 수정, 테스트 단언 1건 보강.

## 잔여 리스크 및 후속
- **알려진 제약**
  - 배경이 테두리와 같은 색이면 선 종류·두께 차이가 보이지 않아 문구로만 구분된다.
  - 패널 근처의 긴 라벨은 패널에 가려질 수 있다.
  - Pick 중 패널을 접고 요소를 확정하면 패널이 닫힌 채 선택 박스가 남는다.
  - 요소 위치만 바뀌는 변화는 다음 스크롤·메시지까지 박스가 어긋날 수 있다(spec 리스크).
- **테스트 공백**: DOM 이동 `onCommit` 후 재측정을 직접 단언하는 테스트가 없다.
- **후속 필요(이번 범위 밖)**: INT-20261225-003522·003523·003527 문서의 줄번호 참조를 고쳐야 `pnpm lint`가 통과한다.
- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
