# Idea Inbox

> 상태가 결정되지 않은 미처리 아이디어 수집 풀입니다.
> 형식: `- [IDEA-YYYYMMDD-HHMMSS] 아이디어 한 줄 — 맥락/출처` (레거시 `IDEA-YYYYMMDD-NN`·`YYYY-MM-DD-NN` 병행 허용)
> 승격 시 DONE.md, 보류 시 HOLD.md, 취소 시 CANCEL.md로 이동합니다.
- [IDEA-20261208-211425] 비React 단일 HTML(index.html·Tailwind CDN·<style> 블록) 지원 — 현재 PendingChange.reactTarget 필수(packages/shared/src/schemas/pending-change.ts:31)라 소스 좌표 unresolved→z_skill_csspicker skip, 문서 좌표·<style>/class 폴백 위해 shared 계약(spec §6 선행)·확장 변경 필요 — 출처: z_skill_csspicker 개편 grill(2026-12-08)
- [IDEA-20261208-211426] TanStack Start(SSR) fixture 추가 및 좌표 역매핑 검증 — Next16 RSC는 INT-20261206-190005로 검증 완료, TanStack Start는 미검증 — 출처: z_skill_csspicker 개편 grill(2026-12-08)
- [IDEA-20261208-232447] SidePanel 프리셋 버튼: 여러 선언 값을 한 번에 바꾸는 묶음(playground UX 접목). 내장 프리셋 vs 사용자 저장(chrome.storage) 방식 결정 필요 — INT-20261208-232345(인라인 슬라이더·세그먼트) D-03에서 분리, 해당 intent 완료 후 진행
- [IDEA-20261210-235826] 변경 내역(pending change)에 스타일 결정 props(variant·size·sx 등)를 실어 보내기 — INT-20261210-235655(3D 레이어 뷰 전면 삭제) D-04에서 범위 밖으로 분리(2026-12-10)
- [IDEA-20261211-110352] 3D 삭제 후 문서 잔존 정리 — 공유 계약 spec(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` :27·§6.4.2 :400·:547)의 `CAPTURE_3D_SNAPSHOT`/3D 수집 언급, README.md 3D 기능 설명(:3·:71·:87·:161·:233), `docs/code-asset-index/COMPONENTS.md` 재생성(삭제 파일 죽은 링크) — 출처: INT-20261210-235655(2026-12-11) + Playground 잔존: `PlaygroundNumberField.tsx:6` 주석, COMPONENTS.md 헤더 자산 수·:331-332 서술 (출처 INT-20261211-002004)
- [IDEA-20261211-110353] 3D 삭제 후 도달 불가 코드 정리 — `SnapshotNodeRef`·`snapshotNode`·`snapshotBindings`·`SNAPSHOT_NODE_EVICTED` 경로, 생산자 없는 `SNAPSHOT_DIRTY` 계약, 발신자 0건 `CAPTURE_VISIBLE_TAB` SW 라우트, 미사용 `Highlight.restore()`·`isVisible()`, 잔존 3D 주석(types.ts, install.ts, install-content.ts, layer-selection.ts, feature-router.ts:19, provider-bridges.ts), verify-invariants.test.mjs:170 테스트명 불일치 — 출처: INT-20261210-235655(2026-12-11) + Playground 미사용 export `PlaygroundSelection`·`PlaygroundValues`·`LABEL_MODE_LABELS` (출처 INT-20261211-002004)
