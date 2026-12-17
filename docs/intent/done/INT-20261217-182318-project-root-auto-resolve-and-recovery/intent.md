---
id: INT-20261217-182318
title: 프로젝트 루트 자동 확정 및 기존 '루트 미확정' 항목 자동 복구
status: done
priority: P2
created: 2026-12-17
updated: 2026-12-17
updated_at: 2026-12-17T21:15:20+09:00
---

# Intent: 프로젝트 루트 자동 확정 및 기존 '루트 미확정' 항목 자동 복구

## 문제 (Problem)
- WSL↔Windows 크로스 OS 등으로 포트 리스닝 프로세스 cwd 조회(CwdQuery)가 null이거나 루트 표식이 없으면 데몬이 projectRoot를 확정하지 못해(`unresolved`) 큐 항목에 '루트 미확정' 배지가 붙고 workspaceRoot 지정 조회·에이전트 실행에서 제외된다. 현재 사용자는 수동 바인딩(`PUT /project-roots`), `git init`/`package.json` 표식 추가, 처리 후 큐 항목 재등록을 직접 해야 한다.
- 영향 사용자: WSL↔Windows에서 CSSPicker를 쓰는 개발자, MCP로 변경을 소비하는 에이전트.

## 제안 결과 (Proposed outcome)
- 루프백 Origin에서 페이지 소스 경로 힌트와 WSL↔Windows 경로 브리지를 이용해 표식 워크스페이스 루트가 유일하고 홈/파일시스템 루트/조상 가드를 통과하면 프로젝트 루트를 자동 확정하고, 모호하면 후보를 제시한다.
- '루트 미확정' 안내문 아래에서 후보를 1클릭으로 고정하거나 경로를 직접 입력해 바인딩하고, 고정한 바인딩을 해제·재선택할 수 있다. 자동 추론 결과는 임시(캐시)이고 1클릭 고정만 `~/.csspicker/project-roots.json`에 영속한다.
- 루트가 확정되면 기존 '루트 미확정' 항목을 재등록 없이 자동으로 전체 재검증(projectRoot·rootResolutionSource·배지 + 앵커·정의 위치·경고)한다. Pending 전송·에이전트 실행은 기존처럼 사용자 클릭으로만 수행한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: WSL↔Windows 개발자, MCP 소비 에이전트.
- 시스템: `packages/daemon` 루트 해석(`project-root-resolver`, `workspace-root`, `cwd-root-guard`, `os-adapters`, `wsl-path-bridge`), 수동 바인딩(`manual-bindings`, `routes/project-roots`), 변경 파이프라인·검증(`change-pipeline`, `routes/changes`, `change-store`, `code-anchor-verifier`, anchor cache), `packages/shared` 검증·HTTP 스키마, 코어 계약 spec §6, `packages/embed` 큐 UI(`QueueItemRow`, `StatusBadge`, `BatchQueue`)·데몬 클라이언트·연결(`daemon-client/daemon-fetch`, `connection`), 단위·E2E 테스트.

## 제약 (Constraints)
- 기존 우선순위(수동 바인딩 > 포트 cwd > workspaceRoot 교차 확인)와 수동 바인딩 최우선 순위를 유지한다.
- 데몬 `process.cwd()` 사용 금지, 홈 디렉터리·파일시스템 루트(`/`, `C:\`)·홈의 조상은 루트로 확정 금지, 모호한 후보는 자동 선택 금지(추측 금지).
- 자동 추론은 루프백 Origin에만 적용하고 비로컬 Origin은 기존처럼 수동 바인딩만 허용한다(E-07).
- 자동 추론 결과는 영속하지 않고 1클릭 고정만 `project-roots.json`(0600)에 영속한다. 루트 확정으로 기존 항목을 자동 복구해도 Pending 전송·에이전트 실행은 자동화하지 않는다.
- 공유 계약 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 `packages/shared`보다 먼저 갱신한다(AGENTS.md §4.2).
- 타입은 `enum`/`namespace` 대신 `as const` 유니언, 타입 전용 import는 `import type`, Node 대상 상대 import `.js` 확장자(AGENTS.md §4.3). 신규 외부 의존성 금지.
- 인코딩 UTF-8 No BOM·순수 LF·파일 끝 개행. 검증: `packages/shared` 수정 시 `pnpm test`·`pnpm typecheck`, 단일 패키지는 `pnpm --filter <pkg> test`.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "자동화 하길 원하는데" — '루트 미확정' 배지를 없애기 위한 수동 절차(수동 바인딩·표식 추가·재등록)를 자동화하고 싶으며 화면의 미확정 항목이 자동으로 처리되길 원함 (출처: 2026-12-17 사용자 대화)
- D-01: 자동화 대상은 루트 자동 확정 — 근거: 사용자 답변(2026-12-17) / 폐기 대안: 미확정 상태 자동 전송만.
- D-02: 범위는 안전 추론 확장 + 1클릭 바인딩 — 근거: 추측·오바인딩 방지 / 폐기 대안: 불명확 경로 자동 바인딩, UI 없이 API만.
- D-03: 기존 '루트 미확정' 항목은 자동 복구하되 Pending 전송·에이전트 실행은 사용자 클릭 유지 — 근거: 오전송 방지 / 폐기 대안: 자동 전송·실행, 신규 항목만 적용.
- D-04: 추론 소스는 페이지 경로 힌트 + WSL↔Windows 경로 브리지 + 기존 CwdQuery 교차 검증 — 근거: 검증 가능한 신뢰 소스 한정 / 폐기 대안: 프로세스·설정 전수 스캔, 현행 유지.
- D-05: 자동 추론 결과는 임시(캐시)만, 1클릭 고정 시에만 `project-roots.json` 영속 — 근거: stale 경로 고정 방지 / 폐기 대안: 자동 영속, 무캐시 재추론.
- D-06: UI는 항목 안내문 아래 후보 목록 + '이 폴더로 고정' + 직접 경로 입력, 해제·재선택 UI 포함 — 근거: 항목 단위 기존 패턴·오고정 복구 / 폐기 대안: 전역 설정 패널, API만.
- D-07: 후보가 2개 이상(모노레포 루트 vs 하위 패키지, WSL/Windows 양쪽 실존 등)이면 자동 선택하지 않고 후보 제시 후 사용자 선택 — 근거: 모호 후보 추측 금지 / 폐기 대안: 우선순위 자동 선택, 가까운 package.json 자동 선택.
- D-08: 크로스 OS(CwdQuery null)에서도 페이지 경로 힌트를 경로 브리지로 변환한 실존 경로에서 표식 워크스페이스 루트가 유일하고 홈/루트/조상 가드를 통과하면 자동 확정, 불명확하면 후보 제시 — 근거: 크로스 OS에서 실질 자동화 성립 / 폐기 대안: 항상 후보만, 힌트 없이 근접 루트 확정.
- D-09: 비로컬 Origin은 자동 추론·후보·1클릭 바인딩 대상에서 제외(루프백만 자동, 비로컬은 수동 바인딩만) — 근거: 보안 경계 유지(E-07) / 폐기 대안: 비로컬 허용, 비로컬 UI만 제외.
- D-10: 기존 항목 자동 복구 시 projectRoot·rootResolutionSource·배지 + 앵커·정의 위치·경고까지 전체 재검증 — 근거: 루트 확정으로 앵커·보호영역 판정 변경 가능 / 폐기 대안: 루트·배지만 갱신, 새 항목 재등록.
- D-11: 진행 절차는 새 intent → Spec/Plan Gate(코어 계약 §6 선행 갱신 포함) → 구현·검증 — 근거: 공유 계약 변경 수반 / 폐기 대안: 기존 done intent 재개봉, 기록만.
- 참조: `packages/daemon/src/root/project-root-resolver.ts:16-19` 우선순위(수동 바인딩 > 포트 cwd > workspaceRoot 교차 확인 > unresolved)와 데몬 `process.cwd()` 미사용(NFR-03)
- 참조: `packages/daemon/src/root/project-root-resolver.ts:90-106` originKey 단위 portCache TTL 10s 및 manual.onChange 무효화; `packages/daemon/src/root/project-root-resolver.ts:108-115,200-220` resolve 순서(비루프백 manual만); `:117-142` fromAbsoluteHints; `:144-175` fromPortQuery(`port-cwd-fallback`); `:177-196` fromWorkspaceCrossCheck(후보 1개일 때만)
- 참조: `packages/daemon/src/root/workspace-root.ts:47-90` 표식 상향 탐색(`pnpm-workspace.yaml` > workspaces > `.git` > 가장 가까운 `package.json`)
- 참조: `packages/daemon/src/root/cwd-root-guard.ts:20-59` `isFallbackEligibleCwd` 8단계 차단(빈값·드라이브 상대·UNC 루트·비절대·비디렉터리·FS 루트·홈·홈 조상)
- 참조: `packages/daemon/src/path/wsl-path-bridge.ts:16-51,59-86` WSL↔Windows 경로 변환 `wslToWindows`/`windowsToWsl`/`toRuntimePath`; `packages/daemon/src/root/os-adapters/index.ts:20-45` 런타임 디스패치; `packages/daemon/src/root/os-adapters/wsl.ts:27-57,67-88` WSL 브리지 cwd 조회
- 참조: `packages/daemon/src/root/manual-bindings.ts:53-59,109-147` `~/.csspicker/project-roots.json`(0600) 영속·onChange; `packages/daemon/src/routes/project-roots.ts:23-77` GET/PUT/DELETE `/project-roots`; `packages/daemon/src/server.ts:258-271,332` resolver·route 조립
- 참조: `packages/shared/src/schemas/verification.ts:4-12,15-29` `ProjectRootResolutionSource` 7값과 `SourceAnchorVerification`; `packages/shared/src/schemas/http.ts:127-134,261-265` `/project-roots` 스키마
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.5 계약; §6.6.1 확정 순서·`port-cwd-fallback`; §6.6.5 격리 필터
- 참조: `packages/daemon/src/pipeline/change-pipeline.ts:505,524-575,561-565` resolveLocations의 absolutePathHints/relativePath 수집·rootResolver.resolve; `:576-621` 검증 부착; `:733-762` 등록 시점에만 resolveLocations 호출(재검증 경로 없음)
- 참조: `packages/daemon/src/routes/changes.ts:80-96,142-148,166-177` applyIsolation→`updateResolution`; `packages/daemon/src/change-store.ts:33-38,79-82,284-305` `ChangeResolutionPatch`·`updateResolution`; `packages/daemon/src/anchor/code-anchor-verifier.ts:893-1038` 앵커 검증 필드·ambiguous; `packages/daemon/src/cache/anchor-result-cache.ts:1-105` LRU 캐시
- 참조: `packages/embed/components/QueueItemRow.tsx:68-73,84-92,122-131` `rootUnresolved` 판별·`StatusBadge`·`data-warning="project-root-unresolved"` 안내문; `packages/embed/components/StatusBadge.tsx:6-14,71-75` `data-badge="project-root-unresolved"` '루트 미확정'; `packages/embed/components/BatchQueue.tsx:117-131` 렌더 위치
- 참조: `packages/embed/lib/daemon-client/daemon-fetch.ts:47-51,85-139` 데몬 HTTP 클라이언트; `packages/embed/lib/daemon-client/connection.ts:47-59,122-162` WS onEvent·동기화; `packages/embed/lib/edit-store/daemon-adapter.ts:159-212` 현재 `/project-roots` 호출 없음
- 참조: `AGENTS.md:18` 공유 계약 변경 시 코어 계약 spec §6 선행 갱신 규칙
- 참조: `packages/daemon/src/root/project-root-resolver.test.ts:46-107,130-175`, `packages/daemon/src/root/cwd-root-guard.test.ts:58-137`, `packages/daemon/src/routes/project-roots.test.ts:23-128`, `packages/embed/components/QueueItemRow.test.tsx:190-256`, `e2e/tests/ui/project-root-unresolved.spec.ts:17-107` 관련 기존 테스트
- 범위 밖·전제: 전제: 사용자는 데몬 페어링을 마쳤고 대상은 로컬 루프백 Origin이며, WSL↔Windows 경로 브리지가 적용 가능하다. / 범위 밖: 비로컬 Origin 자동 추론, 데몬 `process.cwd()` 사용, 임의 프로세스·파일시스템 전수 스캔, 자동 추론 결과 영속화, Pending 자동 전송·에이전트 자동 실행, 기존 수동 바인딩 우선순위·격리 필터 규칙 변경, 신규 외부 의존성.
- 환경·재현: 사용자 재현 환경은 데몬↔데브서버가 다른 OS(WSL↔Windows)이며, `http://localhost:5174` Vite React 앱의 큐 항목에 '루트 미확정' 배지와 안내문이 표시되고 Pending 전송 후에도 재등록 없이는 배지가 사라지지 않는다(2026-12-17 사용자 화면).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 작성 → `packages/shared`/코어 계약 §6 변경은 계약 선행 갱신 순서 준수 → 구현 시 기존 `packages/embed`(구 문서의 `packages/extension` 경로와 실제 위치가 다름) UI·클라이언트를 기준으로 하고 기존 우선순위·격리 규칙 회귀 테스트와 크로스 OS 경로 브리지·후보 선택·기존 항목 전체 재검증 테스트를 포함한다.

## 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)
- [x] T-01 [P1] 코어 계약 §6 선행 갱신 및 `packages/shared` 스키마·타입 확장 (Step 1·2) (2026-12-17)
- [x] T-02 [P2] resolver 크로스 OS 페이지 힌트 확정·브리지·가드 및 캐시 무효화·후보 수집 (Step 3·4) (2026-12-17)
- [x] T-03 [P2] 후보 조회·고정 라우트 및 루프백 보안·가드 (Step 5) (2026-12-17)
- [x] T-04 [P2] change-pipeline 힌트 수집·재검증 계산, change-store 패치·이벤트, anchor 캐시 보강 (Step 6·7·8) (2026-12-17)
- [x] T-05 [P2] 루트 확정 재검증 오케스트레이션 (Step 9) (2026-12-17)
- [x] T-06 [P2] embed 데몬 클라이언트·어댑터 및 후보·고정·해제 UI·이벤트 반영 (Step 10·11) (2026-12-17)
- [x] T-07 [P2] E2E·전역 검증·회귀 확인 (Step 12) (2026-12-17)

## 결과
- 루프백 페이지 경로 힌트·WSL↔Windows 경로 브리지 기반 `page-hint-walkup` 자동 확정(유일 후보만) 및 TTL 메모리 캐시, 후보 조회·1클릭 고정·직접 경로 입력·바인딩 표시/해제/재선택 UI를 구현했다.
- 루트 확정 시 기존 pending/claimed 항목을 재등록 없이 전체 재검증해 `change:revalidated`로 반영하고 Pending 자동 전송·에이전트 자동 실행은 하지 않는다(커밋 `61ede18`, 게이트 `필수(하드)` 2-pass `PASS_WITH_NOTES`).
- 상세: [result.md](result.md)
