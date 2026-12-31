# Result: 변경 대기열 초안 단건 전송 및 체크박스 기반 선택 전송
- Intent: [INT-20261231-135323](intent.md) | 완료일: 2026-12-31 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `packages/embed`의 `edit-store`(선택 상태 `unselectedDraftIds`, `dom_move` 선행 순서 차단 셀렉터·연쇄 해제 리듀서, 파생 초안 수집 셀렉터, 부분 전송 `targetIds`) 및 `effects.ts`·`use-panel-actions.ts`(`collectKeepMoveIds`·`sendRekeys`·`revertTextPreview`·`verification.prepare/rememberSent`·전송 후 패널 닫기)를 구현했다.
- `QueueItemRow.tsx`·`BatchQueue.tsx`·`EditPanel.tsx`·`InspectorPanel.tsx`·`ui-terms.ts`에 `draft` 행 체크박스, 전체 선택/해제 토글, `선택한 N건 전송`(`선택한 N건 적용`), `이 항목만 전송`(행 단건 / 편집 패널 요소+파생 초안), 비활성화 사유 표시를 연동하고 기존 단위·E2E 테스트 라벨을 동기화했다.
- `packages/shared`·`packages/daemon`·`packages/mcp-server`는 무수정이며, 대상 테스트 8파일 394건·타입체크·768KiB 번들 빌드·E2E 타입체크·린트·변경 파일 포맷 체크가 모두 통과했고 `zAgent-conformance-reviewer` 1-pass 판정은 `PASS_WITH_NOTES`다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/edit-store/types.ts` | 수정 | `EditState.unselectedDraftIds` 및 `draft/toggleSelect`·`draft/selectAll` 액션 추가 |
| `packages/embed/lib/edit-store/selectors.ts` | 수정 | `selectDomMoveOrderBlockReason`·`selectDraftCheckBlockReason`·`selectSingleSendBlockReason`·`isDraftSelected`·`selectSelectedSendable`·`selectItemWithDerivedDrafts` 추가 |
| `packages/embed/lib/edit-store/reducer.ts` | 수정 | 선택 토글(같은 부모 후속 `dom_move` 연쇄 해제)·전체 선택·상태 정리 리듀서 구현 |
| `packages/embed/lib/edit-store/effects.ts` | 수정 | `sendPending(tabId?, targetIds?)` 부분 전송 및 `collectKeepMoveIds`·`sendRekeys` 정합성 고정 |
| `packages/embed/lib/edit-store/store-context.ts` | 수정 | 컨텍스트 타입에 `toggleDraftSelected`·`selectAllDrafts`·확장 `sendPending` 노출 |
| `packages/embed/lib/edit-store/provider.tsx` | 수정 | 선택 액션 및 부분 전송 `sendPending` 프로바이더 연결 |
| `packages/embed/embed/inspector-panel/use-panel-actions.ts` | 수정 | `handleSend(targetIds?)`·`verification`·조건부 `revertTextPreview`/`textRequest.clearState`·전송 후 패널 닫기(`setSelectedId(null)`) 정합화 |
| `packages/embed/lib/ui-terms.ts` | 수정 | `sendSingle: '이 항목만 전송'` 및 `sendSelected` 라벨 헬퍼 추가 |
| `packages/embed/components/QueueItemRow.tsx` | 수정 | `draft` 행 체크박스, `이 항목만 전송` 버튼, 비활성화 및 차단 사유 표시 추가 |
| `packages/embed/components/BatchQueue.tsx` | 수정 | 헤더 전체 선택/해제 토글, `선택한 N건 전송`(`선택한 N건 적용`), 행별 선택·단건 전송 props 연동 |
| `packages/embed/components/EditPanel.tsx` | 수정 | 하단 버튼 기본 라벨 `이 항목만 전송` 및 파생 초안 포함 차단 사유 반영 |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | `<EditPanel>` 요소+파생 전송, `<BatchQueue>` 선택·행 단건 전송 및 안내 문구 연동 |
| `packages/embed/lib/edit-store/selectors.test.ts` | 수정 | 선택·차단 사유·`dom_move` 순서 의존성·파생 초안 수집 단위 테스트 추가 |
| `packages/embed/lib/edit-store/reducer.test.ts` | 수정 | 선택 토글·연쇄 해제·전체 선택·정리 리듀서 단위 테스트 추가 |
| `packages/embed/lib/edit-store/effects.test.ts` | 수정 | 부분 전송 `targetIds` 및 `collectKeepMoveIds`·`sendRekeys` 보존 테스트 추가 |
| `packages/embed/components/QueueItemRow.test.tsx` | 수정 | 체크박스·미리보기 독립·비활성화 사유·행 단건 전송 테스트 추가 |
| `packages/embed/components/BatchQueue.test.tsx` | 수정 | 전체 선택/해제·`선택한 N건 전송`·`dom_move` 차단·라벨 동기화 테스트 추가 |
| `packages/embed/components/EditPanel.test.tsx` | 수정 | `이 항목만 전송` 기본 라벨·파생 초안 차단 사유 테스트 추가 및 기존 라벨 동기화 |
| `packages/embed/embed/InspectorPanel.test.tsx` | 수정 | 편집 패널 요소+파생 전송, 대기열 단건·선택 전송, 미선택 유지·패널 닫기 통합 테스트 추가 |
| `packages/embed/embed/layout-confirm.test.tsx` | 수정 | 버튼 라벨 변경 동기화 |
| `packages/embed/embed/text-change.test.tsx` | 수정 | 버튼 라벨 변경 동기화 |
| `packages/embed/embed/testing/state-panel.tsx` | 수정 | 테스트 패널 버튼 라벨 동기화 |
| `e2e/support/ui.ts` | 수정 | E2E 전송 버튼 라벨 헬퍼 동기화 |
| `e2e/support/inspector.ts` | 수정 | E2E 인스펙터 전송 버튼 라벨 헬퍼 동기화 |
| `e2e/tests/ui/applied-verification.spec.ts` | 수정 | E2E 전송 버튼 라벨 동기화 |
| `e2e/tests/ui/panel-keyboard.spec.ts` | 수정 | E2E 전송 버튼 라벨 동기화 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계·`spec.md`·`plan.md` 기반 5단계 구현 완료 |
| 정적 분석·린트 | Pass | `pnpm --filter @csspicker/embed typecheck` (`exit 0`), `pnpm typecheck:e2e` (`exit 0`), `pnpm lint` (`exit 0`, `0 errors`, 변경 파일 린트 경고 0건, `verify-invariants` 19/19 OK, `verify-docs` 0건), `pnpm exec oxfmt --check <변경된 7개 파일>` (`exit 0`; 전체 `pnpm format:check`는 본 diff 무관 기존 파일 31건으로 `exit 1`) |
| 단위·통합 테스트 | Pass (대상 394/394; 전체 2182/2183, 기준선 무관 1건) | `pnpm --filter @csspicker/embed exec vitest run lib/edit-store/selectors.test.ts lib/edit-store/reducer.test.ts lib/edit-store/effects.test.ts components/QueueItemRow.test.tsx components/BatchQueue.test.tsx components/EditPanel.test.tsx embed/InspectorPanel.test.tsx embed/layout-confirm.test.tsx` (`exit 0`, 8/8 파일 394/394 통과; 린트 정리 후 `InspectorPanel.test.tsx` 53/53 통과); `pnpm --filter @csspicker/embed test` (`exit 1`, 148/149 파일 2182/2183 통과 — 유일 실패 1건은 본 diff 무관 기존 커밋 `8d9672d6` 유래 `lib/style-request/collect-preview-context.test.ts:84`) |
| 브라우저 검증(Playwright) | 미수행(타입체크만 완료) | `pnpm typecheck:e2e` (`exit 0`); Playwright 런타임 E2E 실실행 미수행 |
| 배포·인코딩 검증 | Pass | `pnpm --filter @csspicker/embed build` (`exit 0`, `inspector.iife.js` 699,256 bytes ≈ 682.87 KiB < 768 KiB), `packages/shared`·`daemon`·`mcp-server` 0수정, UTF-8 No BOM·CR 0건·`.bak` 0건 |
| 정합성 게이트 | 게이트: 권장(조건부) / 근거: packages/embed 내 다중 파일 상태·이펙트·UI 동작 변경(edit-store·use-panel-actions·QueueItemRow·BatchQueue·EditPanel·InspectorPanel) / 방식: 1-pass / 미검증: Playwright 런타임 E2E 실실행(타입체크만 완료) 및 저장소 기존 실패 2건(본 diff 무관) | 오케스트레이터 게이트 판정 기록(`§A` 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1-pass 정합성 검토 통과(무결성 `#14` 충족) |

### 수용 기준 (AC-n) 검증 매핑
| AC | 충족 여부 | 증거 (실행 명령 · 결과) |
| :--- | :--- | :--- |
| AC-1 | 충족 (PASS) | `types.ts:157-158,169`, `reducer.ts:521-536`, `QueueItemRow.tsx:139-140,162-174,389-402` · `vitest run` (`selectors.test.ts:159`, `reducer.test.ts:1084`, `QueueItemRow.test.tsx:464` → `exit 0`) |
| AC-2 | 충족 (PASS) | `selectors.ts:47-74,121-125`, `QueueItemRow.tsx:142-143,167-171,382-397`, `reducer.ts:612-617` · `vitest run` (`selectors.test.ts:159`, `QueueItemRow.test.tsx:519` → `exit 0`) |
| AC-3 | 충족 (PASS) | `selectors.ts:40-44,88-119`, `reducer.ts:557-598,847`, `BatchQueue.tsx:212-222` · `vitest run` (`selectors.test.ts:236`, `reducer.test.ts:1138`, `BatchQueue.test.tsx:436` → `exit 0`) |
| AC-4 | 충족 (PASS) | `ui-terms.ts:12,17-18`, `BatchQueue.tsx:98-127,162-189`, `InspectorPanel.tsx:721-731`, `provider.tsx:203-224` · `vitest run` (`BatchQueue.test.tsx:374`, `InspectorPanel.test.tsx:2538` → `exit 0`) |
| AC-5 | 충족 (PASS) | `QueueItemRow.tsx:389-402`, `InspectorPanel.tsx:732` · `vitest run` (`QueueItemRow.test.tsx:464`, `InspectorPanel.test.tsx:2474` → `exit 0`) |
| AC-6 | 충족 (PASS) | `selectors.ts:154-164`, `EditPanel.tsx:99-100,130-137,162-177,348-364`, `InspectorPanel.tsx:460-476,675-678` · `vitest run` (`EditPanel.test.tsx:855`, `InspectorPanel.test.tsx:2434` → `exit 0`) |
| AC-7 | 충족 (PASS) | `effects.ts:107-149,302-322`, `use-panel-actions.ts:340-427` · `vitest run` (`effects.test.ts:637`, `InspectorPanel.test.tsx:2434,2474,2538` → `exit 0`) |
| AC-8 | 충족 (PASS_WITH_NOTES) | `pnpm --filter @csspicker/embed typecheck` (`exit 0`), `pnpm --filter @csspicker/embed build` (`exit 0`, 682.87 KiB < 768 KiB), `pnpm typecheck:e2e` (`exit 0`), `pnpm lint` (`exit 0`), 변경 7파일 `oxfmt --check` (`exit 0`); 패키지 경계 무결(기존 기준선 무관 실패 2건 분리 기록) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 본 diff와 무관한 기존 기준선 실패 2건(`lib/style-request/collect-preview-context.test.ts:84` 커밋 `8d9672d6` 유래 실패 및 기존 파일 31건 `pnpm format:check` 위반) 별도 정리 및 Playwright 런타임 E2E 실실행 검증.
- 알려진 제약: Playwright 런타임 E2E는 타입체크(`pnpm typecheck:e2e`)만 완료되었고 실브라우저 실행은 미수행 상태 / 롤백: `git checkout -- packages/embed/ e2e/`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `- (승인 대기 — done 전이 또는 커밋 시 기록)` · 커밋/PR: `- (미확정)`
