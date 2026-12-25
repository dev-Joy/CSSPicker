# Result: 좁은 패널 폭 대응(버튼 줄바꿈·넘침 방지)
- Intent: [INT-20261224-130822](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 좁은 폭에서 버튼과 배지의 글자가 접히지 않고, 자리가 모자라면 버튼 단위로 줄이 바뀐다. 되돌리기와 다시 실행은 항상 같은 줄에 있다.
- 맑은 고딕 실측 144조합 중 문제가 있는 조합이 117개에서 0개로 줄었다. 페이지에 스크롤바가 있어도 패널 왼쪽이 화면 밖으로 나가지 않는다.
- 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 1회)다. `pnpm lint`는 다른 intent 문서의 기존 위반 때문에 exit 1이다.

## 변경 산출물
모두 18개 파일(수정 17개, 신규 1개)이다. 소스 12개, 단위 테스트 5개, e2e 1개다.
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/embed/styles.css` | 수정 | 긴 문자열 줄바꿈, 패널 폭 기준을 `100vw`에서 `100%`로 변경 |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | 헤더와 헤더 버튼 묶음 줄바꿈 |
| `packages/embed/components/BatchQueue.tsx` | 수정 | 큐 헤더의 두 묶음 줄바꿈 |
| `packages/embed/components/QueueItemRow.tsx` | 수정 | 큐 행의 동작 줄 줄바꿈 |
| `packages/embed/components/PreviewEmulationToggle.tsx` | 수정 | 미리보기 토글 줄바꿈 |
| `packages/embed/components/HoverPinToggle.tsx` | 수정 | 마우스 올림 상태 고정 두 행 줄바꿈 |
| `packages/embed/components/PickToolbar.tsx` | 수정 | 되돌리기·다시 실행을 한 묶음으로 이동 |
| `packages/embed/components/ConnectionStatus.tsx` | 수정 | 상태 점과 라벨이 줄어들지 않게 함 |
| `packages/embed/components/StatusBadge.tsx` | 수정 | 상태 배지는 한 줄 유지, 건너뜀 사유만 줄바꿈 허용 |
| `packages/embed/components/PlainControlsSection.tsx` | 수정 | '기본값' 배지가 줄어들지 않게 함 |
| `packages/embed/components/Breadcrumb.tsx` | 수정 | 끊기지 않는 긴 이름 줄바꿈 |
| `packages/embed/components/AgentPreviewPanel.tsx` | 수정 | 수정 안내의 '닫기' 버튼이 줄어들지 않게 함 |
| `packages/embed/components/*.test.tsx` 5개 | 수정 | 클래스와 묶음 단언 추가(목록은 [spec.md](spec.md) §3) |
| `e2e/tests/ui/panel-narrow.spec.ts` | 신규 | 좁은 폭에서 접힘·넘침을 확인하는 시나리오 N-1~N-5 |

### intent 문구와 다른 점
| 항목 | 내용 |
| :--- | :--- |
| 수정 파일 | intent 모듈 목록 밖 소스 7개를 포함했다: `HoverPinToggle`, `ConnectionStatus`, `StatusBadge`, `PickToolbar`, `PlainControlsSection`, `Breadcrumb`, `AgentPreviewPanel`. 이유는 spec §3에 있다 |
| `EditPanel.tsx` | 목록에 있지만 고칠 것이 없어 바꾸지 않았다(S-7) |
| `min-w-0` | 새로 넣지 않았다. 버튼 행에는 `flex-wrap`이 맞다 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 타입 검사 | Pass | typecheck exit 0, `typecheck:e2e` exit 0 |
| 린트 | Fail(exit 1, 이번 변경과 무관) | `pnpm lint` 중 `verify-docs`의 기존 위반 19건: planned인 INT-20261225-003522·003523·003524·003527 문서. oxlint 오류 0건, invariants 위반 0건 |
| 포맷 | Fail(exit 1, 기존 문제) | `format:check`가 지적한 파일은 기존 8개다. 변경 파일 18개는 정상 |
| 빌드·번들 | Pass | build exit 0, 번들 `573,791B → 574,341B`(상한 `583,680B`, 여유 `9,339B`) |
| 단위·통합 테스트 | Pass(재실행) | 첫 전체 실행은 daemon 성능 테스트 1건이 실패했다(p99 66.9ms > 50ms, 이번 변경에 daemon 없음). 재실행은 전체 통과했다(embed 130파일 1,272건) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright e2e 91건 모두 통과. 한 번에 끝난 실행은 아니다. 88건 통과 뒤 세션이 중단돼 나머지 3건을 따로 실행했다(exit 0). 맑은 고딕으로 `panel-narrow` 4/4 통과 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 18개·최상위 디렉터리 2개, 기준 ≤3개·단일 모듈)·③(FR 5건 + AC 5건 = 10건, 기준 ≤3건) 미충족 / 방식: 1-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES`(차단 0건) | 1차 `FAIL`은 문서 결함 2건이었고 코드 결함은 없었다(`InspectorPanel.tsx` 라인 인용 4행 차이, plan의 T-01 서술). 문서를 고친 뒤 재판정했다. 수정 요청 1회 |

### 브라우저 실측
화면 상태 8개 × 패널 위치 3종 × 폭 6개(320·360·420·768·1280·1920px)로 모두 144조합을 쟀다.
| 대상 | 결과 |
| :--- | :--- |
| 맑은 고딕 | 문제 조합 `117 → 0` |
| 페이지 스크롤바 15px | 폭 320·360·420px에서 띄우기 패널 왼쪽 `-7px → 8px` |
| 스크롤바 + 폭 320px | '· 원본 컴포넌트' 설명 글이 2줄이 되는 18조합이 남았다. 버튼이나 배지가 아니어서 허용했다(spec §7-8) |
| 폭 1280px | 의도하지 않은 배치 변화 없음 |
| Tailwind 없는 페이지 | 맑은 고딕에서 문제 조합 0 |
| 콘솔 error | 전송을 일부러 끊어 생긴 `ERR_FAILED`뿐 |

## 잔여 리스크 및 후속
- **회귀 탐지 한계**(spec §9)
  - `BatchQueue`와 헤더 버튼 묶음의 접힘은 한글 글꼴이 있는 환경에서만 e2e가 잡는다.
  - 연결 상태의 점·라벨, '기본값' 배지, 수정 안내의 '닫기'는 단위 테스트의 클래스 단언으로만 지킨다.
  - 스크롤바가 있을 때의 패널 위치는 자동 테스트가 없다.
- **알려진 제약**
  - 보장 기준은 폭 320px 이상이다. `EditPanel`의 '요소 상태' 행과 아래쪽 전송 버튼은 폭 240px에서 접히거나 넘친다.
  - 줄이 늘어 패널이 길어지고, 폭 320px에서는 큐 행의 경로가 더 짧게 잘린다(spec §9 R-1·R-4).
  - Tailwind 없는 페이지는 맑은 고딕으로만 쟀다. 기본 글꼴로는 재지 않았다.
- **비목표**: 패널 크기 조절, 패널 위치 3종의 구조 변경, 여닫는 버튼이 우측·하단 패널을 덮는 문제, 공백 없는 긴 시안 라벨(spec §2).
- **후속 필요**
  - INT-20261225-003526·003529·003530은 착수 전에 코드 위치를 다시 대조한다. '미리보기 중' 배지는 003530이 맡는다.
  - INT-20261225-003522·003523·003524·003527 문서의 줄번호 참조를 고쳐야 `pnpm lint`가 통과한다(이번 범위 밖).
- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
