# Plan: 3D 레이어 뷰 실제 화면 층 쌓기 재설계 및 별도 창 캡처 안정화
- Intent: [INT-20261209-165953](intent.md) | Tier: 3 | 작성일: 2026-12-09
- Intent updated_at: 2026-12-09T16:59:53+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거: ① extension 다중 모듈 변경(background message-router·content install-content·layer-3d capture-sequence/direct-transport·components/layer-3d·layer-3d-window entrypoint·e2e), ② UI 구조 재설계(렌더 방식·창 레이아웃), ③ F-E 브라우저 검증 필수(별도 창 포커스 캡처 실측).
- `packages/shared` 무변경(spec §6.1) — 변경 불가피 시 계약 문서 §6.1.7 선갱신 후 전체 `pnpm test`·`pnpm typecheck`로 범위 확대.
- 하드 게이트 후보 신규 경로: 없음(`[배포·계약 자산 경로]` 변경 0건 예정).
- 착수 전제: spec §10 Q1 확정은 Step 4 착수 전까지(Step 1~3은 Q1과 무관하게 진행 가능).

## 2. 실행 순서 (Steps)
원 요구(spec §1): 3D 레이어 뷰 가독성 재설계 — 실제 화면 텍스처 층 쌓기 + 별도 창 캡처 안정화. intent 인계 지시대로 ③(캡처) 선행 후 ④(렌더·레이아웃).

| Step | 작업 | 대상 (`경로:라인`, spec §3) | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | 캡처 실패 재현·원인 확정(FR-01): E2E 신규 시나리오 — 환경: 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html). 별도 창 포커스 상태에서 3D 캡처 실행, (a) cloneBundle `fallbackReason`/usable (b) captureVisibleTab 실제 오류 메시지·코드 수집. 필요 시 `Snapshot3DResultPayload`에 진단 선택 필드 추가(spec §6.3) | `packages/extension/lib/background/message-router.ts:164-197`, `packages/extension/entrypoints/background.ts:43-46`, `packages/extension/lib/messages/install-content.ts:267-289`·`:373-396`, `packages/extension/lib/messages/types.ts:218-231`, 신규 `e2e/tests/ui/layer-3d-capture-focus.spec.ts`(가칭) | `pnpm test:e2e -- layer-3d-capture-focus` 실행 결과에 원인 기록(AC-01) | `git checkout -- <변경 파일>`, 신규 spec 삭제 |
| 2 | 원인별 대책(FR-02): 확정 원인에 따라 재부여 안내·재캡처 경로·복제 1차화 적용(권한 추가 금지) | `message-router.ts:190-196`, `packages/extension/lib/layer-3d/capture-sequence.ts:31-36`·`:79-83`, `install-content.ts:376-379` | `pnpm --filter @csspicker/extension test -- message-router capture-sequence install-content` | `git checkout -- packages/extension/lib` |
| 3 | 원인 코드별 배지(FR-03): `CAPTURE_ERROR_LABEL` 확장 + 복제 fallback 4사유 문구·다음 행동 | `packages/extension/components/layer-3d/Scene3DStage.tsx:55-61`·`:375-392`, `packages/extension/lib/layer-3d/dom-clone-types.ts:11-16` | `pnpm --filter @csspicker/extension test -- Scene3DStage` | `git checkout -- packages/extension/components/layer-3d` |
| 4 | 텍스처 판 렌더(FR-04·FR-06, Q1 확정 후): 노드별 판 + translateZ 쌓기, 복제 평면 1차·외곽선 강등 | `Scene3DStage.tsx:185-202`·`:213-229`·`:242-335`, `packages/extension/lib/layer-3d/stage-srcdoc.ts:84`, `packages/extension/lib/layer-3d/scene-math.ts:29` | `pnpm --filter @csspicker/extension test -- Scene3DStage stage-srcdoc scene-math` | `git checkout -- packages/extension/components/layer-3d packages/extension/lib/layer-3d` |
| 5 | 스크린샷 크롭 텍스처(FR-05): 창 측 canvas 크롭 유틸 신규(kebab-case, 옆에 `*.test.ts`), DPR·뷰포트 밖 처리(E-01·E-06), Object URL 해제(R-04) | 신규 `packages/extension/lib/layer-3d/screenshot-crop.ts`(가칭), `Scene3DStage.tsx:73-79` | `pnpm --filter @csspicker/extension test -- screenshot-crop Scene3DStage` (AC-04) | 신규 파일 삭제, `git checkout -- Scene3DStage.tsx` |
| 6 | 주 영역 레이아웃(FR-07): `minHeight: '340px'` 제거·flex 1, main flex column, 컨트롤 컴팩트 툴바/오버레이, 인스펙터 접기 | `Scene3DStage.tsx:173-183`, `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:376`·`:405-419`, `packages/extension/entrypoints/layer-3d-window/style.css`, `CameraControls.tsx`, `LayerInspectorPanel.tsx` | `pnpm --filter @csspicker/extension test -- DetachedLayer3DApp CameraControls LayerInspectorPanel` | `git checkout -- packages/extension/entrypoints/layer-3d-window packages/extension/components/layer-3d` |
| 7 | E2E 갱신(FR-08): `layer-3d-planes.spec.ts`(`:64`, `:140`) 레이아웃·텍스처 단언 추가(AC-03·AC-05·AC-06·AC-07), 셀렉터 `[data-scene-root]`·`iframe[data-clone-stage]` 보존 | `e2e/tests/ui/layer-3d-planes.spec.ts` | `pnpm test:e2e -- layer-3d-planes` | `git checkout -- e2e/tests/ui` |
| 8 | 전체 검증(§4 DoD) + 브라우저 검증 | 저장소 전체 | §4 명령 전부 exit 0 | 실패 Step으로 회귀 |

## 3. Intent 태스크 매핑
- intent `## 작업`은 `T-01 [P2] (착수 시 분해 예정)` 1건뿐이므로 Step 1~8을 T-01 하위로 매핑한다(intent.md는 수정하지 않음). 착수(active 전이) 시 아래 하위 분해를 제안한다.

| Intent 태스크 | 제안 하위 분해 | Step | 산출(spec) |
| :--- | :--- | :--- | :--- |
| T-01 [P2] | T-01a 캡처 재현·원인 확정 | 1 | FR-01, AC-01 |
| T-01 [P2] | T-01b 원인별 대책·배지 | 2~3 | FR-02, FR-03, AC-02 |
| T-01 [P2] | T-01c 텍스처 판 렌더·크롭 | 4~5 | FR-04~FR-06, AC-03, AC-04 |
| T-01 [P2] | T-01d 주 영역 레이아웃 | 6 | FR-07, AC-05, AC-06 |
| T-01 [P2] | T-01e E2E·전체 검증 | 7~8 | FR-08, FR-09, AC-07~AC-10 |

- 인계 지시(intent): 첫 행동은 Step 1(③ 캡처 실패 재현·원인 확정). 본 intent 완료 후 INT-20261209-165954(그룹 3, 다중 모니터 위치 복원)로 진행.

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음
- 정적·단위(단일 패키지 수정, 루트 `AGENTS.md` §4-7):
  - `pnpm --filter @csspicker/extension test` (= `vitest run`) exit 0
  - `pnpm --filter @csspicker/extension typecheck` (= `wxt prepare && tsc --noEmit`) exit 0
  - `pnpm --filter @csspicker/extension build` (= `wxt build && node scripts/verify-manifest.mjs`) exit 0 — 권한 정확히 4개(`sidePanel`,`activeTab`,`debugger`,`storage`)
  - shared 변경 발생 시에만: `pnpm test`·`pnpm typecheck` 전체
- 불변 확인: `git diff --stat main -- packages/shared` 0건(AC-09), `rg -n "FULL_PAGE_MAX_NODES = 250|MAX_PLANES: 250" packages/extension/lib/layer-3d` 2건 유지, storage.set 기준선 3건 불변(AC-08)
- e2e: `pnpm test:e2e -- layer-3d-planes` 및 Step 1 신규 캡처 재현 시나리오 통과
- 브라우저 검증(F-E, Tier 3): `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright) 순 폴백. 확인: 별도 창 포커스 상태 캡처 결과(텍스처 또는 원인 배지), 텍스처 판 층 분리, 1120×760 창에서 스테이지 높이 ≥ 60%(AC-05), 콘솔 에러 0건. 환경: 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html).
- 정합성: `zAgent-conformance-reviewer` 2-pass(1차 순방향 → 2차 반증), `PASS`/근거 있는 `PASS_WITH_NOTES`만 완료.

## 5. 리스크 · 파급
- 문제·영향(intent): 외곽선 박스·기울어진 라벨만 보여 레이어 구분 불가, 3D 영역 약 1/3, 컨트롤 과대, 별도 창 포커스 시 캡처 실패 의심 → 3D 레이어 뷰 사용자 가독성 저하.
- 불변 제약(intent `## 제약`): 권한 4개 `["sidePanel","activeTab","debugger","storage"]`(tabs·windows 추가 금지, `packages/extension/scripts/verify-manifest.mjs` 정확히 4개 검사), 메모리 전용·storage는 창 bounds 4필드(left/top/width/height, `packages/extension/lib/layer-3d/window-bounds.ts:109` 단일 쓰기), sender.id·tabId 바인딩(`packages/extension/lib/background/detached-window.ts:139-166`, `packages/extension/lib/messages/background-router.ts:226-245`) diff 0건, AGENTS.md §4, shared 변경 시 §6.1.7 선갱신.
- 결정(D-01~D-04, D-S1~D-S3): Overlay·SidePanel 3D 재도입 금지, 층 쌓기(D-02) 채택·구조 뷰 기각, ③·④ 묶음 진행, maxNodes = 250 유지, shared 무변경.
- 범위 밖·전제: SidePanel 3D·Overlay 제거(INT-20261209-165952, `9fa42d6` 완료), 다중 모니터 위치 복원(INT-20261209-165954). 전제 — 캡처 실패 원인은 Step 1에서 확정 후 Step 2 이하 진행.
- 기각 접근(⑧): z-index·쌓임 맥락 구조 뷰, WebGL 전환, 권한 추가(`<all_urls>`·tabs·windows).
- 미확정(⑩): spec §10 Q1(텍스처 소스 우선순위) — 확정 전 Step 4·5 착수 금지. 캡처 원인(A-01)은 Step 1 실측으로 확정.
- 리스크: R-01 activeTab 근본 원인 시 완전 해결 불가(안내·복제 1차화로 완화) / R-02 판별 iframe 분리 성능 / R-03 E2E 셀렉터 회귀 / R-04 크롭 메모리 누수 — 상세 spec §9.
- 파급: extension 패키지 한정(daemon·mcp-server·shared 무영향).

## 6. 실행 흐름
```mermaid
flowchart TD
  S1[Step 1 캡처 재현·원인 확정 E2E] --> S2[Step 2 원인별 대책]
  S2 --> S3[Step 3 원인 코드별 배지]
  S3 --> Q{spec §10 Q1 확정?}
  Q -->|확정| S4[Step 4 텍스처 판 렌더]
  Q -->|미확정| W[대기 HITL]
  W --> Q
  S4 --> S5[Step 5 스크린샷 크롭 텍스처]
  S5 --> S6[Step 6 주 영역 레이아웃]
  S6 --> S7[Step 7 E2E 갱신]
  S7 --> S8[Step 8 전체 검증 DoD]
  S8 -->|실패| S4
  S8 -->|통과| R[conformance 2-pass → 완료 보고]
  R --> N[다음: INT-20261209-165954]
```
