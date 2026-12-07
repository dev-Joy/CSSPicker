---
id: INT-20261206-185957
title: 페어링 토큰 chrome.storage.local 저장·setAccessLevel 미호출 보강
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: 페어링 토큰 chrome.storage.local 저장·setAccessLevel 미호출 보강

## 문제 (Problem)
- 페어링 토큰을 `chrome.storage.local`에 저장(`packages/extension/lib/daemon-client/pairing-store.ts:39`)하고 setAccessLevel을 호출하지 않아, content script에서 토큰 접근이 가능할 수 있다(접근 가능 여부 미확인).
- 영향: Extension 사용자·로컬 데몬 페어링 보안. 심각도 낮음(성능·보안·최적화 점검 S4).

## 제안 결과 (Proposed outcome)
- content script 접근 가능 여부를 확인하고, `storage.session`+`setAccessLevel('TRUSTED_CONTEXTS')` 또는 접근 제한으로 페어링 토큰이 신뢰 컨텍스트에서만 접근되도록 보강된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker Extension·데몬 페어링 사용자.
- 시스템: `packages/extension/lib/daemon-client/pairing-store.ts`(토큰 저장), Extension content script 경로, INT-20261204-014558 D-09 코어 E2E 하네스(`chrome.storage.local` 직접 주입 — 저장소 전환 시 수정 필요, D-02).

## 제약 (Constraints)
- AGENTS.md §4.6 보안 불변 규칙: 페어링 토큰을 로그·stdout·커밋에 남기지 않는다.
- AGENTS.md §4.1: `extension`은 Node 내장 모듈을 import하지 않는다.
- 트레이드오프: `storage.session` 전환 시 재시작 시 재페어링 필요(IDEA 원문).
- 단일 패키지 수정 시 `pnpm --filter <pkg> test`(AGENTS.md §4.7), 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-130617] 페어링 토큰을 `chrome.storage.local`에 저장(`packages/extension/lib/daemon-client/pairing-store.ts:39`)하고 setAccessLevel 미호출 — content script 접근 가능 여부 확인 후 `storage.session`+`setAccessLevel('TRUSTED_CONTEXTS')` 또는 접근 제한 검토(재시작 시 재페어링 트레이드오프) — 출처: 성능·보안·최적화 점검 S4(2026-12-06) / 심각도 낮음" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-130617, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- D-02: 영향 범위에 INT-20261204-014558 D-09 코어 E2E 하네스(`chrome.storage.local` 직접 주입) 수정 포함 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), `storage.session` 전환 시 하네스 주입 경로 회귀 / 폐기 대안: E2E 하네스 파급 확인만
- 참조: `packages/extension/lib/daemon-client/pairing-store.ts:39` 페어링 토큰 `chrome.storage.local` 저장(IDEA 원문 기재, 착수 시 라인 재확인)
- 참조: INT-20261204-014558 D-09 — 코어 E2E 하네스가 임시 홈 페어링 정보를 Service Worker `chrome.storage.local`에 직접 주입(저장소 변경 시 E2E 하네스 파급 확인 대상)
- 참조: `packages/extension/entrypoints/pair.content.ts` 토큰을 SW로 `sendMessage`만 하고 storage에 직접 쓰지 않음(2026-12-06 확인)
- 범위 밖·전제: content script 접근 가능 여부는 미확인 전제이며, 확인 결과 접근 불가이면 변경 범위가 축소될 수 있다.
- 환경·재현: (해당 사항 없음) — 출처 점검 S4(2026-12-06), 실측 재현 기록 없음
- 인계 지시: 먼저 content script에서 `chrome.storage.local` 토큰 접근 가능 여부를 확인 → 미해결 질문(보강 방식) 확정 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 구현.

## 미해결 질문 (Open questions)
- [x] 보강 방식 — `storage.session`+`setAccessLevel('TRUSTED_CONTEXTS')` 전환(재시작 시 재페어링 트레이드오프 수용) vs 접근 제한 중 어느 방식을 채택할지. → 답변: `storage.session` 전환(기본 접근 수준 TRUSTED_CONTEXTS, 필요 시 `setAccessLevel('TRUSTED_CONTEXTS')` 명시) + 데몬 호출을 background(service worker) 전용으로 한정, 브라우저 재시작 시 재페어링 감수 — 근거: `storage.local`은 content script 접근을 막을 수 없음. 선행 확인: content script의 토큰 직접 접근 여부(있으면 background 메시징 이관 동반), TTY 복사형 페어링이면 재페어링 UX 개선 동반 (2026-12-06)

## 작업 (Tasks)
- [x] T-01 [P2] background.ts·sidepanel/App.tsx storage.session 전환, setAccessLevel('TRUSTED_CONTEXTS')·레거시 storage.local 1회 정리, 주석·단위 테스트 정합화 (2026-12-07)
- [x] T-02 [P2] INT-20261204-014558 D-09 코어 E2E 하네스 토큰 주입 경로를 보강 방식(`storage.session`)에 맞춰 수정 (depends: T-01) (2026-12-07)

## 결과
- 페어링 토큰 저장소를 `browser.storage.session`으로 전환하고 SW 기동 시 `hardenPairingStorage`로 `setAccessLevel('TRUSTED_CONTEXTS')` 명시 및 레거시 `storage.local` 평문 토큰 1회 best-effort 정리와 단위 테스트·주석 정합화를 완료했다(T-01).
- 코어 E2E 하네스(D-09) 토큰 주입·조회 경로 및 타입 선언을 `chrome.storage.session`으로 전환하고, `typecheck`·`build`·`oxlint`·`verify-invariants`·`@csspicker/extension` test(89/567)·Playwright `pairing.spec.ts` 및 정합성 게이트 `필수(하드)` `2-pass` `PASS_WITH_NOTES`를 통과했다(T-02, 완료일: 2026-12-07).
- 상세: [result.md](result.md)
