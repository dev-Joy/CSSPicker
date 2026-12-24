# Result: embed 패널 시각 위계·입력 요소 경계 개선
- Intent: [INT-20261224-124920](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- Tailwind를 쓰지 않는 페이지에서 `none 0px`로 계산되던 Panel·입력 요소 테두리가 이제 `solid 1px`로 보인다. 입력 3종에는 공통 테두리와 키보드 포커스 링을 적용했다.
- 제목을 17/15/13px 3단계로 나누고, 최상위 섹션·카드 간격을 20px로 넓혔으며, Pick 힌트를 13px slate-600으로 키우고 진하게 했다.
- AC-1~AC-9를 충족했다. 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 0회)다.

## 변경 산출물
아래 경로는 모두 `packages/embed/` 기준이며, 코드 변경은 18개 파일(신규 1개, 수정 17개)이다.

| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `embed/styles.css` | 수정 | `@layer base`에 `--tw-border-style: solid` 보정, `.cp-field` 추가(slate-500 테두리, `.cp-btn`과 포커스 규칙 공유), 패널 외곽 `#cbd5e1` |
| `components/ui/field-base.ts` | 신규 | 입력 3종의 중복 `BASE`를 합친 `FIELD_BASE` |
| `components/ui/Input.tsx`, `Select.tsx`, `Textarea.tsx` | 수정 | 각자의 `BASE` 대신 `FIELD_BASE` 사용 |
| `components/ui/Panel.tsx` | 수정 | 테두리 slate-200 → slate-300 |
| `embed/InspectorPanel.tsx` | 수정 | 앱 제목 17px, 프로젝트 루트 제목 15px, 최상위·카드 간격 20px, 상자 테두리 slate-300 |
| `components/EditPanel.tsx`, `ScopeSelector.tsx`, `AgentPreviewPanel.tsx` | 수정 | 섹션 제목 15px |
| `components/PlainControlsSection.tsx`, `StyleRequestInput.tsx`, `RawCssInput.tsx`, `EditPromptPreview.tsx`, `AdvancedOptions.tsx` | 수정 | 하위 제목 13px |
| `components/PickToolbar.tsx` | 수정 | 힌트 13px slate-600 |
| `components/ui/display-layout.test.tsx`, `form-controls.test.tsx` | 수정 | 바뀐 테두리 클래스에 맞춰 단언 갱신 |

- 테두리가 안 보이던 원인은 옅은 색만이 아니었다. Tailwind가 없는 페이지에서는 테두리 스타일 변수의 초깃값이 없어 테두리가 `none`으로 계산됐다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 1~5) |
| 정적 분석·린트 | Pass(`format:check`는 기존 문제로 exit 1) | typecheck exit 0, `pnpm lint` exit 0. `format:check`가 지적한 11개 파일은 기존 문제이고 변경 파일은 목록에 없음 |
| 빌드·번들 | Pass | `pnpm build` exit 0, 번들 `565,274B → 565,211B`(상한 `583,680B`, 여유 `18,469B`) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/embed test` 1,186건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e`(Playwright) 69/69(19.9분), 두 호스트 실측은 아래 표 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 18개)·③(FR 7건 + AC 9건 = 16건) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 비차단 근거는 아래 NOTE 3건 |

### 브라우저 실측
Tailwind를 쓰는 페이지와 쓰지 않는 페이지에서 값이 같았다. 대비는 흰 배경 기준이다.

| 대상 | 결과 |
| :--- | :--- |
| Panel 테두리 | `solid 1px`, 대비 1.49:1 |
| 입력 요소 테두리 | 대비 4.76:1 |
| 입력 요소 포커스 | `solid 2px rgb(14,165,233)`, offset 2px |
| Pick 힌트 | 대비 2.63:1 → 7.58:1 |
| 버튼 | 변경 전과의 차이는 고급 옵션 토글 글자 12px → 13px뿐 |
| 콘솔 | 새 오류 0건 |
| 패널 스크롤 길이 | 5~6% 증가 |

### 비차단 NOTE
- `Input`은 화면의 실제 입력란이 아니라 페이지에 주입한 요소로 측정했다.
- `EditPanel.tsx:93` 제목("DOM 이동 편집")은 브라우저에서 재지 않았다. 실측한 `:162` 제목과 클래스가 같다.
- 프리뷰 제목은 모의 데이터로 측정했다.

## 잔여 리스크 및 후속
- **명세와 다른 기준값**: 명세는 커밋 `8f1b7cf` 기준이다. 이후 `ab96c68`에서 `styles.css` 라인이 4줄 밀리고 번들 기준값이 바뀌어, 정정한 값으로 구현했다.
- **후속 intent 후보**(변경 전부터 있던 문제, 이번 범위 밖):
  - `hover 고정` 버튼의 포커스 링 아래쪽 4px이 스크롤 경계에 걸린다.
  - 프리뷰 제목이 길면 옆의 '미리보기 중' 배지가 3줄로 접힌다.
- **기존 후속 intent**:
  - INT-20261224-125448: 이번 보정으로 원시 버튼·Banner·큐 상자의 테두리가 이미 보인다. 이 상태를 전제로 진행한다.
  - INT-20261224-125449: 나머지 안내·빈 상태 문구의 대비를 다룬다.
- **알려진 제약**: Panel 테두리 대비는 1.49:1로, 입력 요소(4.76:1)보다 옅다.
- **롤백**: 위 18개 파일의 변경을 되돌리고 `pnpm build`를 다시 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
