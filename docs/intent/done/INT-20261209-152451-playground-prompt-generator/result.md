# Result: 화면 단위 Playground 컨트롤로 자연어 구현 프롬프트 우선 생성
- Intent: [INT-20261209-152451](intent.md) | 완료일: 2026-12-09 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 확장 SidePanel에 "편집" / "Playground" 모드 전환을 추가하고, 범용 카탈로그 4그룹(카드·필드·버튼·링크·미리보기 상태) 컨트롤·프리셋 5종·읽기 전용 프롬프트 미리보기·클립보드 복사(실패 시 텍스트 선택 폴백)를 구현했다.
- `lib/playground/` 순수 함수 5종(카탈로그·프리셋·hue↔hex·프롬프트 생성·초기값 도출)과 Step 4a main-world 계산값 수집(`catalogComputed`)으로 선택 요소 기반 초기값·대상 명칭을 채운다. `packages/shared`·`daemon`·`mcp-server` 변경 0건.
- 변경 22파일(신규 15 / 수정 7) — 실측 `git status --porcelain --untracked-files=all -- packages e2e` 기준(테스트 7건 포함). 오케스트레이터 요약의 "18파일(신규 11 / 수정 7)"과 건수 불일치가 있어 실측값으로 기재한다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/playground/types.ts` | 신규 | `PlaygroundValues`·`PlaygroundTarget`·`PlaygroundGroupTargets`·`PRESET_IDS`·`PLAYGROUND_CONTROL_KEYS`·`PlaygroundSelection` |
| `packages/extension/lib/playground/catalog.ts` | 신규 | `DEFAULT_VALUES`·`SHADOW_VALUE_OF`·`NUMBER_CONTROLS`(9종 범위표) |
| `packages/extension/lib/playground/catalog.test.ts` | 신규 | 카탈로그 기본값·범위표 단위 테스트 |
| `packages/extension/lib/playground/presets.ts` | 신규 | `PRESET_LABELS`·`PRESETS`(5종 수치표)·`applyPreset` |
| `packages/extension/lib/playground/presets.test.ts` | 신규 | 프리셋 5종 적용값·"현재 (기본)" 복원 테스트 |
| `packages/extension/lib/playground/hue-to-hex.ts` | 신규 | `normalizeHue`·`hueToHex`(S 75%·L 59%)·`hexToHue` |
| `packages/extension/lib/playground/hue-to-hex.test.ts` | 신규 | AC-7 순환·`#8c48e5` 대조 테스트 |
| `packages/extension/lib/playground/generate-prompt.ts` | 신규 | `PROMPT_FIELD_MAX`(120)·`sanitizeSegment`·`generatePrompt`(previewState 미포함) |
| `packages/extension/lib/playground/generate-prompt.test.ts` | 신규 | AC-5·AC-6·AC-10 문단·정제 테스트 |
| `packages/extension/lib/playground/initial-values.ts` | 신규 | `derivePlaygroundTarget`·`deriveInitialValues`·`createInitialPlaygroundState` |
| `packages/extension/lib/playground/initial-values.test.ts` | 신규 | Selection 픽스처·폴백 키 도출 테스트 |
| `packages/extension/components/PlaygroundPanel.tsx` | 신규 | 4그룹 컨트롤·프리셋·"기본값" 표시·미리보기·"프롬프트 복사" |
| `packages/extension/components/PlaygroundNumberField.tsx` | 신규 | 숫자 입력 + 슬라이더(범위 확장 정책 포함) |
| `packages/extension/components/PlaygroundPanel.test.tsx` | 신규 | AC-2·AC-3·AC-4·AC-8 컴포넌트 테스트 |
| `e2e/tests/ui/playground-prompt.spec.ts` | 신규 | Playground 모드·프리셋·복사·편집 복귀 브라우저 검증 |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | 모드 state(`'edit' \| 'playground'`)·header 전환 컨트롤·모드 분기(기존 렌더 트리 불변) |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | 모드 전환·편집 복귀·`postChanges`/`fetch` 스파이 단언 |
| `packages/extension/lib/main-world/edit-context.ts` | 수정 | 카탈로그 속성 computed 값 수집(`catalogComputed`) |
| `packages/extension/lib/main-world/edit-context.test.ts` | 수정 | `catalogComputed` 수집 케이스 추가 |
| `packages/extension/lib/messages/types.ts` | 수정 | `EditContextResult.catalogComputed?: Readonly<Record<string, string>>` |
| `packages/extension/lib/messages/schemas.ts` | 수정 | `parseEditContextResult` 화이트리스트(키 ≤16, 값 `string`) |
| `packages/extension/lib/messages/schemas.test.ts` | 수정 | 화이트리스트 통과/탈락 케이스 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 — Tier 2 유지(Step 4a 포함 상향 리스크 검토 후 Tier 3 미상향) | `plan.md` §1 Tier 산정, 오케스트레이터 위임 기록 |
| 정적 분석·린트 | Pass — `pnpm --filter @csspicker/extension typecheck` exit 0 / 루트 `pnpm lint` exit 0 / `pnpm format:check` exit 0 | `zAgent-code-tester` 원시 출력 |
| 단위·통합 테스트 | Pass — `pnpm --filter @csspicker/extension test` 110 files / 767 tests pass | `zAgent-code-tester` 원시 출력 |
| 브라우저 검증(ego→Aside→Playwright) | Pass — Playwright `ui-shadcn` 스위트: Playground 패널 렌더 · 편집 패널 0건 · Compact Admin 360px 적용 · 개별 컨트롤 수정 반영 · 클립보드 복사 성공 notice(권한 미추가 상태에서 성공 → 가정 A-1 확인) · 편집 모드 복귀 · 콘솔 에러 0건 | `zAgent-code-tester` 원시 출력(`pnpm test:e2e`) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 배포·계약 자산 경로(`src/**`·`config/`·`scripts/`·루트 래퍼) 변경 0건) / 인코딩: Pass(UTF-8 No BOM·순수 LF·EOF 개행) | 오케스트레이터 실행 로그 |
| 계약 불변 | Pass — `git diff --stat -- packages/shared packages/daemon packages/mcp-server` 출력 0줄 | `zAgent-code-tester` 원시 출력(AC-9) |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 조건 ①(파일 ≤3) ③(FR 9 + AC 11 > 3) 미충족 / 방식: 1-pass → 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 4호) |
| zAgent-conformance-reviewer | PASS — 1차 FAIL 2건(죽은 참조 `F-9`→`FR-4`, AC-9 `postChanges` 스파이 단언 누락) 수정 후 재판정 PASS | 판정 리포트 요약 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `ValueSlider`·`KeywordSegment` 재사용 정리(INT-20261208-232345 후행 시 `PlaygroundNumberField` 슬라이더 마크업 통합), `catalogComputed` 속성↔컨트롤 의미 중복(height→inputHeight 등) 매핑 정규화.
- 알려진 제약: `ValueSlider` 미재사용(계약 상이)로 슬라이더 마크업이 소폭 중복되고, U+2028/2029 정제는 미포함이며, `docs/code-asset-index/COMPONENTS.md`는 미갱신, 전체 `ui-shadcn` 48건은 1차 통과 후 미재실행이다. 커밋 전 상태이며 커밋 해시는 "커밋 전"으로 표기한다. / 롤백: 신규 15파일 삭제 + 수정 7파일 `git checkout -- <path>`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 디렉터리 부재 — 기록 활성 조건 미충족) · 커밋/PR: 커밋 전
