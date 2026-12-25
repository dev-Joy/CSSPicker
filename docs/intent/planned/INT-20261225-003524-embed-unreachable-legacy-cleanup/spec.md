# Spec: embed 미도달 레거시 코드 정리
- Intent: [INT-20261225-003524](intent.md) | Status: planned | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:42:12+09:00

## 1. 개요
- **원 요구 및 출처**: `[P1] packages/embed IIFE 번들 99.8% 포화(562,057/563,200B) 해소 및 미도달 Chrome Extension 레거시 코드 20파일(2,060줄) 정리·번들 경량화 — packages/embed/scripts/build-embed.mjs, lib/messages/schemas.ts (2026-12-24 종합 진단)` (출처: `IDEA-20261224-114758`).
- **배경 및 문제**: `done/INT-20261216-174850`(커밋 `c8595e9`)이 `packages/extension`을 삭제한 뒤에도 `packages/embed`에 `embed/main.ts`에서 도달하지 않는 프로덕션 소스 20파일(2,060줄, 전체 프로덕션 155파일 중 도달 135·미도달 20)과 이를 import하는 테스트 18파일(2,882줄)이 남아 유지·검증 비용을 유발한다.
- **확정 범위 요약**:
  - `D-01`: 번들 포화 해소는 `INT-20261224-223231`(커밋 `ab96c68`)로 완료되어 제외한다(`D-01` 기재 당시 `565,211B` / 상한 `583,680B`, 여유 `18,469B`, `96.8%`; 현 기준 HEAD `0679905` 실측 `packages/embed/dist/inspector.iife.js` = `574,341` bytes / 상한 `570 * 1024` = `583,680` bytes).
  - `D-02`: 헤드리스 실행 UI(`INT-20261215-140846`) 3파일(`AgentRunStatus.tsx`·`agent-run-state.ts`·`use-agent-run.ts`, 506줄)과 그 테스트 3파일(598줄)은 제외하고 그대로 유지한다.
  - 최종 정리 대상은 나머지 미도달 프로덕션 17파일(1,554줄), 전용 테스트 15파일(2,284줄), `packages/embed/embed/styles.css:5-8`의 `@source not` 4줄, `packages/embed/lib/messages/schemas.ts`의 파일 밖 미사용 export 2개(`parseTabNavigated`, `parsePreviewEmulationResult`) 및 관련 미사용 심볼·테스트다.
- **다음 단계**: 본 `spec.md`와 `plan.md`로 Spec/Plan Gate를 개방한 뒤, 사용자 구현 지시 시 `D-02` 제외 파일을 빼고 착수 직전 정적 import 추적을 재확인해 정리한다.

## 2. 범위 (In-scope / Out-of-scope)

### In-scope
1. 미도달 프로덕션 소스 17파일(1,554줄) 삭제 (`§3` 삭제 대상 목록).
2. 삭제 대상 17파일 전용 테스트 15파일(2,284줄) 삭제 (`§3` 테스트 삭제 목록 — 살아있는 코드 혼재 0건).
3. `packages/embed/embed/styles.css:5-8`의 `@source not` 4줄(`DeclarationRow.tsx`, `PairingBanner.tsx`, `UnitSelect.tsx`, `ValueSlider.tsx`) 제거.
4. `packages/embed/lib/messages/schemas.ts`에서 파일 밖 프로덕션 사용처가 없는 export 2개(`parseTabNavigated` `:656-657`, `parsePreviewEmulationResult` `:755-769`)와 제거 시 미사용이 되는 보조 심볼 3건(`:67` `type TabNavigatedPayload`, `:54` `type PreviewEmulationResult`, `:731-736` `PREVIEW_EMULATION_ERRORS`) 제거 및 `packages/embed/lib/messages/schemas.test.ts`(`:23`, `:29`, `:230-231`, `:311`, `:318`, `:328`, `:335`) 대응 테스트 정리.

### Out-of-scope
1. 번들 포화 해소, 번들 상한 변경(`packages/embed/scripts/build-embed.mjs:18` `const SIZE_LIMIT_BYTES = 570 * 1024;`), 의존성 교체, UI 변경 (`D-01`, 범위 밖·전제).
2. `D-02` 제외 유지 대상: 헤드리스 실행 UI 3파일(`components/AgentRunStatus.tsx`, `lib/agent-run/agent-run-state.ts`, `lib/agent-run/use-agent-run.ts`, 506줄), 전용 테스트 3파일(598줄), 및 `packages/embed/embed/styles.css:4`(`@source not '../components/AgentRunStatus.tsx';`).
3. `packages/embed/lib/messages/schemas.ts`(1,071줄) 본체 및 살아있는 export(`InspectorPanel`, `main-world/install.ts`, `use-style-request-preview.ts` 사용분).
4. `packages/embed/lib/messages/schemas.ts:738-753` `parseSetPreviewEmulation` 및 `schemas.test.ts:28,308,315,325` (`background-router.ts` 삭제 후 프로덕션 0건이 되나 원 명시 정리 대상 2개 밖이므로 최소 변경 원칙에 따라 본 intent 범위에서 제외하고 후속 후보로 기록).
5. `docs/intent/done/INT-20261224-125449-embed-state-feedback-clarity/` 수정 (이미 `done/`으로 완료 전이되었고 `plan.md:105`·`result.md:60`에서 `AgentRunStatus`·`ValueSlider` 미마운트 제외 완료).
6. 관련 intent(`INT-20261225-003526`, `INT-20261225-003528`) 영역 및 타 패키지(`packages/shared`, `packages/daemon`, `packages/mcp-server`).

## 3. 영향 시스템 · 모듈 · 데이터
- **대상 패키지**: `@csspicker/embed` (`packages/embed/`, 영향 사용자: embed 개발자·에이전트, 런타임 UI 영향 없음).
- **기준 시점**: `intent.md` 기재 HEAD `06d96d3`, 코드 근거 재실존 확인 기준 HEAD `0679905`.

### 3.1 삭제 대상 프로덕션 파일 (17파일, 1,554줄, 살아있는 프로덕션 참조 0건)
| 경로 (`packages/embed/` 기준) | 줄 수 | 비고 |
| :--- | :---: | :--- |
| `components/DeclarationRow.tsx` | 88 | 미도달 UI 컴포넌트 |
| `components/PairingBanner.tsx` | 58 | 미도달 UI (`130819`·`130820`·`130821` 미마운트 제외) |
| `components/UnitSelect.tsx` | 33 | 미도달 UI 컴포넌트 |
| `components/ValueSlider.tsx` | 68 | 미도달 UI (`INT-20261224-125449` `done` 시 미마운트 제외 완료) |
| `lib/background/feature-router.ts` | 36 | Extension background 레거시 |
| `lib/background/message-router.ts` | 169 | Extension background 레거시 |
| `lib/background/pairing-storage-init.ts` | 33 | Extension background 레거시 |
| `lib/bridge/isolated-bridge.ts` | 68 | Extension bridge 레거시 |
| `lib/bridge/main-world-bridge.ts` | 73 | Extension bridge 레거시 |
| `lib/chrome/pairing-auto.ts` | 72 | Chrome API 레거시 |
| `lib/chrome/sidepanel-action.ts` | 15 | Chrome API 레거시 |
| `lib/chrome/tabs-activity.ts` | 13 | Chrome API 레거시 |
| `lib/debugger/preview-emulation.ts` | 202 | Chrome debugger 레거시 |
| `lib/diff/keyword-options.ts` | 22 | 미도달 diff 보조 |
| `lib/diff/slider-range.ts` | 47 | 미도달 diff 보조 |
| `lib/messages/background-router.ts` | 498 | Extension 메시지 라우터 레거시 |
| `lib/pairing/read-pair-token.ts` | 59 | Extension 페어링 레거시 |

### 3.2 D-02 제외 유지 프로덕션 파일 (3파일, 506줄 — 삭제 금지)
| 경로 (`packages/embed/` 기준) | 줄 수 | 비고 |
| :--- | :---: | :--- |
| `components/AgentRunStatus.tsx` | 124 | 헤드리스 실행 UI (`INT-20261215-140846`), `130819`·`130820`·`130821` 미마운트 제외 |
| `lib/agent-run/agent-run-state.ts` | 173 | 헤드리스 실행 상태 모델 |
| `lib/agent-run/use-agent-run.ts` | 209 | 헤드리스 실행 훅 |

### 3.3 삭제 대상 전용 테스트 파일 (15파일, 2,284줄 — 살아있는 코드 혼재 0건)
| 경로 (`packages/embed/` 기준) | 줄 수 | 대응 삭제 대상 |
| :--- | :---: | :--- |
| `components/DeclarationRow.test.tsx` | 280 | `DeclarationRow.tsx` |
| `components/PairingBanner.test.tsx` | 44 | `PairingBanner.tsx` |
| `components/UnitSelect.test.tsx` | 31 | `UnitSelect.tsx` |
| `components/ValueSlider.test.tsx` | 97 | `ValueSlider.tsx` |
| `lib/background/feature-router.test.ts` | 72 | `feature-router.ts` |
| `lib/background/message-router.test.ts` | 238 | `message-router.ts` |
| `lib/background/pairing-storage-init.test.ts` | 67 | `pairing-storage-init.ts` |
| `lib/bridge/world-bridges.test.ts` | 129 | `isolated-bridge.ts`, `main-world-bridge.ts` |
| `lib/chrome/pairing-auto.test.ts` | 62 | `pairing-auto.ts` |
| `lib/chrome/sidepanel-action.test.ts` | 25 | `sidepanel-action.ts` |
| `lib/debugger/preview-emulation.test.ts` | 207 | `preview-emulation.ts` |
| `lib/diff/keyword-options.test.ts` | 48 | `keyword-options.ts` |
| `lib/diff/slider-range.test.ts` | 41 | `slider-range.ts` |
| `lib/messages/background-router.test.ts` | 838 | `background-router.ts` |
| `lib/pairing/read-pair-token.test.ts` | 105 | `read-pair-token.ts` |

### 3.4 D-02 제외 유지 테스트 파일 (3파일, 598줄 — 삭제 금지)
| 경로 (`packages/embed/` 기준) | 줄 수 | 비고 |
| :--- | :---: | :--- |
| `components/AgentRunStatus.test.tsx` | 143 | `AgentRunStatus.tsx` 전용 |
| `lib/agent-run/agent-run-state.test.ts` | 201 | `agent-run-state.ts` 전용 |
| `lib/agent-run/use-agent-run.test.ts` | 254 | `use-agent-run.ts` 전용 |

### 3.5 수정 및 참조 파일 (`경로:라인` 실존 확인)
| 경로:라인 | 역할 및 변경 내용 |
| :--- | :--- |
| `packages/embed/embed/styles.css:4` | `@source not '../components/AgentRunStatus.tsx';` — **D-02 유지 대상이므로 삭제 금지** |
| `packages/embed/embed/styles.css:5-8` | `@source not` 4줄(`DeclarationRow.tsx`, `PairingBanner.tsx`, `UnitSelect.tsx`, `ValueSlider.tsx`) — **삭제** (전체 166줄) |
| `packages/embed/lib/messages/schemas.ts:54` | `type PreviewEmulationResult` — `parsePreviewEmulationResult` 제거 시 미사용이므로 동반 제거 |
| `packages/embed/lib/messages/schemas.ts:67` | `type TabNavigatedPayload` — `parseTabNavigated` 제거 시 미사용이므로 동반 제거 |
| `packages/embed/lib/messages/schemas.ts:656-657` | `parseTabNavigated` — 파일 밖 프로덕션 0건, **제거** |
| `packages/embed/lib/messages/schemas.ts:731-736` | `PREVIEW_EMULATION_ERRORS` — `parsePreviewEmulationResult` 제거 시 미사용이므로 동반 제거 |
| `packages/embed/lib/messages/schemas.ts:755-769` | `parsePreviewEmulationResult` — 파일 밖 프로덕션 0건, **제거** |
| `packages/embed/lib/messages/schemas.ts:738-753` | `parseSetPreviewEmulation` — 원 명시 대상 외(유지, 후속 후보 기록) |
| `packages/embed/lib/messages/schemas.test.ts:23,29,230-231,311,318,328,335` | `parseTabNavigated`·`parsePreviewEmulationResult` 관련 import 및 테스트 케이스 제거 |
| `packages/embed/scripts/build-embed.mjs:18` | `const SIZE_LIMIT_BYTES = 570 * 1024;` — 참조 전용(무변경) |
| `docs/intent/done/INT-20261224-125449-embed-state-feedback-clarity/plan.md:105`, `result.md:60` | `AgentRunStatus`·`ValueSlider` 미마운트 제외 완료 확인 근거(무변경) |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (미도달 프로덕션 17파일 삭제)**: `§3.1`의 미도달 프로덕션 소스 17파일(1,554줄)을 저장소에서 삭제한다. 삭제 전 `embed/main.ts` 기준 정적 import 추적을 재실행해 살아있는 프로덕션 참조가 0건임을 확인한다.
- **FR-2 (전용 테스트 15파일 삭제 및 살아있는 테스트 보존)**: `§3.3`의 전용 테스트 15파일(2,284줄)을 삭제한다. 각 테스트 파일이 살아있는 프로덕션 모듈의 유일한 검증을 겸하지 않음을 확인하고(보조 import 대상은 별도 테스트 파일 존재 확인됨), 살아있는 코드의 기존 테스트는 일체 수정·삭제하지 않는다.
- **FR-3 (D-02 헤드리스 실행 UI 및 테스트 보존)**: `§3.2`의 3파일(506줄), `§3.4`의 테스트 3파일(598줄), 및 `packages/embed/embed/styles.css:4`(`@source not '../components/AgentRunStatus.tsx';`)를 수정·삭제 없이 원형 그대로 유지한다.
- **FR-4 (`styles.css` `@source not` 정리)**: `packages/embed/embed/styles.css:5-8`의 4줄(`DeclarationRow.tsx`, `PairingBanner.tsx`, `UnitSelect.tsx`, `ValueSlider.tsx`)만 제거한다.
- **FR-5 (`schemas.ts` 미사용 export 2개 및 대응 테스트 정리)**: `packages/embed/lib/messages/schemas.ts`(1,071줄)에서 `parseTabNavigated`(`:656-657`)와 `parsePreviewEmulationResult`(`:755-769`), 그리고 이 2개 제거로 미사용이 되는 `type TabNavigatedPayload`(`:67`)·`type PreviewEmulationResult`(`:54`)·`PREVIEW_EMULATION_ERRORS`(`:731-736`)를 제거하고, `packages/embed/lib/messages/schemas.test.ts`(`:23`, `:29`, `:230-231`, `:311`, `:318`, `:328`, `:335`)에서 해당 import·테스트 케이스를 제거한다. `schemas.ts`의 나머지 살아있는 export와 `parseSetPreviewEmulation`(`:738-753`)은 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (동작 무변경 및 번들 비기준)**: 정리 전후로 인스펙터 패널의 런타임·UI 동작은 동일해야 한다. 미도달 파일은 IIFE 번들에 포함되지 않으므로 번들 크기 감소를 완료 기준으로 삼지 않으며, `packages/embed/dist/inspector.iife.js`가 기존 상한 `570 * 1024`(`583,680` bytes) 이하로 정상 빌드되는지만 유지한다.
- **NFR-2 (빌드·타입·테스트 무결성)**: 아래 3개 검증 명령이 모두 Exit Code 0으로 통과해야 한다.
  - `pnpm --filter @csspicker/embed typecheck`
  - `pnpm --filter @csspicker/embed test`
  - `pnpm --filter @csspicker/embed build`
- **NFR-3 (인코딩·컨벤션·패키지 경계)**: 수정된 모든 파일은 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 유지한다. `@csspicker/shared` 등 타 패키지 계약이나 `packages/embed`의 Node 내장 모듈 금지 규약을 위반하지 않는다.

## 6. 인터페이스 · 데이터 스키마
- **외부/공개 계약 (확정 — 무변경)**: `@csspicker/shared` 스키마, 데몬 HTTP 계약, `packages/embed/dist/inspector.iife.js` 전역 진입점 및 DOM/CSS 계약은 변경하지 않는다.
- **내부 모듈 `packages/embed/lib/messages/schemas.ts` export 변경 (확정)**:
  - **제거**: `parseTabNavigated` (`:656-657`), `parsePreviewEmulationResult` (`:755-769`), `type TabNavigatedPayload` (`:67`), `type PreviewEmulationResult` (`:54`), `PREVIEW_EMULATION_ERRORS` (`:731-736`).
  - **유지**: `InspectorPanel`·`main-world/install.ts`·`use-style-request-preview.ts`가 참조하는 모든 export 및 `parseSetPreviewEmulation` (`:738-753`).
- **폐기 대안 기록 (확정)**: `D-02`에서 폐기된 대안(헤드리스 실행 UI 3파일 함께 삭제 / 패널에 다시 연결)은 본 인터페이스·모듈 변경에 적용하지 않는다.

## 7. 예외 · 엣지 케이스
- **EC-1 (`styles.css:4` 오삭제 위험)**: `intent.md` 참조에 `packages/embed/embed/styles.css:4-8` `@source not` 5줄이 함께 정리 대상으로 기재되어 있으나, 실제 `:4`는 `D-02` 유지 대상인 `@source not '../components/AgentRunStatus.tsx';`다. 반드시 `:5-8` 4줄만 제거하고 `:4`는 보존해야 한다.
- **EC-2 (테스트 파일 내 살아있는 모듈 혼재 가능성)**: `zAgent-researcher` 검증 결과 삭제 대상 15개 테스트 파일은 살아있는 코드 혼재 0건(보조 import 대상은 별도 테스트 파일 존재)이지만, 삭제 직전 각 파일의 import를 재확인해 살아있는 모듈의 테스트 커버리지가 유실되지 않도록 한다.
- **EC-3 (`schemas.ts` 미사용 내부 심볼 잔존으로 인한 타입체크 실패)**: `parseTabNavigated`·`parsePreviewEmulationResult`만 지우고 `:54`·`:67`·`:731-736`을 남기면 `tsc --noEmit`에서 미사용 심볼 경고가 발생할 수 있으므로 3건을 함께 제거하고, `parseSetPreviewEmulation`(`:738-753`)이 해당 심볼을 참조하지 않는지 타입체크로 확인한다.
- **EC-4 (`INT-20261224-125449` 상태 드리프트)**: `intent.md` 제약에는 `planned/INT-20261224-125449`가 `ValueSlider`를 수정 대상에 넣어 삭제 시 범위 수정이 필요하다고 적혀 있으나, 현재 해당 intent는 `docs/intent/done/INT-20261224-125449-embed-state-feedback-clarity/`로 이미 완료 전이되었고 `plan.md:105`·`result.md:60`에서 `AgentRunStatus`·`ValueSlider`를 미마운트로 제외 완료했다. 따라서 `ValueSlider.tsx` 삭제 시 별도 intent 수정이 불필요하며, `done/` 문서는 변경하지 않는다.
- **EC-5 (빈 디렉터리 잔존 및 설정 glob 영향)**: `lib/background/`, `lib/bridge/`, `lib/chrome/`, `lib/debugger/`, `lib/pairing/` 내 모든 파일이 삭제되어 빈 디렉터리가 되더라도 `tsconfig.json`·`vitest.config.*`·빌드 스크립트가 실패하지 않아야 한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: `§3.1`의 미도달 프로덕션 17파일(1,554줄)과 `§3.3`의 전용 테스트 15파일(2,284줄)이 저장소에 존재하지 않는다.
- **AC-2**: `§3.2`의 `D-02` 제외 프로덕션 3파일(506줄)과 `§3.4`의 테스트 3파일(598줄)이 변경 없이 유지된다.
- **AC-3**: `packages/embed/embed/styles.css`에 `@source not '../components/AgentRunStatus.tsx';`(`:4`)가 그대로 남아 있고, `DeclarationRow.tsx`·`PairingBanner.tsx`·`UnitSelect.tsx`·`ValueSlider.tsx` 4줄(`:5-8`)은 존재하지 않는다.
- **AC-4**: `packages/embed/lib/messages/schemas.ts`에 `parseTabNavigated`·`parsePreviewEmulationResult`·`TabNavigatedPayload`·`PreviewEmulationResult`·`PREVIEW_EMULATION_ERRORS`가 존재하지 않으며, `schemas.test.ts`에서 해당 테스트만 정리되고 나머지 테스트는 모두 통과한다.
- **AC-5**: `embed/main.ts` 기준 정적 import 추적(테스트·`testing/`·`env.d.ts` 제외)을 재실행했을 때 `D-02` 제외 3파일 외 미도달 프로덕션 파일이 0건이다.
- **AC-6**: `pnpm --filter @csspicker/embed typecheck`, `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`가 모두 Exit Code 0으로 통과하고, `packages/embed/dist/inspector.iife.js` 크기가 `570 * 1024`(`583,680` bytes) 이하이며, `packages/embed/scripts/build-embed.mjs:18` 및 `done/INT-20261224-125449-embed-state-feedback-clarity/`는 변경되지 않는다.

## 9. 가정과 리스크

### 가정 및 결정 요약
- **D-01**: 번들 포화 해소는 `INT-20261224-223231`(커밋 `ab96c68`)로 완료되어 제외한다.
- **D-02**: 헤드리스 실행 UI 3파일(506줄)과 테스트 3파일(598줄)은 유지한다(폐기 대안: 함께 삭제, 패널에 다시 연결).
- **기준 HEAD 드리프트**: `intent.md`는 HEAD `06d96d3`(dist `565,211B`) 기준이나 현재 기준 HEAD `0679905`(dist `574,341B` / 상한 `583,680B`)에서 미도달 20파일·테스트 18파일 구성과 줄 수가 100% 동일함을 재확인했다.
- **`INT-20261224-125449` 드리프트**: `planned/`에서 `done/INT-20261224-125449-embed-state-feedback-clarity/`로 완료 전이(`plan.md:105`, `result.md:60`에서 `AgentRunStatus`·`ValueSlider` 미마운트 제외 완료)되어 범위 수정 불필요.
- **후속 정리 후보**: `packages/embed/lib/messages/schemas.ts:738-753` `parseSetPreviewEmulation`(`schemas.test.ts:28,308,315,325`)은 `background-router.ts` 삭제 후 프로덕션 사용처가 0건이 되나 원 명시 정리 대상 2개 밖이므로 본 작업에서는 유지하고 필요 시 후속 정리한다.

### 리스크 및 완화
| 리스크 | 영향 | 완화 방안 |
| :--- | :---: | :--- |
| `styles.css:4` (`AgentRunStatus.tsx`) 오삭제 | 중 | `Step 4`에서 `:5-8` 4줄만 제거 후 `git diff packages/embed/embed/styles.css`로 `:4` 잔존 확인 |
| `schemas.ts` 삭제 심볼을 다른 파일이 간접 참조 | 중 | `Step 5` 직후 `pnpm --filter @csspicker/embed typecheck` 및 `test` 실행 |
| HEAD `0679905` 이후 신규 커밋으로 참조 변화 발생 | 낮 | `Step 1`에서 착수 직전 정적 import 추적 재실행 후 삭제 착수 |

### 인계 충실성 11범주 대조표
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261224-114758`, `99.8%`, `562,057/563,200B`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (미도달 20파일 2,060줄, 테스트 18파일 2,882줄, 개발자·에이전트) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (확정 파일·전용 테스트 삭제, 살아있는 테스트 유지, 패널 동작 동일) | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (20파일·`build-embed.mjs:18`·`styles.css:4-8`·`schemas.ts`·`c8595e9`·`130819~130821`) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (번들 비기준, `schemas.ts` 1,071줄 비레거시, 테스트 18파일 사전 확인, `125449` 드리프트 확인) | §5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (`ab96c68`, `565,211B`/`583,680B`, `18,469B`, `96.8%`), `- D-02:` (3파일 506줄 유지, 17파일 1,554줄 삭제) | §1·§9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (번들 상한·의존성·UI 무변경, `INT-20261215-140846` 헤드리스 UI) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02: … 폐기 대안:` (함께 삭제 / 패널에 다시 연결 기각) | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`→`0679905`, `embed/main.ts` 정적 import 추적, 검증 명령 3종) | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`[x]` 확정 완료 → D-02)·`## 제약` (`125449` done 드리프트·`parseSetPreviewEmulation` 후속) | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`D-02` 제외 진행, 착수 시 import 추적 재확인, `z_skill_intent_to_specplan` 선행) | §1·§9 | §3·§6 | 통과 |

- **새 세션 모의 독해 판정**: 통과 — 본 `spec.md`와 `plan.md`만으로 새 세션이 삭제 대상 17파일·테스트 15파일, `D-02` 유지 3파일+`styles.css:4` 보호, `styles.css:5-8`·`schemas.ts` 정리 범위, 검증 명령 3종과 정합성 게이트 근거를 추가 탐색 없이 즉시 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
