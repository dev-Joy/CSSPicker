---
id: INT-20261208-135602
title: E2E stale preflight 메시지 형식 개선
status: done
priority: P3
created: 2026-12-08
updated: 2026-12-08
updated_at: 2026-12-08T13:56:02+09:00
---

# Intent: E2E stale preflight 메시지 형식 개선

## 문제 (Problem)
- E2E 최신성 preflight stale 메시지 줄이 `(…시각)`으로 끝나 Playwright가 이를 가짜 스택 프레임으로 재표시해 혼동을 준다. 구체 출력: `at - packages/daemon/dist/bin.js (built 2026-12-08T00:53:0)`.

## 제안 결과 (Proposed outcome)
- stale 안내의 메시지 형식을 검토·조정해 Playwright에서 가짜 스택 프레임으로 표시되는 혼동을 줄인다. 예시: `built at …`.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E/Playwright 검증 출력을 확인하는 CSSPicker 개발자.
- 시스템: E2E 최신성 preflight 안내 출력 및 이를 표시하는 Playwright 검증 출력.

## 제약 (Constraints)
- 특별 제약 여부는 현재 미확정이며, 구현 전에 확인해야 한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: - [IDEA-20261208-011217] E2E 최신성 preflight stale 메시지 줄이 `(…시각)`으로 끝나 Playwright가 가짜 스택 프레임(`at - packages/daemon/dist/bin.js (built 2026-12-08T00:53:0)`)으로 재표시 — 메시지 형식 조정(예: `built at …`) 검토, 우선순위 낮음 — 출처: INT-20261207-213139 검증 출력
- D-01: 우선순위 P3 — 근거: 사용자 원문에 “우선순위 낮음” 명시 / 폐기 대안: (해당 사항 없음)
- 참조: `docs/intent/done/INT-20261207-213139-e2e-build-freshness-preflight/result.md:49` stale 메시지 형식 이슈가 후속 intent 후보로 기록됨.
- 참조: `docs/intent/done/INT-20261207-213139-e2e-build-freshness-preflight/intent.md` §제안 결과·§영향 사용자 및 시스템 — 기존 preflight의 제안 결과와 영향 사용자·시스템 범위.
- 범위 밖·전제: stale 안내 형식 개선 검토가 요청 범위이며, 구체 구현 범위는 검토 후 결정한다.
- 환경·재현: OS·셸·버전은 미제공; 제공된 stale preflight 출력의 Playwright 표시 혼동이 재현 맥락이며 별도 재현 명령은 미제공.
- 인계 지시: 구현 전 미해결 제약 여부를 확인한 뒤 stale 안내 형식을 검토하고, `built at …` 예시를 포함해 가짜 스택 프레임 표시의 혼동을 줄이는 최소 변경안을 정한다. 코드 조사는 없음.

## 미해결 질문 (Open questions)
- [x] 구현 전에 확인: 특별 제약(기술·정책·일정·보안 등)이 있는가? → 답변: 특별 제약 없음 (2026-12-08)

## 작업 (Tasks)
- [x] T-01 [P3] stale preflight 안내 형식 개선을 검토하고 최소 변경안을 결정한다. (2026-12-08)

## 결과 (Result)
- stale 산출물 줄을 `— built at <시각> (local)`로 변경하고 검증 21 passed·typecheck exit 0, FR/AC/NFR 전부 PASS(게이트 `조건부-실행` PASS_WITH_NOTES).
- 상세: [result.md](result.md)
