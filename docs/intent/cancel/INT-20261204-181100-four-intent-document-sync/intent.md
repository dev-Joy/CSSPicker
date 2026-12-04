---
id: INT-20261204-181100
title: CSSPicker 4개 intent 문서·구현 현황 정합화
status: cancel
priority: P2
created: 2026-12-04
updated: 2026-12-04
updated_at: 2026-12-04T18:13:13+09:00
---

# Intent: CSSPicker 4개 intent 문서·구현 현황 정합화

## 문제 (Problem)
- CSSPicker 4개 planned 문서군(`INT-20261204-014556`·`014557`·`014558`·`120552`)에 구현 현황과 문서 간 결정이 어긋난 부분이 있다. 특히 `014556` T-08을 진행 중이라고 단정하면 안 되며, debugger 권한은 코드에 이미 필수 설정되어 있어 잔여 조치는 문서 정합화에 한정된다.
- 기존 `120552` 문서에는 Hono 채택과 `GET /changes/pending?claim=true`를 유지하는 이전 선택이 남아 있다. 사용자 확정 결정은 현재 구현·계약을 확인하고 대체 선택을 일관되게 반영해야 한다.
- 보완 항목 `#1~#11` 및 Risk-First Step 0~5, `scope`, React 버전 표기, 토큰 상태 이관 내용을 기존 계획과 함께 추적할 통합 기록이 필요하다.

## 제안 결과 (Proposed outcome)
- 4개 문서군의 현황·결정·수용 기준·계획을 최신 구현 근거에 맞춰 동기화할 수 있는 단일 planned intent를 만든다. 기존 intent의 상태는 승인 없이 바꾸지 않고, 구현·AC 검증 전 완료 상태를 문서에 단정하지 않는다.
- Hono 없이 `node:http + ws`를 유지하고 claim을 `POST /changes/claim`으로 분리하는 결정을 반영한다. WS `handleProtocols`와 debugger 필수 권한은 코드에서 이미 충족된 사실로 기록해 중복 구현 태스크를 만들지 않는다.
- `#1~#11` 보완 목록 및 Risk-First Step 0~5 항목표, 정확한 `scope` 적용 위치, `Vite + React 19` 표기, runtime-file/페어링 정보의 영속 토큰 이관 설계를 명시하고 Spec/Plan 작성으로 인계한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 코어·Extension·Fixture/E2E 문서와 구현 계약을 검토·구현하는 개발자 및 후속 에이전트.
- 문서 시스템: `docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/`, `INT-20261204-014557-extension-picker-editor-ui/`, `INT-20261204-014558-fixture-e2e-and-csspicker-skill/`, `INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/`의 intent/spec/plan 문서.
- 구현 참조(읽기 전용): `packages/extension/entrypoints/main-world.content.ts`, `packages/extension/entrypoints/content.ts`, `packages/extension/wxt.config.ts`, `packages/extension/scripts/verify-manifest.mjs`, `packages/daemon/src/server.ts`, `packages/daemon/package.json`, `packages/daemon/src/ws-hub.ts`, `packages/daemon/src/routes/changes.ts`.

## 제약 (Constraints)
- 이 intent와 후속 문서 동기화는 `docs/intent/` 범위에 한정한다. 소스 코드, `docs/works/`, 구현 가드레일, 새 의존성은 변경하지 않는다.
- 현재 4개 intent 모두 `planned`다. `014556`의 `intent.md:4,89`는 `planned`, `T-08`은 아직 `[ ]`, `plan.md:41-43`은 Step 7이다. 상태 전이와 T-08의 완료 여부는 구현·AC 검증 후에만 동기화한다.
- `packages/extension/entrypoints/main-world.content.ts:7` 및 `packages/extension/entrypoints/content.ts:7` 두 파일 모두 존재한다. 존재 자체를 T-08 완료 증거로 취급하지 않는다.
- `packages/extension/wxt.config.ts:9-13`의 `debugger`는 필수 `permissions`에 있으며 optional_permissions에는 없다. `packages/extension/scripts/verify-manifest.mjs:18-30`이 이를 검증한다. 014557/014556의 debugger 잔여 작업은 문서 수정만이며 소스 권한 변경 태스크는 두지 않는다.
- 현재 daemon은 `node:http + ws`를 사용하고 Hono는 없으며, `GET /changes/pending?claim=true`가 현행 동작이다. 확정 목표 계약은 별도 `POST /changes/claim`; GET query claim은 유지하지 않는다.
- 영속 토큰 도입 설계에는 `~/.csspicker/pairing-token`(`0600`), `--rotate-token`, TTY 60초 1회용 코드 `GET /pair?code=<one-time>`을 포함하고, 기존 `~/.csspicker/runtime.json`의 토큰·포트 정보 및 Extension `chrome.storage.local` 페어링 저장 상태를 새 토큰으로 이관하거나 재페어링하는 방안을 문서화한다. 기존 토큰을 조용히 평문 로그·stdout에 노출하지 않는다.
- 사용자 승인 없이 기존 intent를 `active`/`done`으로 전이하지 않는다. 이번 작업에서 `spec.md`·`plan.md`를 생성하거나 갱신하지 않는다.
- 모든 텍스트는 UTF-8 No BOM, LF, 파일 끝 개행을 유지한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `[IDEA-20261204-173607]`의 네 요구 묶음을 하나의 별도 intent로 승격해 014556 상태·계약 동기화, 120552 결정 및 보완표 정리, debugger 권한 문서 정합화, Risk-First 보완 목록과 토큰 이관 설계를 반영한다. 출처: `IDEA-20261204-173607` — `docs/intent/_ideas/INBOX.md`.
- D-01: daemon은 Hono로 바꾸지 않고 현재 `node:http + ws`를 유지한다 — 근거: 사용자 확정 결정 및 현 구현 `packages/daemon/src/server.ts:3,252-253`, `packages/daemon/package.json:25-30`(ws 의존, Hono 없음) / 폐기 대안: Hono + `@hono/node-server` 도입.
- D-02: claim 전이는 `POST /changes/claim`으로 분리하고 `GET /changes/pending?claim=true`를 목표 계약으로 유지하지 않는다 — 근거: 사용자 확정 결정 및 GET 부작용을 읽기 요청과 분리 / 폐기 대안: GET query claim 유지. 현재 구현 근거는 `packages/daemon/src/routes/changes.ts:50-79`이며 계약 변경은 후속 문서·구현 절차를 따른다.
- D-03: WS `handleProtocols`는 이미 `'csspicker'`만 반환하므로 별도 보완 구현 항목을 두지 않는다 — 근거: `packages/daemon/src/ws-hub.ts:38-44` / 폐기 대안: 이미 충족된 동작을 신규 코드 태스크로 중복 구현.
- D-04: debugger는 필수 권한 설정이 구현·검증되어 있으므로 잔여 조치를 문서 정합화에 한정한다 — 근거: `packages/extension/wxt.config.ts:9-13`, `packages/extension/scripts/verify-manifest.mjs:18-30` / 폐기 대안: optional 권한 또는 런타임 권한 요청으로 되돌리기.
- D-05: `014556`은 현행 `planned`, T-08 미완료 체크(`[ ]`) 상태로 취급하고 T-08 완료/진행 표기는 실제 구현·AC 검증 후에만 동기화한다 — 근거: `014556 intent.md:4,89`, `014556 plan.md:41-43` 및 두 content entrypoint의 존재만으로 완료 판정은 불가 / 폐기 대안: entrypoint 파일 존재만으로 active·T-08 진행/완료를 단정.
- D-06: 원 아이디어 네 묶음은 서로 교차하는 동일 4개 문서군의 상태·결정·AC·계획을 함께 정합화해야 하므로 한 intent로 묶는다 — 근거: 변경 단위와 검증 대상이 공유되며 분리 시 결정·현황 간 드리프트를 유발 / 폐기 대안: 동일 문서군에 중복되는 별도 intent 4개.
- D-07: `scope`별 수정 위치는 `instance`=JSX 호출부, `component`=컴포넌트 정의 파일, `slot`=`slotSelector` 내부 대상으로 일치시킨다 — 근거: 사용자가 확정한 120552 §6.5 계약 / 폐기 대안: component·instance를 모두 호출부에 적용하거나 scope별 위치를 문서마다 다르게 정의.
- 참조: `docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/intent.md:4,59-62,89`, `spec.md:32-33,45-53,296-304,350-366,416-421`, `plan.md:41-43,64-66` — 기존 상태·MCP 4종(`list_pending_changes`, `mark_changes_applied`, `get_screenshot`, `release_changes`)·D-15·D-16 claim GET·D-18 debugger·T-08 Step 7·계약 앵커.
- 참조: `docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/intent.md:21,37,44,70`, `spec.md:19,36-37,63-69,106,130,201`, `plan.md:9,35-36,72,80` — `scope` UI·debugger 잔존 및 관련 FR/AC/계획 앵커.
- 참조: `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md:30-31,148-156` — §3.1 현황·§6.3 정책 및 scope/rawCss 반영처.
- 참조: `docs/intent/planned/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/intent.md:36,51`, `spec.md:46-55,72,77,95-100,175`, `plan.md:11-19` — 기존 Hono/claim 제안, 5종 도구 매트릭스·Step 1 동기화 계획.
- 참조: `docs/intent/planned/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/spec.md:122-127` — 확정 `scope`별 수정 위치(`instance`·`component`·`slot`) 표.
- 참조: `packages/daemon/src/server.ts:3,252-253`; `packages/daemon/package.json:25-30`; `packages/daemon/src/ws-hub.ts:38-44`; `packages/daemon/src/routes/changes.ts:50-79` — node:http, ws, handleProtocols, 현행 GET claim 근거.
- 참조: `packages/extension/entrypoints/main-world.content.ts:7`; `packages/extension/entrypoints/content.ts:7`; `packages/extension/wxt.config.ts:9-13`; `packages/extension/scripts/verify-manifest.mjs:18-30` — 두 entrypoint 존재 및 debugger 필수 권한·검증 근거.
- 참조: `docs/intent/planned/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/spec.md:95-100,175`; `intent.md:36,51`; `plan.md:16-19` — POST claim 확정 반영 대상 앵커.
- 범위 밖·전제: 코드·패키지 의존성·가드레일·실제 reverse-mapping spike·배포는 이번 intent 및 문서 동기화의 범위 밖이다. 4개 기존 intent의 폴더 상태는 유지하며, source의 동작 변경은 별도 승인된 구현 작업에서 수행한다.
- 환경·재현: macOS(zsh), 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`, pnpm 모노레포, 로컬 daemon HTTP `node:http` + WebSocket `ws`; 사용자 조사 기준일 `2026-12-04`.
- 인계 지시: 다음 단계에서 `z_skill_intent_to_specplan`으로 이 intent의 `spec.md`·`plan.md`를 작성한다. Spec/Plan Gate 전에는 기존 문서군의 상태 전이·코드 수정·4개 문서군 동기화 구현에 착수하지 않는다. 이후 각 문서 변경 시 관련 `intent.md`의 `updated_at`과 `spec.md`·`plan.md` `Intent updated_at`을 함께 정합화한다.

### 11범주 인벤토리
| 범주 | 기록 위치 | 판정 |
| :--- | :--- | :--- |
| ① 원 요구·출처 | `원 요구` | 기록 |
| ② 문제·영향 | `문제`, `영향 사용자 및 시스템` | 기록 |
| ③ 제안 결과 | `제안 결과` | 기록 |
| ④ 영향 시스템·`경로:라인` | `영향 사용자 및 시스템`, `참조` | 기록 |
| ⑤ 제약·금지·불변 계약 | `제약` | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `D-01`~`D-07` | 기록 |
| ⑦ 범위 밖·전제 | `범위 밖·전제` | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `D-01`~`D-07`, `제약` | 기록 |
| ⑨ 환경·재현 | `환경·재현` | 기록 |
| ⑩ 미확정·가정 | `미해결 질문`, `제약` | 기록 |
| ⑪ 다음 단계·인계 지시 | `인계 지시` | 기록 |

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] 014556의 구현 현황·MCP 4종(`list_pending_changes`, `mark_changes_applied`, `get_screenshot`, `release_changes`)·claim 계약·T-08 상태 서술을 실제 구현 및 AC 검증에 맞춰 동기화한다. 기존 intent는 승인 없이 active로 전이하지 않는다.
- [ ] T-02 [P2] 120552의 Hono 선택을 node:http + ws 유지로, claim 계약을 POST /changes/claim으로 정정하고 기존 GET claim 기술을 제거한다. WS handleProtocols 기충족 사실을 명시해 중복 구현 항목을 두지 않는다.
- [ ] T-03 [P2] 014556·014557의 debugger 권한 문서를 필수 permissions 기준으로 정합화한다. 소스 권한 변경 작업은 만들지 않는다.
- [ ] T-04 [P2] 014556·014557·014558·120552 문서의 스캐폴딩 현황, `scope` 적용 위치, 120552 #1~#11 및 Risk-First Step 0~5 항목표, `Vite + React 19` 표기, runtime-file/페어링 상태의 영속 토큰 이관 설계를 정합화한다.
- [ ] T-05 [P2] 본 intent의 `spec.md`·`plan.md`를 `z_skill_intent_to_specplan`으로 작성하고 Spec/Plan Gate를 연다.

## 취소 (Cancelled)
- 사유: 문서 동기화 소유권 중복 해소 — `INT-20261204-120552` D-11(2026-12-04 사용자 결정)로 4개 문서군 상태·결정·계획 정합화를 120552 단일 intent로 통합.
- 처리: `intent.md`·`spec.md`·`plan.md`를 `docs/intent/cancel/`로 이동, 태스크 T-01~T-05는 120552 T-03~T-05 및 D-05~D-12로 이관, `INDEX.md` 재작성.
- 취소일: 2026-12-04
