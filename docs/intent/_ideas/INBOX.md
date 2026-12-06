# Idea Inbox

> 상태가 결정되지 않은 미처리 아이디어 수집 풀입니다.
> 형식: `- [IDEA-YYYYMMDD-HHMMSS] 아이디어 한 줄 — 맥락/출처` (레거시 `IDEA-YYYYMMDD-NN`·`YYYY-MM-DD-NN` 병행 허용)
> 승격 시 DONE.md, 보류 시 HOLD.md, 취소 시 CANCEL.md로 이동합니다.
- [IDEA-20261206-010025] scope 선택·영향 인스턴스 확인 문구를 CSS 비전문가용 쉬운 말로 개편("이 버튼만 / 같은 버튼 전부" 등) — 관련: INT-20261206-005538
- [IDEA-20261206-010026] 편집 패널을 메모(자연어) 중심 입력 UX로 개편, CSS 속성 편집은 고급 옵션으로 — 목표: CSS 모르는 사용자도 사용 가능 / 관련: INT-20261206-005538
- [IDEA-20261206-130617] 페어링 토큰을 `chrome.storage.local`에 저장(`packages/extension/lib/daemon-client/pairing-store.ts:39`)하고 setAccessLevel 미호출 — content script 접근 가능 여부 확인 후 `storage.session`+`setAccessLevel('TRUSTED_CONTEXTS')` 또는 접근 제한 검토(재시작 시 재페어링 트레이드오프) — 출처: 성능·보안·최적화 점검 S4(2026-12-06) / 심각도 낮음
- [IDEA-20261206-130618] pointermove 핸들러 throttle 없음(`packages/extension/lib/overlay/controller.ts:111`, `:70-79` elementFromPoint·getBoundingClientRect) — requestAnimationFrame 단위 처리 — 출처: 성능·보안·최적화 점검 P9(2026-12-06) / 심각도 낮음
- [IDEA-20261206-130619] claim heartbeat·연장 API 없음(`packages/daemon/src/change-store.ts:151`, `:288-292`, CLAIM_TIMEOUT 2시간 `packages/shared/src/constants.ts:13`) — 장기 작업 중복 claim 가능, heartbeat/연장 엔드포인트 검토 — 출처: 성능·보안·최적화 점검 O11(2026-12-06) / 심각도 낮음
- [IDEA-20261206-130620] 에이전트 실행 권한 안내: styleRequest 처리 에이전트가 권한 확인 생략 모드로 돌면 D-06 가드 우회 시 방어 수단 없음 → z_skill_csspicker(INT-20261204-014558)에 "편집 권한 확인 모드 권장·허용 경로 프로젝트 한정" 안내 추가 — 출처: 성능·보안·최적화 점검(2026-12-06) / 관련: INT-20261206-005538
