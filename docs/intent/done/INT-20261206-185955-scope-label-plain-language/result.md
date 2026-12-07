# Result: scope 선택·영향 인스턴스 확인·skip 사유 라벨 문구 쉬운 말 개편
- Intent: [INT-20261206-185955](intent.md) | 완료일: 2026-12-07 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- scope 선택·영향 인스턴스 확인·skip 사유 라벨 문구를 CSS 비전문가용 쉬운 말로 개편하고, 공통 scope 라벨 맵 `components/scope-labels.ts`를 신설해 화면 간 용어 드리프트를 방지했다(커밋 `84a2434`, v0.1.51).
- `packages/extension` 12파일(소스 6·테스트 6, 신규 `components/scope-labels.ts` 포함) 변경 — `scope` 값·`data-*`·`summaryOf(item)`·`skipReason` 원문 등 동작·계약 불변.
- 게이트 `조건부-실행` 1차 FAIL(AC-1 단언 결손) → 단언 보강 후 재판정 `PASS_WITH_NOTES`(비차단 NOTE 2건).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/scope-labels.ts` | 신규 | `Record<ChangeScope, string>` 쉬운 말 라벨 상수(named export) — 공통 용어 SSOT |
| `packages/extension/components/ScopeSelector.tsx` | 수정 | legend·3종 scope 옵션 라벨·설명·툴팁·영향 배너·`fiberMissingReason` 문구 개편(공통 라벨 맵 사용) |
| `packages/extension/components/InstanceImpactBadge.tsx` | 수정 | 배지·체크박스 라벨 쉬운 말 개편(`data-instance-badge`·`suffix` 불변) |
| `packages/extension/components/StatusBadge.tsx` | 수정 | skip 사유 라벨 `"실패:"` → 확정 쉬운 말(`data-skip-reason`·`{skipReason}` 원문 무가공) |
| `packages/extension/components/QueueItemRow.tsx` | 수정 | scope 표시·권장 안내 문구 통일(`summaryOf(item)` 무변경) |
| `packages/extension/lib/edit-store/selectors.ts` | 수정 | `selectSendBlockReason`·`selectImpact` 반환 문구 통일 |
| `packages/extension/components/ScopeSelector.test.tsx` | 수정 | 신규 문구 단언 갱신·AC-1 단언 보강(긴 `slotSelector` `[overflow-wrap:anywhere]` 회귀 유지) |
| `packages/extension/components/InstanceImpactBadge.test.tsx` | 수정 | 배지·체크박스 라벨 단언 갱신 |
| `packages/extension/components/StatusBadge.test.tsx` | 수정 | skip 사유 라벨 단언 갱신 |
| `packages/extension/components/QueueItemRow.test.tsx` | 수정 | scope 표시·안내 문구 단언 갱신 |
| `packages/extension/components/EditPanel.test.tsx` | 수정 | 영향 안내 문구 단언 갱신 |
| `packages/extension/lib/edit-store/selectors.test.ts` | 수정 | 반환 문구 단언 갱신 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 2 산정·§2 Step 0~5 |
| 정적 분석·린트 | Fail(비차단: 베이스라인) — oxlint Exit 0·`verify-invariants` Exit 0, `pnpm lint` Exit 1은 `verify-docs` 11건(`docs/intent/planned/INT-20261207-165904-.../spec.md:88~98 [no-line-ref]`) 실패분 | `zAgent-code-tester` 원시 출력(HEAD에도 동일, 본 변경 무관) |
| 단위·통합 테스트 | Pass — `pnpm --filter @csspicker/extension test` Exit 0 (97 files / 668 tests passed) | `zAgent-code-tester` 원시 출력 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 문구 텍스트 변경으로 단위 테스트 범위 내 검증, Tier 2 DoD에 미포함) | [plan.md](plan.md) §4 DoD |
| 빌드 | Pass — `pnpm --filter @csspicker/extension build` Exit 0(`verify-manifest` ok) · `typecheck` Exit 0 · `format:check` Exit 0(384 files) | `zAgent-code-tester` 원시 출력 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 본 변경은 프로젝트 저장소 범위, 전역 배포 대상 아님) | 오케스트레이터 판단 |
| 정합성 게이트 | 조건부-실행 / 근거: 미충족 저위험 조건 ①(변경 파일 12개 > 3개)·③(`docs/intent/` 연계, FR 6건·AC 6건 > 3건) / 방식: 재판정 1회(1차 FAIL → 보강 후 재판정) / 미검증: 해당 없음 | `zAgent-conformance-reviewer` 판정 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (비차단 NOTE ① lint 베이스라인 ② `spec.md §7` E-2 문구가 기존 E-15 동작과 상충 — 문서 이슈, 코드 무변경) | 정합성 판정 리포트 |

## 잔여 리스크 및 후속
- 후속 intent 후보: ① `docs/intent/planned/INT-20261207-165904` `[no-line-ref]` 11건 정리 ② `spec.md §7` E-2 문구와 E-15 동작 정합화(문서만 수정)
- 알려진 제약: 보강 단언이 첫 테스트 1곳에 집중, `pnpm lint` 게이트는 `verify-docs` 베이스라인 예외 처리 필요 / 롤백: `git revert 84a2434`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md`(미기록 — 본 전이는 §2.5 워크로그 범위 외) · 커밋/PR: `84a2434` (v0.1.51)
