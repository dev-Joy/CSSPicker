---
id: INT-20261211-140649
title: TanStack Start SSR fixture 및 좌표 역매핑 검증
status: done
priority: P2
created: 2026-12-11
updated: 2026-12-11
updated_at: 2026-12-11T15:37:26+09:00
---

# Intent: TanStack Start SSR fixture 및 좌표 역매핑 검증

## 문제 (Problem)
- 기존 fixture 검증은 4종으로 고정되어 있으며 TanStack Start의 SSR 좌표 역매핑은 검증되지 않았다.
- fixture 기반 CSSPicker 검증을 신뢰해야 하는 사용자와 fixture·좌표 역매핑을 유지보수하는 개발자가 영향을 받는다.

## 제안 결과 (Proposed outcome)
- TanStack Start(SSR) fixture를 추가하고 대상 소스 좌표가 원본으로 역매핑되는지 검증한다.
- Next 16 RSC 검증 결과와 혼동하지 않고 TanStack Start의 별도 결과를 확인할 수 있다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 지원 프레임워크에서 CSSPicker 좌표 매핑을 검증·활용하는 사용자.
- 시스템: fixture 프로젝트, E2E 검증 및 CSSPicker 좌표 역매핑.

## 제약 (Constraints)
- 현행 fixture spec은 4종 fixture를 고정하고 있다(`docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md:16,83`).
- Next 16 RSC 검증은 `INT-20261206-190005`에서 완료되었으나 TanStack Start 검증과 대체 관계가 아니다.
- 원 요구는 fixture 추가와 좌표 역매핑 검증이며, 프레임워크 지원 범위를 넘는 변경은 포함하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: - [IDEA-20261208-211426] TanStack Start(SSR) fixture 추가 및 좌표 역매핑 검증 — Next16 RSC는 INT-20261206-190005로 검증 완료, TanStack Start는 미검증 — 출처: z_skill_csspicker 개편 grill(2026-12-08)
- D-01: TanStack Start를 Next 16 RSC와 별도 검증 대상으로 둔다. 근거: Next 16 RSC는 이미 검증 완료됐지만 TanStack Start는 미검증이다. 폐기 대안: Next 16 RSC 결과를 TanStack Start 검증으로 간주한다.
- 참조: `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md:16,83` — active fixture spec은 4종으로 고정되어 있고 examples 목록에 TanStack이 없다.
- 참조: `docs/intent/done/INT-20261206-190005-next-webpack-eval-rsc-sourcemap-remap/result.md:5-7` — Next 16 RSC 좌표 역매핑은 별도 완료 결과로 기록되어 있다.
- 범위 밖·전제: Next 16 RSC 검증의 재수행, 다른 신규 프레임워크 fixture 추가, fixture와 무관한 CSSPicker 기능 변경. 구현 intent이며, 착수 전 Spec/Plan Gate를 통과해야 한다.
- 환경·재현: 저장소는 pnpm 모노레포다. TanStack Start(SSR)는 미검증 상태이며, 원 요구에는 재현 명령·OS·브라우저 버전·측정값이 제공되지 않았다.
- 인계 지시: `z_skill_intent_to_specplan`에서 TanStack Start fixture의 SSR 빌드·실행 경로와 원본 좌표 정답 기준을 정하고, fixture 추가 및 역매핑 E2E 검증을 독립적으로 설계한다. 4종 fixture 제한의 갱신 필요성을 함께 검토한다.

## 미해결 질문 (Open questions)
- [x] 대상 TanStack Start fixture의 버전·렌더 경로와 좌표 역매핑의 정답 비교 기준은 무엇인가? → 답변: 호환 최신·파일 단위 (2026-12-11)

## 작업 (Tasks)
- [x] T-01 [P2] Spec/Plan Gate를 통과하고 TanStack Start SSR fixture 및 좌표 역매핑 검증 기준을 명세한다. (완료: 2026-12-11)

## 결과
- TanStack Start SSR fixture(`examples/tanstack-start-react19-vite8`) 신설·E2E fixture 등록 5종 확장·클릭 좌표의 원본 파일 역매핑을 파일 단위로 검증(커밋 `c36e0a5`, 릴리스 `0773443` v0.1.159). E2E `tanstack-start` 3 passed·코어 회귀 31 passed·`pnpm test` 1,406 passed, 게이트 `조건부-실행` 1-pass PASS_WITH_NOTES. 완료일: 2026-12-11
- 상세: [result.md](result.md)
