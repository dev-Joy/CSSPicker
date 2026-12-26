# Result: 해석 실패 문장 로컬 수집
- Intent: [INT-20261225-011036](intent.md) | 완료일: 2026-12-26 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 사용자가 켰을 때만 실패한 구절·이유·횟수를 `~/.csspicker/unparsed-requests.json`(0600)에 최대 200개 모은다. 기본은 꺼짐이다.
- 패널의 `고급 옵션`에서 목록을 보고 확인을 거쳐 모두 지울 수 있다. 외부로 보내지 않고 MCP 클라이언트는 `403`이다.
- 안전 거부가 있는 문장과 따옴표가 든 문장은 통째로 저장하지 않는다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.16 스키마와 §6.4.4 경로 4개, 프록시 규칙의 목적 |
| `packages/shared/src/constants.ts`·`index.ts`·`schemas/style-preview.ts` | 수정 | 파일 이름·상한·strict 스키마 |
| `packages/daemon/src/style-preview/unparsed-log-store.ts` | 신규 | 직렬화된 읽기·쓰기, 횟수·앞부분 교체·200개 상한 |
| `packages/daemon/src/routes/style-previews.ts`, `packages/daemon/src/server.ts` | 수정 | `/style-previews/unparsed` GET·PUT·POST·DELETE |
| `packages/embed/lib/edit-store/daemon-adapter.ts` | 수정 | 호출 메서드 4개 |
| `packages/embed/lib/style-request/use-unparsed-log.ts` | 신규 | 저장 시점 판단과 요청 순서 유지 |
| `packages/embed/components/UnparsedLogSection.tsx` | 신규 | 켜기·보기·전체 삭제 화면 |
| `packages/embed/components/EditPanel.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 수정 | 화면과 훅 연결 |
| `README.md` | 수정 | 경로 표, 기능 설명, 파일 권한과 한계, 원복 범위 |
| 위 모듈의 단위 테스트, `packages/cli/src/proxy.test.ts`, `e2e/tests/ui/unparsed-log.spec.ts` | 신규·수정 | 저장 규칙·권한·로그·프록시·화면 흐름 확인 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 검사 | Pass | 5건(011027·011030·011029·011035·011036)을 합친 트리에서 타입 검사·`typecheck:e2e`·린트·문서 린트 exit 0 |
| 단위·통합 테스트(패키지별 순차) | Pass | 같은 트리에서 shared 418, daemon 862(2건 건너뜀), embed 1348, mcp-server 55, csspicker 298건, 모두 exit 0. vite-plugin은 순차 실행 기록이 없다 |
| 전체 `pnpm test` 한 번에 통과 | 미확보 | 부하 중 실행에서 테스트 워커 미기동, daemon p99 69ms 초과로 실패했다. 한 번에 모두 통과한 기록은 없다 |
| 관련 E2E(ui-shadcn 9개 파일) | Pass(1건은 재시도) | 36건 통과. `style-preview-llm`의 320px 1건은 데몬 기동 시간 초과로 실패한 뒤 재시도에서 통과했다(원인 미확인) |
| 전체 E2E(`pnpm test:e2e`) | 미수행(사유: 관련 spec만 실행) | ui-shadcn 밖의 프로젝트는 이 변경으로 돌리지 않았다 |
| E2E `unparsed-log` | Pass | 2건 통과(전체 흐름, `csspicker dev` 프록시 경유). 위 36건에 포함 |
| 번들 | Pass | `inspector.iife.js` 596,706 bytes(5건 합계, 착수 전 574,407에서 +22,299), 상한 655,360. 이 건만의 증가량은 최종 빌드에서 따로 재지 않았다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 순방향·2차 반증 모두 `PASS_WITH_NOTES`. 과정에서 전체 삭제 뒤 되살아남, 끝나지 않는 저장이 삭제를 막음, 삭제 대기 중 다른 조작을 고쳤다. 비차단 노트는 spec 정정과 아래 잔여 리스크에 반영 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-2·AC-8·AC-9 | 통과 | E2E와 단위 테스트 |
| AC-3·AC-4·AC-5·AC-6 | 통과 | 훅·데몬 저장소·경로·스키마 단위 테스트 |
| AC-7 | 통과 | 파일 내용은 E2E, MCP `403`은 경로 단위 테스트 |
| AC-10·AC-11·AC-13 | 통과 | 단위 테스트 |
| AC-12 | 통과 | 0600과 데몬 출력에 구절 없음은 E2E, 쓰기 실패·손상 파일의 로그는 단위 테스트 |

## 잔여 리스크 및 후속
- **직접 적은 개인정보**: 따옴표 없이 적은 이름·연락처는 걸러지지 않는다. 기본 꺼짐, 안내 문구, 전체 삭제로 줄인다.
- **다른 루프백 페이지**: 다른 루프백 페이지의 스크립트가 데몬에 인증해 목록을 읽는 것까지는 막지 못한다(README에 기재).
- **시간 초과 뒤 처리**: 10초 제한을 넘긴 요청을 데몬이 나중에 처리하면 화면과 파일이 잠시 다르다. `모은 문장 보기`를 누르면 맞춰진다.
- **오류 문구**: 데몬이 `500`을 돌려줘도 `데몬에 연결할 수 없습니다`로 나온다.
- **조건·혼합 문장**: 하나도 적용되지 않은 조건문이나 여러 요청이 섞인 문장도 실패 구절로 저장될 수 있다. 이 컴퓨터에만 남는다.
- **순서 변경**: plan은 INT-20261225-011028 뒤를 권했지만, 그 건이 끝나기 전에 반영했다. 사전이 넓어지기 전이라 011028이 해석할 문장도 모일 수 있다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 공개 경로 4개와 스키마가 함께 사라진다. 이미 만든 `~/.csspicker/unparsed-requests.json`은 남으므로 되돌리기 전에 패널에서 `전체 삭제`하거나 직접 지운다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
