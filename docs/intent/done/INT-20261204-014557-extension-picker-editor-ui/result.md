# Result: CSSPicker Extension UI·편집 — 2D Pick·프리뷰 엔진·엣지케이스 UX·편집 Diff·3D 레이어 뷰
- Intent: [INT-20261204-014557](intent.md) | 완료일: 2026-12-05 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- T-02~T-08 전체를 완료했다: 2D Pick·Shadow DOM 하이라이트·Breadcrumb(`componentChain`)·`scope` UI·프리뷰 엔진(`Map<changeId, { cssRule, enabled }>`)·A1~A4·A6·편집 Diff/단위/Raw CSS/메모/`instanceCount`·3D 레이어 뷰(Subtree Focus·`captureVisibleTab` 베이스·래퍼 접기·카메라 프리셋·Billboard·dirty 재캡처·Portal Z-그룹·SidePanel 분할/Overlay 확대).
- 변경은 `packages/extension` 신규 ② 모듈(`lib/`)·`components/`·엔트리 마운트와 `docs/intent` 문서에 한정했고, `packages/shared`·`packages/daemon`·`packages/mcp-server`·`wxt.config.ts`·루트 설정은 무변경이다(계약 재정의 0건).
- 검증: 루트 `pnpm lint`/`typecheck`/`test`/`build` Exit 0(shared 13/103 · daemon 40/352 · extension 87/532 · mcp 7/34), `[verify-manifest] ok`, 인코딩 BOM 0·CR 0, 정합성 게이트 `필수(하드)` 2-pass 최종 `PASS_WITH_NOTES`(요구 위반 0).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/messages/` | 신규 | 타입드 메시지 스키마·`content`/`background` 라우터·Main↔Isolated 브리지·설치 런타임 |
| `packages/extension/lib/preview/` | 신규 | 단일 Unlayered `<style id="__csspicker_preview__">` Map 프리뷰 엔진·규칙 직렬화·대상 셀렉터 |
| `packages/extension/lib/edit-store/` | 신규 | 배치 초안 상태 머신·reducer/selectors/effects·daemon adapter·3D 레이어 편집 선택 연계 |
| `packages/extension/lib/diff/` | 신규 | 변경 속성 Diff(`changes`)·`px / rem / % / auto` 단위·Raw CSS 경계·디자인 토큰 힌트 |
| `packages/extension/lib/hover-pin/` | 신규 | `:hover` 고정 `stylesheet-clone` 기본·`chrome.debugger` 옵션·실패 폴백 모드 |
| `packages/extension/lib/main-world/` | 신규 | Fiber 트리·Portal 체인(`portalGroupId`)·slot 셀렉터·`cssVariables`·`instanceCount`·3D 스냅샷 수집 |
| `packages/extension/lib/layer-3d/` | 신규 | CSS 3D scene math·스냅샷·캡처 시퀀스·래퍼 그루퍼·뷰 상태·Overlay 동기화 |
| `packages/extension/lib/overlay/` | 신규 | Shadow DOM 오버레이 호스트·2D 하이라이트·Pick 가드·Overlay 스테이지 |
| `packages/extension/lib/{pick,fiber,fingerprint,selector,style,pairing,daemon-client,chrome,bridge,background}/` | 신규 | Pick 실행·Fiber 해석/`_debugStack` 파싱·슬롯 셀렉터·스타일 시스템 감지·자동 페어링·연결/재동기화·탭 활동·기능 라우터 |
| `packages/extension/components/` | 신규 | Breadcrumb·PickToolbar·ScopeSelector·EditPanel·DeclarationRow·BatchQueue·QueueItemRow·InstanceImpactBadge·UnitSelect·RawCssInput·NoteInput·HoverPinToggle·PairingBanner·ConnectionStatus·StatusBadge |
| `packages/extension/components/layer-3d/` | 신규 | Scene3DStage·LayerInspectorPanel·CameraControls·BillboardLabel |
| `packages/extension/entrypoints/` | 수정 | `sidepanel/{App,main}`·`content`·`main-world.content`·`background`·`pair.content` 마운트 |
| `docs/intent/` | 수정/이동 | intent·spec·plan·result·`INDEX.md` 완료 전이 |

- 무변경: `packages/shared`·`packages/daemon`·`packages/mcp-server`·`packages/extension/wxt.config.ts`(권한·manifest) · 루트 `package.json`/`tsconfig`/린트·포맷 설정.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | plan §1 Tier 3 산정·§2 Step 1~8, §5 리스크·파급 |
| 정적 분석·린트 | Pass | 루트 `pnpm lint` Exit 0, `pnpm typecheck` Exit 0, `[verify-manifest] ok` (`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `pnpm test` Exit 0 — shared 13/103 · daemon 40/352 · extension 87/532 · mcp 7/34 (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: AC-10 허용 조항 — ③ Fixture·실데몬 부재로 빌드 Extension 로드 대상 없음) | `zAgent-code-tester` 보고 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님 — 저장소 내 `packages/extension` 변경, zAgentSet 배포 0건) / Pass(인코딩 BOM 0·CR 0) | 오케스트레이터 실행 로그 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3, ④ 보안·자격증명(필수 `debugger` 기반 `chrome.debugger` attach/detach 수명 관리, 페어링 토큰 비노출, `captureVisibleTab` 데이터 URL 처리) / 방식: 2-pass / 미검증: AC-10 실브라우저 E2E(③ Fixture·데몬 부재 — AC-10 허용 조항) — 잔여 리스크: 실브라우저 로드·Pick·프리뷰 구간은 ③ E2E 하네스에서 재확인 필요 | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (1차 `PASS_WITH_NOTES` → 2차 `PASS_WITH_NOTES`, 요구 위반 0) | 판정 리포트 2건 |

## 잔여 리스크 및 후속
- 후속 intent 후보: ③ `INT-20261204-014558`에서 Fixture·Playwright 실브라우저 E2E(빌드 Extension 로드·페어링·Pick·프리뷰·콘솔 에러 0)로 미검증 구간을 종결한다.
- 알려진 제약: 브라우저 E2E 미수행, ① 실데몬/포트 프로브·`definitionLocation` 미연동, React 19 `_debugStack` 청크 분할 과소 집계, 3D `slotSelector` point 의존, `:hover` 다중 인스턴스 미지원, ① capture 오류 세분 미전달, `App.test`는 fake browser 사용 / 롤백: `git revert 90663a3..2f3a2dd` 후 `pnpm install && pnpm build`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋/PR: `2f3a2dd`, `fde30cf`, `4061916`, `6e8ef08`, `f0500b8`, `20e0cee`, `b05113a`, `0ba8d70`, `15cc6c8`, `8f74ffc`, `e58ff02`, `dc8af95`, `bdd564c`, `f8ead64`, `a8ad48b`, `90663a3` (최종 커밋은 후속)
