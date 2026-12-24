# Result: PickToolbar 'Pick 시작' 버튼 주 동작 강조
- Intent: [INT-20261224-124453](intent.md) | 완료일: 2026-12-24 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 'Pick 시작' 버튼을 진한 sky 채움과 조준선 아이콘으로 바꿔, Tailwind가 없는 호스트 페이지에서도 버튼으로 보이게 했다.
- 켜진 상태에는 버튼 둘레 3px ring과, 버튼 옆에서 점이 깜빡이는 '선택 중' 표시를 더했다. 모션 최소화 설정에서는 점이 깜빡이지 않는다.
- AC-1~AC-9를 모두 충족했다. 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 0회)다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/embed/styles.css` | 수정 | `.cp-pick`(배경·ring·포커스 간격)·`.cp-live`(점멸) 규칙 추가, 쓰이지 않는 `container` 유틸리티 생성 제외 |
| `packages/embed/components/PickToolbar.tsx` | 수정 | Pick 토글을 `Button variant="sky"`+`aria-pressed`로 교체, 인라인 SVG 아이콘과 활성 시 '선택 중' 표시 추가 |
| `packages/embed/components/PickToolbar.test.tsx` | 수정 | 채움·아이콘·'선택 중' 확인 테스트 1건 추가(기존 단언 유지) |

- 코드 변경은 위 3개 파일뿐이다(+52/-5). 공통 `Button`·`ToggleButton`은 수정하지 않았다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 1~5) |
| 정적 분석·린트 | Pass | typecheck exit 0, `pnpm lint` exit 0, oxfmt 변경 3개 파일 exit 0 |
| 빌드·번들 | Pass | build exit 0, 번들 `583,568B`(변경 전 `583,204B`, 상한 `583,680B`, 여유 `112B`) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/embed test` exit 0, 129파일·1,186건 통과 |
| E2E | Pass | `pnpm test:e2e --project=ui-shadcn` 24/24 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright Chromium, Tailwind `@property` 미등록·등록 두 호스트 실측(아래 표), 새 콘솔 오류 0건 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ③ 미충족(FR 6건+AC 9건=15건) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 비차단 근거: 번들 여유 `112B`는 spec R-1에서 수용한 리스크이고, 테스트 결과는 요약본으로 전달받았다(번들·CSS·대비는 리뷰어가 직접 재확인) |

### 브라우저 실측값
| 항목 | 값 |
| :--- | :--- |
| 흰 글자 대비 | 기본 `5.86:1`, hover `5.60:1`, 누름 `5.33:1`(기준 `4.5:1`) |
| 아이콘 | `svg` 14x14px |
| 활성 ring | `rgb(125, 211, 252)` 3px |
| 활성+키보드 포커스 | outline offset `4px` |
| 점멸 | 점 `opacity` 0.20~0.99로 변화, `prefers-reduced-motion: reduce`에서 `animation-name: none` |
| 320px 폭 | 버튼 행 266/266px, 패널 294/294px(가로 넘침 없음) |

## 잔여 리스크 및 후속
- **후속 intent 후보**:
  - 번들 여유가 `112B`뿐이라 INT-20261224-124920·INT-20261224-125448·INT-20261224-130819가 상한에 걸릴 수 있다. 착수 전에 여유 확보 방법을 정해야 한다.
  - 데몬이 없는 테스트 페이지에서 'Pick 끄기'를 클릭하거나 Space로 누르면 '선택한 요소' 영역이 나타난다(등록된 intent 없음). 변경 전(HEAD)에도 같은 동작이고 Escape로 끄면 정상이다. 원인과 데몬 연결 시 재현 여부는 확인하지 않았다.
- **알려진 제약**:
  - embed에서 Tailwind `container` 유틸리티를 쓸 수 없다. `styles.css`의 `@source not inline('container')`로 제외했다.
  - 확인하지 않은 환경: 고대비(forced-colors) 모드, Chromium 외 브라우저, 맑은 고딕 외 한글 글꼴에서의 줄바꿈.
- **롤백**: 위 3개 파일의 변경을 되돌리고 `pnpm --filter @csspicker/embed build`를 다시 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
