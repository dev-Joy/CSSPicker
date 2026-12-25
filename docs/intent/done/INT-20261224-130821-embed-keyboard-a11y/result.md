# Result: 패널 키보드·스크린리더 접근성 보강
- Intent: [INT-20261224-130821](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 포커스가 패널 안에 있을 때 Escape로 패널이 닫히고, 열고 닫을 때 포커스가 패널과 여닫는 버튼 사이를 오간다. 페이지 로드 직후에는 포커스를 옮기지 않는다.
- 끊겨 있던 순서 바꾸기 단축키를 다시 연결해 화면에 안내하고, 사용자 조작의 실패는 `alert`, 성공은 `status`로 구분했다.
- 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 1회)다. `pnpm lint`는 다른 intent 문서의 기존 위반 때문에 exit 1이다.

## 변경 산출물
모두 15개 파일(수정 14개, 신규 1개)이다. 소스 6개, 단위 테스트 7개, e2e 2개다.
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | Escape 닫기, 포커스 이동·복원, 단축키 재연결, 알림의 `alert`/`status` 구분 |
| `packages/embed/components/PickToolbar.tsx` | 수정 | 요소 선택 중 ↑/↓ 안내, 기록이 있을 때 순서 바꾸기 단축키 안내 |
| `packages/embed/components/QueueItemRow.tsx` | 수정 | 후보 조회 실패를 `alert`로 알림(선택 prop `announceRootNotice` 추가) |
| `packages/embed/components/BatchQueue.tsx` | 수정 | 같은 origin의 여러 행 중 첫 행만 낭독 |
| `packages/embed/lib/overlay/controller.ts` | 수정 | IME 조합 중 Escape로 요소 선택이 꺼지지 않게 함 |
| `packages/embed/lib/overlay/dom-move-controller.ts` | 수정 | IME 조합 중 Escape로 순서 바꾸기가 꺼지지 않게 함 |
| `packages/embed/**/*.test.ts(x)` 7개 | 수정 | 단언 교체와 사례 추가(목록은 [spec.md](spec.md) §3) |
| `e2e/tests/ui/panel-keyboard.spec.ts` | 신규 | 포커스·Escape 단계·단축키·포커스 복원 시나리오 |
| `e2e/tests/ui/pick-panel-passthrough.spec.ts` | 수정 | 단언 1줄 추가 |

### intent 문구와 다른 결정
| 결정 | 내용 |
| :--- | :--- |
| S-1 | intent는 단축키가 동작한다고 전제했지만 실제로는 연결이 끊겨 있었다. 안내만 넣지 않고, 패널에 포커스가 있을 때만 동작하도록 다시 연결했다 |
| S-5 | 오류를 모두 `alert`로 바꾸지 않았다. 고정 폴더 목록 오류와 대기열 행 경고 2개는 `status`로 유지했다 |
| AC-8 범위 | 비활성이 된 버튼에서 빠진 포커스를 되돌리는 동작은 `sourceCapabilities`를 지원하는 브라우저로 한정했다 |

### 검증 중 발견한 결함과 수정
1차 테스트에서 AC-8 결함을 발견했다. 페이지가 느릴 때 전송 직후 빈 곳을 누르면 패널이 포커스를 되가져갔다. blur 이벤트의 `sourceCapabilities`로 사용자 입력을 구분하도록 고치고 회귀 e2e와 단위 테스트를 추가했다. 수정 후 재현 조건 전부에서 0건이다.

## 검증 결과
수치는 결함 수정 후의 최종 결과다. 포맷과 브라우저 실측 M-1~M-3은 수정 전 1차에서 확인했다.
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 타입 검사 | Pass | typecheck exit 0, `typecheck:e2e` exit 0 |
| 린트 | Fail(exit 1, 이번 변경과 무관) | `pnpm lint` 중 `verify-docs`의 기존 위반 4건: INT-20261225-003522(2건)·003523(1건)·003527(1건). oxlint 오류 0건·신규 경고 0건(기존 7건), invariants 위반 0건 |
| 포맷 | Fail(exit 1, 기존 문제) | `format:check`가 지적한 파일은 기존 8개다(수정 전 1차에서 확인) |
| 빌드·번들 | Pass | build exit 0, 번들 `570,649B → 573,791B`(상한 `583,680B`, 여유 `9,889B`) |
| 단위·통합 테스트 | Pass | 단위 테스트 130파일 1,268건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright 전체 e2e 87건 통과(23.4분), 실측 결과는 아래 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 15개, 기준 ≤3개·단일 모듈)·③(FR 8건 + AC 9건 = 17건, 기준 ≤3건) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 증거 대기로 1차 판정을 보류했고, 재검증 증거를 받아 최종 판정했다. 수정 요청 1회 |

### 브라우저 실측
M-1~M-3은 결함 수정 전 1차 측정값이다. 이후 변경은 포커스 처리뿐이라 유효하다고 판정했다. M-4는 수정 뒤에도 확인했다.
| ID | 대상 | 결과 |
| :--- | :--- | :--- |
| M-1 | 포커스 링 | 패널 위치 3종 모두 키보드로 열 때만 표시 |
| M-2 | 420px 패널(맑은 고딕) | 단축키 안내 2줄, 가로 넘침 0(scrollWidth = clientWidth = 418) |
| M-3 | 접근성 트리 | 전송 실패는 `alert`, 성공은 `status` |
| M-4 | 콘솔 error | 전송을 일부러 끊어 생긴 `ERR_FAILED`뿐 |

## 잔여 리스크 및 후속
- **수동 확인 필요**
  - 실제 한글 IME로 조합 중에 누른 Escape. 자동 검증은 CDP 조합으로만 했다.
  - 한글 자판에서의 Ctrl/Cmd+Z. `event.key`가 `z`로 오지 않으면 동작하지 않는다.
  - Safari에서의 동작.
- **알려진 제약**
  - `sourceCapabilities` 미지원 브라우저(Firefox·Safari로 추정, 미실측)에서는 포커스를 되돌리지 않는다. 패널을 다시 눌러야 Escape와 단축키가 동작한다(spec §9 R-6).
  - 포커스를 가두는 페이지 대화상자와의 충돌은 확인하지 못했다. 시험한 fixture에서는 충돌이 없었다.
  - 인증 배너와 전송 401 알림이 겹치면 같은 문장이 두 번 읽힐 수 있다(spec §9 R-2).
  - 전송 외의 조작에서 같은 오류가 반복되면 다시 낭독되지 않을 수 있다.
  - 페이지가 Escape를 먼저 막으면 패널이 닫히지 않는다. '접기'를 쓴다(spec §9 R-1).
- **후속 intent 후보**
  - 한글 자판용 `event.code` 보조 판정(수동 확인에서 문제가 확인될 때)
  - 전송 외 조작의 같은 오류 재낭독
- **후속 필요**
  - INT-20261224-130822와 INT-20261225-003526·011040·011041은 착수 전에 코드 위치와 전제를 다시 대조한다.
  - INT-20261225-003522·003523·003527 문서의 줄번호 참조를 고쳐야 `pnpm lint`가 통과한다(이번 범위 밖).
- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
