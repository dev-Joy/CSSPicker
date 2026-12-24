# Result: embed 번들 크기 여유 확보
- Intent: [INT-20261224-223231](intent.md) | 완료일: 2026-12-24 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- embed 번들을 583,568B에서 565,274B로 18,294B 줄여, 상한까지의 여유를 112B에서 18,406B로 늘렸다(목표 12,288B). 상한 `570*1024`는 그대로다.
- embed가 쓰지 않는 zod JSON Schema 코드를 스텁으로 바꾸고, 쓰지 않는 Tailwind 유틸리티 4개를 CSS에서 제외했다.
- AC-1~AC-8을 충족했다. 정합성 판정은 `PASS_WITH_NOTES`(수정 요청 0회)다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/scripts/build-embed.mjs` | 수정 | JS pass에 플러그인 추가: zod `v4/core`의 `to-json-schema.js`·`json-schema-processors.js`를 호출 시 오류를 던지는 스텁으로 교체 |
| `packages/embed/embed/styles.css` | 수정 | `visible`·`fixed`·`outline`·`shadow`를 제외하는 `@source not inline` 4줄 추가 |

- 스텁의 export 목록은 빌드할 때 실제 zod 모듈에서 읽는다. 두 대상 파일이 각각 1회 매칭되지 않으면 빌드가 실패한다.
- 코드 변경은 위 2개 파일뿐이다(+39/-2).

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 1~5) |
| 정적 분석·린트 | Pass(`format:check`는 기존 문제로 exit 1) | embed typecheck exit 0, `pnpm lint` exit 0. `format:check`가 지적한 11개 파일은 기존 문제이고 변경 파일은 목록에 없음 |
| 빌드·번들 | Pass | `pnpm build` exit 0, 번들 `565,274B`, CSS `16,698B → 16,235B`, 번들러 경고 0건 |
| 매칭 가드 | Pass | 고의 실패 2회 모두 exit 1, `dist` 불변 |
| 스텁 전후 `safeParse` 비교 | Pass | 2,546건 차이 0건(AC-4 지정 4개 스키마의 정상 payload 성공 포함) |
| CSS 차이 | Pass | 4개 유틸리티 규칙과 `--tw-outline-style` 삭제뿐 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/embed test` 129파일·1,186건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e`(Playwright) 69 passed(20.0m) |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ③(FR 6건 + AC 8건 = 14건, 기준 ≤3건) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 비차단 근거는 아래 NOTE 2건 |

### 비차단 NOTE
- 실제 JS pass에 `onwarn`을 달면 Vite의 500kB 안내가 1건 나온다. 변경 전에도 같았다.
- 비교한 스키마 134개 중 102개는 실패 결과끼리만 비교했다. 이 부분은 실제 번들을 쓰는 e2e가 보완한다.

## 잔여 리스크 및 후속
- **후속 조치**:
  - INT-20261224-124920 문서를 착수 전에 갱신해야 한다. `styles.css` 인용 라인이 4줄 밀렸고(`:18→:22`, `:28→:32`, `:31→:35`, `:93→:97`), 번들 기준값도 `565,274B`로 바뀌었다.
  - 실행 중인 데몬은 번들을 메모리에 캐시하므로, 재시작해야 새 번들을 내보낸다.
- **후속 intent 후보**: `- (해당 사항 없음)`
- **알려진 제약**:
  - zod를 업그레이드하면 embed를 직접 재빌드해야 한다. e2e의 번들 최신성 검사는 zod 버전을 보지 않는다.
  - 확인하지 않은 것: Windows에서의 빌드, zod 파일이 2번 매칭되는 경우의 실제 실행.
- **롤백**: 위 2개 파일의 변경을 되돌리고 `pnpm build`를 다시 실행한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
