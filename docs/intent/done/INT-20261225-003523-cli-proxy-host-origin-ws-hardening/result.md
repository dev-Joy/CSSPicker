# Result: CLI 프록시 Host 검증·요청 출처 권한·WS 상한과 종료 정리
- Intent: [INT-20261225-003523](intent.md) | 완료일: 2026-12-25 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 루프백이 아닌 `Host`로 온 프록시 요청은 토큰이 붙기 전에 거부된다. `generic-dev`가 개발 서버로 넘기는 일반 요청도 같다.
- 프록시 경유 패널은 데몬에서 `'extension'` 권한으로 동작하고, MCP 전용 `POST /previews`·`POST /pair/code`는 `403`으로 막힌다.
- WS 프록시에 메시지 상한이 생겼고, 패널이 연결된 채로도 `generic-dev`가 1초 안에 종료된다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/cli/src/proxy.ts` | 수정 | `Host` 검증, 데몬용 `Origin` 설정, 해석할 수 없는 요청 대상 거부, WS 상한과 종료 핸들 |
| `packages/cli/src/generic-dev.ts` | 수정 | 일반 HTTP·WS 경로의 `Host` 검증, 종료할 때 WS 프록시 정리 |
| `packages/cli/src/vite-dev.ts` | 수정 | 종료·기동 실패 때 WS 프록시 정리 |
| `packages/cli/src/proxy.test.ts` | 수정 | 기존 고정 테스트 3건 갱신, 실제 데몬과 결합한 권한 테스트와 보안·WS 테스트 추가 |
| `packages/cli/src/generic-dev.test.ts` | 수정 | `Host` 차단과 WS 연결 중 종료 테스트 추가 |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 공유 계약 §6.4.4의 CLI 프록시 `Origin` 규칙 갱신(INT-20261224-123630 AC-15 대체) |
| `README.md` | 수정 | same-origin 프록시 설명에 `Host` 검증 추가 |

### 권한 변화
- 프록시 경유로 `PUT /agents/config`, `POST /runs`, `POST /runs/:runId/cancel`, `POST /changes/release` 강제 해제가 이제 허용된다. 이전에는 앞의 셋은 `403`, `{ids}`만 보낸 해제는 `409`였다.
- `POST /auth/bootstrap`은 프록시 경유로 계속 `403`이다. `/style-previews/`는 루프백 페이지에서 온 근거가 있을 때만 허용하는 기존 조건을 유지한다(D-01).

### 구현 중 확정한 사항
| 항목 | 내용 |
| :--- | :--- |
| `isLoopbackHost` | `new URL()` 대신 정규식으로 판별한다. URL 파서는 `127.1`·`0x7f.1` 같은 표기도 루프백으로 바꿔 허용 범위가 넓어진다(spec §6.1에 반영) |
| 테스트 import | `proxy.test.ts`가 실제 데몬과 결합하려고 `@csspicker/daemon`을 import하는 한 줄에 oxlint 예외를 두었다 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 수정 전 재현 | 4건 확인 | 프록시 경유 decision `403`, `{ids}` release `409`, 비루프백 `Host`가 `200`으로 데몬에 도달, WS 연결 중 `generic-dev` `close()`가 1초 안에 끝나지 않음 |
| 정적 분석·린트·빌드 | Pass | `pnpm typecheck`·`pnpm lint`·`pnpm build` Exit 0 |
| 단위·통합 테스트 | Pass | `csspicker` 289, `shared` 357, `daemon` 828, `mcp-server` 55, `embed` 1272, `vite-plugin` 10 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(부분) | Playwright E2E `style-preview-llm` 9/9. 나머지 E2E는 미수행(사유: embed UI 변경 없음, 프록시 E2E 보강은 INT-20261225-003528 범위) |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ①②④ / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES`(수정 요청 2회) | 최종 반증 `PASS_WITH_NOTES`. 순방향은 문서 표기 2곳만 남았고 완료 처리 때 고쳤으며, 고친 뒤 재판정도 `PASS_WITH_NOTES` |

### 리뷰에서 찾아 고친 결함
| 결함 | 조치 |
| :--- | :--- |
| `//x/style-previews/config` 형태로 루프백 페이지 근거 검사를 우회 | `//`로 시작하는 하위 경로를 `400`으로 거부하고, 경로를 데몬과 같은 방식으로 해석 |
| `POST /auth/bootstrap`이 의도치 않게 열림 | `Origin`을 설정하지 않아 `403` 유지 |
| 특수한 요청 대상 때문에 프로세스가 종료됨 | 요청 대상 해석을 한 곳으로 모으고 `400`으로 거부 |

## 잔여 리스크 및 후속
- **알려진 제약**
  - Vite를 LAN에 공개하면(`server.host`) LAN 기기가 `Host`를 위조해 프록시를 호출할 수 있다. README는 래퍼 실행 중 LAN 공개를 금지한다.
  - `generic-dev`에 `/etc/hosts` 커스텀 도메인으로 접속하면 `403`이 된다(spec §9 R-1).
- **후속 필요**
  - INT-20261225-011036 착수 전 재검토: spec §6의 "CLI 프록시는 `/style-previews/`에만 `Origin`을 설정하고 다른 경로는 `403`"이라는 근거가 이번 변경으로 사실이 아니다.
  - INT-20261225-003528: 이 intent에 의존하던 프록시 E2E를 진행할 수 있다.
- **후속 intent 후보(이번 변경 전부터 있던 문제)**

| 문제 | 심각도 |
| :--- | :---: |
| `generic-dev.ts`가 HMR WebSocket 업그레이드를 중계하지 못함(`copyHeaders`가 `Connection`·`Upgrade`를 제거) | 중~상 |
| 개발 서버가 비정상 상태 코드를 보내면 프로세스가 종료됨 | 하 |
| SSE가 중단될 때 업스트림 연결을 정리하지 않음 | 하 |
| chunked `GET`·`DELETE` 요청이 `400`이 됨 | 하 |
| `pnpm test:scripts`의 verify-docs 엔드포인트 기대값이 28(실제 32) | 미산정 |
| `pnpm format:check`가 embed 8개 파일을 지적 | 미산정 |

- **롤백**: 커밋을 `git revert`한 뒤 `pnpm build`를 실행한다. 공유 계약 §6.4.4와 README도 함께 되돌아간다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
