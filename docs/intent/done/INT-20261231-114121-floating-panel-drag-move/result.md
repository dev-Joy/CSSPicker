# Result: 플로팅 패널 마우스 드래그 이동
- Intent: [INT-20261231-114121](intent.md) | 완료일: 2026-12-31 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 띄우기(`floating`) 모드에서 패널 상단 헤더(시각적 그립 표시, 인터랙티브 버튼 제외)를 Pointer Events로 드래그 이동하고 `localStorage`(`csspicker.floatingPanelPosition`) 영속화·뷰포트 여백(`8px`) 클램핑·`window` `resize` 자동 보정·헤더 더블클릭 기본 우하단(`right: 16px; bottom: 64px`) 복귀를 구현함.
- 우하단 `CSSPicker` FAB(`[data-cp-embed-fab]`) 고정 및 `right`/`bottom` 도킹 모드 드래그 비활성·Shadow DOM 픽 모드 패스스루를 유지하면서 `@csspicker/embed` 빌드(`693020 bytes < 786432 bytes`), 타입체크, 린트, 관련 단위 테스트(77/77), 신규/회귀 E2E 검증을 완료함.
- `zAgent-conformance-reviewer` 2-pass 정합성 검증에서 Pass 1·Pass 2 모두 `PASS_WITH_NOTES`(차단 결함 0건) 판정을 받았으며, 기존 무관 테스트 실패 3건은 별도 기록하고 사용자 승인 후 `done` 전이를 완료함.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/embed/inspector-panel/floating-position.ts` | 신규 | 플로팅 패널 위치 상수·타입·뷰포트 클램핑(`clampFloatingPosition`) 및 `localStorage` 안전 저장/복원/삭제 유틸 |
| `packages/embed/embed/inspector-panel/floating-position.test.ts` | 신규 | 클램핑 경계·좁은 화면·손상 JSON·예외 저장소 단위 테스트 16건 |
| `packages/embed/embed/inspector-panel/use-floating-drag.ts` | 신규 | Pointer Events 드래그 이동·캡처·더블클릭 기본 위치 복귀·`window` `resize` 클램핑 커스텀 훅 |
| `e2e/tests/ui/floating-panel-drag.spec.ts` | 신규 | Chromium E2E 4건(드래그 후 뒤쪽 요소 픽·새로고침/접기/도킹 복원·클램핑/리사이즈·더블클릭 복귀/FAB 고정) |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | `useFloatingDrag` 연동, 플로팅 헤더 드래그 핸들·시각적 그립 표시, 조건부 인라인 위치 스타일 적용(FAB 무변경) |
| `packages/embed/embed/styles.css` | 수정 | `@source not inline('fixed')` 유지, `.cp-embed-drag-handle`·`data-dragging`·`.cp-embed-drag-grip` 커스텀 CSS 추가 |
| `packages/embed/embed/InspectorPanel.test.tsx` | 수정 | 플로팅 드래그 이동·그립·버튼 제외·더블클릭 복귀·`localStorage` 복원·리사이즈·FAB 고정 단위 테스트 보강(총 50건) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `spec.md`·`plan.md` 기반 Tier 2 4단계 구현 계획(`T-01`~`T-04`) |
| 정적 분석·린트 | Pass | `pnpm --filter @csspicker/embed typecheck` → Exit `0` (0 errors); `pnpm typecheck:e2e` → Exit `0`; `pnpm lint` → Exit `0` (`oxlint` 0 errors/0 warnings in touched files, `lint:invariants` 19/19 OK, `verify-docs` 0 errors) |
| 단위·통합 테스트 | Pass (관련 77/77) / 부분 실패 (전체 2166/2167, 기존 무관 1건) | `pnpm --filter @csspicker/embed test floating-position InspectorPanel embed-app` → Exit `0` (3 files, 77/77 passed: `floating-position.test.ts` 16/16, `InspectorPanel.test.tsx` 50/50, `embed-app.test.tsx` 11/11); `pnpm --filter @csspicker/embed test` → Exit `1` (148/149 files, 2166/2167 passed; 기존 무관 실패 1건 `lib/style-request/collect-preview-context.test.ts:84` 미수정 파일) |
| 브라우저 검증(Playwright) | Pass (신규 4/4 · 회귀 21/23, 기존 무관 2건) | 메인 HITL 실행 `pnpm test:e2e e2e/tests/ui/floating-panel-drag.spec.ts e2e/tests/ui/pick-panel-passthrough.spec.ts e2e/tests/ui/panel-keyboard.spec.ts e2e/tests/ui/panel-narrow.spec.ts` → Exit `1` (25/27 passed: `floating-panel-drag.spec.ts` 4/4 PASS, `panel-narrow.spec.ts` 5/5 PASS, `pick-panel-passthrough.spec.ts` 7/7 PASS, `panel-keyboard.spec.ts` 9/11 PASS — macOS 환경 기존 무관 실패 2건 `P-2` `<select>` Escape · `K-6` `<textarea>` `Control+z`) |
| 배포·인코딩 검증 | Pass | `pnpm --filter @csspicker/embed build` → Exit `0` (`inspector.iife.js: 693020 bytes`, css `18431`, 상한 `786432 bytes` / `768 KiB` 미만); `pnpm --filter csspicker build` → Exit `0` (`packages/cli/dist/inspector.iife.js: 693020 bytes`); UTF-8 No BOM · 순수 LF(CR 0건) · `.bak` 0건 |
| 정합성 게이트 | 조건부-실행 / 근거: Tier 2 단일 패키지(`packages/embed`) UI 기능 변경이지만 파일 3개 초과·FR 8건·AC 8건으로 저위험 생략 조건 미충족(공유 계약·보안·배포 자산 변경 없음) / 방식: 2-pass (plan.md §4 기준 1-pass 대비 독립 반증 Pass 2 추가 수행) / 미검증: 해당 없음 | `plan.md §4` 및 오케스트레이터 2-pass 게이트 실행 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (Pass 1 & Pass 2) | Pass 1: `PASS_WITH_NOTES` (FR-1~FR-8, NFR-1~NFR-5, E-1~E-10 전 항목 PASS, 무관 실패 3건 비차단 확인); Pass 2(독립 반증): `PASS_WITH_NOTES` (차단 결함 0건, 비차단 참고 2건: 동적 콘텐츠 높이 확장 시 `ResizeObserver` 미사용(`spec.md §9` 범위), `localStorage` 파싱 `Object.hasOwn` 선택적 보강) |

### 수용 기준 (AC-n) 검증 매핑
| AC | 충족 여부 | 증거 (실행 명령 · 결과) |
| :--- | :--- | :--- |
| AC-1 | 충족 | `pnpm --filter @csspicker/embed test floating-position InspectorPanel embed-app` → Exit `0` (`floating-position.test.ts` 16/16 PASS — 클램핑 경계·좁은 화면·손상 JSON·예외 저장소 검증) |
| AC-2 | 충족 | `pnpm --filter @csspicker/embed test floating-position InspectorPanel embed-app` → Exit `0` (`InspectorPanel.test.tsx` 50/50 PASS — 플로팅 드래그 이동·그립 표시·인터랙티브 버튼 제외 검증) |
| AC-3 | 충족 | `pnpm --filter @csspicker/embed test floating-position InspectorPanel embed-app` → Exit `0` (`InspectorPanel.test.tsx` 50/50 PASS) 및 `pnpm test:e2e e2e/tests/ui/floating-panel-drag.spec.ts ...` → `floating-panel-drag.spec.ts` 4/4 PASS (`localStorage` 영속화·새로고침·접기/열기·도킹 전환 복원) |
| AC-4 | 충족 | `pnpm --filter @csspicker/embed test floating-position InspectorPanel embed-app` → Exit `0` 및 `pnpm test:e2e e2e/tests/ui/floating-panel-drag.spec.ts ...` → `floating-panel-drag.spec.ts` 4/4 PASS (뷰포트 `8px` 경계 클램핑·`window` `resize` 자동 보정) |
| AC-5 | 충족 | `pnpm --filter @csspicker/embed test floating-position InspectorPanel embed-app` → Exit `0` 및 `pnpm test:e2e e2e/tests/ui/floating-panel-drag.spec.ts ...` → `floating-panel-drag.spec.ts` 4/4 PASS (헤더 더블클릭 기본 우하단 복귀 및 `localStorage` 키 삭제) |
| AC-6 | 충족 | `pnpm --filter @csspicker/embed test floating-position InspectorPanel embed-app` → Exit `0` 및 `pnpm test:e2e e2e/tests/ui/floating-panel-drag.spec.ts ...` → `floating-panel-drag.spec.ts` 4/4 PASS (FAB 고정 및 `right`/`bottom` 도킹 모드 드래그·그립·인라인 스타일 비활성) |
| AC-7 | 충족 (무관 2건 별도 기록) | `pnpm typecheck:e2e` → Exit `0`; `pnpm test:e2e e2e/tests/ui/floating-panel-drag.spec.ts e2e/tests/ui/pick-panel-passthrough.spec.ts e2e/tests/ui/panel-keyboard.spec.ts e2e/tests/ui/panel-narrow.spec.ts` → Exit `1` (25/27 passed: `floating-panel-drag.spec.ts` 4/4 PASS, `pick-panel-passthrough.spec.ts` 7/7 PASS, `panel-narrow.spec.ts` 5/5 PASS; `panel-keyboard.spec.ts` 9/11 PASS 중 macOS 환경 기존 무관 실패 2건 `P-2` `<select>` Escape · `K-6` `<textarea>` `Control+z`) |
| AC-8 | 충족 (무관 1건 별도 기록) | `pnpm --filter @csspicker/embed typecheck` → Exit `0`; `pnpm --filter @csspicker/embed build` → Exit `0` (`inspector.iife.js: 693020 bytes < 786432 bytes`); `pnpm --filter csspicker build` → Exit `0`; `pnpm lint` → Exit `0`; `pnpm --filter @csspicker/embed test floating-position InspectorPanel embed-app` → Exit `0` (77/77 PASS); 전체 `pnpm --filter @csspicker/embed test` → Exit `1` (2166/2167 passed, 기존 무관 실패 1건 `lib/style-request/collect-preview-context.test.ts:84`) |

## 잔여 리스크 및 후속
- 후속 intent 후보: ① 본 변경과 무관한 기존 테스트 실패 3건(`packages/embed/lib/style-request/collect-preview-context.test.ts:84`, `e2e/tests/ui/panel-keyboard.spec.ts` macOS `P-2`/`K-6`) 별도 조사·수정, ② 선택적 보강(동적 콘텐츠 높이 확장 시 `ResizeObserver` 재클램핑 및 `localStorage` 파싱 `Object.hasOwn` 체크).
- 알려진 제약: 동적 콘텐츠 높이 확장 시 `ResizeObserver`는 미사용(`spec.md §9` 전제: 드래그 시작·복원·`window` `resize` 시 `getBoundingClientRect()` 재측정으로 클램핑), FAB 이동·패널 크기 조절·도킹 모드 이동은 범위 밖(`D-01`~`D-02`) / 롤백: `git checkout -- packages/embed/embed/InspectorPanel.tsx packages/embed/embed/styles.css packages/embed/embed/InspectorPanel.test.tsx` 및 신규 4개 파일(`floating-position.ts`, `floating-position.test.ts`, `use-floating-drag.ts`, `floating-panel-drag.spec.ts`) 삭제.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` (미기록 — 파일 미존재) · 커밋/PR: `- (미확정)`
