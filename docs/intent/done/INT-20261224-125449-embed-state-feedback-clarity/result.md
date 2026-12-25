# Result: 빈·로딩·비활성·선택 상태 피드백 명확화
- Intent: [INT-20261224-125449](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 편집 중인 초안의 큐 행에 `편집 중` 글자와 왼쪽 막대·테두리가 생겼고, 후보 경로를 찾는 동안 깜빡이는 점(`cp-live`)과 `aria-busy`가 표시된다.
- 비활성 사유는 흐림 없이 보이고 숫자 입력·range와 `aria-describedby`로 연결된다. 옅고 작은 문구는 12px 이상, 대비 4.5:1 이상으로 올렸다.
- 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 0회)다. `pnpm lint`는 다른 intent 문서의 기존 위반 때문에 exit 1이다.

## 변경 산출물
제품 15개, 테스트 5개로 모두 20개 파일이다.
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | 편집 중인 초안의 id를 큐에 전달, 빈 상태 문구 색·크기 |
| `packages/embed/embed/styles.css` | 수정 | 편집 중 행의 왼쪽 막대 3px과 sky-700 테두리 |
| `packages/embed/components/BatchQueue.tsx` | 수정 | `editingChangeId` 전달, 빈 상태 문구 색·크기 |
| `packages/embed/components/QueueItemRow.tsx` | 수정 | `편집 중`·`aria-current`, 로딩 `aria-busy`·`cp-live` |
| `packages/embed/components/ScopeSelector.tsx` | 수정 | 비활성 행의 흐림 제거, 사유 amber-700 |
| `packages/embed/components/RangeInput.tsx` | 수정 | `ariaDescribedBy` 추가 |
| `packages/embed/components/PlaygroundNumberField.tsx` | 수정 | `describedBy`를 숫자 입력·range에 전달, 단위 색 |
| `packages/embed/components/PlainControlsSection.tsx` | 수정 | 사유 문단에 `id`를 주고 입력과 연결 |
| `packages/embed/components/HoverPinToggle.tsx` | 수정 | 상태·권한 안내 문구 색·크기 |
| `packages/embed/components/PreviewEmulationToggle.tsx` | 수정 | 미지원 안내 문구 색·크기 |
| `packages/embed/components/ConnectionStatus.tsx` | 수정 | 안내 문구 색 |
| `packages/embed/components/Breadcrumb.tsx` | 수정 | 빈 상태 문구 색 |
| `packages/embed/components/EditPanel.tsx` | 수정 | 보조 문구 색 |
| `packages/embed/components/NoteInput.tsx` | 수정 | 안내 문구 크기 |
| `packages/embed/components/AgentPreviewPanel.tsx` | 수정 | 11px 글자와 투명도 제거 |
| `packages/embed/components/QueueItemRow.test.tsx` | 수정 | 편집 중 표시와 로딩 상태 단언 추가 |
| `packages/embed/components/BatchQueue.test.tsx` | 수정 | 지정한 행만 표시되는 사례 추가 |
| `packages/embed/components/ScopeSelector.test.tsx` | 수정 | 비활성 사유 가독성 사례 추가 |
| `packages/embed/components/PlainControlsSection.test.tsx` | 수정 | 사유 연결 단언과 정상 값 사례 추가 |
| `packages/embed/embed/InspectorPanel.test.tsx` | 수정 | 편집 중 표시 흐름 사례 추가, 파일 포맷(기존 단언 내용은 그대로) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 0~4) |
| 타입 검사 | Pass | typecheck exit 0, `typecheck:e2e` exit 0 |
| 린트 | Fail(exit 1, 이번 변경과 무관) | `pnpm lint` 중 `verify-docs`의 기존 위반 4건: INT-20261225-003522(2건)·003523(1건)·003527(1건). oxlint 오류 0건·신규 경고 0건(기존 7건), invariants 위반 0건 |
| 포맷 | Fail(exit 1, 기존 문제) | `format:check`가 지적한 파일은 기존 10개다. `InspectorPanel.test.tsx`를 이번에 포맷해 11개에서 줄었다 |
| 빌드·번들 | Pass | build exit 0, 번들 `565,686B → 566,170B`(상한 `583,680B`, 여유 `17,510B`) |
| 단위·통합 테스트 | Pass | 단위 테스트 130파일 1,224건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | 전체 e2e 77건 통과(21.6분), 실측 결과는 아래 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 20개, 기준 ≤3개)·③(FR 7건 + AC 9건 = 16건, 기준 ≤3건) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 수정 요청 0회 |

### 브라우저 실측 (Tailwind가 없는 페이지와 있는 페이지, 결과 동일)
| 대상 | 결과 |
| :--- | :--- |
| 편집 중 행 | 큐 2행 중 1행만 표시, 왼쪽 막대 3px, sky-700 |
| 전송 후, 선택 없는 DOM 이동 후 | 표시 0개 |
| 모션 감소 설정의 로딩 점 | 애니메이션 `none` |
| `ScopeSelector` 비활성 행 | opacity 1, 사유 대비 5.03:1 |
| 상향한 문구 | 최소 12px, 최저 대비 4.55:1 |
| 콘솔 오류 | 0건 |

## 잔여 리스크 및 후속
- **알려진 제약**
  - `AgentRunStatus`와 `ValueSlider`는 패널에 마운트되지 않아 제외했다.
  - 320px 폭에서 `PreviewEmulationToggle`의 높이가 65px에서 84px로 늘었다(INT-20261224-130822에서 확인).
- **검증 한계**
  - `HoverPinToggle`의 권한 안내는 embed에 렌더되지 않아 실측하지 못했다.
  - 막대 CSS와 클래스 교체는 자동 테스트 없이 실측으로만 확인했다.
  - 스크린리더가 실제로 읽는지는 확인하지 않았다.
- **후속 intent 후보**
  - 큐 행을 클릭해 편집 대상을 바꾸는 기능.
  - 프로젝트 루트 목록을 불러오는 중에도 빈 상태 문구가 보이는 문제.
  - 공통 `Badge`·`Textarea`의 11px 글자.
- **후속 필요(이번 범위 밖)**: INT-20261225-003522·003523·003527 문서의 줄번호 참조를 고쳐야 `pnpm lint`가 통과한다.
- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
