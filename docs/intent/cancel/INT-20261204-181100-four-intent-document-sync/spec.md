# Spec: CSSPicker 4개 intent 문서·구현 현황 정합화
- Intent: [INT-20261204-181100](intent.md) | Status: planned | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T18:13:13+09:00

## 1. 개요
네 개의 기존 planned intent 문서군에 흩어진 구현 현황, 확정 결정, 수용 기준과 계획을 상호 정합화하기 위한 문서 전용 명세다. 이 작업은 사실 확인된 구현 현황과 목표 계약을 구분하고, 미확정 항목은 질문으로 보존한다. 기존 intent의 상태 및 완료 표시는 구현과 AC 검증 전까지 변경하지 않는다.

고정 결정은 daemon의 `node:http + ws` 유지와 claim 작업을 `POST /changes/claim`으로 분리하는 것이다. WS 프로토콜 제한과 Extension debugger 필수 권한은 이미 구현된 사실로 기록하며, 중복 구현 태스크를 만들지 않는다. 코드 변경은 이 명세의 범위에 포함되지 않는다.

## 2. 범위 (In-scope / Out-of-scope)
| 범주 | 포함 | 제외·제한 |
| :--- | :--- | :--- |
| 동기화 대상 문서군 | `INT-20261204-014556-core-contract-bridge-daemon`, `INT-20261204-014557-extension-picker-editor-ui`, `INT-20261204-014558-fixture-e2e-and-csspicker-skill`, `INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike`의 intent/spec/plan 간 정합화 계획 | 기존 네 intent의 실제 수정·상태 이동은 사용자 명시 지시 전 실행하지 않음 |
| 현재 산출물 | 본 intent 폴더의 `spec.md`와 `plan.md` 작성 | 이번 작성에서 `intent.md`, INDEX, 다른 intent 문서, `docs/works/` 변경 금지 |
| 계약 정합화 내용 | 현재 구현 현황과 목표 문서 계약의 차이, #1~#11 보완 목록, Risk-First Step 0~5와 계획 단계 간 대응, scope 및 버전 표기, 토큰 전환 정책 질문 | 소스 코드·config·scripts·가드레일·의존성 변경, spike 수행, 배포 및 구현 완료 선언 |
| evidence | researcher가 확인한 `경로:라인` 사실을 문서 근거로 인용 | 파일 존재만으로 동작·완료를 추론하거나 제공되지 않은 근거를 추가하는 행위 |

향후 문서 동기화도 `docs/intent/`의 네 대상 intent 문서에만 한정한다. 구현 착수와 기존 intent 상태 전이는 별도 사용자 명시 지시가 필요하다.

## 3. 영향 시스템 · 모듈 · 데이터
- 문서 대상:
  - `docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/`
  - `docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/`
  - `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/`
  - `docs/intent/planned/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/`
- 014556 현재 MCP 도구 목록의 구현 사실은 `packages/mcp-server/src/tools.ts:13–19`에 네 도구로 확인되어 있다. 기존 intent는 세 도구를 열거하고, 기존 spec/plan은 네 도구를 반영한다. 동일 문서군에서 상태와 T-08 표기를 실제 구현·AC 검증과 대조하며, 두 Extension content entrypoint의 존재만으로 완료를 판단하지 않는다.
- 014557의 debugger 권한/요청 문구, UI, `rawCss` 및 preview 관련 기술은 문서와 현재 구현 사실을 대조해 정합화한다. 현재 필수 권한 및 검증 사실은 `packages/extension/wxt.config.ts:9–13`, `packages/extension/scripts/verify-manifest.mjs:18–30`이다.
- 014558의 현황 및 scope별 reverse-mapping 문구를 120552의 계약과 대조한다. 기존 표는 `docs/intent/planned/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/spec.md:122–127`에 있다.
- 120552는 서버 선택, claim, 보안·토큰, scope, SKILL, reverse mapping 및 운영 문서 관련 계약과 계획을 다룬다. 현재 서버 근거는 `packages/daemon/src/server.ts:3,252–253`, `packages/daemon/package.json:25–30`, `packages/daemon/src/ws-hub.ts:38–44`, `packages/daemon/src/routes/changes.ts:50–79`이다.
- 네 문서군은 모두 planned로 보고하며 기존 상태를 그대로 유지한다. 특히 014556의 intent는 `docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/intent.md:4,89`에서 planned로 확인되고, T-08은 미완료 체크(`[ ]`)이며 plan의 Step 7(`plan.md:41–43,64–66`)에 놓여 있다.
- 토큰 목표 문서의 기준은 `~/.csspicker/pairing-token` 권한 `0600`, `--rotate-token`, TTY 전용 60초 1회용 코드 및 `GET /pair?code=<one-time>`이다. 기존 runtime 및 Extension 저장 정보의 이관/재페어링 방식은 미결정이다.

## 4. 기능 요구사항 (FR-n)
- **FR-01 — 문서 경계:** 작성 결과는 네 문서군의 정합화 계획을 명시하고, 현재 수정 대상은 이 intent 폴더의 `spec.md`와 `plan.md`로 제한한다. 코드·config·scripts·INDEX·다른 intent 문서 변경을 계획된 현재 작업으로 표시하지 않아야 한다.
- **FR-02 — 상태 및 T-08:** 네 intent의 planned 상태와 014556 T-08 미완료 상태를 반영한다. 두 content entrypoint 파일 존재는 완료 증거로 사용하지 않고, 구현·AC 확인 전 active/done 또는 T-08 완료를 단정하지 않아야 한다.
- **FR-03 — 도구 목록:** 014556의 세 도구 나열과 기존 spec/plan 및 현재 네 도구 사실 간 차이를 기록하고, 문서 정합화 대상 목록에 `list_pending_changes`, `mark_changes_applied`, `get_screenshot`, `release_changes` 네 도구를 정확히 포함해야 한다.
- **FR-04 — 확정 서버·claim 계약:** 계획은 Hono 전환을 제안하지 않고 `node:http + ws`를 유지해야 한다. 목표 claim 경로는 `POST /changes/claim`이며 `GET /changes/pending?claim=true`를 목표 계약으로 유지하지 않아야 한다. 현재 GET claim 구현과 POST 목표 계약을 서로 다른 사실/목표로 표시해야 한다.
- **FR-05 — 이미 충족된 구현 사실:** WS `handleProtocols`가 `csspicker`를 반환하는 사실과 debugger가 필수 permission이며 optional 권한으로 선언되지 않고 검증된 사실을 각각 문서화한다. 이 사실을 반복 구현 태스크로 만들지 않고, 관련 잔여 조치를 문서 정합화로 제한해야 한다.
- **FR-06 — 네 문서군 및 #1~#11:** 014556, 014557, 014558, 120552 각 문서군의 동기화 대상을 명시하고, 120552 보완 목록 #1~#11을 항목별로 추적해야 한다: #1 debugger, #2 MCP 도구 목록, #3 scaffolding, #4 scope, #5~#6 token/pair 보안 및 Extension port probe, #7 SKILL 입력 안전성·WS·POST claim, #8 rawCss/preview `!important`, #9 `_debugStack` reverse mapping, #10~#11 운영/onboarding 정의 미확정.
- **FR-07 — 계약 상세 정합화:** scope 표기는 `instance`=JSX 호출부, `component`=컴포넌트 정의 파일, `slot`=`slotSelector` 내부 대상으로 일치하도록 제안한다. 014558의 rawCss JSX 처리 설명은 기존 계약과 대조 대상으로 기록한다. 현재 구현 사실처럼 단정하지 않는다.
- **FR-08 — Risk-First 및 버전:** 계획은 Risk-First Step 0–5와 상세 여섯 작업 항목 및 S0–S6 표기를 대조·정렬하는 산출물을 요구한다. 단계 간 대응은 확정된 사실로 쓰지 않고 미결 질문으로 둔다. 네 문서군의 표기 `Vite React 19` 및 `Vite 19`는 정확히 `Vite + React 19`로 정규화하며, `pnpm-lock.yaml:25`의 Vite 8.4.1 사실을 “Vite 19”로 표현하지 않는다.
- **FR-09 — 토큰 보안 및 전환:** 목표 영속 토큰 경로·권한·회전 플래그·TTY 일회용 pairing code를 명시한다. `runtime.json` 및 `chrome.storage.local`의 기존 정보에 대한 전환은 미결정으로 남기고, 로그·stdout에 기존 토큰이나 비밀을 노출하지 않는 불변 조건을 유지한다.
- **FR-10 — 미확정 사항:** §10에 #10/#11 정의 및 FR-08 도구/결정 매트릭스 위치, Risk-First 단계 매핑, 기존 credential 전환 방식의 세 질문을 미해결 상태로 명시한다. 승인·선택을 추정하거나 대신 결정하지 않는다.
- **FR-11 — 수용·검증 추적:** 모든 문서군과 #1~#11, Risk-First 정렬 및 고정 계약을 추적 가능한 AC와 plan 단계에 연결한다. 계획상의 각 문서 편집은 근거 및 검증 결과로 확인하며 실제 구현은 범위에서 제외한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 — 비밀정보 보호:** 예시·테스트·보고에 실토큰이나 credential 값을 포함하지 않는다. pairing 전환 서술은 권한 `0600` 및 TTY 전용 60초 1회용 코드의 목표를 훼손하지 않아야 한다.
- **NFR-02 — 출처 정확성:** researcher가 제공한 `경로:라인` 표기와 의미를 그대로 보존한다. entrypoint 존재를 기능 완성으로, 현재 GET 구현을 목표 POST 계약으로, 의존성 lockfile 내 어떤 패키지 출현도 직접 의존성 여부로 혼동하지 않는다.
- **NFR-03 — 최소 범위:** 모든 변경은 `docs/intent/` 아래 명시된 문서에 한정한다. 신규 도구·의존성·스크립트·설정 변경은 허용하지 않는다.
- **NFR-04 — 문서 무결성:** 작성물은 UTF-8 No BOM, LF, 파일 끝 개행을 사용하며 원본 intent의 상태·본문·태스크를 바꾸지 않는다. `.bak`을 만들지 않는다.

## 6. 인터페이스 · 데이터 스키마
이 절은 문서에 반영할 계약 기준을 확정 사실/목표/미결로 구분하며, 인터페이스 구현을 요구하지 않는다.

| 항목 | 문서화 기준 | 구분 |
| :--- | :--- | :--- |
| Daemon 서버 | `node:http + ws` 유지; 현재 구현 근거 `packages/daemon/src/server.ts:3,252–253`, `packages/daemon/package.json:25–30` | 확정 선택·현재 구현 |
| WS subprotocol | `handleProtocols`에서 `csspicker` 반환; `packages/daemon/src/ws-hub.ts:38–44` | 현재 구현, 별도 구현 태스크 없음 |
| Claim | 현재 `GET /changes/pending?claim=true` 동작은 `packages/daemon/src/routes/changes.ts:50–79`; 목표 계약은 별도 `POST /changes/claim`; GET query claim은 목표 계약에서 제외 | 현황과 목표 구분 |
| MCP tools | `list_pending_changes`, `mark_changes_applied`, `get_screenshot`, `release_changes`; `packages/mcp-server/src/tools.ts:13–19` | 현재 도구 목록 |
| Scope | `instance` → JSX callsite; `component` → definition; `slot` → `slotSelector` 대상 | 확정 문서 계약, 앵커 `120552/spec.md:122–127` |
| Pairing token 목표 | `~/.csspicker/pairing-token` mode `0600`; `--rotate-token`; TTY 전용 60초 일회용 code; `GET /pair?code=<one-time>`; port `/health` probe | 목표 계약, 기존 `120552/spec.md:102–113` |
| 기존 pairing 상태 | 기존 runtime 파일의 `{pid,port,token}` 및 Extension의 port/token 저장 사실은 각각 `packages/daemon/src/runtime-file.ts:10–12,36–49,61–72`와 `constants.ts:11–12`, `pairing-store.ts:29–43`에서 확인된다. 이를 목표 토큰으로 이관할지 재페어링할지 선택 필요 | 미결 정책 |
| Port probe | `/health` probe 기준을 문서에 동기화 | 목표 문서 기준 |
| React 표기 | 정확히 `Vite + React 19`; “Vite 19”가 아님 | 표기 규칙 |

## 7. 예외 · 엣지 케이스
- 014556 두 entrypoint가 존재해도 T-08 `[ ]` 및 planned 상태를 자동으로 변경하지 않는다. 완료 판정은 후속 구현 및 AC 증거가 있을 때만 가능하다.
- MCP 도구 숫자/목록이 문서마다 다르면 현재 도구 구현 근거를 기준으로 불일치를 기록하고, 잘못된 기존 문구를 일괄 전파하지 않는다.
- 현재 GET claim 구현이 남아 있어도 이를 목표 계약으로 유지하지 않는다. 현행 상태와 계획된 POST 전환을 명시적으로 분리한다.
- Hono 관련 lockfile 패키지 유무만으로 Hono가 daemon의 직접 의존성이라고 주장하지 않는다. 확인된 직접 의존성 범위는 `packages/daemon/package.json:25–30`이다.
- 014558의 rawCss/JSX 및 scope 기술에 상충이 있으면 문서 대조 대상으로 남기고, 근거 없는 실행 의미를 추가하지 않는다.
- #10/#11 운영·onboarding 항목의 독립 정의 또는 FR-08 매트릭스 배치는 확정 전 임의 분류하지 않는다.
- 기존 credential 전환이 정해지기 전에는 이전 token을 로그·stdout으로 출력하거나 자동 노출하는 계획을 만들지 않는다.
- 문서 전용 범위를 벗어나는 변경 요구가 생기면 이 plan을 임의 확장하지 않고 별도 사용자 결정 및 적절한 절차를 요구한다.

## 8. 수용 기준 (AC-n)
- **AC-01:** spec 및 plan이 같은 디렉터리에 존재하고 헤더의 ID, `Status: planned`, 작성일, `Intent updated_at: 2026-12-04T18:13:13+09:00`가 원 intent와 일치한다.
- **AC-02:** 네 기존 문서군이 모두 나열되며 planned 상태 보존, T-08 미완료, entrypoint 존재만으로 완료 불가가 문서에 표현된다.
- **AC-03:** MCP 네 도구명이 정확히 열거되고, 기존 3개 나열과 현재 사실의 차이가 추적된다.
- **AC-04:** `node:http + ws` 유지, 목표 `POST /changes/claim`, GET claim 현황/목표 제외, WS `csspicker` 및 debugger 권한의 기충족 사실이 서로 모순 없이 구분된다.
- **AC-05:** #1부터 #11까지 모든 항목이 각각 plan 작업 또는 대조 대상으로 추적되고, #10/#11의 미정의 상태가 숨겨지지 않는다.
- **AC-06:** scope의 instance/component/slot 매핑 및 rawCss/preview `!important` 대조 대상이 명시된다.
- **AC-07:** Risk-First Step 0–5, 상세 여섯 task steps 및 S0–S6의 정렬 작업이 요구되며 매핑 자체는 미결로 남는다.
- **AC-08:** `Vite + React 19` 표기가 요구되고, “Vite 19”로 부르지 않으며 lockfile의 Vite 8.4.1과 혼동하지 않는다.
- **AC-09:** 목표 pairing-token 계약과 credential 보호 불변 조건이 기록되고, 기존 runtime/Extension 저장값 전환 정책은 질문으로 남는다.
- **AC-10:** §9의 11범주 대조표가 완전하며 각 행에 intent 위치, spec 반영, plan 반영 및 판정이 있다. 새 세션 모의 독해 1줄 판정도 기록된다.
- **AC-11:** §10에는 정확히 세 개의 미해결 질문이 체크되지 않은 상태로 있으며, 사용자의 답변을 선결정하지 않는다.
- **AC-12:** plan에는 T-01~T-05 매핑, Tier 2 근거, 원자적 실행·검증·롤백, §A 문서전용 게이트 기록 및 Mermaid flowchart가 포함된다.
- **AC-13:** 파일 검증 시 UTF-8 No BOM, 순수 LF, CR 0건, 파일 끝 개행, `.bak` 0건 및 원본 intent 무변경이 확인된다.

## 9. 가정과 리스크
### 가정 및 위험
| 항목 | 가정/위험 | 대응 |
| :--- | :--- | :--- |
| 기존 상태 | 네 intent 모두 planned라는 researcher 검증을 기준으로 삼음 | 후속 문서 동기화 때도 실제 status와 T-08을 재확인; 승인 전 상태 전이 금지 |
| 현행·목표 계약 차이 | GET claim은 현재 구현이며 POST claim은 목표 | 두 시점을 분리해 작성하고 POST 구현 완료를 주장하지 않음 |
| 토큰 전환 | 기존 credential 전환 정책은 아직 선택되지 않음 | 미해결 질문으로 보존하고 비밀 노출 금지 |
| 문서 용어 드리프트 | scope, rawCss, debugger, UI/preview, tool matrix에 기존 충돌 가능 | 각 관련 문서군에 추적 항목을 두고 원문 evidence 대조 |
| 단계 체계 | Risk-First 0–5와 상세 작업/S0–S6 대응이 불명확 | 매핑 작업은 명시하되 임의 대응은 하지 않음 |
| 직접 의존성 | pnpm lockfile 존재를 직접 의존성 증거로 오해할 수 있음 | 직접 의존성 언급은 package manifest 근거로 제한 |

### 11범주 인계 충실성 대조표
| # | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 원 요구·출처 | `intent.md:39` | §1, §2 | §2 | 반영 |
| 2 | 문제·영향 | `intent.md:13–16,23–26` | §1, §3 | §1, §5 | 반영 |
| 3 | 제안 결과 | `intent.md:18–21` | §1, §4 | §2, §6 | 반영 |
| 4 | 영향 시스템·경로:라인 | `intent.md:23–27,47–54` | §3, §6 | §2, §3 | 반영 |
| 5 | 제약·금지·불변 계약 | `intent.md:28–36` | §2, §5, §7 | §1, §2, §4, §5 | 반영 |
| 6 | 결정 D-n·근거·폐기 대안 | `intent.md:40–46` | §1, §4, §6 | §2, §3 | 반영 |
| 7 | 범위 밖·전제 | `intent.md:29,35,55` | §2, §7 | §1, §2, §5 | 반영 |
| 8 | 용어·표기·선호·기각 접근 | `intent.md:40–46` | §4, §6, §10 | §2, §3 | 반영 |
| 9 | 환경·재현 | `intent.md:56` | §3 | §1, §5 | 반영 |
| 10 | 미확정·가정 | `intent.md:34,71,74–75` | §6, §9, §10 | §2, §5 | 반영·미결 보존 |
| 11 | 다음 단계·인계 지시 | `intent.md:57,77–82` | §2, §8, §10 | §2, §3, §4, §6 | 반영 |

### 원문 보존 및 새 세션 모의 독해
원문 수치·명령·경로:라인·버전은 researcher가 제공한 형태로 인용했다. 새 세션은 본 spec과 plan만으로 문서 범위, 고정된 node:http/ws 및 POST claim 목표, 미해결 정책, T-01~T-05 실행 순서를 구분할 수 있으며, **미해결 질문 확정 및 사용자 명시 지시 전에는 구현이나 기존 intent 상태 전이를 시작하지 않는다.**

## 10. 미해결 질문 (Open questions)
- [x] **#10/#11 및 FR-08 매트릭스:** #10은 운영 보완(실행 명령·ACL·localhost·경로 전제), #11은 온보딩 보완(README 안내)으로 분리하고 FR-08 five-tool/choice matrix는 독립 항목으로 둔다. → 답변: #10·#11 분리 (2026-12-04)
- [x] **Risk-First 단계 대응:** 상세 계획 6개 항목을 Risk-First Step 0–5에 순서대로 대응하고, 흐름도의 S0–S5는 각 단계, S6는 완료 게이트로 정리한다. → 답변: 6항목을 Step 0–5로 (2026-12-04)
- [x] **기존 credential 전환:** 새 영속 토큰을 발급하고 `runtime.json`의 기존 토큰을 무효화하며 Extension `chrome.storage.local`에 재페어링을 요구한다. 이전 자격증명을 이어 쓰지 않고 기존 토큰은 로그·stdout에 노출하지 않는다. → 답변: 새 토큰·재페어링 요구 (2026-12-04)
