# Result: Edit 모드 CSS 속성명 행을 쉬운말 묶음 컨트롤로 교체하고 생성된 프롬프트·복사 제공
- Intent: [INT-20261210-222226](intent.md) | 완료일: 2026-12-11 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- Edit 모드의 CSS 속성명 선언 행을 쉬운말 컨트롤 12종·그룹 탭(baseline 최다 매칭)·생성 프롬프트·복사로 교체하고, `DeclarationRow`·`data-property` 기반 선언 행 노출을 완전히 제거했다.
- 화면은 쉬운말 라벨만 노출하고 생성 프롬프트·데몬 전송 `changes[].property`에는 실제 CSS 속성명과 값을 기록하며, 기존 프리뷰·전송 경로는 그대로 병행한다.
- 검증·실사용 확인까지 완료: extension 테스트 131 files/1041 tests·`typecheck`·`build`(`verify-manifest ok`)·Playwright `ui-shadcn` 20 passed·`packages/shared` diff 0건.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/plain-controls/catalog.ts` / `catalog.test.ts` | 신규 | 쉬운말 컨트롤 12종 카탈로그(`as const satisfies`)와 라벨·범위 동일성 테스트 |
| `packages/extension/lib/plain-controls/derive.ts` / `derive.test.ts` | 신규 | 그룹 매칭 수·최다 매칭 그룹(card→field→action)·유효값/`unsupportedReason` 파생 |
| `packages/extension/lib/plain-controls/draft-patch.ts` / `draft-patch.test.ts` | 신규 | 쉬운말 값 → `DraftPatch`(`edits`/`units`) 변환, baseline 존재 속성 우선 |
| `packages/extension/lib/plain-controls/generate-edit-prompt.ts` / `generate-edit-prompt.test.ts` | 신규 | `generateEditPrompt` — 대상 + 묶음별 `CSS 속성명: 값`, 결정성·후행 개행 없음 |
| `packages/extension/components/PlainControlsSection.tsx` / `.test.tsx` | 신규 | 그룹 탭 + 슬라이더·그림자 세그먼트·테두리 토글 섹션 |
| `packages/extension/components/EditPromptPreview.tsx` / `.test.tsx` | 신규 | 실시간 프롬프트 미리보기·복사 버튼 |
| `packages/extension/components/use-clipboard-copy.ts` | 신규 | 클립보드 복사 훅(실패 시 폴백) — `PlaygroundPanel`과 공유 |
| `e2e/tests/ui/edit-plain-controls.spec.ts` | 신규 | Edit 모드 쉬운말 컨트롤·프롬프트·복사 E2E |
| `packages/extension/components/EditPanel.tsx` | 수정 | 쉬운말 섹션 도입, `AdvancedOptions` 선언 행 루프 제거 |
| `packages/extension/components/PlaygroundPanel.tsx` | 수정 | 복사 로직을 `use-clipboard-copy` 훅으로 치환(동작 불변) |
| `packages/extension/components/PlaygroundNumberField.tsx` | 수정 | 쉬운말 컨트롤 공용 재사용을 위한 소폭 조정 |
| `packages/extension/lib/playground/generate-prompt.ts` | 수정 | `sanitizeSegment`·`PROMPT_FIELD_MAX` export 1줄(동작 불변) |
| `packages/extension/components/EditPanel.test.tsx` | 수정 | 선언 행 제거·쉬운말 섹션 회귀 테스트 갱신 |
| `e2e/tests/ui/token-batch.spec.ts` | 수정 | 선언 행 셀렉터 제거에 따른 E2E 정합화 |
| `e2e/tests/ui/slider-segment.spec.ts` | 삭제 | 선언 행 슬라이더·세그먼트 시나리오 대체(신규 `edit-plain-controls`) |
| `docs/code-asset-index/COMPONENTS.md` | 수정 | 신규 `plain-controls`·컴포넌트 자산 등재 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 판정·Step 6개·인계 대조 — [plan.md](plan.md) |
| 정적 분석·린트 | Pass (대상) | `pnpm --filter @csspicker/extension typecheck` exit 0, `build` exit 0(`verify-manifest ok`); `pnpm lint` tree red는 타 intent(`INT-20261210-222227`) spec `[no-line-ref]` 1줄로 본 diff 무관 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` → 131 files / 1041 tests 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e --project=ui-shadcn` → 20 passed(신규 `edit-plain-controls` 포함) |
| 실사용 검증(teraplan `http://localhost:5173`) | Pass | 편집 모드에서 쉬운말 섹션·속성명 은닉·그룹 탭·프롬프트(실제 속성+값)·복사 확인, 전송 미실행(대상 저장소 무변경) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 비대상, 로컬 extension `build`로 검증) | `verify-manifest` ok, UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음 | 1차 PASS_WITH_NOTES → 2차 반증에서 결함 2건(width 단위 잔존 `100%`→`100px`, hex 원복 잔존) 검출 → 수정 루프 1회(1/3) → 테스터 재검증 Pass → 재판정 PASS_WITH_NOTES(신규 결함 0) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 2-pass 재판정 결과(비차단 NOTE 3건, 아래 잔여) |

## 잔여 리스크 및 후속
- 후속 intent 후보: teraplan이 `rem`/`var()` 기반이라 수치 슬라이더가 전부 비활성(spec FR-3 규정 동작) → 토큰/`rem` 해석 지원 후속 intent 후보.
- 알려진 제약: 그림자 세그먼트 E2E 시나리오 미추가(단위 테스트 대체), `units: { [p]: undefined }` 이중 캐스트(후속 타입화 후보), `DeclarationRow`·`UnitSelect`·`ValueSlider` 미사용 전환 상태(SD-6, dead code 정리 후보) / 롤백: `git revert 050557e36de01a7122ccf9a14137c463b8d6cb65`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미운영) · 커밋: `050557e36de01a7122ccf9a14137c463b8d6cb65` (26 files, +2475/−480)
