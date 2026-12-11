# Result: 사이드패널 미리보기 Light/Dark 배경·Desktop/Mobile 390 뷰포트 토글
- Intent: [INT-20261210-222227](intent.md) | 완료일: 2026-12-11 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 탭별 `chrome.debugger` attach 관리자(`attachment-manager.ts`)를 신설하고 hover-pin(`chrome-debugger.ts`)을 관리자 경유로 전환해 attach를 공유하며, 에뮬레이션 서비스(`preview-emulation.ts`)가 `Emulation.setEmulatedMedia`(prefers-color-scheme)·`setDeviceMetricsOverride`(390) 적용·해제를 담당한다.
- `SET_PREVIEW_EMULATION`·`PREVIEW_EMULATION_RESULT` 메시지·파서와 SW 라우팅(발신자·허용 탭 검증, 결과 broadcast, 탭 제거·외부 detach 정리)을 추가하고, 사이드패널에 `PreviewEmulationToggle`(Light/Dark·Desktop/Mobile 390, 낙관적 표시·실패 원복·한글 오류 1줄)을 배치했다.
- 검증: extension test 134 files/1092·typecheck·build·lint·format:check exit 0, AC-01~AC-10 Pass, AC-11(수동 브라우저) 미수행 — 사용자 승인으로 done 전이.

## 변경 산출물
구현 커밋 `d668142` 중 코드 19개 파일(소스 11·테스트 8, +1651/−87). `packages/shared`·`wxt.config.ts`·`scripts/` 변경 0건.

| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/debugger/attachment-manager.ts` | 신규 | 탭별 클라이언트 집합 acquire/release, 첫 attach·마지막 detach, `onDetach` 단일 수신 분배 |
| `packages/extension/lib/debugger/attachment-manager.test.ts` | 신규 | attach 관리자 단위 테스트 |
| `packages/extension/lib/debugger/chrome-api.ts` | 신규 | `chrome.debugger` 공용 타입·오류 분류(hover-pin·에뮬레이션 공유, hover-pin이 재export) |
| `packages/extension/lib/debugger/preview-emulation.ts` | 신규 | 탭별 `colorScheme`·`viewport` 상태, 에뮬레이션 적용·clear, 전부 해제 시 release |
| `packages/extension/lib/debugger/preview-emulation.test.ts` | 신규 | 에뮬레이션 서비스 단위 테스트 |
| `packages/extension/lib/hover-pin/chrome-debugger.ts` | 수정 | 관리자 경유 전환, 무조건 detach 제거·외부 detach 폴백 보존 |
| `packages/extension/lib/hover-pin/chrome-debugger.test.ts` | 수정 | 관리자 경유 동작 반영 |
| `packages/extension/lib/messages/types.ts` | 수정 | `SET_PREVIEW_EMULATION`·`PREVIEW_EMULATION_RESULT` 타입 |
| `packages/extension/lib/messages/schemas.ts` | 수정 | `parseSetPreviewEmulation`·`parsePreviewEmulationResult` |
| `packages/extension/lib/messages/schemas.test.ts` | 수정 | 파서 테스트 |
| `packages/extension/lib/messages/background-router.ts` | 수정 | 발신자·탭 검증 후 서비스 호출, 결과 SW 직접 broadcast, 수명주기 정리 |
| `packages/extension/lib/messages/background-router.test.ts` | 수정 | 라우팅·수명주기 테스트 |
| `packages/extension/lib/background/feature-router.ts` | 수정 | 라우터 deps에 `previewEmulation` 서비스 전달 |
| `packages/extension/lib/background/feature-router.test.ts` | 수정 | 라우팅 테스트 |
| `packages/extension/entrypoints/background.ts` | 수정 | attach 관리자·에뮬레이션 서비스 배선 |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | 토글 배치·결과 수신·낙관적 표시/원복 |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | 사이드패널 토글 연동 테스트 |
| `packages/extension/components/PreviewEmulationToggle.tsx` | 신규 | Light/Dark·Desktop/Mobile 390 2그룹 토글 |
| `packages/extension/components/PreviewEmulationToggle.test.tsx` | 신규 | 토글 컴포넌트 테스트 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 판정 — [plan.md](plan.md) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`(Tier 2, 순차 실행): `pnpm --filter @csspicker/extension typecheck` exit 0, `pnpm lint` exit 0, `pnpm format:check` exit 0, `packages/shared`·`wxt.config.ts`·`scripts/` diff 0건 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` exit 0 → 134 files / 1092 tests, AC-01~AC-10 Pass |
| 브라우저 검증(ego→Aside→Playwright) | Pass(회귀) / AC-11 미수행 | `pnpm --filter @csspicker/extension build` exit 0(verify-manifest ok, 권한 `sidePanel`·`activeTab`·`debugger`·`storage`), 빌드 후 E2E `edit-plain-controls`·`hover-portal` 2 passed. 222227 전용 E2E 없음(spec §9 R-05: Playwright CDP 점유 충돌). AC-11 미수행(사유: spec §9 R-05 자동화 불가, plan §4 "미수행 시 사유 기록" 허용 — 사용자 승인으로 done 전이) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 비대상 — `[배포·계약 자산 경로]` 변경 없음) | 해당 없음 |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 ①·③ 미충족(변경 파일 >3, FR 9건·AC 11건) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 비차단 근거: 동작 결함 0건, NOTE는 테스트 보강 권고·spec 문구 편차뿐. 편차: spec §6.1 "결과 타입은 `TO_SIDEPANEL_TYPES`로 브로드캐스트" ↔ 실물은 SW 직접 broadcast(`TO_SIDEPANEL_TYPES`는 content→SidePanel 중계 화이트리스트라 문구대로면 위조 경로 발생) — 의도(사이드패널 통지)는 충족 |

## 잔여 리스크 및 후속
- 후속 intent 후보: AC-05 비허용 탭 거부·apply 성공 broadcast payload 직접 테스트 추가; attach release↔acquire 경합 시 `cdp-conflict` 오분류 가능성; 다중 창에서 `tabs.onActivated` windowId 미필터; AC-11 수동 확인.
- 알려진 제약: 실제 Chrome에서 네비게이션 후 에뮬레이션 유지(spec §9 A-02)·hover-pin과 에뮬레이션 동시 사용(chrome.debugger 경로) 미실측 — 릴리스 전 수동 확인 권고(Dark/Light, Mobile 390/Desktop 전환·원복, hover-pin 동시 사용, DevTools 열린 상태 오류 1줄, 네비게이션 후 유지) / 롤백: `git revert d6681422db2bde19781228e336869524b6a746ae`(동일 커밋에 다른 intent 문서 포함 — 코드 경로만 선택 원복 권장)
- 참고: 앞선 E2E pick 실패는 빌드·E2E 동시 실행으로 산출물이 덮어써진 정황이며, 순차 재실행에서 6종 15건 통과 — 코드 회귀 아님.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미운영) · 커밋: `d6681422db2bde19781228e336869524b6a746ae` (코드 19 files, +1651/−87)
