# Idea Inbox

> 상태가 결정되지 않은 미처리 아이디어 수집 풀입니다.
> 형식: `- [IDEA-YYYYMMDD-HHMMSS] 아이디어 한 줄 — 맥락/출처` (레거시 `IDEA-YYYYMMDD-NN`·`YYYY-MM-DD-NN` 병행 허용)
> 승격 시 DONE.md, 보류 시 HOLD.md, 취소 시 CANCEL.md로 이동합니다.

- [IDEA-20261216-160709] Headless 모드 이중 클릭 시 handleSend가 sendPending 가드 결과({kind:'ok',pairs:[]})에도 agentRun.start(pendingBefore)를 중복 호출 가능(sidepanel `App.tsx:1104-1127` 부근, 낮음·회귀 아님) — handleSend 선두에 selectMoveEditLocked 가드 추가 검토(sidepanel `App.tsx`·embed `InspectorPanel.tsx` handleSend, INT-20261216-151402와 연계 검토) — 출처: INT-20261216-151400 잔여 리스크
- [IDEA-20261216-160710] `pnpm format:check` 기존 위반 12개 파일 일괄 정리(oxfmt, 별도 커밋, `embed/InspectorPanel.tsx`는 HEAD에서도 위반) — 출처: INT-20261216-151400 DoD 예외(Surgical Changes로 미정리)
