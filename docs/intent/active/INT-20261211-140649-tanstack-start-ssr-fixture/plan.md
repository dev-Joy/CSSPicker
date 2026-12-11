# Plan: TanStack Start SSR fixture 및 좌표 역매핑 검증
- Intent: [INT-20261211-140649](intent.md) | Tier: 2 | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:37:26+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **판정: Tier 2 (Standard)**. 근거:
  - 변경이 E2E 하네스(`e2e/`)·예제 앱(`examples/`)·기존 intent 문서 문구 1건에 국한되고, `packages/shared` 계약·DB 스키마·인증·배포 자산을 건드리지 않는다.
  - 다만 등록 지점이 4개(registry·global-setup·install-fixtures·playwright config)이고 신규 Fixture가 SSR 빌드·기동 경로를 새로 만들므로 파일 수·모듈 수 기준으로 Tier 1(단일 파일 자명 변경)을 초과한다.
  - 사용자 입력 좌표가 파일 시스템 경로 탐색으로 이어지는 코드(`packages/daemon/src/sourcemap/**`)는 **조건부로만** 수정한다(FR-07). 조건이 성립하면 Tier 3 상향 + `§A` 3호 ④ 보안 하드 게이트로 재산정한다(§4 상향 규칙).
  - `zAgent-code-planner`는 Tier 2 필수이므로 설계(Step 분해·시그니처)는 본 plan을 근거로 교차 검증한다.
- **검증 수준**: 표준 확인 = 영향 모듈 단위 테스트 + `pnpm typecheck`·`pnpm typecheck:e2e` + 신규 project E2E 1회 + 코어 회귀 1회.

## 2. 실행 순서 (Steps)
각 Step은 원자적이며, 실패 시 해당 Step의 롤백만 수행한다(부분 롤백 금지).

### S-01. Fixture 스캐폴딩 (`examples/tanstack-start-react19-vite8`)
- 작업: `package.json`(scripts·deps·`engines`), `pnpm-lock.yaml`(설치 산출), `vite.config.ts`(`tanstackStart()` 플러그인 + Tailwind v4), `tsconfig.json`, `src/router.tsx`, `src/routes/__root.tsx`(HTML shell), `src/routes/index.tsx`, `src/components/SubscribeButton.tsx`, `src/components/HydrationMarker.tsx`, `src/styles/app.css` 생성. 루트 `pnpm-workspace.yaml`은 **미변경**(워크스페이스 제외 유지).
- 검증: `cd examples/tanstack-start-react19-vite8 && pnpm install --ignore-workspace` Exit 0, `pnpm-lock.yaml`·`node_modules` 생성, 루트 `git status`에 루트 lockfile 변경 0건.
- 롤백: 디렉터리 삭제(추적 파일만 `git rm -r`), 4개 등록 지점은 아직 미변경이므로 영향 없음.

### S-02. 기동·SSR 실측 (선행 확정)
- 작업: 실제 dev 기동 명령을 확인해 `args` 후보를 확정한다. 확인 항목 = 진입 바이너리(`node_modules/vite/bin/vite.js` 여부), `--port` 전달 방식, `--strictPort` 지원, 콜드 스타트 시간, SSR 초기 HTML에 버튼 라벨 존재, hydration 후 `dataset.fixtureHydrated === 'true'`.
- 검증: 수동 1회 기동 + `curl -s http://127.0.0.1:<port>/ | grep 구독하기`(SSR HTML), 브라우저 또는 Playwright 스모크 1회에서 hydration 마커 `true`·콘솔 오류 0건. 측정 시간을 기록.
- 롤백: 없음(읽기·측정 단계). 측정 실패 시 E-01에 따라 **중단·보고**(추측 구현 금지).
- 산출: `args` 확정값 + `readyTimeoutMs`. 실측 확정: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4331 --strictPort`, 콜드 스타트 **1.85s**(HTTP 200 도달, Vite `ready in 1539 ms`) → `readyTimeoutMs 45_000` 유지(실측 대비 약 24배 여유).

### S-03. Registry 등록
- 작업: `e2e/fixtures/fixture-registry.ts`의 `FixtureName` 유니언(`:4-9`)에 `'tanstack-start-react19-vite8'` 추가, `FIXTURES`(`:42-78`)에 `{ dir: 'examples/tanstack-start-react19-vite8', cwd: join(repoRoot, 'examples/tanstack-start-react19-vite8'), program: 'node', args: (port) => viteArgs(port), readyTimeoutMs: S-02 측정값 }` 추가. 기존 `viteArgs`(`:23-30`) 재사용, 새 헬퍼 신설 금지.
- 검증: `pnpm typecheck:e2e` Exit 0. `FIXTURES` 키 5개.
- 롤백: 해당 파일 `git checkout -- e2e/fixtures/fixture-registry.ts`.

### S-04. 설치·필수 산출물 배선
- 작업: `e2e/global-setup.ts:15-19` `REQUIRED_FIXTURES`에 `'examples/tanstack-start-react19-vite8'` 추가, `e2e/scripts/install-fixtures.mjs:13-19` `targets`에 `{ dir: 'examples/tanstack-start-react19-vite8', args: ['install', '--ignore-workspace'] }` 추가.
- 검증: 두 배열 길이 5 일치, `pnpm e2e:setup` Exit 0(로그에 5개 fixture 설치), fixture 디렉터리 삭제 상태에서 `pnpm test:e2e --list`가 `setup: pnpm e2e:setup` 안내로 실패하는지 1회 확인(가드 동작).
- 롤백: 두 파일 `git checkout --`.

### S-05. Playwright project 등록
- 작업: `e2e/playwright.config.ts` projects(`:27-81`)에 `{ name: 'tanstack-start', use: { fixtureName: 'tanstack-start-react19-vite8' }, testMatch: ['**/tanstack-resolution.spec.ts', '**/fixture-smoke.spec.ts'] }` 추가. `playwright.core.config.ts:4-10` `CORE_PROJECTS`는 **미변경**.
- 검증: `pnpm test:e2e --list --project=tanstack-start`에 2개 스펙 노출, `pnpm test:e2e:core --list`에 신규 project 미노출.
- 롤백: `e2e/playwright.config.ts` `git checkout --`.

### S-06. 파일 단위 역매핑 스펙 작성
- 작업: `e2e/tests/core/tanstack-resolution.spec.ts` 신규 작성. `e2e/support/driver-flow.ts` 헬퍼(`createRealDraft`)·`e2e/fixtures/stack` 재사용, `구독하기` 버튼 클릭 → pending `reactTarget.location`에 대해 spec §8 AC-03의 (a)~(d) 단언, 매핑 좌표는 `testInfo.annotations.push({ type: 'remap', description: `${file}:${line}:${column} (${source}, ${confidence})` })`로 기록.
- 검증: `pnpm test:e2e --project=tanstack-start --grep "파일 단위"` 1회 실행 — 성공 시 AC-03 통과, 실패 시 사유를 `unresolved`/`partial`/`assert` 중 하나로 분류해 기록.
- 롤백: 신규 파일 삭제 + S-05 `testMatch`에서 해당 항목 제거.

### S-07. 역매핑 결과 분기 판정
- 작업: S-06 실패 시 raw 프레임 문자열을 로그에서 확보해 `change-pipeline.ts:124`(`SCHEME_FRAME`)·`:126-127`(`LOCAL_REMAP_FRAME`) 매치 여부를 판정하고, `debugInfo`/`unresolved`·`sourcemap-unresolved` 경고 유무를 확인한다.
- 검증: 분기 결론 1줄(기존 경로 성공 / 스킴 미매치 → S-08 / 리졸버 내부 실패 → 결함 수정 루프).
- 롤백: 없음(분석 단계).

### S-08. (조건부) 로컬 리졸버 최소 확장
- 실행 조건: S-07에서 "스킴 미매치"로 판정된 경우에만. 미해당 시 **이 Step은 `[-]`로 건너뛴다**(무변경).
- 작업: ① 우선 `LOCAL_REMAP_FRAME`(`change-pipeline.ts:126-127`)에 관측된 스킴 1종을 최소 추가. ② 그것으로 부족하면 `next-eval-sourcemap-resolver.ts`의 프레임 파서(`parseNextFrame` 부근)를 Vite SSR 청크 형태까지 일반화(기존 Next 분기 보존). 신규 리졸버 클래스·공통 추상화 계층·DI 신규 배선 금지.
- 검증: 신규 스펙 통과 + `@csspicker/daemon` 단위 테스트 전체 Pass + `INT-20261206-190005` 실측 재현(`plan-card.tsx` 13:10·9:10, `page.tsx` 6:6·20:8·21:8·16:8) + 예산 상한(200·100MB·5000·8) 단위 테스트 Pass.
- 롤백: `git checkout -- packages/daemon/src/pipeline/change-pipeline.ts packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts` 후 `pnpm build`.
- **게이트 상향**: 이 Step이 실행되면 Tier 3 + `§A` 3호 ④ 보안 2-pass로 재산정한다(§4).

### S-09. 4종 → 5종 문구 동기화
- 작업: `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md`의 Fixture 개수 고정 지점(`:1,:10,:11,:16,:82,:110,:117,:127,:283,:289,:303,:332`)만 "5종"으로 갱신하고 목록에 신규 Fixture를 추가. FR/AC 번호·요구 의미·검증 방법은 불변(E-10).
- 검증: `grep -n "4종" <해당 spec.md>` 결과 0건, `grep -n "5종"`이 갱신 지점 수와 일치, `git diff --stat`에서 해당 문서만 변경.
- 롤백: `git checkout -- docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md`.

### S-10. 회귀·정적 검증
- 작업: 순서대로 실행 — `pnpm typecheck` → `pnpm typecheck:e2e` → `pnpm test` → `pnpm test:e2e:core` → `pnpm test:e2e --project=tanstack-start` → `pnpm format:check` → `pnpm lint`.
- 검증: 신규 실패 0건, 코어 직전 실행 기준선 대비 통과 수 불감소(AC-05), `format:check` Exit 0(UTF-8 No BOM·순수 LF, NFR-05).
- 롤백: 코어 회귀 발생 시 S-03~S-05 등록 변경만 되돌려 신규 project를 분리 격리한 뒤 원인 판정.

### S-11. 실측 기록·후속 정리
- 작업: §4 DoD 표에 실측값(기동 명령 `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4331 --strictPort`, 포트 4331, 콜드 스타트 1.85s, `src/components/SubscribeButton.tsx:9:7`, `source=debugStack+sourcemap`, `confidence=exact`, warnings none, tanstack 3 passed·코어 E2E 31 passed·단위 1,406 passed) 기록 완료. `z_skill_csspicker` `edit-rules.md:26` 목록 갱신은 **외부 저장소 후속 후보**로 남긴다(본 브랜치 미수정, R-06).
- 검증: 기록 누락 0건, 변경 경로가 AC-08 허용 목록 내.
- 롤백: 해당 없음(문서 기록).

## 3. Intent 태스크 매핑
| Intent 태스크 | 대응 Step | 비고 |
| :--- | :--- | :--- |
| T-01 [P2] Spec/Plan Gate 통과 + TanStack Start SSR fixture·좌표 역매핑 검증 기준 명세 | S-01~S-11 (전체) | intent가 T-01 단일 태스크이므로 Step을 T-01 하위 원자 단위로 매핑한다(별도 T-NN 신설 없음, `intent.md` 무변경) |

## 4. 검증 계획 (DoD)
- **게이트: 조건부(Tier 2) / 근거: `§A` 4호 — 변경 파일 >3개(e2e/·examples/·docs/intent/active 문서)로 저위험 ① 미충족 / 방식: 조건부-실행(1-pass)**
  - 상향 규칙: S-08(로컬 리졸버 확장)이 실행되면 `필수(하드)` / 근거: `§A` 3호 ④ 보안(파일 시스템 경로 탐색·루프백 경계) / 방식: 2-pass로 재판정한다.
  - `[배포·계약 자산 경로]`(`src/prompts/`·`scripts/`·`config/` 등) 변경 없음 → 3호 ② 미해당.

| 검증 항목 | 명령/방법 | 통과 기준 | 대응 AC |
| :--- | :--- | :--- | :--- |
| Fixture 설치·기동 | `pnpm e2e:setup` → `pnpm test:e2e --project=tanstack-start --grep "수화"` | Exit 0, hydration `true`, 콘솔 오류 0 | AC-01 |
| 등록 일관성 | `pnpm typecheck:e2e` + 4개 목록 카운트 확인 | Exit 0, 항목 수 5 | AC-02 |
| 파일 단위 역매핑 | `pnpm test:e2e --project=tanstack-start --grep "파일 단위"` | `file` 접미 `src/components/SubscribeButton.tsx`, `source !== 'unresolved'`, `resolvedFile` 내부, `confidence ∈ {exact, anchored}` | AC-03 |
| 실측 기록(기동) | 수동 1회 기동 + `curl` | `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4331 --strictPort`, 실측 포트 4331, 콜드 스타트 1.85s(HTTP 200, Vite `ready in 1539 ms`) | AC-04 |
| 실측 기록(역매핑) | `--project=tanstack-start` `remap`/`warnings` annotation | `src/components/SubscribeButton.tsx:9:7`, `source=debugStack+sourcemap`, `confidence=exact`, warnings none | AC-04 |
| 실행 결과(2026-12-11) | tanstack project·코어 E2E·단위 테스트 | tanstack **3 passed** / 코어 E2E **31 passed** / 단위 **1,406 passed** | AC-01·AC-03·AC-05 |
| 코어 회귀 | `pnpm test:e2e:core` | 직전 실행 기준선 대비 신규 실패 0·통과 수 불감소 | AC-05 |
| 정적·단위 | `pnpm typecheck` · `pnpm test` | Exit 0 | AC-05 |
| 조건부 리졸버(해당 시) | `pnpm --filter @csspicker/daemon test` + 190005 좌표 재현 | Pass + 실측 좌표 불변 | AC-07 |
| 문서 동기화 | `grep -n "4종" 014558/spec.md` | 현행 상태 서술의 "4종" 0건(역사·무관 표기 제외), "5종" 갱신 완료 | AC-06 |
| 포맷·인코딩 | `pnpm format:check` · `pnpm lint` | `format:check` Exit 0(UTF-8 No BOM·LF) + `pnpm lint` 이번 diff 신규 r4 0건(기존 baseline r4 6건은 타 intent·`intent.md` 소유) | NFR-05 |
| 변경 범위 | `git diff --stat` | AC-08 허용 경로만 | AC-08 |

- **완료 정의(DoD)**: 위 표의 모든 행이 Pass이고, `git status`에 `.bak`·`node_modules`·`e2e/.artifacts` 산출물이 추가되지 않았으며, `intent.md` diff가 status 전이·폴더 이동 1행 외 0건이다.

## 5. 리스크 · 파급
| # | 리스크 | 영향 | 완화 | 잔여 |
| :--- | :--- | :--- | :--- | :--- |
| R-01 | TanStack Start dev 진입점이 `vite` 바이너리가 아님 | S-02에서 기동 실패 | 실측 후 `args`만 교체, 구조 불변 | 중 |
| R-02 | 노출 소스맵 스킴이 `LOCAL_REMAP_FRAME` 밖 | FR-07 확장 필요 → Tier 3·보안 2-pass | 최소 허용 추가, 추상화 금지 | 중 |
| R-03 | 레지스트리 최신값 ≠ lockfile 채택값 | Fixture 이름(`vite8`/`react19`) 불일치 | lockfile 확정 후 명명 재검증(E-06) | 낮 |
| R-04 | 코어 스위트 시간 증가 | CI 시간 예산 초과 | `CORE_PROJECTS` 미포함, project 선택 실행 | 낮 |
| R-05 | `LOCAL_REMAP_FRAME` 확장이 Next 해석에 파급 | 기존 4종 역매핑 회귀 | E-09 실측 좌표 재현 + daemon 단위 테스트 | 중 |
| R-06 | zAgentSet `z_skill_csspicker` 문서 미동기화 | 지원 fixture 목록 구식 | 외부 저장소 후속 후보로 명시(본 범위 밖) | 낮 |
| R-07 | hydration 마커를 SSR에 위조해 스모크만 통과 | AC-01 신뢰도 하락 | 마커는 클라이언트 1회 설정, SSR HTML에 미포함 확인 | 낮 |
- **파급**: E2E 등록 상수 4지점은 다른 fixture project에 영향 없음(추가형). `examples/` 신규 디렉터리는 `pnpm install` 범위 밖(`--ignore-workspace`)이라 루트 의존성 그래프 불변. `packages/shared`·`packages/extension`은 무변경(S-08 예외 발생 시 daemon만).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[S-01 Fixture 스캐폴딩] --> B[S-02 기동·SSR 실측]
  B -->|기동 경로 미확인| BX[중단·보고 E-01]
  B --> C[S-03 registry 등록]
  C --> D[S-04 global-setup·install 배선]
  D --> E[S-05 playwright project 등록]
  E --> F[S-06 파일 단위 역매핑 스펙]
  F --> G[S-07 결과 분기 판정]
  G -->|기존 경로 성공| J[S-09 문서 5종 동기화]
  G -->|스킴 미매치| H[S-08 조건부 리졸버 최소 확장]
  H -->|확장 성공| J
  H -->|확장 불가| HX[중단·보고 R-02]
  J --> K[S-10 회귀·정적 검증]
  K -->|실패| L[결함 수정 루프 최대 3회]
  L --> K
  K --> M[S-11 실측 기록·후속 정리]
  M --> N{게이트 판정}
  N -->|S-08 미실행| O[조건부-실행 1-pass]
  N -->|S-08 실행| P[필수·하드 2-pass]
```
