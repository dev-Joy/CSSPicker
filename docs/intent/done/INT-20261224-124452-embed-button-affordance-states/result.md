# Result: embed 공통 버튼 어포던스(hover·focus·경계선) 개선
- Intent: [INT-20261224-124452](intent.md) | 완료일: 2026-12-24 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 근본 원인은 Shadow DOM 안에서 Tailwind v4의 `@property`가 등록되지 않는 것이다. 그래서 Tailwind가 없는 호스트 페이지에서 버튼의 border·shadow·ring이 무효였다.
- 공통 `Button`에 `cp-btn` 클래스와 전용 CSS를 추가해 테두리·그림자·hover·active·키보드 포커스 표시가 호스트와 무관하게 보이도록 했다. `ToggleButton`과 `Button`을 쓰는 전 패널에 함께 반영된다.
- AC-1~AC-9를 모두 충족했다. 정합성 판정은 `PASS_WITH_NOTES`(결함 0건, 수정 루프 0회)다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/components/ui/Button.tsx` | 수정 | `BASE`에 `cp-btn`, `secondary`에 `border border-slate-300` 추가 |
| `packages/embed/embed/styles.css` | 수정 | `.cp-btn` 규칙: 레이어 밖에 테두리·포커스·hover/active 오버레이, `base` 레이어에 투명 테두리색·그림자(`ghost`는 그림자 제외) |
| `packages/embed/components/ui/Button.test.tsx` | 수정 | `cp-btn`·`secondary` 테두리 단언, 테두리 없는 variant와 disabled 클래스 유지 테스트 추가 |
| `packages/embed/components/ui/ToggleButton.test.tsx` | 수정 | pressed 전환 전후 `cp-btn` 유지 단언 추가 |

- `packages/embed/components/ui/ToggleButton.tsx`는 `Button`을 통해 반영되므로 변경하지 않았다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 1~5) |
| 정적 분석·린트 | Pass | typecheck·lint exit 0 (검증 보고, 재실행 포함) |
| 포맷 | Fail(비차단) | `pnpm format:check` exit 1. HEAD에도 있는 동일 11개 파일이 원인이며 변경한 4개 파일은 통과 |
| 빌드·번들 | Pass | build exit 0, 번들 `583,204B`(`+368B`, 상한 `583,680B`, 여유 `476B`) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/embed test` 129파일·1,185건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Chromium에서 `@property` 미등록·등록 두 호스트 실측으로 AC 충족, e2e `ui-shadcn` 24/24 통과 |
| 명도 대비 | Pass | hover 최저 `sky-soft` `4.81:1`(기준 `4.5:1`). active 최저 `4.18:1`은 spec R-4에서 허용 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①·③ 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 결함 0건. 비차단 근거: `format:check` 실패는 기존 11개 파일 때문이며 이번 변경과 무관 |

- 정합성 리뷰 때 없던 typecheck·lint·build 원시 로그는 이후 재실행으로 보완했다(모두 exit 0).

## 잔여 리스크 및 후속
- **후속 intent 후보**:
  - Panel·Input 테두리는 같은 원인으로 아직 보이지 않는다(INT-20261224-124920).
  - Pick 버튼 강조(INT-20261224-124453), 원시 버튼·Breadcrumb ring(INT-20261224-125448).
  - 기존 11개 파일의 포맷 정리(등록된 intent 없음).
- **알려진 제약**:
  - 번들 여유가 `476B`뿐이라 다음 embed 변경에서 상한을 넘을 수 있다.
  - 전폭 `ghost` 버튼(AdvancedOptions)은 hover 배경의 모서리가 각져 보인다(spec §7-4에서 예상한 수준).
  - 임시 측정 자료는 저장소 밖 세션 폴더에 있어 영구 보존되지 않는다.
- **롤백**: 위 4개 파일의 변경을 되돌리고 `pnpm --filter @csspicker/embed build`를 다시 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
