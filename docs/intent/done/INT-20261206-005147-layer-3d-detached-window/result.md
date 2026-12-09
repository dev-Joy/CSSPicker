# Result: 3D 레이어 뷰 별도 데스크탑 창 모드
- Intent: [INT-20261206-005147](intent.md) | 완료일: 2026-12-09 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 3D 레이어 뷰를 별도 창(`chrome.windows.create` popup)으로 열 수 있게 했다. shared `ViewerContainerModeSchema`에 `'window'`를 추가하고 background 창 레지스트리·캡처 가드, `entrypoints/layer-3d-window` 진입점, SidePanel 연동을 구현했다.
- 커밋 `feature/INT-20261206-005147-layer-3d-detached-window` @ `d19919d`(52 files, +4160/−102). main 미머지(원본 체크아웃의 병렬 작업 `INT-20261208-232345` 커밋 후 머지 예정).
- Tier 3 전수 검증 exit 0, Playwright 브라우저 S1~S5 통과(콘솔 에러 0). 정합성 게이트 `필수(하드)`: 2-pass → 수정 1회 → 재판정 1회 PASS_WITH_NOTES.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 계약 문서 §6.1.7에 `'window'` 컨테이너 모드 선갱신 |
| `packages/shared/src/schemas/layer-3d.ts` (+test) | 수정 | `ViewerContainerModeSchema`에 `'window'` 추가 |
| `packages/extension/lib/background/detached-window.ts`·`detached-window-registry.ts` (+test) | 신규 | 별도 창 레지스트리·OPEN/FOCUS/CLOSE/QUERY, `sender.id`·`tabId` 바인딩 검증, 캡처 활성 탭 가드(`TARGET_TAB_NOT_ACTIVE`)·`activeTab` 소멸 분류(`ACTIVE_TAB_PERMISSION_EXPIRED`) |
| `packages/extension/entrypoints/background.ts`·`lib/background/message-router.ts`·`feature-router.ts`·`lib/messages/*` (+test) | 수정 | 메시지 라우팅·스키마 확장, SW 콜드 스타트 `whenReady` 대기 |
| `packages/extension/entrypoints/layer-3d-window/` (`DetachedLayer3DApp.tsx`·`main.tsx`·`index.html`·`style.css`, +test) | 신규 | 3D 스테이지·상태 배너·Pick 재캡처·편집 SidePanel 위임 |
| `packages/extension/entrypoints/sidepanel/App.tsx`·`provider-bridges.ts` (+test) | 수정 | 별도 창 버튼·플레이스홀더, 호스트 창 `windowId` 기준 `onActivated` 필터, window 모드 스냅샷 구독 생략, focus/visibility 재QUERY 복귀 |
| `packages/extension/entrypoints/content.ts`·`lib/layer-3d/direct-transport.ts` (+test) | 수정 | content 수명 감지 Port(`csspicker-layer3d:`)·Port `sender.id` 검증, 기존 `INT-20261206-005146` direct-transport 재사용 |
| `packages/extension/lib/layer-3d/window-bounds.ts` (+test) | 신규 | 창 위치·크기 4필드만 storage 저장·경계 클램핑 |
| `packages/extension/lib/layer-3d/detached-window-status.ts`·`active-view.ts`·`capture-sequence.ts`·`controller.ts`·`overlay-sync.ts`, `components/layer-3d/*`, `lib/chrome/api.ts` (+test) | 신규/수정 | 별도 창 상태·활성 뷰·캡처 시퀀스·카메라 컨트롤 보조 변경 |
| `packages/extension/scripts/verify-manifest.mjs` (+test) | 수정 | manifest 권한 정확히 4개 검사 |
| `docs/intent/INDEX.md`, 본 intent `intent.md`·`spec.md`·`plan.md` | 수정 | planned → active 전이·문서 동기화 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) Step 1~7 |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm typecheck:e2e`·`pnpm build` exit 0 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm test` exit 0(extension 781, shared 160, daemon 508, mcp-server 45), `pnpm test:e2e:core` exit 0(31/31) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright: S1 창 열기·S2 재클릭 창 1개·S3 popup 포커스 중 Pick/`activeTabId` 불변·S4 대상 탭 닫힘 배너·S5 Pick 시 별도 창 재캡처 통과, 콘솔 에러 0. 한계: 사이드패널은 일반 탭으로 열어 검증(기존 E2E 방식), bounds 복원은 단위 테스트로만 |
| 전역 배포(sync/Status)·인코딩 | Pass | manifest permissions 정확히 `[sidePanel, activeTab, debugger, storage]`; 인코딩 52파일 이상 0. 전역 sync 해당 없음(zAgentSet 배포 자산 미변경) |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(shared)·배포 스크립트(`verify-manifest`), ④ 보안 / 방식: 2-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 3호). 수정 루프 1/3회 사용 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1차·2차 FAIL(D1 SW 콜드 스타트 이벤트 처리, D2 window 모드 Pick 미반영, 컨벤션 #5 헬퍼 중복, #9 문서 동기화) → 수정 1회 → 재판정 1회 PASS_WITH_NOTES. 비차단 NOTE: N1 별도 창은 `PICK_RESULT` 즉시 재캡처(SidePanel 거부 Pick에도 1회 캡처), N2 SidePanel `screen.avail` 수집기와 `parseWorkArea` 일부 중복(생산자/검증자 역할 상이), N3 workArea 100000 상한 직접 테스트 없음; D4 dev StrictMode `initialViewState` 소비(프로덕션 무관), D5 SW 재기동 후 `targetOrigin` 부재(Port 단절 배너로 보완) |

## 잔여 리스크 및 후속
- 후속 intent 후보: D3 다중 모니터 창 위치 복원 정책(후속 intent 이관, 사용자 결정); 새 intent — SidePanel 3D 제거·Overlay 모드 제거·별도 창 전용화·별도 창 캡처 안정성 확인·3D 뷰를 실제 화면 층 쌓기(Firefox/Edge 3D View 유사) 형태로 재설계(사용자 결정).
- 알려진 제약: spec §6.4 신규 스냅샷 프로토콜은 미구현(기존 `INT-20261206-005146` direct-transport와 중복이라 재사용); 사용자 결정 — `onActivated` 필터는 SidePanel 호스트 창 기준; 비차단 NOTE N1~N3·D4·D5 잔존. / 롤백: `git revert d19919d`(main 머지 전이면 브랜치 폐기).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `d19919d`(브랜치 `feature/INT-20261206-005147-layer-3d-detached-window`, main 미머지)
