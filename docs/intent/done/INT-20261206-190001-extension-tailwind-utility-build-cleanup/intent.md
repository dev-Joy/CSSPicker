---
id: INT-20261206-190001
title: Extension 빌드 CSS Tailwind v4 유틸리티 미생성 점검·수정 및 구버전 output 정리
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-06
updated_at: 2026-12-06T19:00:01+09:00
---

# Intent: Extension 빌드 CSS Tailwind v4 유틸리티 미생성 점검·수정 및 구버전 output 정리

## 문제 (Problem)
- Extension 빌드 CSS에 Tailwind v4 유틸리티(`overflow-wrap:anywhere`, `min-w-0` 등)가 생성되지 않는다.
- 구버전 `packages/extension/output/chrome-mv3/` 빌드 산출물이 저장소에 커밋되어 있다(`.oxlintrc.json` ignorePatterns 연관).
- 영향: Extension 사이드패널 레이아웃(INT-20261206-005537 줄바꿈 적용분) 사용자, 저장소 유지보수자.

## 제안 결과 (Proposed outcome)
- Extension 빌드 CSS에 사용 중인 Tailwind v4 유틸리티(`overflow-wrap:anywhere`, `min-w-0` 등)가 생성된다.
- 커밋된 구버전 `packages/extension/output/chrome-mv3/`가 정리되고, `.oxlintrc.json` ignorePatterns가 정리 결과와 정합한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Extension 사이드패널 사용자, 저장소 개발자.
- 시스템: `packages/extension` 빌드(Tailwind v4 CSS 생성), `packages/extension/output/chrome-mv3/`, `.oxlintrc.json`.

## 제약 (Constraints)
- AGENTS.md §1 검증 명령: 린트 `pnpm lint`(`oxlint`, `.oxlintrc.json`), 빌드 `pnpm build`.
- AGENTS.md §3 Surgical Changes, 신규 외부 라이브러리 도입 시 `THIRD_PARTY_NOTICES.md` 고지.
- 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-184008] Extension 빌드 CSS에 Tailwind v4 유틸리티(`overflow-wrap:anywhere`, `min-w-0` 등)가 생성되지 않는 문제 점검·수정 및 커밋된 구버전 `packages/extension/output/chrome-mv3/` 정리(`.oxlintrc.json` ignorePatterns 포함) — 출처: `docs/intent/done/` 검증(2026-12-06) / 관련: INT-20261206-005537" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-184008, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- 참조: 관련 intent INT-20261206-005537(done — `QueueItemRow`·`EditPanel`·`ScopeSelector` `[overflow-wrap:anywhere]`/`min-w-0` 적용, INDEX.md 결과 요약)
- 참조: `packages/extension/output/chrome-mv3/` 커밋된 구버전 빌드 산출물(IDEA 원문 기재)
- 참조: `.oxlintrc.json` ignorePatterns(IDEA 원문 기재, 정리 시 함께 조정 대상)
- 범위 밖·전제: INT-20261206-005537의 컴포넌트 클래스 적용 자체는 완료(done)이며 재작업 대상이 아니다. 유틸리티 미생성 원인은 미확정(점검 대상).
- 환경·재현: (해당 사항 없음) — 출처 `docs/intent/done/` 검증(2026-12-06), 재현 명령 미기록
- 인계 지시: `pnpm build` 후 Extension 빌드 CSS에서 `overflow-wrap:anywhere`·`min-w-0` 존재 여부 확인으로 재현 → 원인 점검 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → 수정 및 `packages/extension/output/chrome-mv3/`·`.oxlintrc.json` ignorePatterns 정리.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 구버전 `packages/extension/output/chrome-mv3/` 추적 파일 8개 삭제 및 로컬 잔여 정리 (2026-12-06)
- [x] T-02 [P2] clean build 기준 `sidepanel-*.css` Tailwind v4 유틸리티 생성 재확인 (depends: T-01) (2026-12-06)
- [x] T-03 [P2] `packages/extension/scripts/verify-manifest.mjs` CSS 유틸리티 및 `output/` 부재 회귀 가드 추가·네거티브 검증 (depends: T-02) (2026-12-06)
- [x] T-04 [P2] `.oxlintrc.json` 정합성 확인 및 `pnpm lint`·`format:check`·`typecheck`·`test`·`build` 전체 검증 (depends: T-03) (2026-12-06)

## 결과 (Outcome)
- 구버전 `packages/extension/output/chrome-mv3/` 추적 파일 8개 및 로컬 잔여를 제거해 `.oxlintrc.json`(`".output/**"`) 정합성을 복구하고 `oxlint` 2,494건 경고를 0건으로 해소했다(완료일: 2026-12-06, T-01~T-04 완료).
- clean build 기준 `sidepanel-DB-S0Tj6.css`(16.81 kB)의 `.min-w-0`·`[overflow-wrap:anywhere]` 정상 생성을 확인하고, `verify-manifest.mjs` 회귀 가드 및 `verify-manifest.test.mjs` 단위 테스트 13건을 추가해 `@csspicker/extension` test(88/558)·typecheck·build·정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`를 통과했다.
- 상세: [result.md](result.md)
