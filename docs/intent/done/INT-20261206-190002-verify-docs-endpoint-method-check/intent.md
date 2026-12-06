---
id: INT-20261206-190002
title: verify-docs 규칙 5(endpoint-registry) METHOD /path 비교 보강
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-06
updated_at: 2026-12-06T23:59:50+09:00
---

# Intent: verify-docs 규칙 5(endpoint-registry) METHOD /path 비교 보강

## 문제 (Problem)
- `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`)가 `/path`만 비교하고 HTTP 메서드를 대조하지 않아, 문서·코드 간 메서드 불일치를 검출하지 못한다.
- 영향: 문서↔코드 엔드포인트 정합성 가드레일에 의존하는 개발자·에이전트.

## 제안 결과 (Proposed outcome)
- 규칙 5(`endpoint-registry`)가 `METHOD /path` 단위로 비교해, 같은 경로라도 HTTP 메서드가 다르면 불일치로 검출한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: `verify-docs` 가드레일을 실행하는 개발자·에이전트.
- 시스템: `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`).

## 제약 (Constraints)
- AGENTS.md §3 Surgical Changes — 규칙 5 외 규칙 동작 변경 금지(IDEA 원문 범위).
- 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-184009] `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`)가 `/path`만 비교하고 HTTP 메서드를 대조하지 않는 문제 보강(`METHOD /path` 비교) — 출처: `docs/intent/done/` 검증(2026-12-06) / 관련: INT-20261204-120552" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-184009, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- 참조: `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`) — `/path`만 비교(IDEA 원문 기재, 라인 미기재)
- 참조: 관련 intent INT-20261204-120552(done — 가드레일 `verify-invariants`/`verify-docs` 도입, INDEX.md 결과 요약)
- 범위 밖·전제: `verify-docs`의 규칙 5 외 규칙과 `verify-invariants`는 범위 밖이다.
- 환경·재현: (해당 사항 없음) — 출처 `docs/intent/done/` 검증(2026-12-06), 재현 명령 미기록
- 인계 지시: `scripts/verify-docs.mjs` 규칙 5 구현 위치 확인 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → `METHOD /path` 비교 보강 및 메서드 불일치 검출 테스트 추가.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] scripts/verify-docs.mjs 규칙 5 METHOD /path 비교 보강 및 순수 헬퍼 export·진입 가드 적용 (2026-12-06)
- [x] T-02 [P2] scripts/verify-docs.test.mjs 메서드 불일치 회귀 테스트 작성 (2026-12-06)
- [x] T-03 [P2] node --test·pnpm lint·pnpm format:check 검증 및 정합성 리뷰 통과 (2026-12-06)

## 결과 (Outcome)
- `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`)를 `METHOD /path` 단위 등록·대조로 보강하고 순수 헬퍼 4종(`normalizePath`, `normalizeEndpoint`, `extractRegisteredEndpoints`, `findEndpointViolations`) named export 및 `main()`·CLI 진입 가드를 적용했다(완료일: 2026-12-06, T-01~T-03 완료).
- `scripts/verify-docs.test.mjs`에 `node:test` 기반 회귀 테스트 5건을 신설해 `node --test`(5/5 Pass)·`verify-docs`(`r5=0`)·`oxlint`(0 errors)·`verify-invariants`(OK)·대상 2파일 `oxfmt --check`(Exit 0) 및 정합성 게이트 `필수(하드)` `2-pass` `PASS_WITH_NOTES`를 통과했다.
- 상세: [result.md](result.md)
