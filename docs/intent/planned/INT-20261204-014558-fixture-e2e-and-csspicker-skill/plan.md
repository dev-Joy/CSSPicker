# Plan: CSSPicker 검증·배포 — Fixture 4종 Playwright E2E·OS 크로스 검증·z_skill_csspicker 연동(z_skill_domirror 대체)
- Intent: [INT-20261204-014558](intent.md) | Tier: 3 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T21:34:15+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거:
  1. zAgentSet `[배포·계약 자산 경로]` 실질 변경: `src/skills/z_skill_csspicker/SKILL.md`(신규 스킬 규칙 — 순수 데이터·`scope` 위치·`rawCss` 변환 정책 포함), `src/mcp/mcp-servers.json`(`csspicker` 엔트리 — 설정), `src/skills/z_skill_domirror/` 폐기 → 전역 `~/.zAgentSet` 배포(`update.sh` → `scripts/sync.sh sync`)로 모든 하네스에 파급.
  2. 브레이킹 체인지: 배포된 `z_skill_domirror` 제거(사용자 트리거·워크플로 대체).
  3. 신규 실앱 Fixture 4종 + `Playwright --load-extension` F-E 브라우저 E2E 하네스 신설(전체 빌드·정적·테스트·브라우저 검증 대상).
  4. 크로스 플랫폼(macOS + Windows 네이티브·WSL) 실환경 검증과 2개 저장소 연동, 보안 신호(페어링 토큰 주입·프롬프트 인젝션 차단 정책).
- 하드 게이트 후보 경로: CSSPicker 신규 경로(`examples/`, `e2e/`)는 zAgentSet 기준 `[배포·계약 자산 경로]`가 아니나, zAgentSet 측 `src/skills/`·`src/mcp/` 변경은 해당 경로(§4 ② 근거).

## 2. 실행 순서 (Steps)
> 공통 환경: macOS(zsh), `node v22.22.0`, `pnpm 10.26.1`, CSSPicker 루트 검증 명령 `AGENTS.md:9-12`(`pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build`). 공통 롤백: Step별 독립 커밋 단위, 실패 시 해당 Step 신규 파일 삭제 또는 `git restore`/`git clean`(intent 문서 무변경). zAgentSet 측 Step은 zAgentSet 저장소 intent·절차로 수행하며 본 plan은 인계·검증 조건만 정의한다.
> **선행 의존**: ① `INT-20261204-014556` Step 1(T-02 모노레포) → ③ Step 1 / ① Step 3(T-04 영속 `pairing-token`·`runtime.json` `{ pid, port, version }`·`POST /changes/claim`·`/health` `service`)·Step 5(T-06 `definitionLocation`)·Step 6(T-07 MCP 토큰 출처 `pairing-token`·`packages/mcp-server/dist/index.js`)·Step 7(T-08 Extension 빌드·포트 프로브)·Step 8(T-09 Vertical Slice) → ③ Step 2 (spec §3.1 현행↔① 계약 차이, R-10) / ② `INT-20261204-014557` T-02·T-03·T-04(Pick 트리거·A1·`[Pending 일괄 전송]` — ② spec FR-02·FR-06~FR-08) → ③ Step 4의 UI 경유 적재·A1 단언, ② T-04~T-08 → ③ Step 5의 `e2e/tests/ui/**`.

- **Step 1 — Fixture 2종 스캐폴딩 (T-02, ① 2단계 병행)**
  - 대상: `examples/vite-react19-shadcn-tw4/`(React 19·Tailwind v4 `@layer utilities`·shadcn/ui `--primary`/`--radius`·`dark:`·`:hover`·Popover Portal), `examples/next15-react19-antd5/`(App Router·RSC/Client 경계·AntD v5 `StyleProvider layer`/`:where()`·Modal Portal·`dev:webpack`/`dev:turbopack`). 각자 `package.json`·`pnpm-lock.yaml`, 동적 포트 dev 스크립트, 함수 선언형 사용자 컴포넌트 1개 이상(spec FR-01·FR-02·§6.1).
  - 검증: 각 `pnpm install --ignore-workspace` 성공, dev 기동 + 초기 렌더링 콘솔 에러 0건(Playwright 단순 스모크 또는 브라우저 체인 `ego-browser` → `Aside MCP` → `Playwright`), 루트 `pnpm install`이 `examples/**` 미설치, `.oxlintrc.json:8-16` 유지, BOM/CR 0건.
  - 롤백: 두 디렉터리 삭제.
- **Step 2 — E2E 하네스 + `pnpm test:e2e:core` (T-03, depends: Step 1, ① T-04·T-06·T-07·T-08·T-09)**
  - 대상: `e2e/playwright.config.ts`(Next Webpack/Turbopack project 분리), `e2e/tsconfig.json`, `e2e/fixtures/`(spec §6.2.3 기동 순서: 임시 홈 → persistent context → Extension ID 추출 → 테스트 데몬 `CSSPICKER_PORT`·`CSSPICKER_EXTENSION_IDS`(임시 홈 `runtime.json` `{ pid, port, version }`·`pairing-token` `0600`, `/health` `service` 대기) → 임시 홈 `pairing-token`을 SW `chrome.storage.local` `csspicker.pairing`에 직접 주입(tracing 시작 전, 제품 코드 훅 없음) → Fixture 서버 → MCP 클라이언트 → 역순 정리), `e2e/support/`(OS 감지·경로 비교 헬퍼 — `@csspicker/shared` 재사용, 정책 오라클 `csspicker-policy.ts` — spec §6.3.3), `e2e/tests/core/**`(FR-04·FR-05). 루트 `package.json` 스크립트 `test:e2e:core`·`test:e2e`·`typecheck:e2e`, devDependency `@playwright/test`, `THIRD_PARTY_NOTICES.md` 고지. Chromium 설치는 `pnpm exec playwright install chromium`.
  - 검증: spec AC-02(`list_pending_changes({ workspaceRoot, claim: true })` → `POST /changes/claim` `claimed`·`change:claimed`, `GET /changes/pending` 읽기 전용, `/health` `service`, `definitionLocation`)·AC-03, `pnpm lint`·`pnpm typecheck:e2e` Exit 0, 하네스 기동 시 실 `~/.csspicker/runtime.json`·`pairing-token` 비접촉 단언(X-06), 테스트 로그·trace·리포트 임시 토큰 문자열 0건(X-13). ① 보정 미완 실패는 X-14로 분류(현행 구현 우회 금지).
  - 롤백: `e2e/`·추가 스크립트·devDependency 제거(① 소유 스크립트 무변경).
- **Step 3 — `z_skill_csspicker` 설계·연동 계약 확정 및 zAgentSet 인계 (T-04, depends: T-01)**
  - 대상: spec §6.3(정책 — §6.3.1 순수 데이터 규칙, §6.3.3 #2 `definitionLocation` 부재, §6.3.4 `scope` 위치·`.map()` 범위 밖·`rawCss` JSX 변환, §6.3.5 E-1 hint ① §6.5-5·E-7 폴백 `7200000`ms)·§6.4(엔트리·운영 전제)·§6.5(폐기 계획)·§6.6(배포 절차)을 확정본으로 사용하고 §10 Q1·Q2 확정값(`env` 생략, `args` `%USERPROFILE%/dev-Joy/CSSPicker/packages/mcp-server/dist/index.js`)을 반영. 스킬 절차는 S2 `claim: true` 선점(데몬 `POST /changes/claim`)과 E-7·중단 시 `release_changes` 해제(spec §6.3.2 S5·§6.3.5, ① §6.5-4)를 포함. zAgentSet 작업 트리 정리 확인(무관 변경 `src/skills/z_skill_version_update/scripts/version-update.sh` — 사용자 판단) 후 zAgentSet `docs/intent/`에 연동 intent를 생성해 본 spec §6.3~§6.6을 링크로 인계(zAgentSet Spec/Plan Gate → SKILL.md·엔트리 작성은 zAgentSet 파이프라인).
  - 검증: zAgentSet 연동 intent 존재·본 spec 링크 포함, 산출 SKILL.md·엔트리가 spec AC-08(정적 부분 — 순수 데이터 규칙·`scope`·`rawCss` 문구 포함)·AC-09 충족(zAgentSet `§A` 하드 게이트 결과 수신). CSSPicker 저장소 변경 0건.
  - 롤백: zAgentSet 측 미배포 상태이므로 해당 저장소 `git restore`/intent 취소(zAgentSet 절차).
- **Step 4 — 2D Pick → 데몬 → MCP → 스킬 정책 반영 E2E (T-05, depends: Step 2·Step 3, ② T-02·T-03·T-04)**
  - 대상: `e2e/tests/core/domirror-gaps.spec.ts`(spec FR-07 — E-3 진행·E-10 skip(X-08 주입)·E-5 anchored/ambiguous·E-9 격리·`skipped` 보고·선점 잠금/`release_changes` 해제), 변경 적재 경로를 ② SidePanel UI 경유로 교체(spec §9.2 B-03) + A1 프리뷰 해제 단언(`e2e/tests/ui/preview-release.spec.ts`). 테스트 데몬 대상으로 zAgentSet 미배포 SKILL.md를 사용한 에이전트 수동 리허설 1회 기록(지시형 `note` 미이행 확인 — X-15).
  - 검증: spec AC-06, AC-05 중 A1 항목, AC-08 수동 리허설(applied ≥ 1·skipped ≥ 1, §6.3.6 형식 일치).
  - 롤백: 해당 테스트 파일 제거(제품 코드 무변경).
- **Step 5 — Fixture 2종 추가 + `pnpm test:e2e` 전체 (T-06, depends: Step 4, ② T-04~T-08)**
  - 대상: `examples/vite-react18-mui-v5/`(`_debugSource`·`mui-unlayered`·`.MuiOutlinedInput-notchedOutline`·Dialog Portal), `examples/monorepo-pnpm-app/`(자체 `pnpm-workspace.yaml`, `apps/web`·`packages/ui` 동명 `Button.tsx`, `@scope/ui` `workspace:*` symlink), `e2e/tests/core/symlink.spec.ts`(FR-06), `e2e/tests/ui/**`(FR-08 — 배치·`:hover`·토큰·Portal·3D·`401`/`403`·무효 `/pair?code=` `401`).
  - 검증: spec AC-01(4종), AC-04, AC-05, `pnpm test:e2e` Exit 0·8분 이내.
  - 롤백: 두 Fixture·추가 테스트 삭제.
- **Step 6 — macOS·Windows(네이티브/WSL) 실환경 크로스 검증 (T-07, depends: Step 5)**
  - 대상: `e2e/cross-os-matrix.md`(spec §6.7), 각 OS에서 `CSSPICKER_E2E_OS`=`macos`/`windows`/`wsl-hybrid`(`CSSPICKER_E2E_WSL_DISTRO` 선택)로 `pnpm test:e2e` 실행, Windows symlink `realpath` 사전 검증(X-04)·임시 홈 `pairing-token`/`runtime.json` `icacls` 권한 확인.
  - 검증: spec AC-07(3 OS × 4 Fixture 전부 Pass, 결과표 기록).
  - 롤백: 결과표 갱신분 되돌림(제품 코드 무변경). 실패 시 원인 소유 intent(①/②/③)로 결함 회귀.
- **Step 7 — 사용자 승인 후 배포 + domirror 폐기 (T-08, depends: Step 6, Step 3)**
  - 대상(zAgentSet 절차): spec §6.6 — `update.sh --dry-run`(`scripts/sync.sh:19`) → zAgentSet §5.1 격리 검증(spec §10 Q3 확정: Windows 호스트(T-07 크로스 검증 장비)에서 Hyper-V VM 선검증 후 배포) → **사용자 명시 승인** → `update.sh` → 배포 확인 → 별도 승인 후 spec §6.5 domirror 폐기(`src/skills/z_skill_domirror/` 삭제, `README.md:184`·`AGENTS.md:67`·`src/skills/README.md:79` 치환) → 재배포·잔존 확인.
  - 검증: spec AC-10, 승인 기록(일시·범위) 보존, 승인 전 실배포 0회.
  - 롤백: zAgentSet `git revert` 후 `update.sh` 재배포(이전 배포본 복구), domirror 폐기 전 단계에서 중단 가능.
- **Step 8 — 완료 정리**
  - 대상: `THIRD_PARTY_NOTICES.md` 최종 대조(`@playwright/test`·Fixture 직접 의존), `docs/works/` 활성 시 기록, ①②에 발견된 계약 갱신 요청(spec §9.3 R-02 픽 트리거, B-09 `rawCss` 항목 단위 표시 등 — B-02·B-04·B-05·B-08은 연계 spec에서 2026-12-04 확정되어 대상 아님) 전달.
  - 검증: `git status` 변경 범위(`examples/`·`e2e/`·루트 `package.json`·`pnpm-lock.yaml`·`THIRD_PARTY_NOTICES.md`) 한정, spec AC-11.
  - 롤백: 해당 없음(문서·고지 정리).

## 3. Intent 태스크 매핑
| Intent 태스크 | 내용 | plan Step | spec 근거 | 선행(①②) |
| :--- | :--- | :--- | :--- | :--- |
| T-01 | `spec.md`·`plan.md` 산출(①② spec 선행) | 본 문서 산출로 충족(2026-12-04 G3(b) 재작성 — 120552 T-05 정합화) | 전체 | ①② spec/plan 존재 확인(② spec 대조 완료 — R-01 해소) |
| T-02 | Fixture 2종 스캐폴딩 | Step 1 | FR-01·FR-02, §6.1, AC-01 | ① T-02 |
| T-03 | Playwright 하네스 + `pnpm test:e2e:core` | Step 2 | FR-03~FR-05, §6.2, AC-02·AC-03 | ① T-04·T-06·T-07·T-08·T-09 |
| T-04 | `z_skill_csspicker` 설계·연동 계약 확정 + zAgentSet 인계 | Step 3 | FR-10·FR-11, §6.3~§6.6, AC-08·AC-09 | ① §6.1.9·§6.5 확정, 120552 §6.6 |
| T-05 | 2D Pick → 데몬 → MCP → 스킬 반영 E2E(E-3·E-10 보완) | Step 4 | FR-07, §6.3.7, AC-06·AC-05(A1)·AC-08(리허설) | ② T-02·T-03·T-04 |
| T-06 | Fixture 2종 추가 + `pnpm test:e2e` 전체 | Step 5 | FR-06·FR-08, AC-01·AC-04·AC-05 | ② T-04~T-08 |
| T-07 | macOS·Windows(네이티브/WSL) 크로스 검증 | Step 6 | FR-09, §6.7, AC-07 | ① T-05(OS 어댑터) |
| T-08 | 사용자 승인 후 domirror 폐기 + `update.sh` 배포 | Step 7 (+ Step 8 정리) | FR-12·FR-13, §6.5·§6.6, AC-10·AC-11 | — |
- 의존: T-01 → {T-02 → T-03, T-04} → T-05 → T-06 → T-07 → T-08 (intent `depends` 그대로) + 위 선행(①②) 열.
- 인계 지시 반영: T-02는 ① 2단계와 병행, E2E 실행(T-03 이후)은 ① T-09 이후, `update.sh` 배포·domirror 폐기(T-08)는 5단계 크로스 검증 통과 + 사용자 승인 후.

## 4. 검증 계획 (DoD)
- **Tier 3 전수 확인 (CSSPicker)**: `pnpm lint`(`e2e/` 포함), `pnpm typecheck`, `pnpm typecheck:e2e`, `pnpm test`, `pnpm build` Exit 0 + `pnpm test:e2e:core`(3분 이내)·`pnpm test:e2e`(8분 이내) Exit 0 + spec AC-01~AC-11.
- **F-E 브라우저 검증**: 본 intent의 E2E 자체가 `Playwright --load-extension` 실브라우저 검증이며, Fixture 렌더 스모크는 `ego-browser` → `Aside MCP` → `Playwright` 순 폴백(불가 시 미수행 사유 보고). Extension 로드는 Playwright persistent context가 유일 경로.
- **OS 크로스**: `e2e/cross-os-matrix.md` 3 OS × 4 Fixture 전부 Pass(AC-07).
- **zAgentSet 측**: SKILL.md 정적 대조(AC-08 — 순수 데이터 규칙·`scope`/`definitionLocation`·`rawCss` 변환·`claim: true`·E-7 `7200000`ms 문구 포함)·JSON 파싱·키 6개·비밀값 0건(AC-09)·zAgentSet §2.4 인코딩·§5.1 격리 검증·`update.sh --dry-run` 확인 후 승인 배포(AC-10). zAgentSet 파이프라인 판정 결과를 증거로 수신.
- **정적 불변식**: 테스트 로그·trace·리포트 임시 토큰 문자열 0건, `rg -n "agents/code-" src/skills/z_skill_csspicker`(zAgentSet) 0건, `e2e/`에서 ① 스키마 필드 재정의 0건(`@csspicker/shared` import만), 본 `spec.md`·`plan.md` 대상 120552 spec AC-13 금지 패턴(GET claim 쿼리 표기·토큰 포함 런타임 파일 표기 등) grep 0건.
- **인코딩**: 변경 텍스트 파일 BOM 0건(`head -c3` ≠ `EF BB BF`)·CR 0건(`grep -c $'\r'` = 0).
- **정합성 게이트**: `게이트 등급: 필수(하드) | 판정 근거: ① Tier 3, ② [배포·계약 자산 경로] 실질 변경(zAgentSet src/skills/z_skill_csspicker/SKILL.md 신규, src/mcp/mcp-servers.json csspicker 엔트리 추가 → update.sh(scripts/sync.sh sync) 전역 ~/.zAgentSet 배포), ③ 브레이킹 체인지(z_skill_domirror 폐기), ④ 보안(페어링 토큰 주입·SKILL.md 프롬프트 인젝션 차단) | 검증 방식: 2-pass | 미검증: 해당 없음` — zAgentSet 배포(`update.sh`)는 사용자 승인 후 단계(Step 7)로 분리하며 승인 전 게이트 통과만으로 배포하지 않는다.

## 5. 리스크 · 파급
- **문제·영향(②)**: domirror E-3·E-10 구조 한계가 남으면 React UI 라이브러리 환경 반영률 개선 불가 → Step 4 AC-06으로 보완 입증 전 배포 금지.
- **제약(⑤)**: zAgentSet 파일 수정은 zAgentSet 절차 소관, `update.sh`·domirror 폐기는 사용자 승인 전 금지(`--dry-run`만 허용), 레지스트리 하네스 중립 스키마·토큰 평문 금지·기존 5개 무손실, SKILL.md frontmatter·현행 역할 경로·`note`/`rawCss`/`textSnippet` 순수 데이터 취급, `scope`별 수정 위치(`instance` 호출부·`component` `definitionLocation`·`slot` `slotSelector`), `rawCss` JSX 변환·변환 불가만 `skipped`, `examples/*` 워크스페이스 제외, 동적 포트·임시 `runtime.json(0600)`·임시 `pairing-token(0600)`, headed 기본·`xvfb` Linux CI 한정, UTF-8 No BOM·LF.
- **결정(⑥)·기각 접근(⑧)**: D-03(병행·레거시 유지 기각), D-04(CSS 위치 대조 이식 기각), D-05(`exact`만 자동 반영 기각), D-06(CSSPicker에서 zAgentSet 직접 수정 기각), D-08(고정 포트·고정 Extension ID 기각), D-09(pty CLI 코드 캡처 기각) 위반 시 FAIL.
- **범위 밖(⑦)**: zAgentSet 파일 실제 편집·커밋(해당 저장소), DOMirror 서버 수정, Chrome Web Store, ①② 계약·UI 재정의, 운영 페어링 정상 경로(① 소관), `.map()` 특정 행 단독 수정.
- **미확정·가정(⑩)**: spec §10 Q1~Q3은 2026-12-04 답변으로 확정(Q1 `env` 생략, Q2 `%USERPROFILE%` 경로, Q3 Windows 호스트 Hyper-V VM 선검증 후 배포) — 미해결 0건. spec §9.2 B-02(E-4 대체 — ① A-10)·B-04(`release_changes`)·B-05(`ids: []`)·B-08(직접 주입)은 연계 spec에서 확정되어 ③은 참조만 하며 재정의하지 않음. B-09(`rawCss` 혼합 항목 단위 표시)는 [초안].
- **기술 리스크**: ② spec E2E 셀렉터(`data-testid`) 규약 부재(R-01 잔여 — 라벨·텍스트 기준 단언), ① 픽 트리거 훅 부재 가능성(R-02), Windows/WSL 장비 필요(R-03 — Step 7 VM 선검증도 동일 장비), Next/React 마이너 변동(R-04), zAgentSet 무관 미커밋 변경(R-05), §5.1 VM 선검증(R-06 — Q3로 해소, 장비 가용성 잔여), `%USERPROFILE%` 동일 상대 위치 전제(R-07 — Q2로 해소, 잔여), 배포본 잔존(R-08), 스킬 비결정성(R-09), ① 구현 보정 의존(R-10 — 현행 런타임 파일 토큰 필드·GET `claim` 쿼리·`/health` `service` 부재·`pairing-token` 부재·`definitionLocation` 부재), 프롬프트 인젝션(R-11).
- **파급 범위**: CSSPicker는 신규 경로(`examples/`, `e2e/`)·루트 `package.json` 스크립트 3종·devDependency·`THIRD_PARTY_NOTICES.md`만 변경(① 소유 스크립트·설정·제품 코드 무변경 — 테스트 훅 미추가). zAgentSet은 `src/skills/z_skill_csspicker/`(신규)·`src/mcp/mcp-servers.json`(1 키 추가)·`src/skills/z_skill_domirror/`(삭제)·참조 3곳, 배포 시 `~/.zAgentSet` 및 전 하네스 MCP 설정.

## 6. 실행 흐름
```mermaid
flowchart TD
  G[Spec/Plan Gate 개방 + 사용자 명시 지시] --> Q{spec §10 Q1~Q3 확정 — 2026-12-04 완료}
  A1[① T-02 모노레포] --> S1[Step 1 T-02 Fixture 2종]
  Q --> S1
  Q --> S3[Step 3 T-04 z_skill_csspicker 계약 확정 + zAgentSet 인계]
  A9["① T-04·T-06·T-07 계약 보정 + T-08·T-09 Vertical Slice"] --> S2[Step 2 T-03 Playwright 하네스 + test:e2e:core]
  S1 --> S2
  B3[② T-02·T-03·T-04] --> S4[Step 4 T-05 2D Pick→MCP→스킬 정책 E2E]
  S2 --> S4
  S3 --> S4
  B8[② T-04~T-08] --> S5[Step 5 T-06 Fixture 4종 + test:e2e 전체]
  S4 --> S5
  S5 --> S6[Step 6 T-07 macOS·Windows·WSL 크로스 검증]
  S6 --> V{AC-01~AC-09·AC-11 통과}
  V -- 실패 --> R[소유 intent 회귀 · 수정 루프 최대 3회]
  R --> S5
  V -- 통과 --> C["정합성 게이트 필수(하드) 2-pass"]
  C --> H{사용자 명시 승인}
  H -- 승인 --> S7[Step 7 T-08 update.sh 배포 → 별도 승인 후 domirror 폐기]
  H -- 보류 --> W[대기 · dry-run만 허용]
  S7 --> S8[Step 8 완료 정리 + ①② 계약 갱신 요청 전달]
```
