# Result: 공통 프리미티브 밖 raw 버튼·입력 컨트롤 어포던스 개선
- Intent: [INT-20261224-125448](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- dock(패널 위치)·접기·FAB('CSSPicker' 버튼)에 hover 음영, pointer 커서, 2px 포커스 링이 생겼다. FAB의 외곽 크기는 그대로다.
- checkbox·radio는 16x16px로, range까지 세 종류의 강조색(sky-700)과 포커스 링은 같게 맞췄다. Breadcrumb 현재 노드는 sky-700 테두리와 굵은 글자로 표시한다.
- 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 0회)다. `pnpm lint`는 다른 intent 문서의 기존 위반 때문에 exit 1이다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/embed/styles.css` | 수정 | 포커스 규칙 분리, checkbox·radio·range 통일, Breadcrumb 현재 노드 강조, FAB 여백·커서 |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | dock은 `ToggleButton`, 접기는 `Button`으로 교체, FAB에 `cp-btn` 추가 |
| `packages/embed/components/Breadcrumb.tsx` | 수정 | 링 유틸리티 제거(강조는 `styles.css`가 담당) |
| `packages/embed/components/PlaygroundNumberField.tsx` | 수정 | range의 `accent-slate-700` 제거 |
| `packages/embed/components/Breadcrumb.test.tsx` | 수정 | 현재 노드 `aria-current` 사례 1건 추가 |
| `packages/embed/embed/embed-app.test.tsx` | 수정 | dock·접기·FAB의 `cp-btn`과 dock 선택 상태 단언 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 1~5) |
| 타입 검사 | Pass | typecheck exit 0, `typecheck:e2e` exit 0 |
| 린트 | Fail(exit 1, 이번 변경과 무관) | `pnpm lint` 중 `verify-docs`의 기존 위반 4건: INT-20261225-003522(2건)·003523(1건)·003527(1건). oxlint 오류 0건(신규 경고 0건), invariants 위반 0건 |
| 포맷 | Fail(exit 1, 기존 문제) | `format:check`가 지적한 파일은 기존 11개다 |
| 빌드·번들 | Pass | build exit 0, 번들 `567,325B → 565,686B`(상한 `583,680B`, 여유 `17,994B`) |
| 단위·통합 테스트 | Pass | 단위 테스트 130파일 1,217건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | 전체 e2e 77건 통과(21.4분), 실측 결과는 아래 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 6개, 기준 ≤3개)·③(FR 5건 + AC 8건 = 13건, 기준 ≤3건) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 수정 요청 0회. AC-7의 lint exit 0은 문자 그대로는 미충족이며, 원인이 다른 intent 문서라 수용 |

### 브라우저 실측 (Tailwind가 없는 페이지와 있는 페이지)
| 대상 | 변경 전 | 변경 후 |
| :--- | :--- | :--- |
| dock·접기·FAB hover | 변화 없음 | 음영(overlay) 표시 |
| dock·접기·FAB 커서 | `default` | `pointer` |
| dock·접기·FAB 포커스 | `auto` 1px | 2px `rgb(14, 165, 233)`, offset 2px |
| FAB 외곽 크기 | 95.52x30px | 95.52x30px |
| Breadcrumb 현재 노드 `box-shadow`(Tailwind 없는 페이지) | `none` | 1px sky-700 |
| Breadcrumb 현재 노드 글자 굵기 | 400 | 600 |
| 위치 정보가 없는 현재 노드의 opacity | 0.4 | 1 |
| checkbox 크기 | 13x13px | 16x16px |
| radio 크기 | 13x28px | 16x16px |
| checkbox·radio·range 강조색 | 통일되지 않음 | sky-700 |

- 콘솔 오류는 0건이다.

## 잔여 리스크 및 후속
- **알려진 제약**
  - 공통 포커스 링은 흰 배경에서 대비가 2.77:1이다. 기존 공통 값을 유지했다.
  - `mt-0.5`가 붙은 checkbox·radio의 중심이 첫 줄 글자보다 2.5px 아래에 있다.
  - 320px 폭에서 헤더 버튼 글자가 줄바꿈된다(INT-20261224-130822에서 처리).
- **검증 한계**
  - 비활성 checkbox·radio와 `InstanceImpactBadge`는 실제 흐름이 아니라 강제로 만든 상태와 복제한 마크업으로 측정했다.
  - 단위 테스트는 CSS 값을 검증하지 않는다.
- **후속 intent 후보**: 공통 포커스 링 색 상향.
- **후속 필요(이번 범위 밖)**: INT-20261225-003522·003523·003527 문서의 줄번호 참조를 고쳐야 `pnpm lint`가 통과한다.
- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
