# Result: 오류 메시지 사용자화·해결 행동 안내
- Intent: [INT-20261224-130820](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 화면에 그대로 나오던 데몬·검증 원문(영문)을 한국어 안내로 바꿨다. 데몬 400 원문은 브라우저 콘솔 경고에 남는다.
- 실패 문구마다 다음에 할 행동을 넣었고, 함께 쓰는 문장 3개는 `packages/embed/lib/error-messages.ts`에 모았다.
- 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 0회)다. `pnpm lint`는 다른 intent 문서의 기존 위반 때문에 exit 1이다.

## 변경 산출물
모두 21개 파일(수정 20개, 신규 1개)이다. 소스 10개, 단위 테스트 9개, e2e 1개, 문서 1개다.
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/error-messages.ts` | 신규 | 공용 오류 문장 3개(인증 실패, 연결 확인, 초안 손실 안내) |
| `packages/embed/lib/edit-store/daemon-adapter.ts` | 수정 | 데몬 400 원문을 콘솔 경고로 남김 |
| `packages/embed/lib/edit-store/provider.tsx` | 수정 | 프로젝트 폴더 고정·목록 오류를 한국어 안내로 변경 |
| `packages/embed/lib/diff/draft.ts` | 수정 | 전송 전 검증 문구에 고칠 방법 추가, 원문은 `issues` 뒤쪽에 보존 |
| `packages/embed/lib/diff/raw-css.ts` | 수정 | 직접 CSS 입력 오류 3종에 고칠 방법 추가 |
| `packages/embed/lib/overlay/dom-move-history.ts` | 수정 | 순서 바꾸기 실패 문구에 새로고침과 초안 손실 안내 추가 |
| `packages/embed/lib/agent-preview/use-agent-previews.ts` | 수정 | 시안 전환·확정·되돌리기·피드백·닫기 실패 문구 |
| `packages/embed/components/StyleRequestInput.tsx` | 수정 | AI 미리보기 실패 이유별 다음 행동 |
| `packages/embed/components/AgentPreviewPanel.tsx` | 수정 | 대상 요소를 찾지 못했을 때 다시 요청하도록 안내 |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | 전송·모드 전환 실패 문구, 목록 오류 중 "고정된 프로젝트 폴더가 없습니다" 숨김 |
| `packages/embed/**/*.test.ts(x)` 9개 | 수정 | 새 문구로 단언 교체와 사례 추가(목록은 [spec.md](spec.md) §3) |
| `e2e/tests/ui/style-preview-llm.spec.ts` | 수정 | 바뀐 문구에 맞춘 단언 1곳 |
| `docs/code-asset-index/COMPONENTS.md` | 수정 | 공용 문장 3개 등록 |

### 구현 중 보정
데몬을 재시작하면 시안과 버튼이 사라져 "다시 누르세요"만으로는 복구되지 않는 것을 실측에서 발견했다. 명세에 S-10을 추가하고, 시안 전환·확정·피드백 실패 문구에 에이전트에게 다시 요청하라는 안내를 넣었다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 타입 검사 | Pass | typecheck exit 0, `typecheck:e2e` exit 0 |
| 린트 | Fail(exit 1, 이번 변경과 무관) | `pnpm lint` 중 `verify-docs`의 기존 위반 4건: INT-20261225-003522(2건)·003523(1건)·003527(1건). oxlint 오류 0건·신규 경고 0건(기존 7건), invariants 위반 0건 |
| 포맷 | Fail(exit 1, 기존 문제) | `format:check`가 지적한 파일은 기존 8개다 |
| 빌드·번들 | Pass | build exit 0, 번들 `567,444B → 570,649B`(상한 `583,680B`, 여유 `13,031B`) |
| 문구 대조 | Pass | 명세의 문구 전수표 44행과 구현의 불일치 0건 |
| 단위·통합 테스트 | Pass | 단위 테스트 130파일 1,254건 통과. 소스를 되돌린 복사본에서는 41건이 실패해 단언이 유효함을 확인 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | 전체 e2e 77건 통과(21.5분), 실측 결과는 아래 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 21개, 기준 ≤3개·단일 모듈)·③(FR 7건 + AC 7건 = 14건, 기준 ≤3건) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 수정 요청 0회 |

### 브라우저 실측
| 대상 | 결과 |
| :--- | :--- |
| 실제 데몬의 400 응답 4종 | 화면에 영문 0건, 콘솔 경고 1회씩 |
| 데몬 중지 → 재시작 후 재전송 | 성공 |
| 요청의 일시 실패 | 안내한 버튼을 다시 눌러 복구 |
| 데몬 재시작 후 시안 | 시안이 사라지며, 미리보기를 다시 요청해 확정함 |
| 420px 패널 | 가로 넘침 0건 |
| 콘솔의 토큰 노출 | 0건 |

## 잔여 리스크 및 후속
- **검증 한계**
  - 도달하지 않는 방어 문구 5곳은 문구 전수표 대조로만 확인했다.
  - 401, 루프백이 아닌 주소, 시안 전환·되돌리기·닫기 실패는 단위 테스트로만 확인했다.
  - `dom-move-history` 문구를 보는 테스트는 상수끼리 비교하는 것뿐이라 문구가 잘못 바뀌어도 잡지 못한다.
- **알려진 제약**
  - 응답만 유실된 뒤 다시 전송하면 중복될 수 있다. 기존 동작이다(spec §9 R-1).
  - 데몬을 재시작해 다시 연결되면 오류 문구도 시안과 함께 사라질 수 있다(spec §9 R-6).
- **후속 intent 후보**(spec §2)
  - 100건을 넘는 초안의 자동 분할 전송
  - 연결 복구 시 고정 폴더 목록 자동 재조회
  - 데몬을 재시작해도 시안이 남도록 저장
  - 수정 피드백 전송 실패 시 입력 보존
  - 대기열 되돌리기·강제 해제 실패 시 알림 추가
- **후속 필요**
  - INT-20261224-130821·130822와 INT-20261225-003524·003526·011029·011030은 착수 전에 코드 위치를 다시 대조한다.
  - INT-20261225-003522·003523·003527 문서의 줄번호 참조를 고쳐야 `pnpm lint`가 통과한다(이번 범위 밖).
- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
