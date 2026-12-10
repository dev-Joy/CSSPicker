---
id: INT-20261209-162739
title: SidePanel 슬라이더·세그먼트 브라우저 실측 E2E 검증
status: done
priority: P2
created: 2026-12-09
updated: 2026-12-10
updated_at: 2026-12-09T16:27:39+09:00
---

# Intent: SidePanel 슬라이더·세그먼트 브라우저 실측 E2E 검증

## 문제 (Problem)
- `INT-20261208-232345`(SidePanel 인라인 슬라이더·키워드 세그먼트)는 spec AC-1~AC-12를 단위 테스트(happy-dom, 719건)로만 검증했고, **NFR-6 Chrome 114+ SidePanel 브라우저 실측은 미수행** 상태다(plan §4에서 Tier 2 브라우저 검증을 "선택"으로 규정, 완료 처리 시 잔여로 기록).
- 영향: 드래그 중 미리보기 실시간 반영·큐 미기록·"Pending 일괄 전송" 후 최종값 1건 기록이 실제 브라우저에서 검증되지 않았다.

## 제안 결과 (Proposed outcome)
- Playwright E2E로 다음을 검증한다: ① 요소 pick ② EditPanel의 AdvancedOptions 펼침 ③ 슬라이더 `input` 연속 조작 ④ 페이지 미리보기 실시간 반영(computed style 변화) ⑤ 드래그 중 큐 미기록(`BatchQueue` 미추가)·데몬 `POST /changes` 호출 0건 ⑥ "Pending 일괄 전송" 클릭 후 최종값 1건 기록.

## 영향 사용자 및 시스템 (Affected users and systems)
- 시스템: `e2e/tests/` 신규 spec(및 필요 시 `e2e/support/` 헬퍼), `packages/**` 제품 코드 변경 0건 전제.
- 참조: `e2e/README.md`(측정·preflight 절차), `e2e/support/ui.ts`(`pickFromSidePanel`·`hoverPickTarget`), `e2e/global-setup.ts`(빌드 산출물 최신성 preflight), `docs/intent/done/INT-20261208-232345-sidepanel-inline-slider-segment-controls/{spec.md,result.md}`.

## 제약 (Constraints)
- `AGENTS.md` §4: E2E는 루트 `e2e/`에 배치, `packages/**` 변경 0건 전제.
- 기존 픽스처(ui-shadcn 등) 재사용, retry/timeout 상향 금지.
- 신규 외부 의존성 0건. 인코딩 UTF-8 No BOM·순수 LF·EOF 개행·2-space.
- 검증: `pnpm test:e2e:core`(또는 신규 spec 포함 전체) 통과.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `INT-20261208-232345` 완료 처리 시 잔여 2번(NFR-6 브라우저 실측 미수행)을 별도 회차로 이월(2026-12-09 사용자 결정 — 수동 확인·즉시 E2E 중 "후속 intent 이월" 선택). (출처: 대화 요청)
- D-01: 수동 확인이 아닌 **Playwright E2E 자동화** 채택 — 근거: 회귀 방지·기존 `e2e/` 하네스 재사용 / 폐기 대안: 사용자 수동 확인.
- 참조: `INT-20261208-232345` AC-1~AC-10(슬라이더 범위·`auto` disabled·`350px` 확장·rAF 합치기·키워드 세그먼트)과 D-04(드래그 중 미리보기만·pending은 전송 시 최종값 1건).
- 참조: `e2e/support/ui.ts` `pickFromSidePanel`·`hoverPickTarget`(pick·hover 헬퍼), `e2e/global-setup.ts` 빌드 산출물 최신성 preflight.
- 참조: `docs/intent/done/INT-20261208-232345-sidepanel-inline-slider-segment-controls/spec.md` AC-1~AC-12·`result.md` "잔여 리스크 및 후속" 2번(NFR-6 미수행).
- 범위 밖·전제: 프리셋 버튼(D-03, `IDEA-20261208-232447`로 분리됨), `packages/**` 제품 코드 변경.
- 환경·재현: macOS(darwin)/zsh pnpm 워크스페이스, E2E 실행 `pnpm test:e2e:core`; 측정·preflight 절차는 `e2e/README.md`.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 산출 후 착수, 착수 시 T-01을 ①~⑥ 확인 항목으로 분해.
- 관련 intent: INT-20261208-232345 (done — 본 요구의 모체, 잔여 2번 이월)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] (2026-12-10)
  - [x] S-01 실측 사전 확인 — `pnpm build` exit 0, `ui-shadcn` 기존 스위트 baseline 1회 통과, enabled 슬라이더 후보 실측 확인
  - [x] S-02 대상 확정 — `ui-shadcn` 픽스처의 pick 대상에서 enabled 슬라이더 후보 ≥ 1 확정(spec §9 A-1 충족, 대상 교체 우회 없음)
  - [x] S-03 신규 spec 작성 — `e2e/tests/ui/slider-segment.spec.ts` 389줄(시나리오 A·B), `pnpm typecheck:e2e` exit 0
  - [x] S-04 단독 3회 — `2 passed 0 failed` ×3(5.7s·4.2s·4.3s), retries 0·timeout 상향 0
  - [x] S-05 전체 회귀 — `pnpm test:e2e --project=ui-shadcn` `18 passed 0 failed (34.8s)`, 기존 실패 수 증가 0
  - [x] S-06 정적·범위 — `typecheck:e2e`·`lint` exit 0, `packages/` diff 0행, 인코딩 No BOM·CR 0·EOF 개행·tab 0

## 결과 (Outcome)
- 신규 `e2e/tests/ui/slider-segment.spec.ts`(389줄·2 시나리오)로 슬라이더 3회 순차 + 5회 burst의 미리보기 실시간 반영·큐 미기록·`POST /changes` 0건·전송 후 최종값 1건을 실 브라우저에서 실측 완료(AC-1~AC-13 충족, AC-9는 그룹 존재 분기 B).
- `ui-shadcn` `18 passed 0 failed`·`typecheck:e2e`/`lint` exit 0·`packages/**` diff 0행, 정합성 `조건부-실행` 1-pass + 재판정 1회 PASS_WITH_NOTES(커밋 `8e8c0b2`, v0.1.134).
- 상세: [result.md](result.md)
