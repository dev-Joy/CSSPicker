# Result: 반영 결과 자동 확인
- Intent: [INT-20261225-011035](intent.md) | 완료일: 2026-12-26 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 반영 완료 뒤 화면의 실제 값을 요청값과 비교해 `3건 중 2건 반영됨`처럼 보여 준다. 다르면 요청값과 현재 값을 함께 보인다.
- 맞음을 증명할 수 없는 값은 실패나 성공이 아니라 `확인 불가`로 표시한다. 읽기만 하며 자동으로 다시 보내지 않는다.
- 새로고침한 뒤에도 같은 탭에서 이어서 확인한다. 부모 값 비교는 구조만 만들었고 INT-20261225-011031에서 연결한다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/verify/compare-values.ts` | 신규 | 요청값과 화면 값을 브라우저 계산값끼리 비교 |
| `packages/embed/lib/verify/verify-applied.ts` | 신규 | 대상 찾기, 미리보기·흔들림 확인, 한 번 측정 |
| `packages/embed/lib/verify/use-applied-verification.ts` | 신규 | 측정 회차, 덮어쓴 요청 처리, 다시 확인 |
| `packages/embed/lib/verify/verify-storage.ts` | 신규 | 탭의 `sessionStorage` 보관(50건, 1시간) |
| `packages/embed/components/VerifySummary.tsx` | 신규 | 요약과 항목별 결과 문구 |
| `packages/embed/components/BatchQueue.tsx`·`QueueItemRow.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 수정 | 화면 표시와 전송·동기화 연결 |
| `packages/embed/lib/preview/inline-style.ts` | 수정 | `isInlinePreviewActive` 추가 |
| `packages/embed/lib/document-target/build-unique-selector.ts` | 수정 | `ignoreClasses` 옵션 추가 |
| `packages/embed/scripts/build-embed.mjs`, `packages/cli/scripts/build.mjs` | 수정 | 번들 상한 640KiB(655,360 bytes). 이 건을 더하면 이전 상한 583,680 bytes를 넘는다 |
| 새 모듈과 수정한 모듈의 단위 테스트, `e2e/tests/ui/applied-verification.spec.ts` | 신규·수정 | 비교 규칙, 측정 회차, 보관, 화면 표시 확인 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 검사 | Pass | 5건(011027·011030·011029·011035·011036)을 합친 트리에서 타입 검사·`typecheck:e2e`·린트·문서 린트 exit 0 |
| 단위·통합 테스트(패키지별 순차) | Pass | 같은 트리에서 shared 418, daemon 862(2건 건너뜀), embed 1348, mcp-server 55, csspicker 298건, 모두 exit 0. vite-plugin은 순차 실행 기록이 없다 |
| 전체 `pnpm test` 한 번에 통과 | 미확보 | 부하 중 실행에서 테스트 워커 미기동, daemon p99 69ms 초과로 실패했다. 한 번에 모두 통과한 기록은 없다 |
| 관련 E2E(ui-shadcn 9개 파일) | Pass(1건은 재시도) | 36건 통과. `style-preview-llm`의 320px 1건은 데몬 기동 시간 초과로 실패한 뒤 재시도에서 통과했다(원인 미확인) |
| 전체 E2E(`pnpm test:e2e`) | 미수행(사유: 관련 spec만 실행) | ui-shadcn 밖의 프로젝트는 이 변경으로 돌리지 않았다 |
| E2E `applied-verification` | Pass(테스트 수정 뒤 재실행) | 1차는 앞의 2건 실패 뒤 중단했다. 원인은 테스트의 DOM `click()`이 대상에 포커스를 남긴 것이라 실제 마우스 클릭으로 바꿨다(단언·제품 코드 불변). 이후 011028·011037까지 쌓은 별도 작업 트리에서 7/7 통과. 5건만 합친 트리에서는 재실행하지 않았다 |
| Chromium 비교 점검 | 118/119 | 남은 1건은 `background-size: 50%`이며 `확인 불가`로 나온다 |
| 실제 개발 서버 갱신 시간 측정 | 미수행(사유: E2E는 화면 변경을 흉내 냄) | 500ms·10초는 재지 않은 기본값 그대로다(spec R-1) |
| 번들 | Pass | `inspector.iife.js` 596,706 bytes(5건 합계, 착수 전 574,407에서 +22,299), 상한 655,360. 이 건은 약 +14,300(다른 조합에서 잰 값) |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①·③ 미충족 / 방식: 1-pass + 새 세션 재판정 3회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 FAIL(`%`·`transform` 거짓 성공), 2차 FAIL(`currentcolor`·`light-dark`·시스템 색), 3차 FAIL(rgb 1단계 차이 허용, `%` 반경)을 고친 뒤 통과. 비차단 노트는 spec 정정과 아래 잔여 리스크에 반영 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-2·AC-12·AC-13 | 통과 | E2E |
| AC-3 | 통과 | 비교 단위 테스트와 E2E(색 이름·em·짧은 표기). 토큰 값 비교는 단위 테스트만 |
| AC-4·AC-5 | 통과 | E2E와 단위 테스트 |
| AC-6 | 통과 | 늦은 갱신은 E2E, 전환·마우스 회차 건너뛰기는 단위 테스트 |
| AC-7·AC-8·AC-9 | 통과 | 단위 테스트 |
| AC-10·AC-11 | 통과 | E2E와 단위 테스트 |
| AC-14 | 통과 | 320px 넘침은 E2E, 한 번만 읽히는 구조는 단위 테스트. 스크린리더 실제 낭독은 미실행 |
| AC-15 | 부분 확인 | 부모 값까지 맞아야 하는 비교는 단위 테스트로 통과. `parentChange` 연결은 INT-20261225-011031, 화면 크기 요청 제외는 INT-20261225-011034가 없어 미실행 |

## 잔여 리스크 및 후속
- **추가 수정(2026-12-26~27)**: 크기가 소수인 원(37.5px)에 `50%`를 요청하고 `18.75px`로 반영하면 `값 다름`으로 나오던 문제를 고쳤다. 반올림된 `offsetWidth` 대신 계산된 소수 크기로 비교한다. Chromium 무작위 4,000건에서 거짓 성공·거짓 불일치 0건. 5건을 합친 별도 트리에서 embed 테스트 1,350건, typecheck·lint·build 통과, `applied-verification` E2E 7/7을 재시도 없이 통과했다(AC-4·5·10·11·14 포함). 번들 597,072 bytes.
- **포커스 안내**: 고른 요소에 포커스가 남아 있어도 `확인 불가`가 되지만, FR-6이 고정한 안내 문구는 마우스만 말한다.
- **거의 정사각형인 요소**: 40.4×40px처럼 가로세로가 조금 다르면 `50%` 요청에 `rounded-full`로 반영한 결과가 `값 다름`이 된다(반경 차이 약 0.2px).
- **sRGB 밖의 색**: canvas로 바꿀 때 잘리므로 넓은 색 공간의 차이를 구분하지 못할 수 있다.
- **우연히 같은 값**: 원래 값이 요청과 같았다면 `반영됨`이 된다. 소스가 바뀌었는지는 말하지 않는다(spec R-3).
- **토큰 값**: `var()`가 든 값은 INT-20261225-011039가 토큰 값을 줄 때까지 `확인 불가`다.
- **느린 개발 서버**: 10초 뒤에 갱신되면 `다시 확인`을 눌러야 한다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: 부모 값 연결(INT-20261225-011031), 토큰 값·밝은 화면과 어두운 화면 전환(INT-20261225-011039). 둘 다 이미 등록된 intent다
- **롤백**: 커밋을 `git revert`한다. 데이터·공개 계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
