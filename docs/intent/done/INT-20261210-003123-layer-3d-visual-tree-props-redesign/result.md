# Result: 3D 레이어 뷰 시각·정보 패널 재설계 — 라이트 배경·층 대비·컴포넌트 트리/props
- Intent: [INT-20261210-003123](intent.md) | 완료일: 2026-12-10 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 스테이지 라이트 배경(`#f8fafc`)·층 판 흰색 + `#e2e8f0` 경계 + 그림자·기본값 `explodeGap 40`·비선택 spotlight `0.55`로 층 대비를 확보하고, 상단 오버레이 컨트롤을 하단 컨트롤 바(Separation·Layer depth·Labels·줌 %·조작 힌트)로 옮겨 스테이지 가림을 없앴다.
- 좌측 React 컴포넌트 트리(`ComponentTreePanel`)와 우측 props/computed style 패널(`NodePropsPanel`, 선택 시 온디맨드 1건 조회·직전 값 대비 diff)을 추가해 props에 따른 CSS 차이를 화면에서 확인할 수 있다.
- 선택 상태는 `controller.selectNode` 단일 소유로 트리 ↔ 스테이지 ↔ 인스펙터 단방향 동기화(재진입 차단)했고, 3영역 레이아웃은 1180/900/720 밴드로 접힌다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/layer-3d/ComponentTreePanel.tsx` | 신규 | 컴포넌트 트리 패널 — 검색·250 노드 지연 렌더·aria·선택 동기화 |
| `packages/extension/components/layer-3d/NodePropsPanel.tsx` | 신규 | props/computed style 그룹 접이식 표시·직전 값 대비 diff 강조 |
| `packages/extension/lib/layer-3d/node-props.ts` | 신규 | 순수 직렬화·민감정보 마스킹·상한·allowlist·diff 계산 |
| `packages/extension/lib/layer-3d/node-props-transport.ts` | 신규 | MAIN world 직접 왕복 요청/응답(3s 타임아웃) |
| `packages/extension/lib/layer-3d/use-node-props.ts` | 신규 | 선택 노드 온디맨드 조회 훅(stale 응답 폐기) |
| `packages/extension/lib/layer-3d/pane-layout.ts` | 신규 | 3영역 접힘 브레이크포인트 1180/900/720 |
| `packages/extension/lib/layer-3d/use-window-width.ts` | 신규 | 창 폭 추적 훅(리사이즈 반영) |
| `packages/extension/lib/layer-3d/use-element-width.ts` | 신규 | 초기 폭 측정 훅 — 현재 참조 0건(후속 정리 대상) |
| `packages/extension/lib/main-world/node-props.ts` | 신규 | MAIN world props/computed style 수집기(상한·마스킹) |
| `e2e/tests/ui/layer-3d-panels.spec.ts` | 신규 | 트리·props 패널·선택 동기화 시나리오 3건 |
| `packages/extension/components/layer-3d/Scene3DStage.tsx` | 수정 | 라이트 배경 `#f8fafc`·층 판 경계/그림자·라벨/배지 대비 재조정 |
| `packages/extension/components/layer-3d/CameraControls.tsx` | 수정 | 하단 바 배치(Separation·Layer depth·Labels·줌 %·힌트)·F/0 단축키 보존 |
| `packages/extension/components/layer-3d/LayerInspectorPanel.tsx` | 수정 | props 패널 연결(기존 요약 정보 유지) |
| `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx` | 수정 | 3영역 레이아웃(240/flex-1/288)·좌측 컨트롤 오버레이 제거 |
| `packages/extension/lib/main-world/{install,snapshot-3d,dom-clone-snapshot}.ts` | 수정 | `node-props-request`/`result` 핸들러 등록·Fiber 노드 식별자 전달 |
| `packages/extension/lib/messages/{types,schemas,install-content}.ts` | 수정 | 노드 props 메시지 타입·스키마·content 주입 배선 |
| `packages/extension/lib/fiber/find-fiber.ts` | 수정 | Fiber 노드 조회 헬퍼 보강 |
| `packages/extension/lib/layer-3d/{view-state,scene-math,dom-sanitizer}.ts` | 수정 | `explodeGap 24→40`·비선택 spotlight `0.2→0.55`·정제 규칙 보정 |
| 기존 테스트 9파일 | 수정 | `CameraControls`·`Scene3DStage`·`DetachedLayer3DApp`·`scene-math`·`view-state`·`install`·`install-content`·`schemas` 테스트 + `e2e/tests/ui/layer-3d-planes.spec.ts` 갱신 |
| `CHANGELOG.md`·`VERSION`·`VERSION_HISTORY.md`·`package.json` | 수정 | 릴리스 메타데이터 |
| `docs/intent/INDEX.md` | 수정 | intent 대장 반영 |

- 규모 근거: `git show --stat 41cfdbb` = **50 files changed, 4875 insertions(+), 122 deletions(-)**.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 산정·신규 8 + 수정 14 계획(`plan.md §1`) |
| 정적 분석·린트 | Pass | `pnpm lint` exit 0 · `pnpm -r typecheck` exit 0 · `pnpm typecheck:e2e` exit 0 · `pnpm --filter @csspicker/extension build` exit 0(`[verify-manifest] ok`, 권한 4개) |
| 단위·통합 테스트 | Pass | `pnpm -r test` exit 0 — shared 15/160 · daemon 51/508 · extension 127/997 · mcp-server 8/46 = 201 files / 1711 tests |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright `--project=ui-shadcn` 21/21, layer-3d 3스펙(planes 3/3·panels 3/3·capture-focus 1/1), 밴드 1180/1000/800/719/480×360 전부 `stageMinSide > 0`, 480×360 겹침 `stageBottom − barTop ≤ 1px`, 콘솔/pageerror 0건, 스크린샷 `e2e/.artifacts/tester-visual/` |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 이 저장소는 로컬 extension 빌드이며 `~/.zAgentSet` 배포 자산 미변경) / 인코딩 Pass | 인코딩 46파일 CR 0 · BOM 0 |
| 정합성 게이트 | `게이트: 필수(하드)` / 근거: ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 §A 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 최종 반증 재판정 — 신규 결함 0 / 비차단 NOTE 8건(dead code `use-element-width`·안내 문구 정밀도·spec 문면 충돌·표기 수·asset index 미등재 등) |

## 잔여 리스크 및 후속
- 후속 intent 후보: conformance 비차단 NOTE 8건 정리(dead code `use-element-width` 제거·안내 문구 정밀도·`spec.md` 문면 충돌·표기 수 정정·`docs/code-asset-index/COMPONENTS.md` 등재)
- 알려진 제약: 마스킹이 키 이름 기반이라 `href`/`src` URL 쿼리 원문 노출 표면이 남고, AC-12 250 노드 상한은 단위 테스트로만 고정 / 롤백: `git revert 41cfdbb`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 디렉터리 미운영) · 커밋/PR: `41cfdbb`
