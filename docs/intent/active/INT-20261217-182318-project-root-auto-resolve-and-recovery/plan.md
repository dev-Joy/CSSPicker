# Plan: 프로젝트 루트 자동 확정 및 기존 '루트 미확정' 항목 자동 복구
- Intent: [INT-20261217-182318](intent.md) | Tier: 3 | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T21:15:20+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict) 산정**: `packages/shared` 공유 계약(스키마·타입·HTTP·WS 이벤트) 변경, `packages/daemon`(resolver·경로 브리지·라우트·change-pipeline·change-store·anchor cache)와 `packages/embed`(UI·daemon client·reducer) 및 E2E까지 다중 패키지 구조 변경이 포함된다. 코어 계약 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.5·§6.6.1·§6.6.5 선행 갱신이 필요하다(AGENTS.md:18).
- **§A 게이트 판정**: `필수(하드)` — 근거 ① Tier 3, ② 공개 계약 변경(shared 스키마·HTTP/WS 이벤트·코어 계약 §6 선행 갱신). 방식 2-pass. 구현 완료 조건은 `zAgent-code-tester` Pass + `zAgent-conformance-reviewer` 2-pass `PASS`/`PASS_WITH_NOTES`(비차단 근거 1줄) 확보다.
- **설계 산출물**: 구현 착수 시 `zAgent-code-planner`로 세부 시그니처·초안 확정(§6.2 초안 목록). intent.md 태스크는 §3 매핑 기준으로 T-01~T-07로 분해되어 있다.

## 2. 실행 순서 (Steps)
각 Step은 원자적 구현·검증·롤백 단위다. 공통 롤백은 해당 Step의 git 변경 되돌리기(git checkout)이며, 각 Step 완료 시 타입체크·대상 테스트를 실행한다.

### Step 1. 코어 계약 §6 선행 갱신 (문서)
- 대상: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.5, §6.6.1, §6.6.5.
- 내용: `ProjectRootResolutionSourceSchema` 신규 소스(초안 `'page-hint-walkup'`) 또는 기존 재사용 결정, 페이지 경로 힌트 기반 확정 순서(D-08)·후보 제시·루프백 전용·가드(E-07 유지) 명시, 후보/재검증 API·WS 이벤트 계약(초안) 및 §6.6.5 격리 필터 불변(응답 시 교차 확정은 스토어 불변) 명시.
- 검증: `node scripts/verify-docs.mjs`(루트 `pnpm lint` 구성요소) 또는 문서 규격 검토, §6.1.5·§6.6.1·§6.6.5에 일관된 계약 기재 확인.
- 롤백: 계약 문서 변경 되돌리기(코드 미변경 시점).
- 매핑: FR-08, AC-10.

### Step 2. `packages/shared` 스키마·타입 확장
- 대상: `packages/shared/src/schemas/verification.ts`(`:4-12` 소스 enum), `packages/shared/src/schemas/http.ts`(`:127-134,261-265` 후보/고정 스키마), WS 이벤트 타입 정의 위치(초안), `packages/shared/src/schemas/codes.ts`(필요 시 reason 코드 확인), 변경 입력의 `sourcePathHints` 필드(초안), `ChangeResolutionPatch`/WS 이벤트 계약(초안).
- 구현 규칙: `as const` 유니언/zod, `import type`, Node 대상 상대 import `.js` 확장자(AGENTS.md §4.3), named export, 무관 로직 변경 금지.
- 검증: `pnpm --filter @csspicker/shared test`(있다면) 및 shared 수정 필수 범위 `pnpm test`·`pnpm typecheck`(AGENTS.md:23). zod 스키마 단위 테스트(후보/고정 요청·응답·소스 값) 추가.
- 롤백: shared 변경 되돌리기(daemon/embed 미변경 시점).
- 매핑: FR-08, FR-10, AC-10.

### Step 3. daemon resolver 크로스 OS 페이지 힌트 확정 + 가드
- 대상: `packages/daemon/src/root/project-root-resolver.ts`(`:21-55` 입력/옵션, `:117-196` 기존 분기, `:200-221` resolve 순서), `packages/daemon/src/path/wsl-path-bridge.ts`(`:16-30,39-51,59-86`) 연동, `packages/daemon/src/root/cwd-root-guard.ts`(`:20-60`) 재사용.
- 내용: `ProjectRootResolveInput`에 페이지 힌트(초안 `sourcePathHints`) 추가, resolver 옵션에 `wslDistro?`/경로 변환 의존성 주입(초안), `fromPortQuery` 실패 후 `fromWorkspaceCrossCheck` 전에 신규 `page-hint-walkup` 분기 추가. 브리지 변환 실패(`null`, 코어 계약 E-15)·비실존·가드 실패는 제외, 실경로 중복 제거 후 정확히 1개일 때만 자동 확정. 2개 이상은 후보 수집 결과로 남김. 기존 우선순위·비로컬 처리 불변.
- 검증: `packages/daemon/src/root/project-root-resolver.test.ts:12-208,210-361` 기존 케이스 유지 + 신규 단위 테스트(변환 성공/실패, 0/1/다수 후보, 가드 차단, `manual > port > hint > cross-check` 순서, 비로컬 `non-local-origin`). `pnpm --filter @csspicker/daemon test`.
- 롤백: resolver·옵션 변경 되돌리기(라우트/스토어 미의존).
- 매핑: FR-01, FR-02, FR-12, AC-01~AC-03, NFR-01·NFR-03·NFR-05.

### Step 4. resolver 캐시 무효화·후보 수집 내부 API
- 대상: `packages/daemon/src/root/project-root-resolver.ts:90-106,144-175`.
- 내용: `manual.onChange` 기존 구독(`:106`)을 유지하고 후보 수집 함수(예: `collectProjectRootCandidates`)·재검증 트리거용 구독 지점을 노출한다(초안). 자동 추론은 영속하지 않고 `portCache` TTL `ORIGIN_CACHE_TTL_MS=10_000`(`constants.ts:28`)만 사용. 후보 변경·manual set/delete 시 캐시 무효화 경로 확인.
- 검증: resolver 단위 테스트에서 TTL 재사용/만료, set/delete 무효화, 파일 미영속 확인. `pnpm --filter @csspicker/daemon test`.
- 롤백: 후보 API·구독 변경 되돌리기.
- 매핑: FR-05, AC-06, NFR-02.

### Step 5. daemon 후보 조회·고정 라우트 + 보안/가드
- 대상: `packages/daemon/src/routes/project-roots.ts:20-79`(기존 GET/PUT/DELETE 유지), 신규 후보 조회·후보 고정 라우트(초안 `GET /project-roots/candidates`·`POST /project-roots/bind-candidate`, 경로명은 Step 1 계약에서 확정), `packages/daemon/src/server.ts:258-271,332` 조립, `packages/daemon/src/security.ts:107-126` 전제 확인.
- 내용: 루프백 Origin만 후보·고정 허용(비로컬은 후보 0건·`non-local-origin`), 후보 고정 시 `ManualBindingStore.set`(`manual-bindings.ts:107-148`)으로 `source:'manual-binding'` 영속(`0600`, `runtime-file.ts:12-13,41-63`), 직접 경로 입력 검증(절대·실존·realpath·가드), 기존 `PUT /project-roots` API 호환 유지. 비로컬 수동 바인딩 기존 동작 보존.
- 검증: `packages/daemon/src/routes/project-roots.test.ts:14-133` 유지 + 신규 라우트 테스트(루프백/비로컬, 400 `invalid-request`, 0600 파일, 삭제 `deleted`, 후보 미영속), `cwd-root-guard.test.ts:32-157` 유지. `pnpm --filter @csspicker/daemon test`.
- 롤백: 신규 라우트 등록·핸들러 제거(기존 `/project-roots` 무변경).
- 매핑: FR-03, FR-04, FR-12, AC-04, AC-05.

### Step 6. 파이프라인 페이지 힌트 수집·재검증 계산 공유
- 대상: `packages/daemon/src/pipeline/change-pipeline.ts:505-679`(`resolveLocations`), `:713-762`(`process`), `:88-102` 의존성.
- 내용: 입력의 `sourcePathHints`(초안) 수집·런타임 경로 변환 후 resolver 호출(`:561-565`)에 전달. `resolveLocations` 계산을 재사용 가능한 함수로 추출해 `revalidate`(초안) 제공. `workspaceRoot` 전달 여부는 회귀 테스트 결과로 확정(초안). `catch` 시 입력 그대로 반환(`:756-759`) 유지. 격리 필터 `applyIsolation`(`routes/changes.ts:81-96`) 규칙 변경 금지.
- 검증: 파이프라인 단위 테스트(힌트 전달·자동 확정·재검증 결과 필드: reactTarget/verification/warnings/mutation), 기존 파이프라인·격리 회귀 테스트, `pnpm --filter @csspicker/daemon test`.
- 롤백: 파이프라인 추출·힌트 전달 되돌리기(스토어 변경 미적용).
- 매핑: FR-02, FR-06, FR-08, FR-11, AC-02, AC-11.

### Step 7. change-store 패치 확장·재검증 WS 이벤트
- 대상: `packages/daemon/src/change-store.ts:78-81`(`ChangeResolutionPatch`), `:284-305`(`updateResolution`), `:198-230` 이벤트 패턴, `packages/daemon/src/routes/changes.ts:81-96`.
- 내용: 패치에 `warnings?: ChangeWarning[]`(명시적 빈 배열로 제거 가능) 등 재검증 필드 추가(초안), `updateResolution`이 반영하되 종결 항목 false·mutation 규칙 유지, 재검증 갱신 시 `change:revalidated`(초안 이름, Step 1 계약 확정) WS 이벤트 발행(탭 그룹). `applyIsolation` 호출부는 기존 필드로 컴파일·동작 유지.
- 검증: change-store 단위 테스트(패치 반영·빈 경고 제거·종결 불변·이벤트 payload), 라우트 격리 테스트 비변경 확인. `pnpm --filter @csspicker/daemon test`.
- 롤백: 이벤트·패치 필드 되돌리기(embed 미변경 시점).
- 매핑: FR-07, FR-11, AC-08, AC-11.

### Step 8. 앵커 캐시 키·무효화 보강
- 대상: `packages/daemon/src/anchor/code-anchor-verifier.ts:892-1046`(특히 캐시 키 호출 `:937-950`), `packages/daemon/src/cache/anchor-result-cache.ts:18-25,36-43,51-56,62-105`.
- 내용: `verifyAnchor` 캐시 키에 `reason` 전달(현재 누락), 루트 확정·재검증 시 stale 앵커 캐시가 재사용되지 않도록 `clear()` 또는 projectRoot 단위 무효화 전략(초안) 적용. 기존 판정 우선순위(`:982-1045`)·`ANCHOR_CACHE_MAX_ENTRIES=1_024` 유지.
- 검증: 앵커 검증·캐시 단위 테스트(reason별 키 분리, 루트 변경 후 재검증 결과 갱신), 기존 앵커 테스트, `pnpm --filter @csspicker/daemon test`.
- 롤백: 키·무효화 변경 되돌리기.
- 매핑: FR-06, FR-07, AC-08, NFR-02.

### Step 9. 루트 확정 재검증 오케스트레이션
- 대상: daemon 신규 재검증 서비스(초안; `server.ts:258-271,301-322` 조립 지점), `manual-bindings.ts` `onChange` 구독, `change-pipeline.ts` revalidate, `change-store.ts` updateResolution.
- 내용: 수동 바인딩 set/delete·후보 고정 시 해당 Origin의 pending/claimed 항목을 직렬화·멱등하게 전체 재검증(projectRoot·rootResolutionSource·verification·warnings·정의 위치·mutation)하고 store 패치·`change:revalidated` 발행. 재등록·Pending 자동 전송·에이전트 자동 실행 금지(D-03). 바인딩 소실·해제 시 unresolved/대체 후보 반영. 경고 중복 방지 규칙(기저/계산 경고 분리) 적용(초안 확정 필요).
- 검증: 통합 테스트(무효화→재검증→store·WS 이벤트, 재등록 0건, 전송·실행 0건, claimed 상태 보존, 종결 항목 불변, 중복 트리거 멱등), `pnpm --filter @csspicker/daemon test`.
- 롤백: 오케스트레이터 구독 해제·서비스 제거(수동 바인딩 단독 동작 유지).
- 매핑: FR-05, FR-06, FR-07, AC-07, AC-08.

### Step 10. embed 데몬 클라이언트·어댑터 연동
- 대상: `packages/embed/embed/auth-client.ts:21-30`, `packages/embed/lib/daemon-client/daemon-fetch.ts:23-27,46-51,85-140`, `packages/embed/lib/edit-store/daemon-adapter.ts:145-157,159-212`.
- 내용: `/project-roots` 조회·후보 조회·고정·삭제 메서드 추가(초안명), `isSafeEmbedPath`/`isSafeDaemonPath` 경로 안전성, 400/401/네트워크 envelope 기존 처리, 응답 zod 스키마 검증. `packages/extension` 경로 사용 금지(인계 지시).
- 검증: daemon-adapter/client 단위 테스트(정상·400·401·네트워크·스키마 불일치), `pnpm --filter @csspicker/embed test`.
- 롤백: 클라이언트 메서드 제거(UI 미연결 시점).
- 매핑: FR-10, AC-13, NFR-05.

### Step 11. embed UI 후보·고정·해제/재선택 + 이벤트 반영
- 대상: `packages/embed/components/QueueItemRow.tsx:12-24,68-73,84-92,122-131`, `StatusBadge.tsx:6-14,71-75`, `BatchQueue.tsx:9-32,117-131`, `packages/embed/embed/InspectorPanel.tsx:858-872`, `lib/edit-store/types.ts:27-74,131-164`, `reducer.ts:170-192,229-266`, `provider.tsx:69-77,99-115,214-226,237-262`, `effects.ts:20-39`, `batch.ts:13-56,68-111`.
- 내용: 안내문 아래 후보 목록·'이 폴더로 고정'·직접 경로 입력, 바인딩 현재값·해제·재선택 UI, `change:revalidated` 수신 시 기존 EditItem verification/warnings/definitionLocationText 갱신, 후보/바인딩 오류 안내. 기존 Undo·강제 해제·재전송·dom_move 잠금 동작 유지. Pending 전송·에이전트 실행 자동 트리거 금지.
- 검증: `QueueItemRow.test.tsx:215-257` 유지 + 후보/입력/고정/해제/재선택·확정 항목 미노출 테스트, `StatusBadge.test.tsx:59-65` 유지, reducer/provider 테스트(`change:revalidated`, 없는/종결 항목 무시), `batch.test.ts:177-199` 유지. `pnpm --filter @csspicker/embed test`.
- 롤백: UI/리듀서 변경 되돌리기(클라이언트 메서드는 잔존 가능하나 미사용).
- 매핑: FR-04, FR-07, FR-09, AC-08, AC-09.

### Step 12. E2E·전역 검증·회귀 확인
- 대상: `e2e/tests/ui/project-root-unresolved.spec.ts:17-108` 유지, 신규 E2E(후보 표시·1클릭 고정·기존 unresolved 항목 자동 복구·배지/경고 변화·콘솔 에러 0건).
- 검증 명령: `pnpm test`, `pnpm typecheck`, `pnpm lint`(`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`), `pnpm format:check`, `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/embed test`, `pnpm test:e2e`(필요 시 `pnpm test:e2e:core`). 브라우저 검증은 `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright) 우선순위.
- 롤백: 실패 시 해당 Step 회귀·수정 루프(수정 요청 합산 상한 3회, AGENTS.md 실행 규칙 5).
- 매핑: FR-12, AC-12, AC-14, NFR-07.

## 3. Intent 태스크 매핑
- intent.md 현재 태스크: T-01~T-07 (7건, §2 Steps 기준 분해 반영).
| Intent 태스크 | 대응 Plan Steps | 내용 |
| :--- | :--- | :--- |
| T-01 [P1] 코어 계약 §6 선행 갱신 및 `packages/shared` 스키마·타입 확장 | Step 1·2 | 코어 계약 §6.1.5·§6.6.1·§6.6.5 선행 갱신, shared 스키마·타입·WS 이벤트 계약 확장 |
| T-02 [P2] resolver 크로스 OS 페이지 힌트 확정·브리지·가드 및 캐시 무효화·후보 수집 | Step 3·4 | `page-hint-walkup` 분기·경로 브리지·가드, `manual.onChange` 캐시 무효화·후보 수집 |
| T-03 [P2] 후보 조회·고정 라우트 및 루프백 보안·가드 | Step 5 | 후보 조회·후보 고정 라우트, 루프백 한정·가드·0600 영속 |
| T-04 [P2] change-pipeline 힌트 수집·재검증 계산, change-store 패치·이벤트, anchor 캐시 보강 | Step 6·7·8 | `sourcePathHints` 수집·`revalidate` 계산 공유, `warnings` 패치·`change:revalidated`, anchor 캐시 키 `reason`·무효화 |
| T-05 [P2] 루트 확정 재검증 오케스트레이션 | Step 9 | 바인딩 set/delete·후보 고정 시 pending/claimed 전체 재검증 직렬화·멱등 |
| T-06 [P2] embed 데몬 클라이언트·어댑터 및 후보·고정·해제 UI·이벤트 반영 | Step 10·11 | `/project-roots` 클라이언트·어댑터 메서드, `QueueItemRow`·`InspectorPanel` 후보·고정·해제 UI, `change:revalidated` 반영 |
| T-07 [P2] E2E·전역 검증·회귀 확인 | Step 12 | 신규 E2E(후보 표시·1클릭 고정·자동 복구), 전역 lint·typecheck·test·format |
- 매핑 판정: T-01~T-07 전 태스크가 §2 Steps 1~12에 대응하며, 구현 착수 시 `zAgent-code-planner`가 §2 Steps 기준으로 세부 시그니처·초안을 확정한다.

## 4. 검증 계획 (DoD)
- **게이트 기록**: 게이트: 필수(하드) / 근거: ① Tier 3·② 공개 계약 변경 / 방식: 2-pass
- **게이트 상세(§A)**: Tier 3 ① + `[배포·계약 자산 경로]` 실질 계약/스키마 변경 ②(공개 계약 변경: shared 스키마·HTTP/WS 이벤트·코어 계약 §6.1.5/§6.6.1/§6.6.5 선행 갱신). `zAgent-code-tester` Pass 후 `zAgent-conformance-reviewer` 2-pass(1차 순방향, 2차 반증 전용) `PASS` 또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`만 완료로 인정. `FAIL`·근거 없는 NOTE 시 수정 루프(합산 상한 3회).
- **정적·타입·린트**: `pnpm typecheck`, `pnpm lint`(`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`), `pnpm format:check`.
- **단위·통합 테스트**:
  - shared 수정 시 루트 `pnpm test`·`pnpm typecheck`(AGENTS.md:23).
  - daemon: `pnpm --filter @csspicker/daemon test` — resolver(`project-root-resolver.test.ts:12-208` 외 `210-361`), 가드(`cwd-root-guard.test.ts:32-157`), 라우트(`project-roots.test.ts:14-133` + 신규), pipeline/store/anchor/재검증 통합.
  - embed: `pnpm --filter @csspicker/embed test` — `QueueItemRow.test.tsx:215-257`, `StatusBadge.test.tsx:59-65`, `batch.test.ts:177-199`, reducer/adapter 신규.
- **E2E·브라우저**: `pnpm test:e2e`(`playwright test --config=e2e/playwright.config.ts`), 필요 시 `pnpm test:e2e:core`(`playwright test --config=e2e/playwright.core.config.ts`). 기존 `e2e/tests/ui/project-root-unresolved.spec.ts:17-108` 유지(빈 포트 Origin 주입 46-75, 배지·경고 대조 83-93), 신규 시나리오: 후보 표시→1클릭 고정→기존 unresolved 항목 자동 재검증 확인, 콘솔 에러 0건. 브라우저 도구 우선순위 `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright), 모두 불가 시 미수행 사유 보고.
- **계약·문서 검증**: 코어 계약 §6.1.5·§6.6.1·§6.6.5 diff 먼저 존재, `verify-docs.mjs` 통과.
- **인코딩·범위**: 모든 변경 텍스트 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space, `docs/intent/` 산출물은 `<intent_dir>` 한정·`.bak` 0건·intent.md 본문/상태 무변경.
- **DoD 체크리스트**: AC-01~AC-14 충족, `plan.md §4` 게이트 1줄 기재, 2-pass 정합성 PASS, 기존 회귀 테스트 통과, 신규 외부 의존성 0건.

## 5. 리스크 · 파급
- **R-01 크로스 OS 자동 확정(D-08)**: `ProjectRootResolveInput`에 페이지 힌트 필드가 없고 resolver 옵션에 `wslDistro`가 없어(`project-root-resolver.ts:23-31,46-55`) 입력·옵션 계약 확장이 필요하다. 소스 enum 신규 값 vs 기존 `'absolute-path-walkup'` 재사용, distro 미식별(코어 계약 E-15) 처리 방식을 구현 착수 시 확정한다. 완화: 초안 표기·Step 1 계약 선행·단위 테스트로 변환 실패/모호 케이스 고정.
- **R-02 파이프라인 계약 격차**: `resolveLocations`가 resolver에 `workspaceRoot`를 전달하지 않고(`change-pipeline.ts:561-565`) `relativePath`도 조건부다. 전달 보강 시 기존 workspaceRoot 교차 확인·격리 필터 회귀 가능. 완화: AC-11 회귀 테스트 선행·최소 변경.
- **R-03 캐시 무효화 누락**: manual onChange 연결은 있으나(`:106`) 후보 변경·재검증 시 resolver/anchor 캐시(`anchor-result-cache.ts:51-56` `clear()`만 존재, `verifyAnchor` reason 미전달 `:937-950`)가 stale될 수 있다. 완화: Step 4·8에서 무효화·키 보강 + 테스트.
- **R-04 재검증 저장·구독 범위**: `ChangeResolutionPatch`가 `reactTarget`·`verification`·`mutation`만 지원하고(`change-store.ts:78-81,284-305`) `updateResolution`은 WS 이벤트를 발행하지 않는다. 확장 없이는 배지·경고·정의 위치가 자동 갱신되지 않는다. 완화: Step 7 계약 확장·`change:revalidated`·embed reducer 테스트.
- **R-05 경고 중복·해제**: 재검증 시 기존 계산 경고가 누적되거나 해소된 경고가 남을 수 있다. 완화: 기저 경고·계산 경고 분리 및 빈 배열 패치 규칙 확정(초안), 경고 회귀 테스트.
- **R-06 보안 경계(E-07·가드)**: 후보/고정 라우트의 루프백 제한·가드 누락 시 비로컬/홈/루트 자동 확정 위험. 완화: `security.ts:107-126`·`cwd-root-guard.ts:9-17,20-60` 재사용, 비로컬·가드 테스트 필수.
- **R-07 기존 E2E 전제 보존**: `e2e/tests/ui/project-root-unresolved.spec.ts:46-75,83-93`는 힌트 없는 빈 포트 Origin unresolved를 전제한다. 자동 추론 확장이 이를 깨지 않도록 후보·힌트 없음 케이스 무변경 확인.
- **R-08 계약 선행·범위 제약**: AGENTS.md:18 선행 순서 위반, `packages/extension` 오경로 구현, 신규 외부 의존성 도입, `.bak` 생성, intent.md 임의 수정 금지(제약·인계 지시). 완화: Step 1 선행·Step 10 경로 확인·lint/verify-docs.
- **R-09 불변 계약**: 수동 바인딩 최우선, 모호 후보 자동 선택 금지, 자동 추론 비영속, Pending·에이전트 비자동화, 격리 필터 §6.6.5 불변, `process.cwd()` 금지. 위반 시 설계 회귀(Step 3·9·11 재검토).
- **롤백 전략**: 각 Step 독립 되돌리기. 전체 롤백은 Step 단위 커밋 역순 `git checkout`/`git revert` 후 `pnpm test`·`pnpm typecheck`·E2E 재실행. `project-roots.json`은 신규 영속 스키마 변경 없음(기존 형식 유지)이라 데이터 마이그레이션 롤백 불요.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Step 1 코어 계약 §6.1.5·§6.6.1·§6.6.5 선행 갱신"] --> B["Step 2 shared 스키마·타입 확장"]
  B --> C["Step 3 resolver 힌트 확정·브리지·가드"]
  C --> D["Step 4 resolver 캐시 무효화·후보 수집"]
  D --> E["Step 5 후보/고정 라우트·보안"]
  B --> F["Step 6 pipeline 힌트 수집·재검증 계산"]
  F --> G["Step 7 change-store 패치·change:revalidated"]
  G --> H["Step 8 anchor 캐시 키·무효화"]
  E --> I["Step 9 재검증 오케스트레이션 (onChange·bind)"]
  F --> I
  G --> I
  H --> I
  B --> J["Step 10 embed 클라이언트·어댑터"]
  I --> K["Step 11 embed UI 후보·고정·해제 + 이벤트 반영"]
  J --> K
  K --> L["Step 12 E2E·전역 검증·2-pass 정합성"]
  L --> M{"게이트 통과?"}
  M -- "PASS / PASS_WITH_NOTES" --> N["완료 보고 (result.md 전이 전)"]
  M -- "FAIL / NOTE 수정 필요" --> O["수정 루프 (합산 상한 3회)"]
  O --> C
```
