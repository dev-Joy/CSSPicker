---
id: INT-20261211-002004
title: SidePanel Playground 탭(모드) 제거
status: done
priority: P2
created: 2026-12-11
updated: 2026-12-11
updated_at: 2026-12-11T00:20:04+09:00
---

# Intent: SidePanel Playground 탭(모드) 제거

## 문제 (Problem)
- SidePanel에 편집/Playground 모드 전환이 있으나, Playground 모드(INT-20261209-152451로 추가 — 카탈로그 4그룹·프리셋 5종·읽기 전용 프롬프트 미리보기·클립보드 복사, `lib/playground/` 순수 함수 5종 + Step 4a `catalogComputed` 수집)는 INT-20261210-222226 편집 탭 쉬운말 컨트롤·생성 프롬프트와 기능이 대부분 겹친다(차이: 화면 단위·프리셋).
- 영향: 확장 사용자는 용도가 겹치는 탭 2개 중 무엇을 써야 할지 혼란을 겪고, 유지보수자는 중복 기능의 코드·테스트·E2E를 유지해야 한다.

## 제안 결과 (Proposed outcome)
- SidePanel에 편집 탭만 남고 모드 전환 UI가 사라진다.
- Playground 전용 코드·테스트·E2E가 제거되고 빌드·테스트가 통과한다.
- 편집 탭이 재사용 중인 자산은 유지돼 편집 탭 동작은 변하지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: SidePanel을 쓰는 확장 사용자(Playground 진입점 소멸), 유지보수자.
- 시스템: `packages/extension` SidePanel(모드 전환 UI), `packages/extension/lib/playground/`, Playground 전용 컴포넌트·테스트·E2E, Step 4a `catalogComputed` 수집 경로. 정확한 파일 목록은 spec 단계 코드 조사로 확정(`## 제약`).
- 유지 후보(참조 여부 확인 필요): `components/PlaygroundNumberField.tsx`, `components/use-clipboard-copy.ts`, `lib/playground/generate-prompt.ts` 중 공유 헬퍼.

## 제약 (Constraints)
- 파괴적 변경(기능 제거) — 제거 범위는 spec 단계에서 코드 조사로 확정한다(미해결 질문이 아니라 spec 단계 코드 조사 대상).
- 편집 탭이 재사용 중인 자산은 유지한다. 후보: `components/PlaygroundNumberField.tsx`, `components/use-clipboard-copy.ts`, `lib/playground/generate-prompt.ts` 중 공유 헬퍼 — 참조 여부 확인 필요.
- `catalogComputed` 수집이 shared 계약/데몬에 걸치는지 확인 필요하다. 걸치면 `AGENTS.md §4-2` 계약 변경 순서(core-contract spec §6 선갱신 → `packages/shared` 반영)를 준수한다.
- done intent `INT-20261209-152451` 문서는 이력으로 보존하고 수정하지 않는다.
- 선행 의존: `INT-20261211-002003` 완료 후 진행한다(동일 영역 동시 수정 충돌 회피).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "playground탭은 또 왜있는거야 불필요한거아니야?" (출처: 대화 요청 2026-12-11)
- D-01: 분해 — 그룹 2/2: SidePanel Playground 모드 제거 분리, 근거: 사용자 지시(intent A/B 분리) / 폐기 대안: 생성 프롬프트 개선과 단일 intent 병합.
- D-02: Playground 모드를 제거한다. — 근거: 편집 탭 쉬운말 컨트롤·생성 프롬프트와 기능 대부분 중복, 사용자가 불필요로 판단 / 폐기 대안: Playground 유지(페이지 단위·프리셋 용도) — 사용자가 불필요로 판단해 기각.
- D-03: `INT-20261211-002003` 완료 후 착수한다. — 근거: 동일 영역(`components/EditPanel.tsx`·생성 프롬프트 주변) 동시 수정 충돌 회피 / 폐기 대안: 병행 진행.
- 참조: `docs/intent/done/INT-20261209-152451-playground-prompt-generator/` — Playground 모드 도입 이력(카탈로그 4그룹·프리셋 5종·`lib/playground/` 순수 함수 5종 + Step 4a `catalogComputed`).
- 참조: `docs/intent/done/INT-20261210-222226-edit-mode-plain-language-controls/` — 기능이 겹치는 편집 탭 쉬운말 컨트롤·생성 프롬프트.
- 참조: `docs/intent/planned/INT-20261210-235655-remove-layer-3d-view/intent.md` — `PlaygroundPanel.tsx`·`lib/playground/**`의 3D 모듈 import 0건 기록, 같은 `entrypoints/sidepanel/App.tsx`를 수정 대상으로 포함(착수 순서 조율 필요).
- 범위 밖·전제: 편집 탭 기능 변경·신규 프리셋 이관은 하지 않는다. 생성 프롬프트 개선은 `INT-20261211-002003` 소관.
- 환경·재현: SidePanel을 열면 편집/Playground 모드 전환이 노출된다. 검증 명령: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`(shared 변경 시 전체 `pnpm test`·`pnpm typecheck` — `AGENTS.md §4-7`).
- 인계 지시: `INT-20261211-002003` 완료 후 `z_skill_intent_to_specplan` 실행 — spec 단계에서 `zAgent-researcher`로 Playground 참조 그래프(유지 후보 3종 재사용 여부·`catalogComputed` shared/daemon 경계)를 조사해 제거 범위를 확정한다. 파괴적 변경이므로 규칙 4 사전 승인 해당 여부를 plan에서 판정한다.
- 관련 intent: INT-20261211-002003

## 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)
- [x] T-01 [P2] Step 0 사전조건 확인·드리프트 재grep·규칙 4 HITL (spec §9.2)
- [x] T-02 [P2] Playground 전용 파일 삭제 (Step 1, AC-3) (depends: T-01)
- [x] T-03 [P2] App 모드 분기 평탄화 (Step 2, AC-1·AC-2) (depends: T-02)
- [x] T-04 [P2] `catalogComputed` 경로 제거 (Step 3, AC-5) (depends: T-03)
- [x] T-05 [P2] `generate-prompt.ts` 정리 (Step 4, AC-4) (depends: T-02)
- [x] T-06 [P2] `App.test.tsx` 정리 (Step 5, AC-1·AC-2) (depends: T-03)
- [x] T-07 [P3] 주석·`COMPONENTS.md` 정리 (Step 6, AC-7) (depends: T-02)
- [x] T-08 [P2] 전체 검증·브라우저 확인 (Step 7, AC-6·AC-8·AC-9) (depends: T-04, T-05, T-06, T-07)

## 결과
- SidePanel Playground 모드·전용 코드·E2E·`catalogComputed` 경로 제거 완료(삭제 9·수정 13파일, 전량 검증 Exit 0·E2E 46/46·Playwright SidePanel 런타임 검증 통과, 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES). 완료일: 2026-12-11
- 상세: [result.md](result.md)
