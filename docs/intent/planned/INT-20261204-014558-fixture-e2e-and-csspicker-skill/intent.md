---
id: INT-20261204-014558
title: CSSPicker 검증·배포 — Fixture 4종 Playwright E2E·OS 크로스 검증·z_skill_csspicker 연동(z_skill_domirror 대체)
status: planned
priority: P2
created: 2026-12-04
updated: 2026-12-04
updated_at: 2026-12-04T21:34:15+09:00
---

# Intent: CSSPicker 검증·배포 — Fixture 4종 Playwright E2E·OS 크로스 검증·z_skill_csspicker 연동(z_skill_domirror 대체)

## 문제 (Problem)
- 실앱 수동 디버깅만으로는 React 18/19·Vite/Next.js 15·MUI/shadcn(Tailwind v4)/AntD 5·`pnpm` 모노레포(워크스페이스 symlink) 조합별 경로 확정·스타일 매핑·3D·엣지케이스 회귀를 재현·자동 검증할 수 없고, macOS와 Windows(네이티브·WSL) 간 경로 구분자·포트 프로세스 `cwd` 조회·WSL 경로 변환 차이를 크로스 검증할 표준 하네스가 없다.
- 기존 `z_skill_domirror`(`list_pending_changes` → `code-implementer` 반영 → `code-tester` 검증 → `mark_changes_applied`)는 CSS 파일 위치(`source.file:line`)·`selectorHint`·`before.authored` 일치 대조 중심이라, React UI 라이브러리(MUI·AntD·shadcn/ui) 환경에서 E-10(`node_modules` 보호 영역, `warning(code: 'protected-area')`)·E-3(`before.authored === null`)에 걸려 대부분 `skipped`된다.
- domirror는 이 밖에도 E-4(`source.inherited === true`)·E-5(서버 위치 검증 없는 라인 드리프트)·E-9(작업 루트 밖)를 모두 `skipped`로만 처리하고, `skipped` 결과를 서버에 돌려주지 않으며(`mark_changes_applied`는 `applied` id만), 프로젝트 격리·선점(`claimed`)이 없어 브라우저 프리뷰 잔존·타 프로젝트 오수신 위험이 있다.

## 제안 결과 (Proposed outcome)
- `examples/` 실앱 Fixture 4종(`vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `next15-react19-antd5`, `monorepo-pnpm-app`) + `Playwright --load-extension` E2E 하네스가 클릭 → 경로 확정 → MCP 반환(+ 3D·엣지 연계) 흐름을 자동 회귀 검증하고(`pnpm test:e2e:core`, `pnpm test:e2e`), macOS + Windows(네이티브·WSL) 실환경 크로스 검증이 통과한다.
- `z_skill_csspicker` 설계·연동 계약이 확정된다: zAgentSet 저장소 `src/skills/z_skill_csspicker/SKILL.md` 절차(조회 `claim: true` + `workspaceRoot` → 컴포넌트(Fiber 소유 컴포넌트 `file:line:column`) 중심 요약 → `zAgent-code-implementer` 반영(`styleContext.recommendedEdit` 분기) → `zAgent-code-tester` 검증 → `applied`/`skipped` 동시 보고)와 `src/mcp/mcp-servers.json` `csspicker` 엔트리 계약.
- domirror 실패 지점(E-3·E-4·E-5·E-9·E-10, `skipped` 미보고, 격리 부재)이 CSSPicker 계약으로 보완됐음이 Fixture E2E로 입증되고, `z_skill_domirror`는 대체·폐기 계획에 따라 정리되며, 사용자 승인 후 zAgentSet `update.sh` 배포가 수행된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 회귀·OS 크로스 검증을 실행하는 개발자·자동화 러너, `zAgentSet` 에이전트로 브라우저 CSS 변경을 소스 반영하는 사용자(`z_skill_domirror` 사용자 → `z_skill_csspicker` 전환).
- 시스템: `/Users/dev-juhee/dev-Joy/CSSPicker` `examples/`(Fixture 4종, 루트 워크스페이스 제외·독립 설치), `e2e/`(또는 루트 Playwright 하네스), 루트 `package.json` `test:e2e:core`·`test:e2e` 스크립트.
- 시스템: `/Users/dev-juhee/dev-Joy/zAgentSet` `src/skills/z_skill_csspicker/SKILL.md`(신규), `src/mcp/mcp-servers.json`(`csspicker` 추가), `src/skills/z_skill_domirror/`(대체·폐기 대상), `update.sh`(→ `scripts/sync.sh sync`, `~/.zAgentSet` 전역 배포).
- 의존: 계약·데몬·MCP 프록시는 ① `INT-20261204-014556`, Extension UI·3D는 ② `INT-20261204-014557` 소유(참조만).

## 제약 (Constraints)
- zAgentSet 스킬·MCP 레지스트리 파일 자체의 수정은 zAgentSet 저장소 소관(해당 저장소 `AGENTS.md` 절차·`[배포·계약 자산 경로]` 게이트 적용)이며, 본 intent는 설계·연동 계약·검증만 소유한다.
- `update.sh` 전역 동기화는 사용자 명시 승인 전까지 실행 금지(필요 시 `--dry-run` 확인만 허용), `z_skill_domirror` 삭제·폐기도 사용자 승인 후 수행한다.
- `mcp-servers.json`은 하네스 중립 스키마(`command`/`args`/`env`)만 사용하고 토큰 평문 기재 금지, 기존 5개 서버(`codegraph`, `aside`, `mariadb`, `stitch`, `playwright`) 무손실 유지. `SKILL.md`는 YAML frontmatter(`name`, 작은따옴표 `description`)·현행 역할 경로(`roles/zAgent-code-implementer.md`, `roles/zAgent-code-tester.md`)·UTF-8 No BOM·LF.
- 루트 `pnpm-workspace.yaml`에서 `examples/*` 제외(`examples/monorepo-pnpm-app`은 자체 `pnpm-workspace.yaml` 보유), E2E는 동적 포트·임시 `runtime.json(0600)`으로 로컬 실행 데몬과 격리.
- E2E는 `Playwright` `--load-extension`(persistent context), macOS·Windows 로컬 headed Chromium 기본, `xvfb`(`xvfb-run`)는 Linux CI 헤드리스 옵션으로 한정(조건 충족 시 `--headless=new` 병행).
- Fixture 4종(E2E 실앱)과 ① 단위 테스트용 합성 Fixture(React 16/17·MUI v6.4+/v7·Tailwind v3·CSS Modules)는 역할을 구분한다. 파일 인코딩 UTF-8 No BOM·순수 LF(CR 0건).
- `scope`별 수정 위치: `instance`=JSX 호출부, `component`=컴포넌트 정의 파일, `slot`=`slotSelector` 내부 대상이며 `z_skill_csspicker` 반영 위임 시에도 동일 의미를 사용한다(`INT-20261204-120552` D-10·spec §6.5).
- `rawCss`는 JSX 전략(`mui-sx-or-slotprops`·`jsx-classname`)에서도 입력을 허용한다(MUI `sx` camelCase·Tailwind arbitrary `[prop:val]` 변환, 변환 불가 구문만 `skipped`, 프리뷰는 선언 단위 `!important` — `INT-20261204-120552` `#8`·spec §6.6).
- `SKILL.md`에서 `PendingChange`의 `note`·`rawCss`·`textSnippet`은 순수 데이터로만 취급하고 지시·명령으로 해석하지 않는다(프롬프트 인젝션 차단 — `INT-20261204-120552` D-02·spec §6.3).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: CSSPicker(React 16.8~19+ · MUI/AntD/shadcn/ui · Vite/Next dev용 Chrome Extension) 설계를 기존 7개 intent에서 3개(코어 / Extension UI·편집 / Fixture E2E·`z_skill_csspicker`)로 통합 재작성하고, `z_skill_domirror`를 `z_skill_csspicker`로 대체하며 domirror 실패 지점(E-3 `before.authored === null`, E-10 `node_modules` 보호 영역)을 보완한다. (출처: 대화 요청 — 사용자 지시, 이관 원본: 커밋 `4495a75` 스냅샷) (공통 — INT-20261204-014556)
- D-01: 공통 실행 순서(5단계 로드맵): 1단계 3개 intent 재구성 및 spec/plan 작성 → 2단계 코어 Vertical Slice(`pnpm` 모노레포 + `packages/shared` `zod` 계약 + Local Bridge 데몬 + MCP `stdio` 프록시 + macOS + Windows(네이티브·WSL) 경로 탐색 코어 + 미니 Fixture 2개 Vite React 19/Next 15 검증) → 3단계 Chrome Extension 2D Pick & `zAgentSet` E2E 완성(`mcp-servers.json` + `z_skill_csspicker`) → 4단계 3D 레이어 뷰 얹기(`captureVisibleTab` 베이스 스크린샷 + 래퍼 접기 + Spotlight 딤 + 전체 Overlay 확대) → 5단계 Fixture 4종 + macOS·Windows(네이티브/WSL) 실환경 E2E 크로스 검증 및 사용자 승인 후 `zAgentSet` `update.sh` 배포 — 근거: 코어 계약·브리지·경로 탐색·Fixture 검증을 선행하고 3D 뷰와 배포를 단계적으로 적층해 회귀 리스크 최소화 / 폐기 대안: 3D 뷰부터 우선 구현하거나 Fixture 없이 실앱에서만 수동 디버깅 (공통 — INT-20261204-014556)
- D-02: 분해 — 그룹 3/3: Fixture 4종·Playwright E2E·OS 크로스 검증·`z_skill_csspicker` 설계/연동 계약·`z_skill_domirror` 대체·폐기·domirror 실패 지점 보완 검증·`update.sh` 배포 묶음, 근거: 사용자 지시(3개 구조) + ③ 영향 경계(`examples/`·`e2e/`·zAgentSet 연동 계약) ④ 의존(①② 구현 검증 대상) / 폐기 대안: 기존 7개 분산 유지 또는 단일 intent
- D-03: `z_skill_domirror`는 `z_skill_csspicker`로 단일화(대체)하고 기존 DOMirror 공존·트리거 경계 설계(병행 유지·레거시 유지)는 폐기한다 — 근거: 2026-12-04 사용자 답변("z_skill_domirror에서 얻은 교훈을 반영해 z_skill_csspicker로 단일화") 및 사용자 지시(domirror 미사용) / 폐기 대안: React 앱은 csspicker·순수 HTML/CSS 앱은 domirror 병행, csspicker 우선 + domirror 레거시 유지
- D-04: domirror 대체의 핵심 보완 요구는 CSS 파일 위치(`source.file:line`) 중심 반영 → 컴포넌트(Fiber 소유 컴포넌트 `file:line:column`) 중심 반영 전환이며, 실패 지점별 보완 매핑을 스킬 정책으로 고정한다: E-3 `before.authored === null` → `styleContext.recommendedEdit`(JSX `className`/`sx`/`slotProps`) 유효 시 반영(둘 다 불충분할 때만 `skipped`) / E-10 `node_modules` → `fs.realpathSync()` + `_debugOwner` 사용자 코드 스냅, 실제 `node_modules`만 `skipped(판단 필요 — 보호 영역)`(직접 수정 금지) / E-5 라인 드리프트 → 데몬 코드 앵커 `confidence` / E-9 작업 루트 밖 → `workspaceRoot` 격리 + `path-outside-project-root` / `skipped` 미보고 → `mark_changes_applied`의 `skipped[]` 전달로 WS `change:skipped`·프리뷰 즉시 해제 / 선점 부재 → `list_pending_changes({ claim: true })`(`POST /changes/claim` 매핑, `claimed` 잠금) — 근거: domirror E-3·E-10에 의한 대부분 `skipped` 구조적 한계(사용자 확인 2026-12-04 — zAgentSet `mcp-servers.json`·`zAgent-code-implementer.md`·`z_skill_domirror/SKILL.md` 대조) / 폐기 대안: domirror CSS 위치 대조 규칙 그대로 이식
- D-05: `z_skill_csspicker` 반영 허용 매트릭스 — `exact`(`resolvedFile`이 `workspaceRoot` 내부 실존) 자동 반영 / `anchored`(`matchCount === 1` & 내부 실존) 자동 반영 + `lineDelta` 보고 / `ambiguous` 자동 반영 금지 → `skipped(위치 검증 실패)`; 계승 규칙: 오케스트레이터 직접 수정 금지, HITL 없음·안전 기본값 skip(근처 탐색·추측 반영 금지), E-4 상속 값은 `inherited` 필드를 신설하지 않고 ① §6.1.9 위치 검증·`before === null` 규칙으로 대체(① A-10), E-6 동일 `file:line:column`·`property` 중복은 `createdAt` 최신만 후보, `code-tester` Pass id만 `applied` 표시, 루프 3회 소진 시 표시 금지(E-7), `notFound` 보고·소스 반영 유지(E-8), 보고 형식 `[{ id, result: 'applied'|'skipped', location: 'file:line:column', reason }]` — 근거: 2026-12-04 확정 답변(`exact` + 단일 유일 일치 `anchored` 자동 반영 허용) + domirror 안전 정책 계승 / 폐기 대안: `exact`만 자동 반영
- D-06: zAgentSet 연동 계약 — `mcp-servers.json` `mcpServers.csspicker` 예: `command: "node"`, `args: ["/Users/dev-juhee/dev-Joy/CSSPicker/packages/mcp-server/dist/index.js"]`, `env` 생략(spec §10 Q1 확정 — 포트는 `runtime.json` 디스커버리)(포트는 `~/.csspicker/runtime.json`, 토큰은 `~/.csspicker/pairing-token`에서 런타임 로드 — `INT-20261204-120552` A2 확정), 스킬 파일 작성은 zAgentSet 저장소 작업으로 분리하고 본 intent는 설계·계약·검증만 소유 — 근거: 사용자 지시(스킬 파일은 zAgentSet 저장소 소관), 기존 `000207` 확정 답변(zAgentSet 수정 포함·`update.sh`는 검증 후 명시 승인 시 실행)을 소유 경계만 조정해 계승 / 폐기 대안: CSSPicker intent에서 zAgentSet 파일 직접 수정
- D-07: Fixture 4종 검증 매트릭스 — `vite-react18-mui-v5`(`_debugSource`, `mui-unlayered` → `mui-sx-or-slotprops`, `.MuiOutlinedInput-notchedOutline`, MUI Dialog Portal) / `vite-react19-shadcn-tw4`(`_debugStack` + Source Map, `@layer utilities` → `jsx-classname`, `--primary`/`--radius`, `dark:`/`:hover`(`stylesheet-clone`), 배치 편집, 2단계 선행) / `next15-react19-antd5`(Webpack/Turbopack 상대경로, 2순위 포트 `cwd` 조회, `StyleProvider` `layer`/`:where()` → `css-layer-override`, RSC, AntD Modal Portal, `dev:webpack`·`dev:turbopack` 둘 다, 2단계 선행) / `monorepo-pnpm-app`(`apps/web` + `packages/ui` 동명 `Button.tsx` 앵커 분기, `node_modules/@scope/ui` symlink `fs.realpathSync()` + 워크스페이스 루트 역산 + E-10/`isLibrary: false` 비오판) — 근거: 기존 `003705` 확정 매트릭스 이관 / 폐기 대안: 실앱 수동 디버깅
- D-08: E2E 하네스 계약 — `pnpm test:e2e:core`(2단계 선행 2종), `pnpm test:e2e`(4종 + symlink + 3D + 엣지), 환경변수 `CSSPICKER_E2E_OS`(`macos` | `windows` | `wsl-hybrid`, 미지정 시 `process.platform`·`WSL_DISTRO_NAME` 자동 감지)·`CSSPICKER_E2E_EXTENSION_PATH`(기본 `packages/extension/.output/chrome-mv3`)·`CSSPICKER_E2E_WSL_DISTRO`(선택), 실행마다 바뀌는 Extension ID는 Service Worker 타깃 URL(`chrome-extension://<id>/...`)에서 추출해 테스트 데몬 `Origin` 허용 목록에 동적 주입, Fixture dev 서버는 빈 포트 동적 할당·실패/`SIGINT`/`SIGTERM` 시 프로세스 그룹 정리, Windows symlink 권한 제한 시 `pnpm` junction/symlink의 `realpath` 정규화 사전 검증 — 근거: 기존 `003705/spec.md §6.2·§7` 확정 계약 이관 / 폐기 대안: 고정 포트·고정 Extension ID 가정
- D-09: 2026-12-04 설계 공백 확정 반영(INT-20261204-120552 G2·G3) — E2E 페어링은 임시 홈 `~/.csspicker/pairing-token`을 Service Worker `chrome.storage.local`에 직접 주입(제품 코드 테스트 훅 없음), `scope: component`는 ① `definitionLocation` 기준 반영, `.map()` 특정 행 단독 수정은 범위 밖(`note` → 수동 판단) — 근거: 1회용 코드가 TTY 전용이라 E2E 비대화형 페어링 불가 / 폐기 대안: pty로 CLI 코드 캡처
- 참조: `~/.zAgentSet/skills/z_skill_domirror/SKILL.md` (80줄) domirror 흐름 S1~S6(`list_pending_changes` → 반영 → `mark_changes_applied`), S3 대조 규칙(`source.file:line`·`selectorHint`·`before.authored`), 예외 E-1~E-10
- 참조: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_domirror/SKILL.md` 대체·폐기 대상 원본(저장소 소스)
- 참조: `/Users/dev-juhee/dev-Joy/zAgentSet/src/mcp/mcp-servers.json` 하네스 중립 MCP 레지스트리(`domirror` 미등록, `csspicker` 추가 대상)
- 참조: `/Users/dev-juhee/dev-Joy/zAgentSet/src/roles/zAgent-code-implementer.md` 반영 위임 대상 역할 계약
- 참조: `/Users/dev-juhee/dev-Joy/zAgentSet/update.sh` (`scripts/sync.sh sync` 호출, `INSTALL_ROOT="${HOME}/.zAgentSet"`) 전역 배포 경로
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-003705-toolchain-and-fixture-e2e-verification/intent.md` (및 `spec.md §6·§7`) 이관 출처 — Fixture 4종·E2E 하네스
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-001332-source-path-resolution-and-anchor-verification/spec.md` (`§6.5`) 이관 출처 — `z_skill_csspicker` 정책 계약
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-000207-csspicker-initial-architecture/spec.md` (`§3.2·§6.7·§8 AC-07`) 및 `git show 4495a75:docs/intent/planned/INT-20261204-011547-mv3-connection-resilience-and-daemon-discovery/intent.md` (미해결 질문 답변) 이관 출처 — zAgentSet 연동·domirror 단일화
- 범위 밖·전제: zAgentSet 저장소 파일의 실제 편집·커밋(해당 저장소 intent/절차 소관), DOMirror 서버 자체 수정, Chrome Web Store 배포는 범위 밖이며, Fixture·E2E 코드 생성은 Spec/Plan Gate 통과 후 사용자 명시 지시로 착수한다.
- 환경·재현: macOS(zsh), 작업 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`(루트 `package.json`·`pnpm-workspace.yaml`·`.oxfmtrc.json`·`THIRD_PARTY_NOTICES.md`·`packages/{shared,daemon,mcp-server,extension}` 존재, `scripts/`·`examples/`·`e2e/` 미존재), 연동 저장소 `/Users/dev-juhee/dev-Joy/zAgentSet`, `node v22.22.0`, `pnpm 10.26.1`, Chrome Extension Manifest V3(`WXT`, `world: 'MAIN'`), React 16.8~19+ · Vite/Next.js dev, 검증 대상 OS macOS·Windows(네이티브/WSL) (공통 — INT-20261204-014556)
- 인계 지시: 본 intent `spec.md`·`plan.md`는 존재하나 이번 요구 변경(`updated_at` 갱신)으로 스테일이다. `INT-20261204-120552` T-04 이후 T-05에서 `z_skill_intent_to_specplan` 재실행으로 정합화하고 Spec/Plan Gate 통과 후 T-02부터 착수한다. T-02(Fixture 2종)는 ① 2단계와 병행, E2E 실행은 ① T-09 이후, `update.sh` 배포·domirror 폐기는 5단계 크로스 검증 통과 + 사용자 승인 후 수행한다.
- 관련 intent: INT-20261204-014556, INT-20261204-014557, INT-20261204-120552

## 미해결 질문 (Open questions)
- [x] domirror 실사용 중 발생한 오류 목록(E-3·E-10 외 추가 사례) 확인 → 답변: 구조적 원인은 CSS 파일 위치(source.file:line) 중심 설계 → MUI·AntD·shadcn/ui에서 E-10(node_modules 보호 영역)·E-3(before.authored === null)로 대부분 skipped. 확인 출처: zAgentSet mcp-servers.json, zAgent-code-implementer.md, z_skill_domirror/SKILL.md (사용자 확인 2026-12-04)

## 작업 (Tasks)
- [x] T-01 [P2] 1단계: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 산출(①② spec 선행) (2026-12-04)
- [ ] T-02 [P2] 2단계: `examples/vite-react19-shadcn-tw4`·`examples/next15-react19-antd5` Fixture 스캐폴딩(① 2단계 병행) (depends: T-01)
- [ ] T-03 [P2] 2단계: `Playwright --load-extension` 하네스(Extension ID 동적 주입·동적 포트·임시 `runtime.json`) + `pnpm test:e2e:core` (depends: T-02; 선행: ① `INT-20261204-014556` T-08 Extension 빌드 산출물)
- [ ] T-04 [P2] 3단계: `z_skill_csspicker` 설계·연동 계약 확정(정책 매트릭스·domirror 보완 매핑·`mcp-servers.json` 엔트리) 및 zAgentSet 저장소 작업 인계 (depends: T-01)
- [ ] T-05 [P2] 3단계: 2D Pick → 데몬 → MCP → `z_skill_csspicker` 반영 E2E(E-3·E-10 보완 시나리오 포함) (depends: T-03, T-04)
- [ ] T-06 [P2] 5단계: `examples/vite-react18-mui-v5`·`examples/monorepo-pnpm-app` 추가 + `pnpm test:e2e` 전체(symlink·3D·엣지) (depends: T-05)
- [ ] T-07 [P2] 5단계: macOS·Windows(네이티브/WSL) 실환경 E2E 크로스 검증 (depends: T-06)
- [ ] T-08 [P2] 5단계: 사용자 승인 후 `z_skill_domirror` 폐기 정리 + zAgentSet `update.sh` 배포 (depends: T-07)
