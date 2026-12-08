# Plan: CSSPicker 검증·배포 — Fixture 4종 Playwright E2E·OS 크로스 검증·z_skill_csspicker 연동(z_skill_domirror 대체)
- Intent: [INT-20261204-014558](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-08T23:22:21+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거:
  1. zAgentSet `[배포·계약 자산 경로]` 실질 변경: `src/skills/z_skill_csspicker/SKILL.md`(등록 당시 119줄 / 2026-12-08 현행 179줄, 신규 스킬 규칙 — 순수 데이터·`scope` 위치·`rawCss` 변환 정책 포함), `src/mcp/mcp-servers.json:40-45`(`csspicker` 엔트리), `src/skills/z_skill_domirror/` 폐기 → 전역 `~/.zAgentSet` 배포(`update.sh:7` → `scripts/sync.sh sync`)로 모든 하네스에 파급.
  2. 브레이킹 체인지: 배포된 `z_skill_domirror` 제거(사용자 트리거·워크플로 대체).
  3. 실앱 Fixture 4종 + `Playwright --load-extension` F-E 브라우저 E2E 하네스(코어 9개·UI 11개) + 자동 페어링(`pair.content.ts`) 구축 및 전수 검증 대상.
  4. 크로스 플랫폼(macOS 완료 + Windows 네이티브·WSL 잔여) 실환경 검증과 2개 저장소 연동, 보안 신호(페어링 토큰 주입·SKILL.md 프롬프트 인젝션 차단).
- 하드 게이트 후보 경로: CSSPicker 경로(`examples/`, `e2e/`, `packages/extension/entrypoints/pair.content.ts`) + zAgentSet 측 `src/skills/`·`src/mcp/` 실질 변경(§4 ② 근거).

## 2. 실행 순서 (Steps)
> 공통 환경: macOS(zsh), `node v22.22.0`, `pnpm 10.26.1`, CSSPicker 루트 검증 명령 `AGENTS.md:5-15`(`pnpm lint`/`pnpm typecheck`/`pnpm typecheck:e2e`/`pnpm test`/`pnpm build`/`pnpm test:e2e:core`/`pnpm test:e2e`). 공통 롤백: Step별 독립 커밋 단위, 실패 시 해당 Step 변경분 `git restore`/`git revert`(intent 문서 무변경). zAgentSet 측 Step은 zAgentSet 저장소 절차로 수행한다.
> **진행 현황 (2026-12-08 현행화)**: ① `INT-20261204-014556`·② `INT-20261204-014557`·`INT-20261204-120552` 모두 `done` 완료. 본 intent는 **Step 1~5(`e735a98`, 2026-12-05) 및 Step 7 본배포(2026-12-05) 완료**, **Step 8-1(X-14 `test.fail` 제거·E2E 확인, 2026-12-08 `INT-20261208-014828`)·Step 8-2(`011544`/`005538` 연계 E2E 보강, 2026-12-08) 완료**. 잔여 작업은 **Step 6(T-07 Windows/WSL 크로스 검증)·Step 7 후속 확인(Windows 호스트 Hyper-V VM 재검증·`zAgentSet/README.md:205` 정리)·Step 8-3(문서 대조 + `result.md` 생성)**이다.
> **Step 8-2 검증 수치 (2026-12-08, macOS zsh·Chromium headed·Playwright `1.65.2`)**: `pnpm test:e2e:core` **31 passed** Exit 0(domirror 16/16), 전체 `pnpm test:e2e` 2회 실행 — 1회차 **47 passed + 1 failed**(`ui/token-batch` hoverPredicate 타임아웃, 기존 flaky `INT-20261208-125716` 동일 시그니처·단독 재실행 3.2s 통과), 2회차 **48 passed** Exit 0(flaky·skip 0), `domirror-gaps.spec.ts` **16 tests**, `e2e/tests/ui/*.spec.ts` **11개**.

- **Step 1 — [완료: 2026-12-05, `e735a98`] Fixture 2종 스캐폴딩 (T-02)**
  - 대상: `examples/vite-react19-shadcn-tw4/`(React `19.3.1`·Tailwind `^4.3.5`·Vite `^7.3.8`), `examples/next16-react19-antd5/`(Next.js `16.5.0` `dev`/`dev:webpack`·React `19.3.1`·AntD `^5.29.3`).
  - 검증: 독립 설치(`pnpm e2e:setup`)·`fixture-smoke.spec.ts` 통과, `.oxlintrc.json:15` `"examples/**"` 제외, `pnpm-workspace.yaml:2-3` 미포함 확인 완료.
  - 롤백: 두 디렉터리 제거(`git revert e735a98`).
- **Step 2 — [완료: 2026-12-05, `e735a98`] E2E 하네스 + `pnpm test:e2e:core` (T-03)**
  - 대상: `e2e/playwright.config.ts`(`1-76`줄, 8 projects)·`e2e/playwright.core.config.ts`(`1-18`줄, `CORE_PROJECTS` 5개)·`e2e/global-setup.ts`·`e2e/fixtures/`(10개)·`e2e/support/`(9개, `csspicker-policy.ts` 포함)·`e2e/tests/core/`(9개), 루트 `package.json:19-23` 스크립트 5종·`@playwright/test` `1.65.2`(:28)·`THIRD_PARTY_NOTICES.md:22,36-54`.
  - 검증: macOS `pnpm test:e2e:core` 20 passed + 1 Next Webpack X-14 expected fail = 21 tests Exit 0 (`e735a98` 당시; 2026-12-08 X-14 해소·연계 보강 후 현행 **31 passed** — `e2e/cross-os-matrix.md:21`), `pnpm typecheck:e2e` Exit 0.
  - 롤백: `e2e/` 및 루트 스크립트·devDependency 되돌림.
- **Step 3 — [완료: 2026-12-05, `e735a98`] `z_skill_csspicker` 설계·연동 계약 확정 및 zAgentSet 인계 (T-04)**
  - 대상: spec §6.3~§6.6 정책·엔트리·폐기·배포 계약 확정 및 zAgentSet `src/skills/z_skill_csspicker/SKILL.md`(등록 당시 119줄 / 2026-12-08 현행 179줄)·`src/mcp/mcp-servers.json:40-45`(`csspicker` 엔트리, 기존 5개 `:4-39` 무변경) 반영 완료.
  - 검증: `SKILL.md` 등록 당시 119줄 / 2026-12-08 현행 179줄·`mcp-servers.json` 6개 키·비밀값 0건 실측 확인.
  - 롤백: zAgentSet 저장소 `git revert`.
- **Step 4 — [완료: 2026-12-05, `e735a98`] 2D Pick → 데몬 → MCP → 스킬 정책 반영 E2E + 운영 페어링·강제 해제 UI E2E (T-05)**
  - 대상: `e2e/tests/core/domirror-gaps.spec.ts`(16 tests, 보강 전 6 tests), 자동 페어링 구현(`packages/extension/entrypoints/pair.content.ts:1-25`, `lib/pairing/read-pair-token.ts:29-59`, `entrypoints/background.ts:38-48`, `lib/background/message-router.ts:54-108,165-166`), `e2e/tests/ui/`(`pairing.spec.ts`, `force-release.spec.ts`, `preview-release.spec.ts`).
  - 검증: macOS `pnpm test:e2e` 중 코어·UI 스위트 통과(`e2e/cross-os-matrix.md:23`).
  - 롤백: 해당 테스트·자동 페어링 커밋 되돌림.
- **Step 5 — [완료: 2026-12-05, `e735a98`] Fixture 2종 추가 + `pnpm test:e2e` 전체 (T-06)**
  - 대상: `examples/vite-react18-mui-v5/`(React `18.3.1`·MUI `^5.18.0`·Vite `^7.3.8`), `examples/monorepo-pnpm-app/`(`pnpm-workspace.yaml:1-3`, `apps/web` + `packages/ui`), `e2e/tests/core/symlink.spec.ts`·`mui-portal.spec.ts`, `e2e/tests/ui/`(`hover-portal.spec.ts`, `token-batch.spec.ts`, `security.spec.ts`).
  - 검증: macOS `pnpm test:e2e` 30 passed + 1 Next Webpack X-14 expected fail = 31 tests Exit 0 (`e735a98` 당시; 2026-12-08 X-14 해소·연계 보강 후 현행 **48 passed** — `e2e/cross-os-matrix.md:23`).
  - 롤백: 두 Fixture·추가 테스트 되돌림.
- **Step 6 — [잔여: 진행 필요] macOS·Windows(네이티브/WSL) 실환경 크로스 검증 (T-07, depends: Step 5)**
  - 대상: `e2e/cross-os-matrix.md`(`1-27`줄). macOS는 Pass 완료(:21·:23). Windows 네이티브(`CSSPICKER_E2E_OS=windows`)·WSL 혼합(`CSSPICKER_E2E_OS=wsl-hybrid`, `CSSPICKER_E2E_WSL_DISTRO` 선택) 실장비에서 `pnpm e2e:setup && pnpm test:e2e` 실행, Windows symlink `realpath` 사전 검증(X-04)·임시 홈 `pairing-token`/`runtime.json` `icacls` 권한 확인, 결과를 `e2e/cross-os-matrix.md`에 갱신.
  - 검증: spec AC-07(3 OS × 4 Fixture 전부 Pass, `e2e/cross-os-matrix.md` 갱신).
  - 롤백: 결과표 갱신분 되돌림(실패 시 원인 소유 intent(①/②/③)로 결함 회귀).
- **Step 7 — [본배포 완료: 2026-12-05 / 후속 확인 잔여] 사용자 승인 후 배포 + domirror 폐기 (T-08)**
  - 완료분: zAgentSet `src/skills/z_skill_csspicker/SKILL.md`(등록 당시 119줄 / 2026-12-08 현행 179줄)·`src/mcp/mcp-servers.json:40-45` 등록, `src/skills/z_skill_domirror/` 삭제 및 참조 3곳(`README.md:184`·`AGENTS.md:67`·`src/skills/README.md:79`) 치환, `update.sh` 배포 완료.
  - 후속 확인: ① T-07 Windows 호스트 장비 확보 시 zAgentSet §5.1 Hyper-V VM 재검증 기록 보완(spec §10 Q3 정합) ② `zAgentSet/README.md:205` MCP 5종 문구를 6종으로 정리 ③ `update.sh --dry-run` 및 `~/.zAgentSet/skills/z_skill_domirror/` 잔존 여부 최종 점검.
  - 검증: spec AC-10(후속 확인 포함), `zAgentSet/README.md:205` 갱신 완료.
  - 롤백: zAgentSet `git revert` 후 `update.sh` 재배포.
- **Step 8 — [Step 8-1·8-2 완료: 2026-12-08 / Step 8-3 잔여: 최종 정리] 연계 E2E 보강 및 완료 정리 (X-14 항목 완료)**
  - 대상: ① [완료: 2026-12-08, `INT-20261208-014828`] `INT-20261206-190005`의 ① F-1 해소 후 `e2e/tests/core/driver.resolution.spec.ts`의 `next-webpack` X-14 `test.fail` 제거 및 E2E 실통과 확인(`014828` 시점 `pnpm test:e2e:core` 21 passed·`pnpm test:e2e` 36 passed) — 본 intent 추가 조치 불요 ② [완료: 2026-12-08] `INT-20261206-011544`(E-9 `path-outside-project-root` 데몬 사전 차단) 및 `INT-20261206-005538`(`styleRequest` 단독 항목·페이지 유래 문자열 순수 데이터 확장) 구현 후 연계 E2E 보강 — `e2e/tests/core/domirror-gaps.spec.ts` 16 tests(E-3 연계 1 + 보강 9), 신규 `e2e/tests/ui/style-request.spec.ts` 포함 UI 스위트 11개, `pnpm test:e2e:core` 31 passed·전체 `pnpm test:e2e` 2회 실행(1회차 47 passed + 1 failed — `ui/token-batch` hoverPredicate 타임아웃, 기존 flaky `INT-20261208-125716` 동일 시그니처·단독 재실행 3.2s 통과 / 2회차 48 passed Exit 0, flaky·skip 0) ③ [잔여] `THIRD_PARTY_NOTICES.md` 최종 대조 및 `result.md` 생성 후 `active` → `done` 전이 준비.
  - 검증: `pnpm lint`·`pnpm typecheck`·`pnpm typecheck:e2e`·`pnpm test`·`pnpm build`·`pnpm test:e2e` 전수 통과(X-14 expected fail 0건 — 2026-12-08 충족, 연계 보강 후 core 31 passed·전체 48 passed), spec AC-01~AC-11 전부 충족.
  - 롤백: 해당 Step 커밋 되돌림.

## 3. Intent 태스크 매핑
| Intent 태스크 | 내용 | 상태 (`intent.md`) | plan Step | spec 근거 | 비고 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| T-01 | `spec.md`·`plan.md` 산출 | `[x]` (2026-12-04; 2026-12-06 현행화) | 문서 산출 | 전체 | G3(b) 승인 재작성 완료 |
| T-02 | Fixture 2종 스캐폴딩 | `[x]` (2026-12-05, `e735a98`) | Step 1 | FR-01·FR-02, §6.1, AC-01 | 완료 |
| T-03 | Playwright 하네스 + `pnpm test:e2e:core` | `[x]` (2026-12-05, `e735a98`) | Step 2 | FR-03~FR-05, §6.2, AC-02·AC-03 | `e735a98` 당시 20 passed + 1 X-14 expected fail → 2026-12-08 현행 core 31 passed |
| T-04 | `z_skill_csspicker` 설계·연동 계약 확정 + zAgentSet 인계 | `[x]` (2026-12-05, `e735a98`) | Step 3 | FR-10·FR-11, §6.3~§6.6, AC-08·AC-09 | 완료 |
| T-05 | 2D Pick → 데몬 → MCP → 스킬 반영 E2E + 운영 페어링·강제 해제 UI E2E | `[x]` (2026-12-05, `e735a98`) | Step 4 | FR-07·FR-08, §6.3.7, AC-05·AC-06 | `pair.content.ts` 포함 완료 |
| T-06 | Fixture 2종 추가 + `pnpm test:e2e` 전체 | `[x]` (2026-12-05, `e735a98`) | Step 5 | FR-06·FR-08, AC-01·AC-04·AC-05 | `e735a98` 당시 30 passed + 1 X-14 expected fail → 2026-12-08 현행 전체 48 passed |
| T-07 | macOS·Windows(네이티브/WSL) 크로스 검증 | `[ ]` (진행 중 — macOS Pass, Windows/WSL Not run) | Step 6 | FR-09, §6.7, AC-07 | 잔여 핵심 태스크 (X-14는 2026-12-08 해소·`test.fail` 제거 완료 — `INT-20261208-014828`) |
| T-08 | 사용자 승인 후 domirror 폐기 + `update.sh` 배포 | `[x]` (2026-12-05) | Step 7 (+ Step 8 정리) | FR-12·FR-13, §6.5·§6.6, AC-10·AC-11 | 본배포 완료; Hyper-V VM 재검증·`README.md:205` 후속 확인 |
- **집계**: 7/8 완료(`intent.md`·`INDEX.md` 동일). 의존: T-01 → {T-02 → T-03, T-04} → T-05 → T-06 → T-07(잔여) / T-08(본배포 완료, 후속 확인은 T-07 Windows 장비 연동).

## 4. 검증 계획 (DoD)
- **Tier 3 전수 확인 (CSSPicker)**: `pnpm lint`(`e2e/` 포함, `verify-invariants.mjs`·`verify-docs.mjs` 포함), `pnpm typecheck`, `pnpm typecheck:e2e`, `pnpm test`, `pnpm build` Exit 0 + `pnpm test:e2e:core`(3분 이내)·`pnpm test:e2e`(8분 이내) Exit 0 + spec AC-01~AC-11.
- **F-E 브라우저 검증**: 본 intent의 E2E 자체가 `Playwright --load-extension` 실브라우저 검증(코어 9개 + UI 11개 `sidepanel.html` 탭 + SW 중계)이며, macOS **48 passed** Exit 0 달성(2026-12-08 재실행, 연계 보강 후 core 31 passed·전체 48 passed; `e735a98` 당시 30 passed + 1 X-14 expected fail).
- **OS 크로스 (잔여)**: `e2e/cross-os-matrix.md` 3 OS(`macos`, `windows`, `wsl-hybrid`) × 4 Fixture 전부 Pass(AC-07) (X-14 `test.fail` 제거·E2E 확인은 2026-12-08 `INT-20261208-014828`에서 완료).
- **zAgentSet 측**: SKILL.md 정적 대조(등록 당시 119줄 / 2026-12-08 현행 179줄, AC-08)·`mcp-servers.json` JSON 파싱·키 6개·비밀값 0건(AC-09)·`z_skill_domirror` 삭제·참조 3곳 치환 완료 + 후속 Windows 호스트 Hyper-V VM 재검증 및 `zAgentSet/README.md:205` 문구 정리(AC-10).
- **정적 불변식**: 테스트 로그·trace(`trace: 'off'`)·리포트 임시 토큰 문자열 0건, `rg -n "agents/code-" src/skills/z_skill_csspicker`(zAgentSet) 0건, `e2e/`에서 ① 스키마 필드 재정의 0건(`@csspicker/shared` import만), 본 `spec.md`·`plan.md` 대상 120552 spec AC-13 금지 패턴 0건(`pnpm lint:docs` Exit 0).
- **인코딩**: 변경 텍스트 파일 BOM 0건·CR 0건·파일 끝 개행(UTF-8 No BOM, 순수 LF).
- **정합성 게이트**: `게이트 등급: 필수(하드) | 판정 근거: ① Tier 3, ② [배포·계약 자산 경로] 실질 변경(zAgentSet src/skills/z_skill_csspicker/SKILL.md 신규, src/mcp/mcp-servers.json csspicker 엔트리 추가 → update.sh(scripts/sync.sh sync) 전역 ~/.zAgentSet 배포), ③ 브레이킹 체인지(z_skill_domirror 폐기), ④ 보안(페어링 토큰 주입·SKILL.md 프롬프트 인젝션 차단) | 검증 방식: 2-pass | 미검증: 해당 없음`

## 5. 리스크 · 파급
- **문제·영향(②)**: domirror E-3·E-10 구조 한계 보완은 `domirror-gaps.spec.ts`(16 tests)로 macOS 입증 완료; Windows/WSL 환경 회귀 여부는 Step 6(T-07)으로 최종 확정한다.
- **제약(⑤)**: zAgentSet 파일 수정은 zAgentSet 절차 소관, `update.sh`·domirror 폐기 승인 게이트, 레지스트리 하네스 중립 스키마·토큰 평문 금지·기존 5개 무손실, SKILL.md frontmatter·현행 역할 경로·페이지 유래 문자열 순수 데이터 취급, `scope`별 수정 위치·`rawCss` JSX 변환 공통 계약 참조, `examples/*` 워크스페이스 제외, 동적 포트·임시 `runtime.json(0600)`·임시 `pairing-token(0600)`, headed 기본·`xvfb` Linux CI 한정, UTF-8 No BOM·LF.
- **결정(⑥)·기각 접근(⑧)**: D-03(병행·레거시 유지 기각), D-04(CSS 위치 대조 이식 기각), D-05(`exact`만 자동 반영 기각), D-06(CSSPicker에서 zAgentSet 직접 수정 기각), D-08(고정 포트·고정 Extension ID 기각), D-09(pty CLI 코드 캡처 기각) 위반 시 FAIL.
- **범위 밖(⑦)**: zAgentSet 파일 실제 편집·커밋(해당 저장소), DOMirror 서버 수정, Chrome Web Store, ①② 계약·UI 재정의, `.map()` 특정 행 단독 수정.
- **미확정·가정(⑩)**: spec §10 Q1~Q3은 2026-12-04 답변으로 확정(Q1 `env` 생략, Q2 `%USERPROFILE%` 경로, Q3 Windows 호스트 Hyper-V VM 선검증) — 미해결 0건. B-02·B-04·B-05·B-08은 연계 spec 확정 참조, B-09(`rawCss` 혼합 항목 단위 표시)는 [초안].
- **잔여 기술 리스크**: Windows/WSL 장비 미가용(R-03·R-06 — T-07 및 Hyper-V VM 재검증 공통 병목), `zAgentSet/README.md:205` MCP 5종 문구 잔존(R-05), `%USERPROFILE%` 동일 상대 위치 전제(R-07), 배포본 잔존 점검(R-08), 스킬 비결정성(R-09), 후속 연계 intent(`011544`·`005538`) 구현 후 E2E 보강(R-10), 프롬프트 인젝션 방어(R-11). Next Webpack X-14(R-04)는 해소(`INT-20261206-190005` 수정·`INT-20261208-014828` `test.fail` 제거, 2026-12-08)되어 잔여 리스크에서 제외.
- **파급 범위**: CSSPicker(`examples/` 4종, `e2e/`, `packages/extension/entrypoints/pair.content.ts`, 루트 `package.json`, `THIRD_PARTY_NOTICES.md`) 및 zAgentSet(`src/skills/z_skill_csspicker/`, `src/mcp/mcp-servers.json:40-45`, `src/skills/z_skill_domirror/` 삭제, `README.md:184,205`·`AGENTS.md:67`·`src/skills/README.md:79`, 배포 시 `~/.zAgentSet`).

## 6. 실행 흐름
```mermaid
flowchart TD
  G["Spec/Plan Gate 개방 및 현행화 (2026-12-06)"] --> DONE1["완료: Step 1~5 (T-02~T-06, e735a98 — macOS 30 passed + 1 X-14 expected fail)"]
  G --> DONE2["완료: Step 7 본배포 (T-08 — z_skill_csspicker·csspicker MCP 등록, z_skill_domirror 삭제)"]
  DONE1 --> S6["잔여: Step 6 (T-07 Windows/WSL 실환경 크로스 검증)"]
  DONE2 --> VM["잔여: Step 7 후속 (Windows 호스트 Hyper-V VM 재검증 · zAgentSet README:205 정리)"]
  S6 --> X14["완료: Step 8-1 (2026-12-08 INT-20261208-014828 — Next Webpack X-14 test.fail 제거·E2E 확인)"]
  S6 --> LINK["완료: Step 8-2 (2026-12-08 011544 · 005538 연계 E2E 보강 — core 31 / 전체 48 passed)"]
  VM --> C["정합성 게이트 필수(하드) 2-pass"]
  X14 --> C
  LINK --> C
  C --> END["Step 8-3 완료 정리 · result.md 생성 · done 전이"]
```
