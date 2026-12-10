# Plan: 사이드패널 미리보기 Light/Dark 배경·Desktop/Mobile 390 뷰포트 토글
- Intent: [INT-20261210-222227](intent.md) | Tier: 2 | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T22:24:43+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거:
  - **단일 패키지**: 변경은 `packages/extension` 한정. `packages/shared`(계약)·manifest 권한·`scripts/verify-manifest.mjs` 변경 0건(spec §1 정정 1 — `debugger` 이미 선언, `wxt.config.ts:13`).
  - **다중 모듈**: SW debugger attach 관리자 신설 + hover-pin 리팩터(`lib/hover-pin/chrome-debugger.ts`) + 에뮬레이션 서비스 + 메시지(`lib/messages/types.ts`·`schemas.ts`) + SW 라우팅(`background-router.ts`·`entrypoints/background.ts`·`lib/background/feature-router.ts`) + 사이드패널 UI(`App.tsx` + 신규 컴포넌트) — 설계 판단이 필요하므로 Tier 1 아님.
  - **Tier 3 미해당**: 공유 계약·브레이킹 체인지·보안/인증·전역 구조 개편 없음. 단 hover-pin 회귀 리스크가 있어 기존 테스트 전수 통과를 Step 게이트로 둔다.
- 착수 전제: spec §10 Q-01~Q-05 HITL 확정(`z_skill_grill_me -s INT-20261210-222227`), 사용자 명시 구현 지시. 확정 결과가 권장안과 다르면 Step 2·3·6 내용을 답변 기준으로 조정한다.

## 2. 실행 순서 (Steps)
### Step 1 — 전제 확인
- 확인: 원 요구(참고 이미지 (C) 상단 토글) 및 intent 답변(CDP 에뮬레이션·배너 감수) 재확인, `grep -n "'debugger'" packages/extension/wxt.config.ts`(`:13`), `grep -rn "Emulation\." packages/extension --include='*.ts' --exclude-dir=node_modules`(0건), `git status --short packages/extension`(clean), INT-20261210-222226 진행 상태(App.tsx 헤더 충돌 여부).
- 롤백: 코드 변경 없음.

### Step 2 — 탭별 debugger attach 관리자 신설 (Q-01 (A) 기준)
- 대상: 신규 `packages/extension/lib/debugger/attachment-manager.ts`(+ `attachment-manager.test.ts`).
- 내용: `DebuggerLike`(`chrome-debugger.ts:27-32`) 주입, `DEBUGGER_PROTOCOL_VERSION = '1.3'` 재사용, 탭별 클라이언트 집합(`'hover-pin' | 'preview-emulation'`)으로 첫 acquire attach·마지막 release detach, 의도적 detach 구분(`expectedDetaches` 패턴), 외부 `onDetach` 단일 수신 후 클라이언트별 분배, attach 오류 분류는 `reasonOfAttachError`(`:72-84`) 로직 재사용(export 또는 이동).
- 검증: `pnpm --filter @csspicker/extension test -- attachment-manager` (AC-04 attach 1회/detach 0·1회).
- 롤백: 신규 파일 삭제.

### Step 3 — hover-pin 관리자 경유 전환
- 대상: `packages/extension/lib/hover-pin/chrome-debugger.ts:94-132`(`createForceHoverSession`·`detachSafely`·`releaseOne`), `packages/extension/entrypoints/background.ts:75-82`.
- 내용: attach/detach를 관리자 `acquire/release(tabId, 'hover-pin')`로 대체, `releaseOne`의 무조건 detach 제거, 외부 detach 폴백(`onDetach`→`onDebuggerDetach` `background-router.ts:331-342`) 동작 보존.
- 검증: `pnpm --filter @csspicker/extension test -- chrome-debugger background-router feature-router` 전 케이스 통과(FR-09).
- 롤백: `git checkout -- packages/extension/lib/hover-pin/chrome-debugger.ts packages/extension/entrypoints/background.ts`.

### Step 4 — 에뮬레이션 서비스
- 대상: 신규 `packages/extension/lib/debugger/preview-emulation.ts`(+ 테스트) — 위치는 구현 시 `lib/` 하위 kebab-case로 확정.
- 내용: 탭별 상태 `{ colorScheme: ColorScheme | null, viewport: 'desktop' | 'mobile-390' }`, `Emulation.setEmulatedMedia`(features/빈 배열)·`Emulation.setDeviceMetricsOverride { width: 390, height: 0, deviceScaleFactor: 0, mobile: true }`·`Emulation.clearDeviceMetricsOverride`, 전부 해제 시 `release(tabId, 'preview-emulation')`, 탭별 직렬화(E-10).
- 검증: `pnpm --filter @csspicker/extension test -- preview-emulation` (AC-02·AC-03).
- 롤백: 신규 파일 삭제.

### Step 5 — 메시지 타입·파서
- 대상: `packages/extension/lib/messages/types.ts:19`(FEATURE_MESSAGE_TYPES에 `SET_PREVIEW_EMULATION`·`PREVIEW_EMULATION_RESULT`), 페이로드/결과 타입(spec §6.2), `packages/extension/lib/messages/schemas.ts`(`parseSetHoverPin` `:418`·`parseSetHoverPinResult` `:449` 패턴으로 `parseSetPreviewEmulation`·`parsePreviewEmulationResult`, colorScheme은 `ColorSchemeSchema.safeParse`), `schemas.test.ts`.
- 검증: `pnpm --filter @csspicker/extension test -- schemas`, `pnpm --filter @csspicker/extension typecheck`.
- 롤백: `git checkout -- packages/extension/lib/messages/types.ts packages/extension/lib/messages/schemas.ts packages/extension/lib/messages/schemas.test.ts`.

### Step 6 — SW 라우팅·수명주기
- 대상: `packages/extension/lib/messages/background-router.ts`(`:259-266` 옆 SW 직접 처리 분기, `:88` `TO_SIDEPANEL_TYPES`에 결과 타입, `:302-306` onTabRemoved·`:307-330` onTabNavigated·`:331-342` onDebuggerDetach 정리), `packages/extension/entrypoints/background.ts:84-101` 배선, 필요 시 `packages/extension/lib/background/feature-router.ts:21-32`.
- 내용: 발신자·탭 검증(`isExtensionPageSender` `:31`·`isTabAllowedForSender` `:235`) 후 에뮬레이션 서비스 호출, 결과 브로드캐스트, 탭 제거 시 상태 폐기, 네비게이션 시 에뮬레이션 유지(hover 참조만 해제), 외부 detach 시 `error: 'detached'` 통지.
- 검증: `pnpm --filter @csspicker/extension test -- background-router feature-router message-router` (AC-05·AC-07·AC-08).
- 롤백: `git checkout -- packages/extension/lib/messages/background-router.ts packages/extension/entrypoints/background.ts packages/extension/lib/background/feature-router.ts`.

### Step 7 — 사이드패널 토글 UI
- 대상: 신규 `packages/extension/components/PreviewEmulationToggle.tsx`(+ `.test.tsx`), `packages/extension/entrypoints/sidepanel/App.tsx`(`:1187-1209` 헤더·모드 그룹 인근 삽입 1곳, `:106-125` `sendSetHoverPin` 패턴의 송신 함수, `PREVIEW_EMULATION_RESULT` 수신 — `:921-935` TAB_NAVIGATED 수신부와 같은 리스너, 활성 탭 기준 상태 표시 `:431-441`).
- 내용: `role="group"` 버튼 2그룹(`Light`/`Dark`, `Desktop`/`Mobile 390`), 버튼 클래스는 모드 버튼 원문(`'bg-slate-900 px-2 py-0.5 text-xs text-white'` / `'border border-slate-300 px-2 py-0.5 text-xs text-slate-700'`) 재사용, 낙관적 표시 후 결과로 확정·실패 시 원복 + 한글 인라인 오류 1줄(Q-02).
- 검증: `pnpm --filter @csspicker/extension test -- PreviewEmulationToggle App` (AC-01·AC-06).
- 롤백: `git checkout -- packages/extension/entrypoints/sidepanel/App.tsx` + 신규 컴포넌트 삭제.

### Step 8 — 전체 검증·수동 브라우저 확인
- 명령: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`(verify-manifest — 권한 4개), `pnpm lint`(oxlint·invariants), `git diff --stat packages/shared packages/extension/wxt.config.ts packages/extension/scripts`(0건).
- 수동(AC-11): Chrome에 빌드 산출물 로드 → 다크 대응 페이지에서 Dark/Light, Mobile 390/Desktop 전환 및 해제 원복, hover-pin chrome-debugger 모드 동시 사용, DevTools 열린 상태 오류 표시, 같은 탭 네비게이션 후 유지(spec §9 A-02 실측).
- 롤백: Step별 롤백 역순.

## 3. Intent 태스크 매핑
| Intent 태스크 | Plan Step | 내용 |
| :--- | :--- | :--- |
| T-01 `[P2]` (착수 시 분해 예정) | §2 Step 1~8 | 전제 확인 → attach 관리자 → hover 전환 → 에뮬레이션 → 메시지 → SW → UI → 전체 검증 |
- intent.md는 수정하지 않는다. 착수(`planned`→`active`) 시 `zAgent-intent-manager`가 T-01을 Step 단위로 분해 기록한다.

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 ① 미충족(변경 파일 >3 — 약 12~16개) · ③ 미충족(FR 9건·AC 11건) / 방식: 1-pass
- **Tier 2 DoD**: `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck` 종료 코드 0, `pnpm --filter @csspicker/extension build` 성공(verify-manifest 권한 4개 통과), `pnpm lint` 통과.
- **AC 대조**: spec §8 AC-01~AC-11 증거(테스트명 또는 수동 확인 기록)를 `result.md` 검증 표에 기재. AC-11은 Playwright CDP 점유 충돌(spec §9 R-05)로 수동 확인이며 미수행 시 사유 기록.
- **불변 확인**: `packages/shared`·`wxt.config.ts`·`scripts/` diff 0건, `Emulation.` 사용은 신규 에뮬레이션 모듈에 한정.
- **정합성**: `zAgent-code-tester` Pass 후 `zAgent-conformance-reviewer` 1-pass `PASS` 또는 비차단 근거 1줄 `PASS_WITH_NOTES` 필수.
- **인코딩**: 신규·수정 파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행.

## 5. 리스크 · 파급
- **R-01 hover-pin 회귀**(spec §9 R-01·R-02): attach 공유 리팩터가 폴백·정리 경로를 깨뜨릴 수 있음 → Step 3을 에뮬레이션 추가 전 독립 게이트로 두고 기존 테스트 전수 통과 확인.
- **R-02 병행 intent 머지 충돌**: INT-20261210-222226(active, 다른 세션)이 `App.tsx` 헤더·Edit 영역을 수정 중일 수 있음 → 토글을 별도 컴포넌트로 분리, `App.tsx` 삽입 1곳·상태 배선만 변경, 착수 직전 `git status`/`git log`로 선행 커밋 반영 후 시작.
- **R-03 CDP 지속성 가정**(spec §9 A-02): 네비게이션 후 에뮬레이션 유지가 실측과 다르면 `TAB_NAVIGATED` 후 재적용으로 보완(Step 6 확장, Tier 불변).
- **R-04 범위 경계**: 쉬운말 컨트롤(INT-20261210-222226)·프리뷰 엔진·권한 변경은 범위 밖. 기각 접근(배경색 덮어쓰기·별도 미리보기·`chrome.windows.update`)은 재도입하지 않는다.
- **R-05 결정 계승**: D-01(공통)·D-04(그룹 2/2 C 단독) 유지 — intent 1과 병합하지 않는다.
- **R-06 미확정 사항**: spec §10 Q-01~Q-05 답변이 권장안과 다르면 Step 2·4·6·7 조정. 특히 Q-01 (B)/(C) 선택 시 Step 2 생략·Step 3 범위 변경.
- **R-07 UX 부작용**: Chrome "디버깅 중" 배너(수용), Mobile 390 시 넓은 창 빈 영역(spec §7 E-07), EditContext 값 변화(E-06) — 사용자 안내 문구로 완화.
- **파급**: `createForceHoverSession` 의존 변경은 spec 범위 내(실행 규칙 4 ④ 추가 승인 불필요). manifest·스토어 심사 영향 없음.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 전제 확인·Q-01~05 확정] --> B[Step 2 탭별 attach 관리자]
  B --> C[Step 3 hover-pin 관리자 경유 전환]
  C --> C1{기존 hover 테스트 전수 통과?}
  C1 -- 아니오 --> C
  C1 -- 예 --> D[Step 4 에뮬레이션 서비스]
  A --> E[Step 5 메시지 타입·파서]
  D --> F[Step 6 SW 라우팅·수명주기]
  E --> F
  F --> G[Step 7 사이드패널 토글 UI]
  G --> H[Step 8 전체 검증·수동 브라우저]
  H --> I{게이트 1-pass PASS?}
  I -- 예 --> J[result.md·done 전이 준비]
  I -- 아니오 --> C
```
