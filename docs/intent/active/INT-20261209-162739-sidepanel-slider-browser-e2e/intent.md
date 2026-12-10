---
id: INT-20261209-162739
title: SidePanel 슬라이더·세그먼트 브라우저 실측 E2E 검증
status: active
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
- [ ] T-01 [P2] (착수 시 분해 예정)
  - [ ] S-01 실측 사전 확인(코드 아님): `pnpm build` exit 0 → `pnpm test:e2e --project=ui-shadcn` 기존 스위트 1회 baseline(통과/실패·소요) 기록 + headed 1회로 `[data-property]`·enabled 슬라이더 존재 확인 — 검증: 빌드 exit 0, baseline 요약 1줄, 슬라이더 후보 ≥ 1
  - [ ] S-02 대상 fixture 요소·슬라이더 후보를 spec §3 근거로 확정(후보 0개면 중단·`(대기)` + 사유 보고, E-1/A-1) — 검증: spec §9 A-1 충족 여부 명시
  - [ ] S-03 신규 spec 작성: 시나리오 A = pick → 패널 → `openAdvancedOptions` → enabled 슬라이더 3회 순차 주입 + 5회 동기 burst → computed style·`#__csspicker_preview__` 단언 → 큐 행 수 불변 → SW fetch `/changes` 카운터 0 → `finally` 원복 → `sendPending` → `/\d+건을 전송했습니다\./` → MCP claim 1건·최종값, 시나리오 B = (조건부) 세그먼트 `aria-pressed`·computed style(그룹 0개면 annotation) — 검증: `pnpm typecheck:e2e` exit 0
  - [ ] S-04 신규 spec 단독 실행 3회(`pnpm test:e2e e2e/tests/ui/slider-segment.spec.ts --project=ui-shadcn`, 전체 실행은 `pnpm test:e2e --project=ui-shadcn`) 회차별 결과·소요 기록 — 검증: 3회 연속 pass, retries 0, timeout 상향 0
  - [ ] S-05 `ui-shadcn` project 전체 1회 실행(신규 spec 포함 회귀) + (선택) `pnpm test:e2e:core` 코어 무영향 확인 — 검증: 신규 spec pass + 기존 실패 수 baseline 대비 증가 0
  - [ ] S-06 정적·범위 검증: `pnpm typecheck:e2e`·`pnpm lint`·`pnpm format:check` exit 0, `git diff --stat -- packages/` 0행, 인코딩(UTF-8 No BOM·CR 0·EOF 개행) — 검증: AC-11~AC-13
