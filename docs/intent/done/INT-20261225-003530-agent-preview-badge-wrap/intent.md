---
id: INT-20261225-003530
title: 긴 미리보기 제목 옆 '미리보기 중' 배지 접힘 수정
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T00:35:30+09:00
---

# Intent: 긴 미리보기 제목 옆 '미리보기 중' 배지 접힘 수정

## 문제 (Problem)
- 미리보기 제목이 길면 옆의 '미리보기 중' 배지가 3줄로 접혀 상태를 읽기 어렵다.
- 영향: 에이전트 미리보기를 쓰는 embed 패널 사용자.

## 제안 결과 (Proposed outcome)
- 제목이 길어도 배지는 한 줄로 보이고, 줄어드는 쪽은 제목(말줄임)이다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자.
- 모듈: `@csspicker/embed` — `packages/embed/components/AgentPreviewPanel.tsx`, 필요 시 `packages/embed/components/ui/Badge.tsx`.

## 제약 (Constraints)
- `Badge`는 여러 화면의 공통 컴포넌트다. `Badge` 자체를 고치면 영향이 넓고, 사용처에 className을 주면 좁다. 방식은 spec에서 정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 미리보기 제목이 길면 옆의 '미리보기 중' 배지가 3줄로 접힘 — packages/embed/components/AgentPreviewPanel.tsx, INT-20261224-124920 검증 중 발견(변경 전부터 존재, 2026-12-25) (출처: IDEA-20261225-002823)
- D-01: planned/INT-20261224-130822와 합치지 않고 별개로 유지한다 — 근거: 130822는 버튼 행과 가로 넘침이 대상이고 모듈 목록에 AgentPreviewPanel과 Badge가 없음 / 폐기 대안: 130822에 병합(그 intent 수정 필요)
- 참조: `packages/embed/components/AgentPreviewPanel.tsx` 행 `flex items-center justify-between gap-2.5`, 제목 `h2` `truncate text-[15px] font-semibold text-slate-800`(`min-w-0` 없음, `truncate`의 `overflow: hidden`으로 줄어들 수 있음), 배지 `<Badge tone size="sm">`
- 참조: `packages/embed/components/ui/Badge.tsx` `inline-flex items-center`, `rounded px-2 py-1 text-[11px]` — `shrink-0`과 `whitespace-nowrap`이 둘 다 없어 배지도 함께 줄어듦
- 참조: `docs/intent/done/INT-20261224-124920-embed-panel-visual-hierarchy/result.md` "잔여 리스크 및 후속" 절 "프리뷰 제목이 길면 옆의 '미리보기 중' 배지가 3줄로 접힌다."(제목은 모의 데이터로 측정)
- 범위 밖·전제: 버튼 행 줄바꿈과 가로 넘침(130822), 배지 문구 변경.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. 긴 제목의 미리보기를 띄워 확인한다(이번 조사에서는 미재현, 코드 클래스와 124920 기록만 확인). 검증 `pnpm --filter @csspicker/embed test` · `pnpm --filter @csspicker/embed build`
- 인계 지시: 긴 제목으로 접힘을 재현한 뒤 수정한다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-003529, INT-20261224-130822

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 긴 제목으로 배지 접힘 재현 및 대상 코드 확인 (2026-12-25)
- [x] T-02 [P2] `AgentPreviewPanel.tsx` 헤더의 `h2`·`Badge` 클래스 수정 (depends: T-01) (2026-12-25)
- [x] T-03 [P2] `AgentPreviewPanel.test.tsx` 단위 테스트 보강 (depends: T-02) (2026-12-25)
- [x] T-04 [P2] `@csspicker/embed` 테스트·빌드와 브라우저 확인(`e2e/tests/ui/panel-narrow.spec.ts` 추가 포함) (depends: T-03) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 미리보기 제목이 길어도 상태 배지는 한 줄로 유지되고 제목만 말줄임된다. 단위 2건과 E2E N-6으로 고정했다(정합성 1-pass `PASS_WITH_NOTES`). 상세: [result.md](result.md)
