---
id: INT-20261216-231234
title: pnpm format:check 기존 위반 23개 파일 일괄 정리
status: done
priority: P2
created: 2026-12-16
updated: 2026-12-17
updated_at: 2026-12-16T23:12:34+09:00
---

# Intent: pnpm format:check 기존 위반 23개 파일 일괄 정리

## 문제 (Problem)
- 기존 포맷 위반 때문에 `pnpm format:check`가 exit 1로 실패해, 매 작업 DoD에 포맷 예외를 기록해야 한다(영향: 저장소에서 작업하는 개발자·에이전트 검증 파이프라인).
- 출처: `docs/intent/done/INT-20261216-151400-dom-move-send-lock-counter/result.md:26` ("위반 12개 파일 모두 이번 변경 무관, `InspectorPanel.tsx`는 HEAD(`66d6200`/`018b602`)에서도 exit 1").

## 제안 결과 (Proposed outcome)
- `pnpm format` 적용 후 `pnpm format:check` exit 0.
- 동작 변경 0(포맷만), 기존 테스트·typecheck 통과.
- 포맷 전용 별도 커밋으로 분리된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 저장소에서 작업하는 개발자·에이전트(DoD 포맷 예외 기록 해소).
- 시스템: packages/cli(7), packages/daemon(1), packages/embed(14), scripts(1) — 위반 23개 파일 목록은 `## 배경 · 결정 · 참조`의 `- 참조:` 참고.

## 제약 (Constraints)
- 포맷 외 로직·네이밍 변경 금지.
- 포맷 전용 커밋 분리.
- 다른 브랜치 작업과 충돌 가능성 — 착수 시점에 `pnpm format:check`로 재측정 필요(위반 목록이 변동될 수 있음).
- AGENTS.md: UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-160710] `pnpm format:check` 기존 위반 12개 파일 일괄 정리(oxfmt, 별도 커밋, `embed/InspectorPanel.tsx`는 HEAD에서도 위반) — 출처: INT-20261216-151400 DoD 예외(Surgical Changes로 미정리) (출처: IDEA-20261216-160710)
- D-01: 범위를 원래 12개가 아닌 현재 위반 23개 전체로 확정(사용자 결정 2026-12-16) — 근거: 원 12개 목록은 파일명 미기록·복원 불가, 23개 전체 정리해야 format:check 통과 / 폐기 대안: 원래 12개 기준 유지.
- D-02: intent로 승격(사용자 결정 2026-12-16) — 근거: 사용자 결정 / 폐기 대안: intent 없이 즉시 수행·HOLD.
- D-03: 정합성 2-pass FAIL 원인인 AC-04 `pnpm lint` 선행 결함에 대해 AC-04 baseline 예외 정정 후 재판정 확정(사용자 결정 2026-12-16) — 근거: 착수 전 HEAD `bf6d914`부터 존재하는 무관한 기존 실패 2건(`oxlint` warning 1건 `packages/embed/components/RangeInput.test.tsx:98:18` `no-setter-return`·`verify-docs.mjs` 실패 4건 `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/spec.md` 97·105·113·139행 `[no-line-ref]`, 모두 diff 밖)이며 `lint:invariants` 18/18·`verify-invariants` 위반 0·`test:scripts` 전건 pass로 포맷 기인 신규 실패 0 확인 / 폐기 대안: 기존 lint 실패를 범위 내 수정(범위 밖).
- 참조: `package.json:17` `"format": "oxfmt packages scripts",`
- 참조: `package.json:18` `"format:check": "oxfmt --check packages scripts",`
- 참조: `package.json:36` `"oxfmt": "^0.81.0"`, 설정 `.oxfmtrc.json` = `{ "singleQuote": true }`
- 참조: 위반 23개 목록(2026-12-16 측정): packages/cli/src/cli.test.ts, packages/cli/src/cli.ts, packages/cli/src/daemon.ts, packages/cli/src/environment.test.ts, packages/cli/src/environment.ts, packages/cli/src/init.test.ts, packages/cli/src/uninstall.test.ts, packages/daemon/src/ws-hub.test.ts, packages/embed/components/HoverPinToggle.test.tsx, packages/embed/components/PreviewEmulationToggle.tsx, packages/embed/embed/InspectorPanel.tsx, packages/embed/embed/auth-client.test.ts, packages/embed/embed/auth-client.ts, packages/embed/embed/config.test.ts, packages/embed/embed/config.ts, packages/embed/embed/connection.test.ts, packages/embed/embed/connection.ts, packages/embed/embed/constants.ts, packages/embed/embed/direct-runtime.test.ts, packages/embed/embed/direct-runtime.ts, packages/embed/embed/styles.css, packages/embed/scripts/build-embed.mjs, scripts/verify-invariants.test.mjs
- 참조: 코드 조사는 zAgent-researcher 반환 사실(위 수치·`경로:라인`).
- 범위 밖·전제: oxfmt 설정 변경·버전 업그레이드, 린트 규칙 변경, CI 훅 추가.
- 환경·재현: 2026-12-16, HEAD `bf6d914`, main, 작업 트리 clean — `pnpm format:check` (루트) → exit 1, "Format issues found in above 23 files."
- 인계 지시: 착수 전 `z_skill_intent_to_specplan`으로 spec/plan 산출 → 착수 시 `pnpm format:check`로 목록 재측정 후 `pnpm format` 적용 → 검증은 `pnpm format:check`·`pnpm typecheck`·`pnpm test`.
- 관련: INT-20261216-151400 (done, 출처 intent)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] Step 1 — 사전 점검·`pnpm format:check` 재측정 baseline 기록 (2026-12-16)
- [x] T-02 [P2] Step 2 — `pnpm format` 적용·`pnpm format:check` exit 0 (2026-12-16)
- [x] T-03 [P2] Step 3 — 변경 파일 목록 대조·포맷 토큰 점검·멱등성 (2026-12-16)
- [x] T-04 [P2] Step 4 — 검증 명령(format:check·typecheck·test·test:scripts·lint·embed build) (2026-12-16, 기존 lint 실패 2건은 승인된 baseline 예외)
- [x] T-05 [P2] Step 5 — 포맷 전용 별도 커밋 (2026-12-17, 커밋 `7d3012a` `style: 기존 format:check 위반 23개 파일 일괄 포맷 정리`, 23 files changed 94+/102-, spec §3 목록 일치·`docs/intent/` 미포함)

## 결과
- 완료일: 2026-12-17 — `pnpm format`으로 기존 위반 23개 파일(cli 7·daemon 1·embed 14·scripts 1)을 포맷 전용 커밋 `7d3012a`(23 files changed, 94+/102-)으로 정리해 `pnpm format:check` exit 0 달성(동작 변경 0).
- Tier 2 검증(`typecheck`·`test`·`test:scripts`·embed `build`·멱등성 exit 0) 및 정합성 게이트 `필수(하드)` 2-pass `PASS_WITH_NOTES`(신규 결함 0) 통과, `pnpm lint` 선행 실패 2건은 D-03 baseline 예외.
- 상세: [result.md](result.md)
