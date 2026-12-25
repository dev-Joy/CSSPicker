# Result: 사용자 노출 용어·첫 사용 안내 문구 정리
- Intent: [INT-20261224-130819](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 화면 문구를 쉬운 한국어로 통일했다. 확정 용어 5종(요소 선택, 순서 바꾸기, 되돌리기/다시 실행, 초기화, 마우스 올림 상태 고정)과 미리보기·직접 CSS 입력·프로젝트 폴더 등을 쓰며, 공용 용어는 `packages/embed/lib/ui-terms.ts`에 모았다.
- 빈 패널에 4단계 안내(연결 → 요소 선택 → 수정 → 전송)를 넣고 실행 명령을 `pnpm daemon`으로 통일했다. 동작하지 않던 `npx csspicker …`(npm 미게시)와 인증을 복구하지 못하던 `pair` 안내는 없앴다.
- 정합성 판정은 `PASS_WITH_NOTES`(필수 수정 요청 0회)다. `pnpm lint`는 다른 intent 문서의 기존 위반 때문에 exit 1이다.

## 변경 산출물
모두 56개 파일(수정 55개, 신규 1개)이다. 제품 코드 21개, 단위 테스트 17개, e2e 16개, 문서 2개다.
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/ui-terms.ts` | 신규 | 공용 용어집 `UI_TERMS` |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | 빈 패널 4단계 안내, 연결 배너·알림·프로젝트 폴더 문구 |
| `packages/embed/components/PickToolbar.tsx` | 수정 | 요소 선택·순서 바꾸기·되돌리기·다시 실행 라벨 |
| `packages/embed/components/ConnectionStatus.tsx` | 수정 | 연결 상태 문구, `pair` 안내 제거 |
| `packages/embed/components/EditPanel.tsx` | 수정 | 요소 상태 라벨(전송값은 그대로), 순서 바꾸기 편집 문구 |
| `packages/embed/components/QueueItemRow.tsx` | 수정 | 요약·미리보기 이름·프로젝트 폴더 안내 |
| `packages/embed/components/BatchQueue.tsx` | 수정 | 변경 대기열·전체 초기화·초안 모두 전송 |
| `packages/embed/components/HoverPinToggle.tsx` | 수정 | 마우스 올림 상태 고정, 기본/고급 방식 |
| `packages/embed/components/PreviewEmulationToggle.tsx` | 수정 | 밝게·어둡게·PC 화면·모바일 390과 미지원 안내 |
| `packages/embed/components/RawCssInput.tsx` | 수정 | 직접 CSS 입력 라벨과 힌트 |
| `packages/embed/components/StyleRequestInput.tsx` | 수정 | API 키 등록 명령을 `pnpm daemon llm set`으로 변경 |
| `packages/embed/components/StatusBadge.tsx` | 수정 | `화면에서 찾을 수 없음`, `프로젝트 폴더 미확정` |
| `packages/embed/components/Breadcrumb.tsx` | 수정 | 컴포넌트 경로, 팝업 영역 |
| `packages/embed/components/AgentPreviewPanel.tsx` | 수정 | 영역 이름을 에이전트 미리보기로 변경 |
| `packages/embed/components/PlainControlsSection.tsx` | 수정 | 빈 상태 문구의 직접 CSS 입력 |
| `packages/embed/lib/diff/draft.ts` | 수정 | 전송 불가·빈 초안 문구 |
| `packages/embed/lib/diff/raw-css.ts` | 수정 | 중괄호 오류 문구 |
| `packages/embed/lib/edit-store/provider.tsx` | 수정 | 인증·고정 해제 오류 문구 |
| `packages/embed/lib/edit-store/selectors.ts` | 수정 | 되돌린 항목 문구 |
| `packages/embed/lib/hover-pin/mode.ts` | 수정 | 기본 방식 전환 안내 |
| `packages/embed/lib/overlay/dom-move-history.ts` | 수정 | 순서 되돌리기 실패 안내 |
| `packages/embed/**/*.test.ts(x)` 17개 | 수정 | 새 문구로 단언 교체와 사례 추가(목록은 [plan.md](plan.md) §4) |
| `e2e/` 아래 16개 | 수정 | 선택자를 새 문구로 교체(목록은 [plan.md](plan.md) §4) |
| `README.md` | 수정 | 새 용어와 `pnpm daemon llm set` 안내 반영 |
| `docs/code-asset-index/COMPONENTS.md` | 수정 | `UI_TERMS` 등록 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 타입 검사 | Pass | typecheck exit 0, `typecheck:e2e` exit 0 |
| 린트 | Fail(exit 1, 이번 변경과 무관) | `pnpm lint` 중 `verify-docs`의 기존 위반 4건: INT-20261225-003522(2건)·003523(1건)·003527(1건). oxlint 오류 0건·신규 경고 0건(기존 7건), invariants 위반 0건 |
| 포맷 | Fail(exit 1, 기존 문제) | `format:check`가 지적한 파일은 기존 8개다. 테스트 2개를 이번에 포맷해 10개에서 줄었다 |
| 빌드·번들 | Pass | build exit 0, 번들 `566,170B → 567,444B`(상한 `583,680B`, 여유 `16,236B`) |
| 옛 용어 검사(AC-1) | Pass | 번들에서 0건(변경 전에는 60여 종 검출) |
| 단위·통합 테스트 | Pass | 단위 테스트 130파일 1,228건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | 전체 e2e 77건 통과(21.9분), 실측 결과는 아래 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 56개, 기준 ≤3개·단일 모듈)·③(FR 7건 + AC 7건 = 14건, 기준 ≤3건) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 필수 수정 요청 0회, 선택 사항인 주석 수정 1건 반영 |

위 검증 뒤 `BatchQueue.tsx`의 낡은 주석 1줄만 고쳤다. 동작 변화가 없어 typecheck와 포맷만 다시 확인했다.

### 브라우저 실측 (맑은 고딕)
| 대상 | 결과 |
| :--- | :--- |
| 420px 패널 | 가로 넘침 0건 |
| `HoverPinToggle` | 한 줄 유지 |
| 데몬 중지·재기동 | 안내 단계가 맞게 바뀜(재기동은 e2e 데몬 도우미 사용) |
| `마우스 올림` 선택 후 전송값 | `hover` |
| 콘솔 오류 | 데몬을 일부러 멈춘 구간의 연결 거부뿐 |

## 잔여 리스크 및 후속
- **알려진 제약**
  - `PickToolbar`는 420px에서 항상 2줄이다. spec §9의 추정과 다르지만 R-4에 따라 수용했다(INT-20261224-130822에서 참고).
  - 순서 바꾸기 큐 행의 `초안` 배지가 두 줄로 접힌다. 변경 전부터 있던 문제다.
  - `--daemon-port`로 다른 포트를 쓴 세션은 `pnpm daemon`만으로 다시 연결되지 않는다.
- **검증 한계**
  - `인증 필요`·`연결 중` 상태는 단위 테스트로만 확인했다.
  - `EditPanel`의 순서 바꾸기 머리글을 직접 단언하는 테스트는 없다.
- **후속 필요**
  - INT-20261224-130820·130821·130822와 INT-20261225-011029·003524는 착수 전에 라인 인용을 다시 대조한다.
  - `csspicker`를 npm에 게시하면 안내 명령을 다시 검토한다.
  - INT-20261225-003522·003523·003527 문서의 줄번호 참조를 고쳐야 `pnpm lint`가 통과한다(이번 범위 밖).
- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
