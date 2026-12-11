# Result: SidePanel Playground 탭(모드) 제거
- Intent: [INT-20261211-002004](intent.md) | 완료일: 2026-12-11 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- SidePanel 편집/Playground 모드 전환 UI와 Playground 전용 컴포넌트·라이브러리·테스트·E2E, Step 4a `catalogComputed` 수집 경로를 제거해 편집 탭만 남겼다(삭제 9파일, 수정 13파일 — `git diff HEAD --stat` 26 files / +90 −2,581, intent 문서 이동·INDEX 포함).
- 편집 탭 재사용 자산(`PlaygroundNumberField.tsx`·`use-clipboard-copy.ts`·`generate-prompt.ts` 공유 헬퍼)은 위치·이름 그대로 유지했고, `packages/shared` 변경 0건.
- 전량 검증(lint·format·typecheck·test·build·typecheck:e2e) Exit 0, E2E 46/46, Playwright SidePanel 런타임 검증 통과, 정합성 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES(신규 결함 0건).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/PlaygroundPanel.tsx` (+`.test.tsx`) | 삭제(2) | Playground 패널 컴포넌트와 테스트 |
| `packages/extension/lib/playground/{computed-mapping,initial-values,presets}.ts` (+`.test.ts`) | 삭제(6) | Playground 전용 순수 함수 3종과 테스트 |
| `e2e/tests/ui/playground-prompt.spec.ts` | 삭제 | Playground 프롬프트 E2E |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | 모드 분기·`PANEL_MODES`·mode state·`catalogComputed` state·`data-mode`·모드 전환 UI 제거, 편집 JSX 평탄화 |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | Playground 구간 삭제, 모드 전환 UI 부재 단언(AC-1, D-e) |
| `packages/extension/lib/main-world/edit-context.ts` (+`.test.ts`) | 수정 | `catalogComputed` 수집 경로 제거 |
| `packages/extension/lib/messages/{types,schemas}.ts` · `schemas.test.ts` | 수정 | `catalogComputed` 메시지 필드·스키마 제거 |
| `packages/extension/lib/playground/generate-prompt.ts` (+`.test.ts`) | 수정 | 편집 탭 공유 헬퍼만 유지, Playground 전용 생성 로직 제거 |
| `packages/extension/lib/plain-controls/catalog.ts` (+`.test.ts`) · `components/use-clipboard-copy.ts` | 수정 | Playground 언급 주석 정리 |
| `docs/code-asset-index/COMPONENTS.md` | 수정 | 삭제 자산 행 정리(헤더·3D 행 유지, D-c) |

### 설계 결정 및 구현 중 조정
- D-a: 미사용이 된 테스트 헬퍼·`vi` import 삭제.
- D-b: 설계 산출물(`zAgent-code-planner`) 결정대로 적용(상세는 설계 보고 참조).
- D-c: `COMPONENTS.md`는 최소 수정 — 삭제 자산 행만 정리하고 헤더 자산 수·3D 행은 유지(후속 IDEA로 이관).
- D-d: 보존 자산의 기존 주석은 유지.
- D-e: AC-1 모드 전환 UI 부재 단언을 필수화(`App.test.tsx:653`).
- 조정: `App.tsx`의 `setCatalogComputed(null)` 호출 1줄 추가 삭제(state 제거에 따른 필연적 변경).
- T-01 규칙 4 사전 승인: 사용자가 `/z_skill_intent_run INT-20261211-002004`를 명시 실행 → 승인으로 간주(2026-12-11).

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) Step 0~7 · Tier 3, 설계 결정 D-a~D-e |
| 정적 분석·린트 | Pass | `zAgent-code-tester` 보고: `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm typecheck:e2e` Exit 0 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester` 보고: `pnpm test` Exit 0 — shared 156 / daemon 519 / extension 698 / mcp-server 46 |
| 빌드 | Pass | `zAgent-code-tester` 보고: `pnpm build` Exit 0 |
| E2E | Pass | `zAgent-code-tester` 보고: core 31/31 · 전체 46/46 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(Playwright) | ego-browser: unpacked 확장 로드 불가 / Aside: dev 빌드 미로드 → Playwright로 실제 SidePanel 런타임 검증: 모드 전환 UI 0개, `main[data-mode]` 없음, Playground 텍스트 0개, Pick 후 편집 패널·plain-controls 렌더, 프리뷰 버튼 4종, console/pageerror 0건 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 비배포 저장소 — `[배포·계약 자산 경로]` sync 대상 아님) | — |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 · ③ 브레이킹 체인지(사용자 기능 제거) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스). 수정 루프 0/3 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (1차 PASS_WITH_NOTES → 2차 PASS_WITH_NOTES, 신규 결함 0건) | NOTE(비차단): ① AC-1 리터럴 `rg`가 부재 단언 1줄(`App.test.tsx:653`)에 걸림 — D-e 예외 ② 미사용 export(`PlaygroundSelection`·`PlaygroundValues` 등, `LABEL_MODE_LABELS`)는 spec §6에 따라 이번 범위에서 정리 안 함 ③ App 통합 테스트의 편집 패널 직접 단언은 간접 커버(`App.test.tsx:302-304`, `EditPanel.test`, e2e) |

## 잔여 리스크 및 후속
- 후속 intent 후보: [IDEA-20261211-110352] Playground 잔존 문서·주석(`PlaygroundNumberField.tsx:6` 주석, `COMPONENTS.md` 헤더 자산 수·:331-332 서술) · [IDEA-20261211-110353] 미사용 export(`PlaygroundSelection`·`PlaygroundValues`·`LABEL_MODE_LABELS`) 정리 (`docs/intent/_ideas/INBOX.md`에 병합)
- 알려진 제약: 미사용 export·문서 잔존 서술은 후속 IDEA로 이관, 편집 패널 App 통합 직접 단언은 간접 커버 / 롤백: 미커밋 상태이므로 `git checkout HEAD -- <경로>`·`git restore --staged --worktree`로 복원

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 — 기록 비활성 저장소) · 커밋/PR: - (미확정)
