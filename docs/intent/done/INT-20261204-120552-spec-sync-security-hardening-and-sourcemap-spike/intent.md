---
id: INT-20261204-120552
title: 통합 Spec 동기화·보안/계약 보완·도구 채택 및 역매핑 스파이크
status: done
priority: P2
created: 2026-12-04
updated: 2026-12-05
updated_at: 2026-12-05T01:05:29+09:00
---

# Intent: 통합 Spec 동기화·보안/계약 보완·도구 채택 및 역매핑 스파이크

## 문제 (Problem)
- 통합된 3개 intent/spec(`INT-20261204-014556`·`014557`·`014558`) 사이에 `A-11`(`debugger` 필수 권한) 드리프트(`014557` FR-09·§6.1·AC-06·plan에 `optional_permissions`/`chrome.permissions.request` 잔존), ① intent 소급 미반영(`A-06~A-11`, MCP 4종), §3.1 "미존재" 서술과 실제 스캐폴딩(`package.json`·`packages/`·`.oxfmtrc.json`·`THIRD_PARTY_NOTICES.md`) 불일치가 존재한다.
- 보안·계약·실행 리스크가 남아 있다: 기동마다 토큰 재발급 피로 vs 영속 토큰 시 보호 없는 `/pair` 탈취 위험, `SKILL.md` 프롬프트 인젝션 방어 미명시, WS `handleProtocols` `'csspicker'` 단독 에코의 문서 미명시(코드는 기충족 — D-07), `GET` `claim` 부작용, Extension 포트 프로브 미비, `rawCss` JSX 전략·프리뷰 `!important` 불일치, Next `webpack-internal://`·`rsc://React/Server/` 역매핑 미실증, 운영/온보딩(`bin`·README·Windows `icacls`·`https://localhost`) 미정리.
- (통합 — `INT-20261204-181100`) 기존 본 intent의 질문 답변에는 Hono 채택과 `GET /changes/pending?claim=true` 유지가 잔존해 사용자 확정 결정(`node:http + ws` 유지·`POST /changes/claim` 분리)과 어긋났고 D-05·D-06·`#5+#6` 변경 주석으로 정정했다. 또한, `014556` T-08을 진행 중/완료로 단정하면 안 되고(content entrypoint 존재 ≠ 완료), debugger 권한은 코드에 이미 필수로 설정되어 잔여 조치가 문서 정합화에 한정된다.

## 제안 결과 (Proposed outcome)
- 확정 결정(`#4 scope`, `#5+#6 영속 토큰+/pair 1회용 코드`, `#8 rawCss+JSX`, 보완 도구 채택 — Hono 번복 반영)과 `INT-20261204-181100`에서 이관한 결정(D-05~D-11)을 기준으로 통합 보완 목록 `#1~#11`을 ①②③ intent·spec·plan에 일괄 동기화하고, `AGENTS.md §4-2`에 따라 ① spec(§2·§3.2·§6)과 `THIRD_PARTY_NOTICES.md`(신규 의존성 해당 시)를 선갱신한다.
- 1일 스파이크(`#9`, 6매트릭스 — D-13)로 Vite + React 19 + Next 15(`webpack-internal://`·Turbopack `[project]/`·`rsc://React/Server/`) + Next 16(Turbopack 기본·`--webpack`)에서 `_debugStack → file:line:column` 역매핑을 실증해 ① §6.6.2와 `stacktrace-parser` 채택 여부를 최종 확정하고, `oxlint`(`no-restricted-imports`) + 경량 `scripts/verify-invariants.mjs` 가드레일을 구축한다.
- `#1~#11` 보완 목록·Risk-First Step 0~5 항목표, `scope`별 수정 위치, `Vite + React 19` 표기, runtime-file/페어링 상태의 영속 토큰 이관 설계(A2 확정 — D-12)가 본 intent spec/plan에 명시된다. 기존 intent 상태는 승인 없이 바꾸지 않고, 구현·AC 검증 전 완료 상태를 문서에 단정하지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: `CSSPicker` 코어·Extension·E2E를 구현·검증하는 개발자 및 `zAgentSet` 에이전트 파이프라인.
- 시스템: `docs/intent/planned/` 3개 문서군(`INT-20261204-014556`·`014557`·`014558`의 `intent.md`·`spec.md`·`plan.md` 및 `INDEX.md`).
- 시스템: 루트 가드레일·고지(`.oxlintrc.json`, `scripts/verify-invariants.mjs`, `scripts/verify-docs.mjs`, `THIRD_PARTY_NOTICES.md`).
- 시스템: 스파이크 및 코어 계약 대상(`packages/{shared,daemon,mcp-server,extension}`, `zAgentSet` `z_skill_csspicker/SKILL.md` 계약).
- 구현 참조(읽기 전용, 통합 — `INT-20261204-181100`): `packages/extension/entrypoints/main-world.content.ts`, `packages/extension/entrypoints/content.ts`, `packages/extension/wxt.config.ts`, `packages/extension/scripts/verify-manifest.mjs`, `packages/daemon/src/server.ts`, `packages/daemon/package.json`, `packages/daemon/src/ws-hub.ts`, `packages/daemon/src/routes/changes.ts`.

## 제약 (Constraints)
- `AGENTS.md §4-2`: 공유 계약·도구 스택 변경은 반드시 `INT-20261204-014556/spec.md`(§2·§3.2·§6)를 먼저 갱신한 뒤 코드에 반영하고, 신규 외부 오픈소스는 `THIRD_PARTY_NOTICES.md`에 고지한다.
- 영속 토큰 도입 시 수명 연장에 따른 탈취 위험을 막기 위해 `/pair` 1회용 코드 보호(`#5+#6`)를 반드시 결합하며, Extension 포트 프로브(`#6` `19520~19529` `/health`)는 영속 토큰 전제로 설계한다. 기존 토큰을 평문 로그·stdout에 노출하지 않는다.
- 보안 불변식: `SKILL.md`에 `PendingChange` 문자열(`note`·`rawCss`·`textSnippet`)은 순수 데이터로만 취급함을 명시하고, WS `handleProtocols`는 토큰 프로토콜이 아닌 `'csspicker'`만 에코한다(코드 기충족, 문서 명시만 — D-07).
- `css-tree` 채택 시 content script 번들 크기를 확인해 과대 시 경량 선언 파서로 폴백한다. 모든 텍스트 파일은 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행을 준수한다.
- 코드 변경 범위: 본 intent의 코드 변경은 가드레일(`.oxlintrc.json`·`scripts/verify-invariants.mjs`·`scripts/verify-docs.mjs`·연동 `package.json` 스크립트)과 역매핑 스파이크(격리 하네스) 한정이다. 문서 동기화 태스크(T-03~T-05)는 `docs/intent/` 범위에 한정해 소스 코드·`docs/works/`·새 의존성을 변경하지 않는다(통합 — `INT-20261204-181100` '코드 미변경' 제약의 적용 범위). claim 분리·영속 토큰 등 데몬/MCP/Extension 동작 변경 구현은 `014556` 소관이다.
- 기존 intent(`014556`·`014557`·`014558`)는 사용자 승인 없이 `active`/`done`으로 전이하지 않는다. `014556` T-08 완료 여부는 구현·AC 검증 후에만 동기화하며, `packages/extension/entrypoints/main-world.content.ts:7`·`content.ts:7` 존재 자체를 완료 증거로 취급하지 않는다.
- debugger: `packages/extension/wxt.config.ts:9-13`의 `debugger`는 필수 `permissions`에 있고 `optional_permissions`에는 없으며 `packages/extension/scripts/verify-manifest.mjs:18-30`이 이를 검증한다. `014556`·`014557`의 debugger 잔여 작업은 문서 수정만이며 소스 권한 변경 태스크는 두지 않는다.
- 데몬 HTTP: 현재 `node:http + ws`를 사용하고 Hono는 없으며 `GET /changes/pending?claim=true`가 현행 동작이다. 확정 목표 계약은 별도 `POST /changes/claim`이며 GET query claim은 유지하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 3개 통합 spec(`014556`·`014557`·`014558`)의 최종 통합 보완 목록 `#1~#11`, 보완 도구 5종 채택 매트릭스, Risk-First 실행 순서(Step 0~5)를 intent로 등록하고 결정 4건을 확정해 착수 전 동기화·스파이크 기반을 마련한다. (출처: 대화 요청) + `[IDEA-20261204-173607]` 네 요구 묶음(014556 상태·계약 동기화, 120552 결정·보완표 정리, debugger 권한 문서 정합화, Risk-First 보완 목록·토큰 이관 설계)을 `INT-20261204-181100` 경유로 본 intent에 통합(2026-12-04 사용자 결정).
- D-01: 분해 — 그룹 1/1(Step 0 문서 동기화·보안/계약 보완·도구 채택 + Step 1 역매핑 스파이크) 묶음, 근거: ④ 의존(Step 0 도구/계약 결정이 Step 1 스파이크 기준이 되고 Step 1 결과가 ① §6.6.2·stacktrace-parser 채택을 확정해 코어 착수 전 단일 게이트를 형성) / 폐기 대안: 문서 동기화와 역매핑 스파이크를 별도 intent로 분리
- D-02: 무논쟁 보안·프로토콜 보완 3종(`SKILL.md` PendingChange 문자열 순수 데이터 취급 명시, WS `handleProtocols` `'csspicker'` 단독 에코, `claim`을 `POST /changes/claim`으로 분리 + Windows `icacls` ACL + `https://localhost` 매칭 범위 정리)을 Step 0에 일괄 반영한다 — 근거: 프롬프트 인젝션·WS 핸드셰이크 실패/토큰 재노출·HTTP GET 부작용 및 OS 권한 공백 차단 / 폐기 대안: 구현 단계로 미루거나 현행 유지 — 변경(2026-12-04): WS `handleProtocols`는 코드 기충족(D-07)이므로 문서 명시만 수행
- D-03: 코어 본격 구현(Step 2) 전에 Vite + React 19 + Next 15(`webpack-internal://`·Turbopack `[project]/`·`rsc://React/Server/`) `_debugStack` 역매핑 스파이크(반나절~1일, `#9`)를 선행해 ① §6.6.2와 `stacktrace-parser` 채택 여부를 실증 확정한다 — 근거: 번들러별 스택 포맷이 가장 깨지기 쉬운 고리스크 지점이므로 계약 고정 전 실증 필수 / 폐기 대안: 스파이크 없이 가정 기반으로 데몬 구현 착수
- D-04: 아키텍처 불변식 검사는 `oxlint`(`no-restricted-imports`로 import 방향·`extension` Node 모듈 금지) + 경량 `scripts/verify-invariants.mjs`(`process.cwd`·스키마 동명 재선언) 하이브리드로 구성하고, `@modelcontextprotocol/inspector`는 dev 전용 `npx`(의존성·고지 불요)로 사용한다 — 근거: 기존 `oxlint`와 중복 없이 최소 비용으로 `AGENTS.md §4` 규칙 자동 강제 / 폐기 대안: 모든 규칙을 수동 리뷰 또는 무거운 별도 도구로만 검사
- D-05: 데몬은 Hono로 바꾸지 않고 현재 `node:http + ws`를 유지한다(보완 도구 매트릭스의 `hono`+`@hono/node-server` 채택 번복, `ws`는 기존 의존성 유지) — 근거: 사용자 확정 결정(`INT-20261204-181100` D-01) 및 현 구현 `packages/daemon/src/server.ts:3,252-253`, `packages/daemon/package.json:25-30`(ws 의존, Hono 없음) / 폐기 대안: Hono + `@hono/node-server` 도입
- D-06: claim 전이는 `POST /changes/claim`으로 분리하고 `GET /changes/pending`은 읽기 전용으로 두며 `GET /changes/pending?claim=true`를 목표 계약으로 유지하지 않는다 — 근거: 사용자 확정 결정(`INT-20261204-181100` D-02) 및 GET 부작용을 읽기 요청과 분리 / 폐기 대안: GET query claim 유지. 현행 구현 근거는 `packages/daemon/src/routes/changes.ts:50-79`이며 코드 변경은 ① spec 선갱신 후 `014556` 구현 절차를 따른다.
- D-07: WS `handleProtocols`는 이미 `'csspicker'`만 반환하므로 별도 보완 구현 항목을 두지 않는다 — 근거: `packages/daemon/src/ws-hub.ts:38-44`(`INT-20261204-181100` D-03) / 폐기 대안: 이미 충족된 동작을 신규 코드 태스크로 중복 구현
- D-08: debugger는 필수 권한 설정이 구현·검증되어 있으므로 잔여 조치를 문서 정합화에 한정한다 — 근거: `packages/extension/wxt.config.ts:9-13`, `packages/extension/scripts/verify-manifest.mjs:18-30`(`INT-20261204-181100` D-04) / 폐기 대안: optional 권한 또는 런타임 권한 요청으로 되돌리기
- D-09: `014556`은 현행 `planned`, T-08 미완료(`[ ]`) 상태로 취급하고 T-08 완료/진행 표기는 실제 구현·AC 검증 후에만 동기화한다 — 근거: `014556` intent.md frontmatter `status`·T-08 태스크, plan.md §2 Step 7(T-08) 및 두 content entrypoint 존재만으로 완료 판정 불가(`INT-20261204-181100` D-05) / 폐기 대안: entrypoint 파일 존재만으로 active·T-08 진행/완료를 단정
- D-10: `scope`별 수정 위치는 `instance`=JSX 호출부, `component`=컴포넌트 정의 파일, `slot`=`slotSelector` 내부 대상으로 전 문서군에 일치시킨다 — 근거: 미해결 질문 `#4` 확정 답변 및 본 intent spec §6.5 표(`INT-20261204-181100` D-07) / 폐기 대안: component·instance를 모두 호출부에 적용하거나 scope별 위치를 문서마다 다르게 정의
- D-11: `INT-20261204-181100`(4개 intent 문서·구현 현황 정합화)을 본 intent로 통합하고 181100은 cancel 처리한다 — 근거: 2026-12-04 사용자 결정(문서 동기화 범위 중복), 181100 D-06(동일 문서군을 함께 정합화해야 드리프트 방지) 취지를 본 intent 단일 게이트로 계승 / 폐기 대안: 181100과 본 intent의 병행 유지
- D-12: A2 확정(2026-12-04) — `~/.csspicker/runtime.json`은 `{ pid, port, version }`만 기록(`token` 필드 제거), MCP 프록시 토큰은 `~/.csspicker/pairing-token`에서 로드, Windows `icacls` 보호 대상은 두 파일 모두, 기존 토큰 이관은 `runtime.json` 필드 무시·제거 + Extension `401` 시 `GET /pair?code=<one-time>` 재페어링 — 근거: 토큰 단일 출처화로 이중 기록 드리프트·보호 누락 방지 / 폐기 대안: `runtime.json` `token` 병행 유지
- D-13: 스파이크 매트릭스 최신화 — 사용자 결정(2026-12-04 "최신 추가, 기존 유지"): 기존 4매트릭스(Vite + React 19 / Next 15 Webpack / Next 15 Turbopack / RSC)를 유지하고 **Next 16 Turbopack(기본) + Next 16 `--webpack`**을 추가해 6매트릭스로 실증한다. npm 실측(2026-12-04): next latest `16.5.0`(15.x 최신 `15.5.29`, backport 태그), react `19.3.1` / `18.3.1`, antd `6.7.2` / `5.29.3`, @mui/material `9.6.0` / `5.18.0`(8.x 정식판 없음), tailwindcss `4.3.5`, vite `8.4.1`, @playwright/test `1.65.2`, wxt `0.21.5`. Next 16은 dev·build 기본 번들러가 Turbopack이고 webpack은 `next dev --webpack`/`next build --webpack` 옵트인(출처 nextjs.org/blog/next-16, 2025-10-21) — 근거: 현행 latest(16.x) 사용자 환경 커버 + 15.x 기존 사용자 유지 / 폐기 대안: 전부 최신 교체(15.x 커버리지 상실), 현행 유지(Next 16 미검증)
- D-14: 문서 정합화 라운드 2(2026-12-04) — 사용자가 미커밋 WIP를 ① 구현 진행분으로 인정했고, ① intent에 D-22(SidePanel claimed 강제 해제 → 기존 `POST /changes/release`)·D-23(`/pair?code=` 토큰 자동 수령 + 같은 포트 `/health` 인증 검증 후 저장, 복사 폴백)·D-24(① T-05 경로 정규화기는 본 intent T-07/T-08 이후) 추가가 진행 중이다. 본 intent T-03~T-05는 이 라운드로 수행됨을 기록하며 완료 체크(`[x]`)는 검증 후에만 한다 — 근거: 사용자 결정(2026-12-04) / 폐기 대안: WIP를 무시하고 기존 계획대로 T-03~T-05를 별도 수행
- D-15: 문서 정합성 자동 검사 — 사용자 승인 범위 확장(2026-12-04): T-06 가드레일에 `scripts/verify-docs.mjs`(Node 내장 모듈만, 대상 `docs/intent/{planned,active,hold}/**`)를 추가해 `pnpm lint` 체인 또는 `lint:docs` 스크립트로 연결한다. 검사: intent `updated_at` = spec/plan `Intent updated_at` 완전 일치, AC-13 엄격 금지 패턴 0건, `D-n`·`T-nn`·`AC-nn` 교차 참조(`<INT-ID> D-n` 형태) 대상 실존, `spec.md:NNN` 형태 줄번호 참조 0건, ① spec §6.4.4 엔드포인트 표에 없는 `METHOD /path`를 ②③ spec/plan이 사용 0건, `[초안]` 항목 수 보고(경고, 실패 아님), 위반 시 Exit 1 + `파일:라인 규칙명`. 운영 원칙: (1) 결정은 소유 intent의 `D-n`에 한 번만 적고 타 문서는 ID 링크로만 참조한다 (2) 결정 변경은 ①→②③ 순서로 같은 라운드에서 일괄 갱신하고 마지막에 `verify-docs`를 실행한다 — 근거: 질문할 때마다 모순·보강점이 반복 발생(결정 복사 중복, 문장형 상태, 줄번호 참조, 수동 검사) / 폐기 대안: 수동 리뷰만 유지
- D-16: T-07·T-08 결과(2026-12-05) — 6매트릭스 클라이언트 `_debugStack` mapped 6/6·ground truth 6/6, RSC 서버 프레임은 `about://React/Server/` 래퍼 경로만 5/5(좌표 `unverified`), Turbopack은 청크 외부 index map `sections` → `FlattenMap`으로 해석, `stacktrace-parser`·`css-tree` 미채택(자체 파서 유지, `css-tree` gzip +55KB > 50KB), 프로덕션 `next start`는 `_debugStack` 제거로 `unmapped` 종결. 잔여: Next Webpack 인라인 eval 자동 연계·RSC 서버 라인은 후속 — 근거: `spike-report.md` 실측 / 폐기 대안: 파서·CSS 라이브러리 도입, 프로덕션 역매핑 강행
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.7 `A-11`(`debugger` 필수 권한)·§6.1.10 런타임 파일·영속 토큰·§6.4.3 토큰/포트·§6.4.5 WS 서브프로토콜·§6.6.2 경로 정규화 확인
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §2 In-scope·§4 FR-13·§6.5 MCP 도구 4종(`list_pending_changes`·`mark_changes_applied`·`get_screenshot`(선택)·`release_changes`) — `release_changes(args: { ids: string[] })` → `{ releasedIds, notFoundIds }`, `POST /changes/release` 프록시, 멱등(A-08)
- 참조: `docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/spec.md` §4 FR-09 `chrome.permissions.request`·§6.1 `optional_permissions` 드리프트 및 §6.3 `rawCss` 프리뷰 확인
- 참조: `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md` §6.3 `z_skill_csspicker` 정책·§6.3.4 `rawCss` JSX 전략 스킵 확인
- 참조: `docs/intent/done/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/spec.md` §6.1 `POST /changes/claim`·§6.2 영속 토큰·`--rotate-token`·`GET /pair?code=<one-time>`·§6.3 포트 프로브·§6.4 WS·§6.5 `scope` 표·§6.6 `rawCss`+JSX·프리뷰 `!important`
- 참조: `docs/intent/done/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/spec.md` §1.1·§4 FR-01~FR-12 ↔ 보완 목록 `#1~#11` 대응(`#1` A-11 드리프트, `#2` 014556 intent 소급, `#3` §3.1 현황, `#4` scope, `#5+#6` 영속 토큰·`/pair`·포트 프로브, `#7` 보안·프로토콜 3종, `#8` `rawCss`+JSX·프리뷰 `!important`, `#9` 역매핑 스파이크, `#10~#11` 운영/온보딩)
- 참조: `AGENTS.md:20-35` §4 패키지 의존 방향·공유 계약 선갱신(`§4-2`)·보안 불변 규칙 확인
- 참조: `packages/daemon/src/server.ts:3,252-253`; `packages/daemon/package.json:25-30`; `packages/daemon/src/ws-hub.ts:38-44`; `packages/daemon/src/routes/changes.ts:50-79` — node:http, ws, handleProtocols, 현행 GET claim 근거
- 참조: `packages/extension/entrypoints/main-world.content.ts:7`; `packages/extension/entrypoints/content.ts:7`; `packages/extension/wxt.config.ts:9-13`; `packages/extension/scripts/verify-manifest.mjs:18-30` — 두 entrypoint 존재 및 debugger 필수 권한·검증 근거
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/intent.md` frontmatter `status`·`## 배경 · 결정 · 참조` D-15·D-16·D-18·`## 작업` T-08, `spec.md` §3.1·§3.2·§6.1.10·§6.4.3·§6.4.4·§6.7, `plan.md` §2 Step 7·§3 — 기존 상태·MCP 4종·claim·debugger·T-08·계약 앵커(라인 번호는 문서 수정으로 변동하므로 §번호로 지정)
- 참조: `docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/intent.md` `## 제약`·D-04·T-06, `spec.md` §2·§3.1·§4 FR-04·FR-09·§6.1·§6.3·§7 E-08·§8 AC-06, `plan.md` §1·§2·§3 — `scope` UI·debugger 관련 FR/AC/계획 앵커(§번호 지정)
- 참조: `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md` §3.1·§6.3.3·§6.3.4 — §3.1 현황·§6.3 정책 및 scope/rawCss 반영처
- 참조: `docs/intent/cancel/INT-20261204-181100-four-intent-document-sync/intent.md` — 통합 원본(문제·결정 D-01~D-07·참조·T-01~T-05)
- 범위 밖·전제: 본 intent는 착수 전 문서 동기화·보안/계약 보완·가드레일·역매핑 스파이크(Step 0~1)에 집중하며, 코드 변경은 가드레일·스파이크 한정이다. 코어 본구현(Step 2, claim 분리·영속 토큰 코드 반영 포함), 2D/3D UI 본구현(Step 3~4), 전체 Fixture E2E·`zAgentSet` 배포(Step 5)는 각각 기존 3개 intent(`014556`·`014557`·`014558`) 소관이며, 기존 3개 intent의 폴더 상태는 유지한다.
- 환경·재현: macOS(zsh), 작업 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`(루트 `package.json` v`0.1.8`·`pnpm-workspace.yaml`·`.oxfmtrc.json`·`THIRD_PARTY_NOTICES.md`·`packages/{shared,daemon,mcp-server,extension}`·`scripts/`(`verify-invariants.mjs`·`verify-docs.mjs`)·`spike-report.md` 존재, `examples/`·`e2e/` 미존재), `pnpm` workspace + TypeScript, 로컬 daemon HTTP `node:http` + WebSocket `ws`, Vite + React 19 · Next 15(Webpack·Turbopack·RSC) · Next 16(Turbopack 기본·`--webpack`), 실측 도구 버전 `oxlint` `^1.96.0`·`oxfmt` `^0.81.0`·`typescript` `^6.0.3`·`vitest` `^5.1.2`(`pnpm@10.26.1`), npm 실측 버전은 D-13(next `16.5.0`/`15.5.29`, react `19.3.1`, vite `8.4.1`), 사용자 조사 기준일 `2026-12-04`(스캐폴딩 실측 `2026-12-05`).
- 인계 지시: 미해결 질문 `#4`·`#5+#6`·`#8`·도구 매트릭스·A2는 확정 완료이며 `INT-20261204-181100` 통합 결정도 반영했다. T-02~T-08을 전부 완료했고(2026-12-05: T-06 가드레일·`verify-docs.mjs`, T-07 6매트릭스 스파이크, T-08 ① §6.6.2·도구 채택 확정) `INDEX.md`를 재작성했다. ① `014556` T-10(역매핑 갭 보정)도 완료(2026-12-05)했으며 남은 후속은 ②③ 소관이다. 기존 문서군 상태 전이·데몬 동작 코드 수정은 하지 않는다.
- 관련 intent: INT-20261204-014556, INT-20261204-014557, INT-20261204-014558, INT-20261204-181100(cancel — 본 intent로 통합)

## 미해결 질문 (Open questions)
- [x] `#4` `scope`별 수정 위치 정책을 어떻게 확정할까요? (후보: `instance`=JSX 호출부·`component`=컴포넌트 정의·`slot`=`slotSelector` 대상 / `instance`·`component` 모두 호출부 우선, 정의 파일은 명시 전환 시에만) → 답변: instance=JSX 호출부, component=컴포넌트 정의 파일, slot=slotSelector 내부 대상 (2026-12-04)
- [x] `#5+#6` 영속 토큰(`~/.csspicker/pairing-token` `0600`)과 `/pair` 보호 방식을 어떻게 결합할까요? (후보: 영속 토큰 + `--rotate-token` 재발급 + TTY 60초 1회용 코드(`/pair?code=...`) 교환 / 기동마다 토큰 재발급 유지 + `/pair` 1회용 코드만 추가) → 답변: ~/.csspicker/pairing-token(0600) 영속 + --rotate-token 재발급 + TTY 60초 1회용 코드(/pair?code=...) 교환 (2026-12-04)
- [x] `#8` `rawCss` + JSX 전략(`mui-sx-or-slotprops`·`jsx-classname`) 처리 정책을 어떻게 확정할까요? (후보: MUI `sx` camelCase·Tailwind arbitrary(`[prop:val]`) 변환 허용 + 변환 불가 구문만 `skipped` / UI에서 JSX 전략 시 Raw CSS 입력 비활성화 + 배지 안내) → 답변: MUI sx camelCase·Tailwind arbitrary([prop:val]) 변환 허용 + 변환 불가 구문만 skipped (2026-12-04)
- [x] 보완 도구 채택 매트릭스(`hono`+`@hono/node-server`+`ws` 채택, `css-tree` 번들 상한 조건부 채택, `@modelcontextprotocol/inspector` dev 전용 `npx`, `oxlint`+`verify-invariants.mjs` 하이브리드, `stacktrace-parser` 스파이크 후 결정)를 이대로 확정할까요? → 답변: 통합 매트릭스 그대로 확정 (2026-12-04) — 변경(2026-12-04): Hono 채택은 번복 — `node:http + ws` 유지(D-05, 사용자 확정 결정), 나머지 4종은 유효
- [x] (A2) 영속 토큰(`~/.csspicker/pairing-token`) 도입 시 `~/.csspicker/runtime.json`의 `token` 필드 처리·MCP 프록시 토큰 출처·Windows `icacls` 보호 범위·기존 토큰 이관 방안 → 답변: `runtime.json`은 `{ pid, port, version }`만 기록하고 `token` 필드는 제거, MCP 프록시 토큰은 `~/.csspicker/pairing-token`에서 로드(`runtime.json`은 포트 디스커버리 전용), Windows `icacls` 보호 대상은 두 파일 모두, 기존 `runtime.json` 토큰은 무시·제거하고 Extension `chrome.storage.local` 토큰은 `401` 수신 시 "재페어링 필요" 배너 + `GET /pair?code=<one-time>` 재페어링 (2026-12-04)
- [x] (G1) `scope=component`일 때 정의 파일 위치를 어떻게 확보할까요? (현 계약 `reactTarget.location`은 JSX 호출부 좌표뿐) → 답변: ① §6.1.2 `ComponentNode`에 `definitionLocation`(`file:line:column`) 필드를 추가하고 데몬이 Source Map·함수명으로 산출·앵커 검증한다 (2026-12-04)
- [x] (G2) `.map()` 반복 리스트에서 `scope=instance`의 의미는? → 답변: 특정 행 단독 수정은 범위 밖으로 명시 — `instanceCount >= 2`에서 `instance`는 호출부 전체 영향으로 안내하고 특정 행 의도는 `note`로 전달해 에이전트가 수동 판단(계약 변경 없음) (2026-12-04)
- [x] (G3) TTY가 없는 환경(E2E·백그라운드 데몬)의 Extension 페어링 경로는? → 답변: 운영은 `csspicker-daemon pair` CLI가 실행 중 데몬에서 60초 1회용 코드를 발급해 TTY에 출력, E2E는 임시 홈 `pairing-token`을 Service Worker `chrome.storage.local`에 직접 주입(제품 코드 테스트 훅 없음) (2026-12-04)
- [x] (G4) claim 타임아웃 기본 `600000`ms가 에이전트 구현↔테스트 루프보다 짧은 문제는? → 답변: 기본값을 `7200000`ms(2시간)로 상향하고 `CSSPICKER_CLAIM_TIMEOUT_MS` 재정의 유지, 정상 중단은 `release_changes` — heartbeat/extend 미도입(MCP 도구 4종 유지) (2026-12-04)
- [x] (G5) 데몬 HTTP 인증 헤더 통일 대상은? → 답변: `X-CSSPicker-Token`으로 통일하고 120552 spec §6.1의 `Authorization: Bearer` 표기는 정정 대상(코드 변경 없음) (2026-12-04)

## 작업 (Tasks)
- [x] T-01 [P2] (착수 시 분해 예정) — T-02~T-08로 분해 완료(2026-12-04)
- [x] T-02 [P1] 본 intent `spec.md`·`plan.md`를 `z_skill_intent_to_specplan`으로 재작성(181100 통합·D-05~D-11·Hono 번복·`Vite + React 19` 표기 정정·`#1~#11`/Risk-First Step 0~5 항목표·A2 확정 결과 반영, 기존 spec §6.1 등 Hono·GET claim 잔존 제거) (2026-12-04)
- [x] T-03 [P1] Step 0 문서 동기화 ①: `014556` spec·plan 정합화(`z_skill_intent_to_specplan` 재실행 — `POST /changes/claim` 분리·MCP 4종·영속 토큰/`--rotate-token`/`/pair?code=...`/`19520~19529` `/health` 프로브·`node:http + ws`·WS `handleProtocols` 기충족·debugger A-11·`scope` §6.1.9·§3.1 스캐폴딩 현황·`bin`/`icacls`/`https://localhost`/`oxfmt`, 신규 의존성 해당 시 `THIRD_PARTY_NOTICES.md`) — `AGENTS.md §4-2` 선갱신 (depends: T-02) (2026-12-04)
- [x] T-04 [P1] Step 0 문서 동기화 ②: `014557` spec·plan 정합화(debugger 필수 `permissions`·`optional_permissions`/`chrome.permissions.request` 잔존 제거·`scope` 위치·`rawCss`+JSX 변환·프리뷰 `!important`·§3.1 현황) (depends: T-03) (2026-12-04)
- [x] T-05 [P1] Step 0 문서 동기화 ③: `014558` spec·plan 정합화(`SKILL.md` `PendingChange` 순수 데이터 취급·`scope` 위치·`rawCss` JSX 변환·`POST /changes/claim`/MCP 4종·`mcp-servers.json` 경로·온보딩·§3.1 현황) 및 `INDEX.md` 재작성 (depends: T-03) (2026-12-04)
- [x] T-06 [P1] 가드레일: `.oxlintrc.json` `no-restricted-imports` + `scripts/verify-invariants.mjs`(`process.cwd` allowlist·계약 스키마 동명 재선언 검출) + `scripts/verify-docs.mjs`(문서 정합성 자동 검사, D-15 — `pnpm lint` 체인 또는 `lint:docs` 스크립트 연결) 구축 (depends: T-03) (2026-12-05)
- [x] T-07 [P1] Step 1 역매핑 스파이크: Vite + React 19 + Next 15(Webpack `webpack-internal://`·Turbopack `[project]/`·RSC `rsc://React/Server/`) + Next 16(Turbopack 기본·`--webpack`, D-13) `_debugStack → file:line:column` 실증 + `css-tree` content script 번들 실측(6매트릭스 기준 1일 타임박스, 격리 하네스) (depends: T-03) (2026-12-05)
- [x] T-08 [P2] 스파이크 결과로 ① `014556/spec.md` §6.6.2·`stacktrace-parser`·`css-tree` 채택 여부 최종 확정 및 `THIRD_PARTY_NOTICES.md` 정리 (depends: T-07) (2026-12-05, + 014556 T-10)

## 결과 (Outcome)
- ①②③ 문서 정합화·가드레일·6매트릭스 역매핑 스파이크·① §6.6.2/도구 채택 확정을 커밋 `3e5138b`(v`0.1.9`)로 완료(T-01~T-08 전부 `[x]`, 미완료 0건).
- `pnpm lint`/`typecheck`/`test`(621건)/`build`/`format:check` Exit 0, 정합성 게이트 `필수(하드)` 2-pass 최종 `PASS_WITH_NOTES`(범위 내 신규 결함 0).
- 잔여(F-1): Next Webpack 인라인 eval 자동 연계·RSC 서버 라인 좌표·Turbopack 프로덕션 빌드.
- 상세: [result.md](result.md)
