---
id: INT-20261225-003529
title: 패널 스크롤 경계에서 포커스 링이 잘리는 문제 수정
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T00:35:29+09:00
---

# Intent: 패널 스크롤 경계에서 포커스 링이 잘리는 문제 수정

## 문제 (Problem)
- `hover 고정` 버튼에 키보드 포커스가 가면 포커스 링 아래쪽 4px이 패널 스크롤 경계에 걸려 잘린다.
- 영향: embed 패널을 키보드로 쓰는 사용자.

## 제안 결과 (Proposed outcome)
- 키보드로 `hover 고정` 버튼에 이동하면 포커스 링이 네 방향 모두 보인다.
- 원인이 스크롤 컨테이너로 확인되면 패널의 다른 버튼·입력에서도 같은 잘림이 없다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 키보드 사용자.
- 모듈: `@csspicker/embed` — `packages/embed/embed/styles.css`(후보), `packages/embed/components/HoverPinToggle.tsx`, `packages/embed/embed/InspectorPanel.tsx`.

## 제약 (Constraints)
- 원인은 추정이며 브라우저에서 확인하지 않았다: Tab 포커스 때 브라우저가 버튼 테두리까지만 스크롤해 바깥 4px이 경계에 걸리는 것으로 보인다.
- 추정이 맞다면 패널의 모든 `.cp-btn`·`.cp-field`에 생길 수 있어, 컨테이너 쪽 `scroll-padding`이 해결 후보다.
- planned/INT-20261224-130819가 같은 버튼의 라벨을 "마우스 올림 상태 고정"으로 바꿀 예정이므로, 테스트가 버튼 문구에 의존하지 않게 한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: embed 패널 `hover 고정` 버튼에 키보드 포커스 시 포커스 링 아래쪽 4px이 패널 스크롤 경계에 걸려 잘림 — packages/embed/components/HoverPinToggle.tsx, INT-20261224-124920 검증 중 발견(변경 전부터 존재, 2026-12-25) (출처: IDEA-20261225-002822)
- D-01: 별도 intent로 진행한다 — 근거: 125449는 이 버튼의 문구 대비만, 130821은 focus-visible 시각 스타일을 범위 밖으로 명시, 130822는 가로 넘침만 다룸
- 참조: `packages/embed/components/HoverPinToggle.tsx` 버튼 `ToggleButton size="sm" className="font-medium"`, 부모 `flex items-center gap-2`, 바깥 `Panel className="space-y-1.5 text-xs"`(padding `p-2.5`)
- 참조: `packages/embed/embed/styles.css` `.cp-btn, .cp-field` — `outline: 2px`, `outline-offset: 2px`(합계 4px). `.cp-embed-panel { overflow: auto }`. `scroll-padding`·`scroll-margin`은 0건
- 참조: `packages/embed/embed/InspectorPanel.tsx` 패널 루트(`data-cp-embed-panel`) 스크롤 컨테이너 `cp-embed-panel space-y-5 p-3.5 text-[15px]`
- 참조: `docs/intent/done/INT-20261224-124920-embed-panel-visual-hierarchy/result.md` "잔여 리스크 및 후속" 절 "`hover 고정` 버튼의 포커스 링 아래쪽 4px이 스크롤 경계에 걸린다."(변경 전부터 있던 문제)
- 범위 밖·전제: 포커스 링의 색·두께 변경, 라벨 변경.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. 패널에서 Tab으로 `hover 고정` 버튼에 이동해 확인한다(이번 조사에서는 미재현, 124920 기록만 확인). 검증 `pnpm --filter @csspicker/embed test` · `pnpm --filter @csspicker/embed build`
- 인계 지시: 첫 행동은 브라우저에서 재현해 원인을 확인하는 것이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-003530, INT-20261224-130819

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 브라우저에서 잘림 재현 및 스크롤 경계 원인 확정 (2026-12-25)
- [x] T-02 [P2] `packages/embed/embed/styles.css` `.cp-embed-panel`에 `scroll-padding: 8px` 적용 (depends: T-01) (2026-12-25)
- [x] T-03 [P2] `e2e/tests/ui/panel-keyboard.spec.ts`에 문구 비의존 회귀 테스트 추가 (depends: T-01) (2026-12-25)
- [x] T-04 [P2] `@csspicker/embed` 단위 테스트·빌드 및 인접 E2E 회귀 검증 (depends: T-02, T-03) (2026-12-25)

## 결과
- 완료일: 2026-12-25. `.cp-embed-panel`에 `scroll-padding: 8px`을 넣어 스크롤 경계의 포커스 링 잘림(4px, 활성 `.cp-pick` 6px)을 없앴고 E2E K-8로 고정했다(정합성 재판정 `PASS_WITH_NOTES`). 상세: [result.md](result.md)
