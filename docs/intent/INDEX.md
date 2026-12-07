# Intent Index
> 이 파일은 `docs/intent/` 폴더 스캔 결과로 재작성되는 대장입니다. 직접 편집하지 않습니다.
> Last updated: 2026-12-08

## 요약
| 상태 | planned | active | hold | done | cancel | **합계** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 건수 | 8 | 0 | 0 | 21 | 1 | **30** |

## Planned (미착수)
| ID | 제목 | 우선순위 | 태스크 | 갱신 |
| :--- | :--- | :--- | :--- | :--- |
| [INT-20261204-014558](planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/intent.md) | CSSPicker 검증·배포 — Fixture 4종 Playwright E2E·OS 크로스 검증·z_skill_csspicker 연동(z_skill_domirror 대체) | P2 | 7/8 | 2026-12-06 |
| [INT-20261206-145500](planned/INT-20261206-145500-automated-security-fuzzing-and-perf-guardrails/intent.md) | 자동화 보안 퍼징·정적 가드 및 성능 회귀 계측 가드레일 도입 | P2 | 0/3 | 2026-12-06 |
| [INT-20261206-185959](planned/INT-20261206-185959-claim-heartbeat-extension-api/intent.md) | claim heartbeat·연장 API 도입 검토(장기 작업 중복 claim 방지) | P2 | 0/1 | 2026-12-06 |
| [INT-20261206-190000](planned/INT-20261206-190000-csspicker-skill-permission-guidance/intent.md) | z_skill_csspicker 에이전트 편집 권한 확인 모드 권장·허용 경로 프로젝트 한정 안내 추가 | P2 | 0/1 | 2026-12-06 |
| [INT-20261206-190003](planned/INT-20261206-190003-definition-location-path-format-unify/intent.md) | definitionLocation.file(절대)·reactTarget.location.file(상대) 경로 표기 통일 검토 | P2 | 0/1 | 2026-12-06 |
| [INT-20261207-213138](planned/INT-20261207-213138-hover-portal-pick-flake/intent.md) | hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명 | P2 | 0/2 | 2026-12-07 |
| [INT-20261206-005147](planned/INT-20261206-005147-layer-3d-detached-window/intent.md) | 3D 레이어 뷰 별도 데스크탑 창 모드 | P3 | 0/1 | 2026-12-06 |
| [INT-20261207-213140](planned/INT-20261207-213140-token-batch-flaky-reclassify/intent.md) | token-batch E2E flaky 재분류(재발 관측 기반) | P3 | 0/2 | 2026-12-07 |

## Active (작업 중)
| ID | 제목 | 우선순위 | 태스크 | 갱신 |
| :--- | :--- | :--- | :--- | :--- |

## Hold (보류)
| ID | 제목 | 보류 사유 | 재개 조건 | 갱신 |
| :--- | :--- | :--- | :--- | :--- |

## Done (완료)
| ID | 제목 | 완료일 | 결과 요약 |
| :--- | :--- | :--- | :--- |
| [INT-20261206-011009](done/INT-20261206-011009-pick-layer-cycling/intent.md) | Pick 중 페이지 위 층 순환 선택(Alt+휠·↑↓·층 목록) | 2026-12-07 | `LayerSelection`·`pickId` 바인딩·양 world LRU 20(T-01), `185958` 단일 rAF 통합 `Alt+휠`·`↑`/`↓` 순환·`isTrusted` 보안(T-02), Shadow DOM 층 목록 팝업·`LAYER_STACK`(T-03), Breadcrumb 2D 하이라이트(T-04) 구현(`packages/shared` 변경 0건, `@csspicker/extension` test 92/605·Playwright E2E 2 passed·NFR-1 `p95Ms=0.0375`·게이트 `필수(하드)` 2-pass 재판정 PASS) |
| [INT-20261206-011544](done/INT-20261206-011544-daemon-project-root-hint-hardening/intent.md) | 페이지 유래 절대경로 힌트로 projectRoot 조작 가능 — 경로 위조 방어 보강 | 2026-12-06 | 포트 cwd 우선 재정렬·내부 힌트 이중 검증, 상위 루트 포함 제거·루트 밖 MCP 차단·보조 필드 strip/redact, OS/UNC/WSL 정규화 및 `QueueItemRow` 차단 안내 UI 반영(커밋 `a864f82`, v0.1.32, `packages/shared` 변경 0건) |
| [INT-20261204-014556](done/INT-20261204-014556-core-contract-bridge-daemon/intent.md) | CSSPicker 코어 — 모노레포·공유 계약 SSOT·Local Bridge 데몬·Source Map·MCP 프록시 | 2026-12-04 (재완료 2026-12-05) | 공유 계약·데몬 브리지/보안·MCP 프록시·Extension 코어 구현 완료(커밋 `309b96a`, 테스트 606건·게이트 PASS_WITH_NOTES), §6.6.2 확정(T-08)·역매핑 갭 보정(T-10) |
| [INT-20261204-014557](done/INT-20261204-014557-extension-picker-editor-ui/intent.md) | CSSPicker Extension UI·편집 — 2D Pick·프리뷰 엔진·엣지케이스 UX·편집 Diff·3D 레이어 뷰 | 2026-12-05 | T-02~T-08 완료 — 2D Pick·Breadcrumb·`scope`·프리뷰 엔진·A1~A4·A6·편집 Diff/`instanceCount`·3D 레이어 뷰 구현(커밋 `90663a3`, 테스트 532건·게이트 PASS_WITH_NOTES), 브라우저 E2E는 ③ 소관 |
| [INT-20261204-120552](done/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/intent.md) | 통합 Spec 동기화·보안/계약 보완·도구 채택 및 역매핑 스파이크 | 2026-12-05 | ①②③ 문서 동기화·가드레일(`verify-invariants`/`verify-docs`)·6매트릭스 역매핑 스파이크(mapped 6/6, Playwright 1.65.2)·① §6.6.2 확정(`3e5138b`, 621 tests, PASS_WITH_NOTES) |
| [INT-20261206-005146](done/INT-20261206-005146-layer-3d-real-component-planes/intent.md) | 3D 레이어 뷰 실제 컴포넌트 렌더 층(react-anatomy 스타일) | 2026-12-07 | SidePanel·Overlay 배경 `z=0` 회전 동기화(T-01), 자기 박스 전용 computed-style diff 복제·allowlist 정제/민감정보 마스킹·단일 `sandbox=""` iframe `srcdoc`+동적 `<meta CSP>`·직접 통신/Port 청킹·LOD/단축키·Overlay CSP 폴백(T-02), `'snapshot-node'` 바인딩·LRU 20 재수집 폴백(T-03) 및 `THIRD_PARTY_NOTICES.md`·`145500/spec.md` 정합화 완료(`pnpm test` 156/1,160+·Playwright `layer-3d-planes.spec.ts` 2 passed·게이트 `필수(하드)` 2-pass PASS_WITH_NOTES) |
| [INT-20261206-005537](done/INT-20261206-005537-sidepanel-long-path-wrap/intent.md) | 사이드패널 긴 소스 경로 줄바꿈 미적용으로 가로 넘침 | 2026-12-06 | `QueueItemRow`·`EditPanel`·`ScopeSelector` `[overflow-wrap:anywhere]`/`min-w-0` 적용 및 200자+ 회귀 테스트 3건 추가(테스트 87/542·`ego-browser` 360px `scrollWidth <= clientWidth`·게이트 PASS_WITH_NOTES) |
| [INT-20261206-005538](done/INT-20261206-005538-note-only-send-to-pending/intent.md) | 자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용 | 2026-12-07 | `styleRequest` 전용 필드·`StyleRequestInput` 입력란 신설 및 전송 불변식 확장(메모 단독 금지 유지), shared 상한·정제·데몬 저장 전 정제·MCP `userDesiredVisualResult` 단일 노출·큐 요약 반영(커밋 `1e006da`, extension 97/660·daemon 40/376·shared 14/125·mcp-server 8/39·`typecheck` Exit 0; 잔여: AC-9 브라우저·2-pass 정합성 증거·lint/format 무관 실패) |
| [INT-20261206-130548](done/INT-20261206-130548-daemon-request-path-load-guard/intent.md) | 데몬 요청 경로 부하 방어 — 동기 파일 I/O 비동기화·캐시 및 입력 상한 | 2026-12-07 | 요청 경로 7개 모듈 fs 비동기화(AC-01)·파일+`maskCode` LRU(256/50MiB·Single-flight)·앵커 LRU(1024)·shared 입력 상한(400)/큐 1000·전역 in-flight 16(429)·outside-root TTL/축출·WS 32/1MiB/30s·pair-code `timingSafeEqual`/5회 폐기 및 extension `rate_limited`·MCP 429 전파, pending 폴링 p50 57.9ms→4.3~4.4ms·p95 66.6ms→5.2~5.5ms(커밋 `d2fea99`, v0.1.53, test 166/1,283·E2E 2회 통과·게이트 `필수(하드)` 2-pass PASS_WITH_NOTES) |
| [INT-20261206-185955](done/INT-20261206-185955-scope-label-plain-language/intent.md) | scope 선택·영향 인스턴스 확인·skip 사유 라벨 문구 쉬운 말 개편 | 2026-12-07 | `ScopeSelector`·`InstanceImpactBadge`·`StatusBadge`·`QueueItemRow`·`selectors` 문구 쉬운 말 개편 + 신규 `components/scope-labels.ts` 공통 라벨 맵(T-01~T-05), extension test 97/668·typecheck·build(`verify-manifest` ok)·format:check Exit 0(`pnpm lint` Exit 1은 `verify-docs` 베이스라인 11건), 게이트 `조건부-실행` 재판정 PASS_WITH_NOTES(`84a2434`, v0.1.51) |
| [INT-20261206-185956](done/INT-20261206-185956-note-first-edit-panel-ux/intent.md) | 편집 패널 자연어 스타일 요청(styleRequest) 입력란 중심 UX 개편·메모 보조 입력·CSS 속성 편집 고급 옵션화 | 2026-12-07 | `EditPanel` `styleRequest` 중심 배치·CSS 편집 기본 접힘 고급 옵션화 및 `AdvancedOptions`(접힘 토글·`변경 N건` 배지)·`NoteInput` 보조 정리(T-02), 접힘/펼침·재접힘 회귀 테스트와 E2E 헬퍼 4종 갱신(T-03·T-04), lint·format·typecheck·test·build Exit 0 및 정합성 `조건부-실행` 재판정 PASS_WITH_NOTES(`d46f39f`) |
| [INT-20261206-185957](done/INT-20261206-185957-pairing-token-storage-hardening/intent.md) | 페어링 토큰 chrome.storage.local 저장·setAccessLevel 미호출 보강 | 2026-12-07 | 페어링 토큰 저장소 `browser.storage.session` 전환·`hardenPairingStorage`(`setAccessLevel('TRUSTED_CONTEXTS')`·레거시 `storage.local` 1회 정리)·코어 E2E 하네스(D-09) 및 주석/테스트 정합화(`@csspicker/extension` test 89/567·`typecheck`·`build`·`oxlint` 0 errors·Playwright `pairing.spec.ts` 1 passed·게이트 `필수(하드)` `2-pass` PASS_WITH_NOTES) |
| [INT-20261206-185958](done/INT-20261206-185958-overlay-hover-pointermove-throttle/intent.md) | 오버레이 hover pointermove 핸들러 requestAnimationFrame 단위 throttle | 2026-12-07 | `controller.ts` 단일 rAF 루프 코얼레싱(`pendingPoint`·`frameScheduled`·`cancelPendingFrame`·`updateHover`·`flushHover`·`scheduleHoverFrame`·`setTimeout(0)` 폴백·`disable()` 취소/`active` 이중 가드·`requestFrame?`/`cancelFrame?` 주입) 및 `controller.test.ts` 14건 통과(`@csspicker/extension` test 89/577·`typecheck`·`build`·`oxlint`·`verify-invariants`·대상 2파일 `oxfmt --check` Exit 0·게이트 `조건부-실행` `1-pass` PASS_WITH_NOTES) |
| [INT-20261206-190001](done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/intent.md) | Extension 빌드 CSS Tailwind v4 유틸리티 미생성 점검·수정 및 구버전 output 정리 | 2026-12-06 | 구버전 `output/chrome-mv3/` 8개 삭제(`oxlint` 2,494건 경고 0건 해소)·clean build Tailwind v4 유틸리티 생성 확인·`verify-manifest.mjs` 회귀 가드 및 13개 단위 테스트 추가(테스트 88/558·typecheck·build·게이트 PASS_WITH_NOTES) |
| [INT-20261206-190002](done/INT-20261206-190002-verify-docs-endpoint-method-check/intent.md) | verify-docs 규칙 5(endpoint-registry) METHOD /path 비교 보강 | 2026-12-06 | `scripts/verify-docs.mjs` 규칙 5 `METHOD /path` 비교 보강·순수 헬퍼 4종 export·`main()` CLI 진입 가드 적용 및 `scripts/verify-docs.test.mjs` 회귀 테스트 5건 추가(`node --test` 5/5·`r5=0`·`oxlint` 0 errors·게이트 `필수(하드)` `2-pass` PASS_WITH_NOTES) |
| [INT-20261206-190004](done/INT-20261206-190004-effects-tabid-filter-parity/intent.md) | edit-store effects.ts change:applied·change:skipped 프리뷰 제거 tabId 필터 reducer.ts 일치화 | 2026-12-07 | `effects.ts`에 `matches`·`findMatching` 추가 및 `change:applied`·`change:skipped` 전수 `tabId` 필터 대조 적용(`reducer.ts` diff 0줄), `effects.test.ts` 다중 탭 단위 테스트 5건 추가(`@csspicker/extension` test 88/563·typecheck·`oxlint` 0 errors·`verify-invariants` 0건·게이트 `조건부-실행` `1-pass` PASS_WITH_NOTES) |
| [INT-20261206-190005](done/INT-20261206-190005-next-webpack-eval-rsc-sourcemap-remap/intent.md) | Next Webpack 인라인 eval 소스맵 자동 역매핑 및 RSC 서버 원본 라인 좌표 역매핑 | 2026-12-07 | 데몬 `next-eval-sourcemap-resolver` 신설(Next eval·Webpack/Turbopack RSC `.next` 로컬 역매핑·projectRoot 탈출/symlink 차단·공유 스캔 예산)·`change-pipeline` 2차 로컬 역매핑·extension 서버 프레임 폴백·`014556` §6.6.2 표 동기화, 실 fixture 클라이언트·RSC 좌표 일치(커밋 `edb2307`, v0.1.56, daemon 47/458·extension 98/676·게이트 `필수(하드)` 2-pass PASS_WITH_NOTES; X-14 `test.fail` 제거는 014558 인계) |
| [INT-20261207-165902](done/INT-20261207-165902-190001-ac-build-output-path/intent.md) | 빌드 출력 경로 변경 반영 — INT-20261206-190001 AC 개정 | 2026-12-07 | `190001`(done) spec §1 목표·§2 In-scope 3항을 현행 파이프라인(`outDir: 'output'`·`output/chrome-mv3` 검증·구버전 `output/` 가드 부재) 기준으로 정정하고 `## 개정 이력` 1줄(`1e006da`) 추가(커밋 `eb19c6c`, 소스·설정·스크립트 변경 0건·`verify-invariants` Exit 0, `verify-docs` 기존 r4=11·draft=18만 잔존 비차단) |
| [INT-20261207-165903](done/INT-20261207-165903-style-request-invisible-char-sanitize/intent.md) | styleRequest 비가시 문자 정제 범위 확대 | 2026-12-07 | D4 비가시 문자·variation selector 정제 추가 및 `014556` §6.1.6 D-06④·`005538` NFR-5/AC-1 동기화, shared +16·daemon +2·extension draft/provider 회귀 테스트 보강(`pnpm test` shared 141·daemon 378·extension 668·mcp 39, 실패 0·`typecheck`/`build`/`format:check` Exit 0·E2E 신규 회귀 0·게이트 `필수(하드)` 2-pass PASS_WITH_NOTES, `c7940b1`) |
| [INT-20261207-165904](done/INT-20261207-165904-e2e-flaky-tracking-token-batch-hover-portal/intent.md) | E2E flaky 추적 — token-batch·hover-portal 3D 스냅샷 타임아웃 | 2026-12-07 | 기준선 `d46f39f` 분리 worktree 대조로 4건 분류(domirror-gaps E-9·hover-portal 3D는 계약 변경 미반영 테스트 노후화로 테스트만 수정, token-batch는 4회 전부 통과 flaky/미재현, `driver.resolution[next-webpack]`은 설계된 예상 실패), 제품 코드 변경 0건·e2e 2파일만 수정, spec §3 계약 서술 정정 및 `verify-docs` r4 11→0, `pnpm lint`/`format:check`/`typecheck:e2e` Exit 0 |
| [INT-20261207-213139](done/INT-20261207-213139-e2e-build-freshness-preflight/intent.md) | E2E 빌드 산출물 최신성 preflight 및 baseline 전용 3건 재측정 | 2026-12-08 | `e2e/support/build-freshness.ts` 신규·`e2e/global-setup.ts` 빌드 산출물 최신성 preflight(4개 그룹 mtime 비교·stale 시 경로·빌드 명령 안내 후 중단, 테스트 전용 파일 제외·외부 확장 경로 skip)·`e2e/README.md` 측정/baseline 재측정 절차, baseline `d46f39f` 신규 빌드 3 passed로 "status 혼합 빌드 산출물" 가설 검증(커밋 `fb6dccf`, v0.1.59, `packages/`·의존성 변경 0건·`typecheck:e2e` Exit 0·`pnpm lint` Exit 1은 213140 사전 위반·게이트 `조건부-실행` 1-pass PASS_WITH_NOTES) |

## Cancelled (취소)
| ID | 제목 | 취소 사유 | 취소일 |
| :--- | :--- | :--- | :--- |
| [INT-20261204-181100](cancel/INT-20261204-181100-four-intent-document-sync/intent.md) | CSSPicker 4개 intent 문서·구현 현황 정합화 | 문서 동기화 소유권 중복 해소 — `INT-20261204-120552` D-11(2026-12-04 사용자 결정)로 4개 문서군 상태·결정·계획 정합화를 120552 단일 intent로 통합. | 2026-12-04 |
