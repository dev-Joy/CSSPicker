# Result: Pick 중 페이지 위 층 순환 선택(Alt+휠·↑↓·층 목록)
- Intent: [INT-20261206-011009](intent.md) | 완료일: 2026-12-07 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `LayerSelection` 판별 유니언(`'chain'|'stack'`, 향후 `'snapshot-node'` 비좌표 확장 가능)과 `resolveLayerTarget`·양 world LRU 20·`pickId` 바인딩(`invalid-layer-selection`/`PICK_EXPIRED` 반환, 좌표 폴백 금지)을 구현하고(T-01), 선행 `INT-20261206-185958` 단일 rAF 루프 위에 후보·`rect` 캐싱·`Alt+휠`(50px 임계·40ms 쿨다운·`passive:false` Pick 한정)·`↑`/`↓` 순환·라벨·`event.isTrusted` 일괄 검사를 통합했다(T-02).
- Shadow DOM 내부 우클릭 층 목록 팝업(`layer-menu.ts`, `textContent` 전용, `isTrusted` 검증, hover 미리보기·클릭 `source:'stack'` 확정)과 `LAYER_STACK_REQUEST`/`LAYER_STACK_RESULT` 1회 왕복(`packages/shared` 변경 0건, 64항목/128자 상한)(T-03), `EditContextResult.rect?` + `viewportHeight?` 기반 Breadcrumb 클릭 시 2D 하이라이트 이동(T-04)을 완료했다.
- 6단 중첩 fixture + Playwright E2E(`layer-cycling.spec.ts` 2 passed), `@csspicker/extension` 단위 테스트 92 files / 605 tests·`typecheck`·`build`·`oxlint`·`verify-invariants`·23파일 `oxfmt --check`·NFR-1 실측(`avgMs=0.0070`, `p95Ms=0.0375`, `maxMs=0.1024` ≤ 16ms) 및 정합성 게이트 `필수(하드)` 2-pass 재판정 `PASS`를 통과했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/pick/lru-map.ts` | 신규 | 공용 LRU Map(상한 20) 구현(T-01) |
| `packages/extension/lib/pick/lru-map.test.ts` | 신규 | 공용 LRU Map 21건 축출·갱신 단위 테스트 |
| `packages/extension/lib/pick/layer-selection.ts` | 신규 | `LayerSelection` 판별 유니언(`'chain'\|'stack'`), 비좌표 확장 가능 `ResolveLayerTargetInput`, `resolveLayerTarget`(`pointer-events:none`·`overflow` 조상 재현)(T-01) |
| `packages/extension/lib/pick/layer-selection.test.ts` | 신규 | `LayerSelection` 검증·`resolveLayerTarget` 단위 테스트 |
| `packages/extension/lib/pick/run-pick.ts` | 수정 | `PickRequestPayload.layerSelection?` 가드·해석 적용, 범위 밖 시 `invalid-layer-selection` 반환(좌표 폴백 금지)(T-01) |
| `packages/extension/lib/pick/run-pick.test.ts` | 수정 | `layerSelection` 보존·경계값 거부·하위 호환 테스트 보강 |
| `packages/extension/lib/main-world/install.ts` | 수정 | `pickId` 바인딩·LRU 20, `PICK_EXPIRED` 반환, `LAYER_STACK_REQUEST/RESULT` 1회 조회, `EditContextResult.rect?`·`viewportHeight?` 반환(T-01·T-03·T-04) |
| `packages/extension/lib/main-world/install.test.ts` | 수정 | `pickId` 바인딩·LRU 20 축출·`PICK_EXPIRED`·`LAYER_STACK`·`rect` 반환 단위 테스트 보강 |
| `packages/extension/entrypoints/main-world.content.ts` | 수정 | `LAYER_STACK_REQUEST/RESULT` 및 `layerSelection` 브리지 연결(T-01·T-03) |
| `packages/extension/lib/messages/types.ts` | 수정 | `LAYER_STACK_REQUEST/RESULT`·`EditContextResult.rect?`·`viewportHeight?` 등 extension 내부 타입 확장(T-01·T-03·T-04) |
| `packages/extension/lib/messages/schemas.ts` | 수정 | `LayerSelection`·`LAYER_STACK_RESULT`(64항목/128자 상한)·`EditContextResult.rect?`(`LayerRectSchema`) 수동 파서 검증(T-01·T-03·T-04) |
| `packages/extension/lib/messages/schemas.test.ts` | 수정 | 비신뢰 입력 상한 절단·`LayerRectSchema` 유효/무효 판정 단위 테스트 보강 |
| `packages/extension/lib/messages/install-content.ts` | 수정 | ISOLATED `picks` LRU 20·축출/미보유 `pickId` `PICK_EXPIRED` 회신·`layerSelection` 전달·`LAYER_STACK` 중계(T-01·T-03) |
| `packages/extension/lib/messages/install-content.test.ts` | 수정 | ISOLATED LRU 20 축출·`PICK_EXPIRED` 회신·`layerSelection` 전달 단위 테스트 보강 |
| `packages/extension/lib/overlay/controller.ts` | 수정 | 선행 `INT-20261206-185958` 단일 rAF 루프 위 후보·`rect` 캐싱(4px 임계, `scroll`/`resize` 무효화), `Alt+휠`(50px/40ms/`passive:false` Pick 한정)·`↑`/`↓` clamp 순환, `tag#id.cls W×H`+캐시 컴포넌트명 라벨, `isTrusted` 일괄 검사(T-02) |
| `packages/extension/lib/overlay/controller.test.ts` | 수정 | 층 순환·누적 `deltaY`·쿨다운·`scroll`/`resize` 무효화·중복 rAF 0건·`isTrusted`·`wheel` 해제·NFR-1 실측 단위 테스트 보강 |
| `packages/extension/lib/overlay/layer-menu.ts` | 신규 | Shadow DOM 내부 우클릭 층 목록 팝업(`textContent` 전용, `isTrusted`, hover 미리보기·클릭 `source:'stack'` 확정)(T-03) |
| `packages/extension/lib/overlay/layer-menu.test.ts` | 신규 | 팝업 HTML 주입 무해화·`isTrusted`·hover/클릭·닫힘 단위 테스트 |
| `packages/extension/lib/testing/trusted-event.ts` | 신규 | 단위 테스트용 `isTrusted: true` 이벤트 헬퍼 |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | `handleChainSelect`에서 `EditContextResult.rect` 수신 시 `isVisibleInViewport` 통과하면 `sendHighlight2D` 호출(부재·비가시·0크기 생략)(T-04) |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | Breadcrumb 클릭 시 가시/비가시/0크기/부재 `rect` 분기 하이라이트 테스트 보강 |
| `examples/vite-react19-shadcn-tw4/src/App.tsx` | 수정 | 6단 중첩 fixture(`pointer-events-none`·`overflow-hidden` 포함) 추가(Step 7) |
| `e2e/tests/ui/layer-cycling.spec.ts` | 신규 | AC-1~AC-5 Playwright E2E 검증 시나리오(Step 7) |
| `docs/intent/` | 수정/이동 | `INT-20261206-011009` 완료 전이(`active/` → `done/`), `result.md` 생성, `INDEX.md` 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정 · §2 Step 1~7 · §4 DoD |
| 정적 분석·린트 | Pass | `pnpm typecheck` Exit 0 (4 packages), `pnpm --filter @csspicker/extension build` Exit 0 (`[verify-manifest] ok`), `pnpm exec oxlint` Exit 0 (0 warnings, 0 errors), `verify-invariants.mjs` Exit 0, 변경·신규 23파일 `oxfmt --check` Exit 0, `packages/shared` 변경 0건 (`zAgent-code-tester` 원시 출력; `verify-docs.mjs` 27건은 기존 무관 `planned/` 레거시, 본 intent 위반 0건) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` Exit 0 (92 files / 605 tests); NFR-1 성능 실측(10단 중첩 `stepLayer` 100회): `avgMs=0.0070`, `p95Ms=0.0375`, `maxMs=0.1024` (≤ 16ms 예산 충족) (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright E2E `e2e/tests/ui/layer-cycling.spec.ts` Exit 0 (`2 passed`, 4.5s — AC-1~AC-5) (`zAgent-code-tester` 원시 출력) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님 — 저장소 `packages/extension`·`examples/`·`e2e/`·`docs/intent/` 변경) / Pass(인코딩 UTF-8 No BOM·순수 LF·trailing LF) | `zAgent-code-tester` 원시 출력 및 오케스트레이터 실행 로그 |
| 정합성 게이트 | `필수(하드)` / 근거: ④ 보안(`isTrusted`·비신뢰 입력 파서·`pickId` 바인딩) / 방식: `2-pass` (새 세션 재판정 1회 포함) / 미검증: 해당 없음 | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS | 1차(순방향) `PASS`, 2차(역방향·보안) 1건 검출(`install-content.ts` 축출/미보유 `pickId` `PICK_EXPIRED` 회신 누락) → 수정 루프 2/3 반영·재검증 → 새 세션 재판정 `PASS` |

## 잔여 리스크 및 후속
- 후속 intent 후보: `INT-20261206-005146`(3D 레이어 뷰 — 본 intent의 `LayerSelection`·`resolveLayerTarget`를 `'snapshot-node'` 비좌표 분기로 재사용, D-02)
- 알려진 제약: open Shadow DOM / Web Component 경계 관통은 범위 밖(light DOM 한정); `verify-docs.mjs` 27건은 기존 무관 `planned/` 레거시 / 롤백: 신규 9파일 삭제 + 수정 14파일 `git checkout`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋/PR: - (미확정)
