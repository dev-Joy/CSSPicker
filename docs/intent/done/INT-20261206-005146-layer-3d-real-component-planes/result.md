# Result: 3D 레이어 뷰 실제 컴포넌트 렌더 층(react-anatomy 스타일)
- Intent: [INT-20261206-005146](intent.md) | 완료일: 2026-12-07 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- SidePanel(`Scene3DStage.tsx`)·Overlay(`overlay-stage.ts`) 배경 `z=0` 이동 및 `composeSceneTransform` 회전 동기화(T-01)와 MAIN world 자기 박스 전용 computed-style diff 복제(`dom-clone-snapshot.ts`, React <18.2·비-React 폴백, 2MB/180ms 예산 가드)·allowlist 정제/민감정보 마스킹/CSS `image-set`/`cross-fade`/`/*` 주석 차단(`dom-sanitizer.ts`)·단일 `sandbox=""` iframe `srcdoc` + 동적 단일 origin `<meta CSP>`(`stage-srcdoc.ts`)·직접 통신/1MB 초과 Port 청킹/복제 성공 시 `captureVisibleTab` 미호출(`direct-transport.ts`, `install-content.ts`)·드래그 LOD/`F`/더블클릭/`0`/`Front` 단축키(입력 필드 가드)·Overlay CSP `frame-src` 차단 폴백(T-02)을 구현했다.
- `LayerSelection` `'snapshot-node'` 확장(`layer-selection.ts`), MAIN world `snapshotBindings` LRU 20 관리 및 `SNAPSHOT_NODE_EVICTED`/`SNAPSHOT_NODE_UNMOUNTED` 재수집 폴백(`install.ts`, `App.tsx` — 중심 좌표 재 hit-test 제거)(T-03)과 `THIRD_PARTY_NOTICES.md`(`charpeni/react-anatomy` MIT 커밋 `6738e2c` 원본 copyright 보존)·`INT-20261206-145500/spec.md` 정적 가드 예외 경로(`stage-srcdoc.ts`) 및 퍼징 대상(`dom-sanitizer.ts`) 동기화를 완료했다.
- `pnpm build`·`oxlint`·`verify-invariants`·`typecheck`·`typecheck:e2e`·`pnpm test`(156파일 1,160+테스트, `@csspicker/extension` 96파일 653테스트)·Playwright `layer-3d-planes.spec.ts`(2 passed, 4.7s) 및 정합성 게이트 `필수(하드)` 2-pass(`PASS_WITH_NOTES` + `PASS`, 신규 결함 0건)를 통과했다(`packages/shared`·`wxt.config.ts` 무변경).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/layer-3d/Scene3DStage.tsx` | 수정 | 배경 `z=0` 회전 동기화(T-01), 단일 `sandbox=""` iframe Stage + 투명 히트박스·드래그 LOD·더블클릭 Focus(T-02) |
| `packages/extension/components/layer-3d/Scene3DStage.test.tsx` | 수정 | 배경 회전 동기화·단일 iframe Stage·LOD·더블클릭 Focus 단위 테스트 보강 |
| `packages/extension/components/layer-3d/CameraControls.tsx` | 수정 | `F`/더블클릭/`0`/`Front` 카메라 단축키(입력 필드 포커스 가드) 및 드래그 LOD 상태 콜백 추가(T-02) |
| `packages/extension/components/layer-3d/CameraControls.test.tsx` | 수정 | 단축키·입력 필드 비활성 가드·드래그 LOD 콜백 단위 테스트 보강 |
| `packages/extension/lib/layer-3d/scene-math.ts` | 수정 | `composeSceneTransform` 공통 변환 함수 추출(T-01) |
| `packages/extension/lib/layer-3d/scene-math.test.ts` | 수정 | `composeSceneTransform` 단위 테스트 보강 |
| `packages/extension/lib/layer-3d/dom-clone-types.ts` | 신규 | `packages/extension` 전용 복제 DOM 번들·평면·비신뢰 입력 상한 타입 정의(T-02) |
| `packages/extension/lib/layer-3d/dom-sanitizer.ts` | 신규 | allowlist 정제(`srcset`/`<picture><source>`/`<link>`/SVG `<image>`/CSS `image-set`·`cross-fade`·`/*` 차단)·민감정보 마스킹·비신뢰 입력 파서(T-02) |
| `packages/extension/lib/layer-3d/dom-sanitizer.test.ts` | 신규 | XSS/SSRF/CSS 주입/민감정보 마스킹/비신뢰 입력 상한 단위 테스트 |
| `packages/extension/lib/layer-3d/stage-srcdoc.ts` | 신규 | 단일 `sandbox=""` iframe `srcdoc` + 동적 단일 origin `<meta CSP>`(`img-src <targetOrigin> data:`, `font-src 'none'`) 직렬화기(T-02) |
| `packages/extension/lib/layer-3d/stage-srcdoc.test.ts` | 신규 | `srcdoc` CSP·단일 origin·타이트 `rect`·`contain: paint` 조립 단위 테스트 |
| `packages/extension/lib/layer-3d/direct-transport.ts` | 신규 | 확장 페이지↔콘텐츠 스크립트 직접 통신(`tabs.sendMessage` + 1MB 초과 `tabs.connect` Port 청킹)(T-02) |
| `packages/extension/lib/layer-3d/direct-transport.test.ts` | 신규 | 직접 통신·1MB 초과 Port 청킹 단위 테스트 |
| `packages/extension/lib/layer-3d/controller.ts` | 수정 | 복제 DOM 스냅샷 상태·직접 통신·복제 성공 시 `captureVisibleTab` 미호출 분기 반영(T-02) |
| `packages/extension/lib/layer-3d/controller.test.ts` | 수정 | 복제 경로 캡처 미호출·폴백 경로 단위 테스트 보강 |
| `packages/extension/lib/main-world/dom-clone-snapshot.ts` | 신규 | MAIN world 자기 박스 전용 computed-style diff 복제·스타일 테이블 중복 제거·2MB/180ms 예산 가드·React <18.2/비-React 폴백(T-02) |
| `packages/extension/lib/main-world/dom-clone-snapshot.test.ts` | 신규 | 자기 박스 전용 복제·예산 강등·React 버전 폴백 단위 테스트 |
| `packages/extension/lib/main-world/snapshot-3d.ts` | 수정 | 복제 DOM 수집 연동 및 `snapshotBindings` 등록(T-02·T-03) |
| `packages/extension/lib/main-world/install.ts` | 수정 | `snapshotBindings` LRU 20 관리 및 `SNAPSHOT_NODE_EVICTED`/`SNAPSHOT_NODE_UNMOUNTED` 반환(T-03) |
| `packages/extension/lib/main-world/install.test.ts` | 수정 | `snapshot-node` 바인딩·LRU 20 축출·unmount 오류 반환 단위 테스트 보강 |
| `packages/extension/lib/pick/layer-selection.ts` | 수정 | `LayerSelection` `'snapshot-node'` 판별 유니언 확장(T-03) |
| `packages/extension/lib/pick/layer-selection.test.ts` | 수정 | `'snapshot-node'` 선택자 파싱·검증 단위 테스트 보강 |
| `packages/extension/lib/overlay/overlay-stage.ts` | 수정 | 배경 `z=0` 회전 동기화(T-01), 단일 iframe Stage·LOD·단축키·대상 페이지 CSP `frame-src` 차단 폴백(T-02) |
| `packages/extension/lib/overlay/overlay-stage.test.ts` | 수정 | Overlay 배경 동기화·iframe Stage·CSP 차단 폴백 단위 테스트 보강 |
| `packages/extension/lib/messages/types.ts` | 수정 | 직접 통신·복제 번들·`snapshot-node` 편집 메시지 내부 타입 확장(T-02·T-03) |
| `packages/extension/lib/messages/schemas.ts` | 수정 | `snapshot-node` 선택자·복제 메시지 내부 파서 검증 추가(T-02·T-03) |
| `packages/extension/lib/messages/install-content.ts` | 수정 | 직접 통신·Port 청킹·복제 성공 시 `captureVisibleTab` 미호출·`snapshot-node` 전달(T-02·T-03) |
| `packages/extension/lib/messages/install-content.test.ts` | 수정 | 직접 통신·Port 청킹·`snapshot-node` 전달 단위 테스트 보강 |
| `packages/extension/entrypoints/content.ts` | 수정 | 직접 통신 및 Port 리스너 연결(T-02) |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | 직접 통신·카메라 단축키(`Front`=`top-down-2d`+리셋)·`handle3DEdit` `'snapshot-node'` 전달 및 `SNAPSHOT_NODE_EVICTED`/`SNAPSHOT_NODE_UNMOUNTED` 재수집 폴백(T-02·T-03) |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | 3D `'snapshot-node'` 편집·LRU 축출 재수집 폴백·단축키 단위 테스트 보강 |
| `e2e/tests/ui/layer-3d-planes.spec.ts` | 신규 | 실제 컴포넌트 복제 층·배경 회전 동기화·단축키·`'snapshot-node'` 선택 정확도 Playwright E2E 검증 |
| `THIRD_PARTY_NOTICES.md` | 수정 | `charpeni/react-anatomy` MIT(커밋 `6738e2c`) 원본 copyright 고지 추가 |
| `docs/intent/planned/INT-20261206-145500-automated-security-fuzzing-and-perf-guardrails/spec.md` | 수정 | 정적 가드 예외 경로(`stage-srcdoc.ts`) 및 퍼징 대상(`dom-sanitizer.ts`) 동기화 |
| `docs/intent/` | 수정/이동 | `INT-20261206-005146` 완료 전이(`active/` → `done/`), `result.md` 생성, `INDEX.md` 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 3 산정 · §2 Step 1~6 · §4 DoD |
| 정적 분석·린트 | Pass | `pnpm build` Exit 0 (`[verify-manifest] ok`), `pnpm exec oxlint && node scripts/verify-invariants.mjs` Exit 0 (0 warnings/errors, 위반 0건), `pnpm typecheck && pnpm typecheck:e2e` Exit 0, `packages/shared`·`wxt.config.ts` 무변경 (`zAgent-code-tester` Tier 3 PASS 원시 출력) |
| 단위·통합 테스트 | Pass | `pnpm test` Exit 0 (156파일 1,160+테스트, `@csspicker/extension` 96파일 653테스트 통과) (`zAgent-code-tester` Tier 3 PASS 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `playwright test e2e/tests/ui/layer-3d-planes.spec.ts` Exit 0 (`2 passed`, 4.7s) (`zAgent-code-tester` Tier 3 PASS 원시 출력) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님 — 저장소 `packages/extension`·`e2e/`·문서 변경) / Pass(인코딩 UTF-8 No BOM·순수 LF·끝 개행) | `zAgent-code-tester` 원시 출력 및 `zAgent-intent-manager` 인코딩 검증 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3, ④ 보안·인증·자격증명 / 방식: `2-pass` / 미검증: 해당 없음 | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | Pass 1 `PASS_WITH_NOTES` + Pass 2 `PASS`, 신규 결함 0건 (비차단 근거: 헤드리스 소프트웨어 래스터라이저 FPS 단언 플레이크 회피·LOD 단위 검증 완료) |

## 잔여 리스크 및 후속
- 후속 intent 후보: `INT-20261206-005147`(3D 레이어 뷰 별도 데스크탑 창 모드), `INT-20261206-145500`(자동화 보안 퍼징·정적 가드 — `dom-sanitizer.ts` 퍼징·`stage-srcdoc.ts` 예외 경로 등록 완료)
- 알려진 제약: pseudo-elements(`::before`/`::after`)·`<video>`·cross-origin fonts·`<canvas>`는 복제 시 시각적 차이 가능(react-anatomy README 한계); 헤드리스 소프트웨어 래스터라이저 환경에서 E2E FPS 단언은 플레이크 방지를 위해 LOD 단위 검증으로 대체 / 롤백: 신규 11파일 삭제 및 수정 파일 `git checkout`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋/PR: - (미확정)
