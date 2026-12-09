# Plan: 화면 단위 Playground 컨트롤로 자연어 구현 프롬프트 우선 생성
- Intent: [INT-20261209-152451](intent.md) | Tier: 2 | 작성일: 2026-12-09
- Intent updated_at: 2026-12-09T15:28:24+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 변경이 단일 모듈 `packages/extension`에 한정, `packages/shared` 계약·데몬·MCP 경로 불변(spec §6 [확정]), 신규 UI 모드 + `lib/` 순수 함수 추가(기존 편집 흐름은 모드 분기로 격리). 공용 계약·DB 스키마·브레이킹 체인지 없음 → 실행 규칙 4 사전 승인 비대상.
- **상향 리스크**: spec §10 Q1=A(main-world `lib/main-world/edit-context.ts` 계산값 수집 확장·`lib/messages/types.ts` EditContextResult 변경)로 기존 편집 흐름 데이터 경로를 건드리면 planner가 Tier 3 상향 여부를 재산정한다. Q2=B(`wxt.config.ts:13` 권한 추가)는 manifest 변경으로 `node scripts/verify-manifest.mjs`(extension `build`) 확인을 추가한다.
- 배포·계약 자산 경로(`src/prompts/`·`src/roles/`·`src/skills/`·`src/mcp/`·`config/`·`scripts/`) 변경 없음 → §A 3호(②) 비해당.

## 2. 실행 순서 (Steps)
> 원 요구: "json 말고 claude playground 플러그인처럼 프롬프트가 먼저 만들어지게" → 아래 Step은 순수 로직(lib) → UI → SidePanel 통합 → 검증 순. 각 Step은 독립 커밋 가능, 롤백은 해당 Step 파일 `git checkout -- <path>`/신규 파일 삭제.
- **Step 0 — 착수 전 확인**: spec §10 Q1~Q5 확정(`z_skill_grill_me -s INT-20261209-152451`). INT-20261208-232345의 `components/ValueSlider.tsx`·`components/KeywordSegment.tsx` 존재 여부 재확인(현재 미존재) → 있으면 재사용, 없으면 Step 5에서 최소 부품 작성. 검증: 없음(문서 확인). 롤백: 해당 없음.
- **Step 1 — 카탈로그·프리셋 정의**: 신규 `packages/extension/lib/playground/catalog.ts`(+ `catalog.test.ts`) — spec §6 [초안] `as const` 유니언·`PlaygroundValues`·카탈로그 기본값(intent 예시 컨트롤값: 카드 430/38/20/강함/테두리/브랜드 헤더, 필드 상단 라벨/25/40/15, 버튼·링크 전체 폭/14/Hue 266/세로/22), `presets.ts`(+ test) — 프리셋 5종(Q3 확정 수치표). 검증: `pnpm --filter @csspicker/extension test` (AC-3 일부). 롤백: 신규 파일 삭제.
- **Step 2 — hue→hex 유틸**: 신규 `lib/playground/hue-to-hex.ts`(+ `hue-to-hex.test.ts`), 기본 S=75%·L=59%. 검증: AC-7(`hueToHex(266) === '#8c48e5'`, `hueToHex(0) === '#e54848'`, 360·-94 순환). 롤백: 신규 파일 삭제.
- **Step 3 — 프롬프트 생성 순수 함수**: 신규 `lib/playground/generate-prompt.ts`(+ test) — 도입문·`■ 카드`/`■ 입력 필드`/`■ 버튼·링크` 문단·제약 문단, previewState 미포함, FR-9 정제(개행·제어문자 치환, [초안] 120자 상한). 검증: AC-5·AC-6·AC-10. 롤백: 신규 파일 삭제.
- **Step 4 — 초기값 도출**: 신규 `lib/playground/initial-values.ts`(+ test) — Selection(`App.tsx:74-82`)·`activeChainIndex`·baseline(`lib/diff/baseline.ts:12-19`)·`styleContext.cssVariables`에서 `PlaygroundTarget`·초기 `PlaygroundValues` 도출, 미수집은 카탈로그 기본값 폴백 + `fallbackKeys`. `parseNumeric`(`lib/diff/units.ts:23`) 재사용. 픽스처: intent 환경·재현 데이터(`reactTarget.location` `src/components/ZBCButton.tsx:238:9`, `detectedSystem` "plain-css", cssVariables 64개 `--zbc-primary-bg=#4F46E5` 등). 검증: AC-4(로직 부분). 롤백: 신규 파일 삭제.
  - **Step 4a (Q1=A 시에만)**: `lib/main-world/edit-context.ts`(`:57` computedValueOf 활용)·`lib/messages/types.ts`(`:88-105` EditContextResult)에 카탈로그 속성 계산값 수집 추가. 검증: 기존 edit-context 테스트 전수 + 신규 케이스, Tier 재산정. 롤백: 두 파일 `git checkout --`.
- **Step 5 — Playground UI 컴포넌트**: 신규 `components/PlaygroundPanel.tsx`(+ `PlaygroundPanel.test.tsx`, 헬퍼 `lib/testing/render.tsx`) — 4그룹 컨트롤·프리셋 선택·폴백 "기본값" 표시·읽기 전용 프롬프트 미리보기·"프롬프트 복사" 버튼(`navigator.clipboard.writeText`, 실패 시 텍스트 전체 선택 + `onNotice`). 슬라이더·세그먼트는 Step 0 결과에 따라 재사용 또는 최소 신설. 검증: AC-2·AC-3·AC-4·AC-8. 롤백: 신규 파일 삭제.
- **Step 6 — SidePanel 모드 전환 통합**: `entrypoints/sidepanel/App.tsx` `SidePanel`(`:300`)에 모드 state(`'edit' | 'playground'` as const 유니언) 추가, header(`:1237`) 인근 전환 컨트롤, "편집" 모드는 기존 렌더 트리(`:1253`~`:1415`) 그대로, "Playground" 모드는 `PlaygroundPanel` 렌더(notice `:1417` 공유, PairingBanner `:1242` 유지). `App.test.tsx`에 모드 전환 케이스 추가. 검증: AC-1·AC-9(스파이로 `postChanges`·`fetch` 0건). 롤백: `git checkout -- packages/extension/entrypoints/sidepanel/App.tsx packages/extension/entrypoints/sidepanel/App.test.tsx`.
- **Step 7 — E2E(브라우저)**: 신규 `e2e/tests/ui/playground-prompt.spec.ts`(testMatch `e2e/playwright.config.ts:72` `['**/ui/**/*.spec.ts']`, 참고 `e2e/tests/ui/style-request.spec.ts`) — 모드 전환·프리셋 적용·프롬프트 복사(클립보드 권한 컨텍스트)·Q2 가정 A-1 실측. 검증: `pnpm test:e2e`. 롤백: 신규 파일 삭제.
- **Step 8 — 전체 검증**: §4 명령 일괄 실행, `git diff --stat -- packages/shared packages/daemon packages/mcp-server` 0줄 확인.

## 3. Intent 태스크 매핑
| Intent 태스크 | plan Step | 대응 FR/AC |
| :--- | :--- | :--- |
| `T-01 [P2] (착수 시 분해 예정)` | Step 0~8 전체(착수 시 Step 단위로 T-01 하위 분해 권장: 로직 Step 1~4 / UI Step 5~6 / 검증 Step 7~8) | FR-1~FR-9 / AC-1~AC-11 |
- 인계 지시(intent): 미해결 질문 확정 후 `z_skill_intent_to_specplan`으로 spec/plan 산출(본 문서로 완료) → 다음은 spec §10 Q1~Q5 확정 → 사용자 명시 지시 후 `z_skill_intent_run INT-20261209-152451`.

## 4. 검증 계획 (DoD)
- **게이트: 조건부-실행 / 근거: 저위험 조건 ①③ 미충족(변경 파일 >3 예상 — lib/playground 5종+tests·PlaygroundPanel·App.tsx·e2e, FR 9건+AC 11건 >3) / 방식: 1-pass**
- 단위·통합: `pnpm --filter @csspicker/extension test` (vitest, happy-dom, include `lib/**/*.test.{ts,tsx}`·`components/**/*.test.{ts,tsx}`·`entrypoints/**/*.test.{ts,tsx}`) — exit 0.
- 타입: `pnpm --filter @csspicker/extension typecheck` (`wxt prepare && tsc --noEmit`) — exit 0.
- 린트: 루트 `pnpm lint` (`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`) — exit 0. 포맷: `pnpm format:check` (`oxfmt --check packages scripts`) — exit 0.
- 계약 불변: `git diff --stat -- packages/shared packages/daemon packages/mcp-server` 출력 0줄(AC-9). `packages/shared` 무변경이므로 AGENTS.md §4.7 전체 `pnpm test`·`pnpm typecheck`는 필수 아님(Q1=A로 shared 외 범위 확장 시에도 동일; shared 변경 발생 시 전체 실행으로 상향).
- Q2=B 시: `pnpm --filter @csspicker/extension build` (`wxt build && node scripts/verify-manifest.mjs`) — exit 0.
- 브라우저(F-E): `ego-browser` → `Aside MCP` → `pnpm test:e2e` (`playwright test --config=e2e/playwright.config.ts`) 순 폴백 — SidePanel Playground 모드 정상 렌더·콘솔 에러 0건·복사 동작 확인. 모두 불가 시 미수행 사유 보고.
- 재현 데이터 참고: intent 환경·재현(`python3 -m json.tool /tmp/csstmp.json`) — 파일 부재 시 단위 테스트 픽스처로 대체.

## 5. 리스크 · 파급
- 문제·영향(intent): JSON 전달·`styleRequest` 500자 단문 한계 → 본 기능은 클립보드 경로로 우회하며 기존 JSON 경로 영향 0(파급 없음).
- 제약 준수: `AGENTS.md:18` 공유 계약 변경 순서 — 계약 변경 없음으로 비해당. `extension` Node 내장 모듈 import 금지, `styleRequest` 500자 상한·MCP 지시 가드 D-06 유지, 페어링 토큰 비노출·`127.0.0.1` 바인딩 불변, `list_pending_changes` JSON 경로·claim/`mark_changes_applied` 흐름 호환 유지.
- 결정(D-01 단일 intent, 폐기 대안 JSON 단순 서식화) 및 확정 결정 ①~④ 준수 — 독립 HTML 생성·shared 신규 필드·styleRequest 탑재 경로는 기각됨.
- 범위 밖: teraplan 실제 Login 수정·change-store 영속화·라이브 프리뷰(Q4 확정 전 기본 제외).
- R-1 (상): Q1=A 시 main-world 수집 확장으로 기존 편집 흐름 회귀 → Step 4a 분리·기존 테스트 전수·Tier 재산정.
- R-2 (중): INT-20261208-232345와 `ValueSlider`·`KeywordSegment` 중복 — Step 0 재확인, 선구현 재사용. 머지 순서에 따라 후행 쪽이 리팩터링.
- R-3 (중): INT-20261208-232345 D-01·D-03(프리셋 제외, playground HTML 생성 폐기)과 방향 일부 충돌 — 병행 결정으로 해소, SidePanel UX 중복은 모드 분리로 완화.
- R-4 (중): 페이지 유래 문자열 프롬프트 인젝션 표면 — FR-9 정제, 사용자 검토 전제.
- R-5 (중): `App.tsx` 대형 단일 컴포넌트 회귀 — Playground 로직을 `PlaygroundPanel`·`lib/playground/`로 격리, App 변경은 모드 state·분기만.
- R-6 (하): 클립보드 권한 가정(A-1) 실패 — FR-8 폴백 + Q2=B 전환 경로.
- 미확정: spec §10 Q1~Q5(미해결 5건) — 확정 전 구현 착수 금지.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[spec §10 Q1~Q5 확정<br/>z_skill_grill_me -s] --> B{사용자 구현 지시}
  B -- 아니오 --> W[(대기)]
  B -- 예 --> S0[Step 0 부품 재사용 확인]
  S0 --> S1[Step 1 catalog·presets]
  S1 --> S2[Step 2 hue-to-hex]
  S2 --> S3[Step 3 generate-prompt + 정제]
  S3 --> S4[Step 4 initial-values]
  S4 --> Q1{Q1 = A?}
  Q1 -- 예 --> S4a[Step 4a main-world 계산값 수집<br/>Tier 재산정]
  Q1 -- 아니오 --> S5
  S4a --> S5[Step 5 PlaygroundPanel]
  S5 --> S6[Step 6 SidePanel 모드 전환]
  S6 --> S7[Step 7 E2E playground-prompt.spec.ts]
  S7 --> S8[Step 8 test·typecheck·lint·계약 diff 0]
  S8 --> G[§A 조건부-실행 1-pass]
  G --> D[완료 보고 → done 전이는 사용자 확인 후]
```
