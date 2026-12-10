# Result: 3D 레이어 뷰 실제 화면 층 쌓기 재설계 및 별도 창 캡처 안정화
- Intent: [INT-20261209-165953](intent.md) | 완료일: 2026-12-10 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 근본 원인 확정: 별도 창 "외곽선·라벨만" 증상은 캡처 실패가 아니라 (1) `sandbox=""` srcdoc 복제 iframe(OOPIF)이 첫 로드 완료 전 srcDoc 재설정(ResizeObserver fit 변경) 시 문서 레이아웃 0×0 고정 (2) 스테이지 `minHeight` 340px 고정(창 높이 37.8%)이었다. 진단 E2E 실측: 별도 창 포커스(`lastFocusedType` popup), cloneStatus usable(planesWithRoot 19/24, transparent-wrapper 5), captureVisibleTab 오류 "Either the '<all_urls>' or 'activeTab' permission is required." → `permission-expired`.
- 해결: load-gated srcdoc·스테이지 flex 주 영역(컨트롤 오버레이·인스펙터 dock·접힘 토글)·`fitScaleOf` 중심 기하·노드별 텍스처 소스(clone > screenshot crop > outline)·원인 배지 11코드·캡처 detail 전파/직렬화/타임아웃·접힘 상태 스테이지 제스처를 구현했다.
- 변경 규모: 수정 24 files(+1,701/−213, intent·INDEX 제외) + 신규 7 files(1,092줄), 커밋 `5f56bda`(main 미머지).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/layer-3d/Scene3DStage.tsx` | 수정 | load-gated srcdoc(첫 로드 완료 전 srcDoc 재설정 방지), 텍스처 소스·원인 배지·"일부 레이어" 문구·크롭 중 보류·offscreen 제외·plane `budget-exceeded` 배지, 접힘 상태 제스처(3px 임계·Shift 팬·휠 줌) |
| `packages/extension/components/layer-3d/Scene3DStage.test.tsx` | 수정 | load-gate·배지·제스처 회귀 테스트(+402) |
| `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx` | 수정 | 스테이지 flex 주 영역·컨트롤 오버레이·인스펙터 dock·접힘 토글 |
| `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.test.tsx` | 수정 | 레이아웃·접힘 토글 테스트 |
| `packages/extension/entrypoints/layer-3d-window/style.css` | 수정 | 스테이지 주 영역 레이아웃(고정 `minHeight` 340px 해소) |
| `packages/extension/lib/layer-3d/scene-math.ts` | 수정 | `fitScaleOf` 중심 기하 |
| `packages/extension/lib/layer-3d/scene-math.test.ts` | 수정 | `fitScaleOf` 테스트 |
| `packages/extension/lib/layer-3d/stage-srcdoc.ts` | 수정 | 중심 기하 정합 |
| `packages/extension/lib/layer-3d/stage-srcdoc.test.ts` | 수정 | srcdoc 기하 테스트 |
| `packages/extension/lib/layer-3d/texture-source.ts` | 신규 | 노드별 텍스처 소스 판정(clone > screenshot crop > outline) |
| `packages/extension/lib/layer-3d/texture-source.test.ts` | 신규 | 텍스처 소스 판정 테스트 |
| `packages/extension/lib/layer-3d/screenshot-crop.ts` | 신규 | 스크린샷 노드 rect 크롭 |
| `packages/extension/lib/layer-3d/screenshot-crop.test.ts` | 신규 | 크롭 단위 테스트 |
| `packages/extension/lib/layer-3d/use-screenshot-crop-textures.ts` | 신규 | 크롭 텍스처 React 훅(전용 테스트 부재 — 후속 후보) |
| `packages/extension/lib/layer-3d/capture-sequence.ts` | 수정 | 캡처 600ms 직렬화·3s 응답 타임아웃·destroy 타이머 정리 |
| `packages/extension/lib/layer-3d/capture-sequence.test.ts` | 수정 | 직렬화·타임아웃 테스트 |
| `packages/extension/lib/layer-3d/controller.ts` | 수정 | 캡처 오류 해제 처리 |
| `packages/extension/lib/layer-3d/controller.test.ts` | 수정 | 오류 해제 테스트 |
| `packages/extension/lib/layer-3d/detached-window-status.ts` | 수정 | 상태 문구 1줄 정합 |
| `packages/extension/lib/layer-3d/detached-window-status.test.ts` | 수정 | 문구 정합 테스트 |
| `packages/extension/lib/background/message-router.ts` | 수정 | 캡처 오류 detail 전파(`summarizeCaptureError`) |
| `packages/extension/lib/background/message-router.test.ts` | 수정 | detail 전파 테스트 |
| `packages/extension/lib/messages/install-content.ts` | 수정 | 캡처 detail 수신·직렬화 연동 |
| `packages/extension/lib/messages/install-content.test.ts` | 수정 | content 측 캡처 경로 테스트(+223) |
| `packages/extension/lib/messages/schemas.ts` | 수정 | 캡처 detail 필드 스키마(extension 로컬, `packages/shared` diff 0) |
| `packages/extension/lib/messages/schemas.test.ts` | 수정 | 스키마 테스트 |
| `packages/extension/lib/messages/types.ts` | 수정 | 캡처 detail 타입 |
| `e2e/tests/ui/layer-3d-capture-focus.spec.ts` | 신규 | 별도 창 포커스 캡처 진단 E2E |
| `e2e/tests/ui/layer-3d-planes.spec.ts` | 수정 | test 3 추가(텍스처 판·레이아웃 실측) |
| `e2e/support/layer-3d.ts` | 신규 | 3D 별도 창 E2E 헬퍼 |
| `e2e/support/chrome-globals.d.ts` | 수정 | E2E용 chrome 전역 타입 보강 |
| `docs/intent/.../{spec,plan}.md` | 신규 | Spec/Plan 산출(spec §10 Q1~Q3 사용자 결정 기록·spec 줄번호 교정) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 — Tier 3 | `plan.md` §1 Tier 산정 |
| 정적 분석·린트 | Pass — `pnpm build`·`pnpm typecheck`·`pnpm typecheck:e2e`·`pnpm lint`·`pnpm format:check` exit 0 | `zAgent-code-tester` 원시 출력(`/private/tmp/claude-501/s/854958687124/scratchpad/v5/`) |
| 단위·통합 테스트 | Pass — `pnpm test` exit 0 (shared 160, daemon 508, extension 896, mcp-server 45) | `zAgent-code-tester` 원시 출력 |
| 브라우저 검증(ego→Aside→Playwright) | Pass — Playwright `ui-shadcn` 16 passed / 실창 probe(headed, `viewport: null`): iframe html rect > 0·19/19 plane·오차 0px·AC-05 0.9368·AC-06 0.9857·콘솔 에러 0 | `zAgent-code-tester` 원시 출력 |
| 불변 조건 | Pass — 권한 4개 유지, `packages/shared` diff 0, `storage.set` 3건, `maxNodes` 250, 바인딩 파일 diff 0 | `zAgent-code-tester` 원시 출력 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 배포·계약 자산 경로(`src/**`·`config/`·`scripts/`·루트 래퍼) 변경 0건) / 인코딩: Pass(UTF-8 No BOM·순수 LF) | 오케스트레이터 실행 로그 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 3호) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES — 최종 1차·2차(반증 전용) 모두 PASS_WITH_NOTES / 수정 루프 3/3 소진(① iframe 0 레이아웃 ② 정합성 지적 6건 ③ plane `budget-exceeded` 배지) 후 사용자 승인 추가 1회(offscreen 배지 제외·spec 줄번호 교정) | 판정 리포트 요약 |

### 사용자 결정 (spec §10)
- Q1: 텍스처 우선순위 복제 번들 평면 1순위(clone > screenshot crop > outline) 확정.
- Q2: `transparent-wrapper`·`collapsed` skip 평면은 원인 배지 면제.
- Q3: `offscreen`은 E-01 경로(표시 제외), plane `budget-exceeded`는 배지 표시.

## 잔여 리스크 및 후속
- 미검증: AC-04 스크린샷 크롭 경로 실창 검증(activeTab 부여 필요) — 단위 테스트만 수행.
- 후속 intent 후보(비차단): ① 드래그 중 언마운트 시 `isDragging` 고착 ② 드래그 후 click 미발생 시 키보드 입력 1회 소실 ③ destroy rAF 대기 중 캡처 1회 전송 ④ `use-screenshot-crop-textures` 전용 테스트 부재 ⑤ 화면 안 노드 0 + 캡처 오류 시 배지 미표시(E-16 경계) ⑥ `permission-expired` 경로 detail 미보존 ⑦ 선행 INT-20261209-165952 이월 E2E(재클릭 FOCUS 메시지 단언·SidePanel/SW 콘솔 오류 검사).
- 알려진 제약: 스크린샷 크롭은 activeTab 유효 시에만 동작하며 만료 시 outline + `permission-expired` 배지로 폴백한다. / 롤백: 커밋 후 `git revert <해시>`(커밋 전에는 `git checkout -- <경로>`·신규 파일 삭제).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 디렉터리 부재 — 기록 활성 조건 미충족) · 커밋/PR: `5f56bda` (브랜치 feature/INT-20261209-165953-layer-3d-screen-texture-stack-redesign, main 미머지)
