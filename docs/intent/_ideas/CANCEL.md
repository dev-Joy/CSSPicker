# Cancel Ideas

> 검토 결과 폐기 또는 취소된 아이디어 보관소입니다.
> 형식: `- [IDEA-YYYYMMDD-HHMMSS] 아이디어 한 줄 — 맥락/출처 [CANCEL YYYY-MM-DD: 취소 사유]` (레거시 `IDEA-YYYYMMDD-NN`·`YYYY-MM-DD-NN` 병행 허용)
- [IDEA-20261208-232447] SidePanel 프리셋 버튼: 여러 선언 값을 한 번에 바꾸는 묶음(playground UX 접목). 내장 프리셋 vs 사용자 저장(chrome.storage) 방식 결정 필요 — INT-20261208-232345(인라인 슬라이더·세그먼트) D-03에서 분리, 해당 intent 완료 후 진행 [CANCEL 2026-12-11: Playground 제거(INT-20261211-002004 D-02)로 프리셋 기능이 불필요하다고 판단됨]
- [IDEA-20261211-213807] T-08 후속 확인: Windows 호스트 Hyper-V VM에서 zAgentSet `z_skill_csspicker`·`csspicker` MCP 배포 재검증 + `zAgentSet/README.md` MCP 5종 문구 정리(`csspicker` 반영, zAgentSet 저장소 소관) — 출처: INT-20261204-014558 T-08 후속 메모 분리(2026-12-11) [CANCEL 2026-12-11: zAgentSet 저장소 소관 — zAgentSet _ideas/INBOX.md IDEA-20261211-214757로 이관]
- [IDEA-20261216-160709] Headless 모드 이중 클릭 시 handleSend가 sendPending 가드 결과({kind:'ok',pairs:[]})에도 agentRun.start(pendingBefore)를 중복 호출 가능(sidepanel `App.tsx:1104-1127` 부근, 낮음·회귀 아님) — handleSend 선두에 selectMoveEditLocked 가드 추가 검토(sidepanel `App.tsx`·embed `InspectorPanel.tsx` handleSend, INT-20261216-151402와 연계 검토) — 출처: INT-20261216-151400 잔여 리스크 [CANCEL 2026-12-16: c8595e9 Extension 제거로 sidepanel App.tsx·agentRun 경로 소멸(전제 소멸), 연계 INT-20261216-151402도 cancel — embed handleSend는 sendPending 가드(effects.ts:271-275)로 중복 전송 차단]
