# Spec: 경량 LLM 기반 2단계 비동기 복합·레이아웃 CSS 미리보기
- Intent: [INT-20261224-123630](intent.md) | Status: done | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T16:03:18+09:00

> 약칭: **CORE** = `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`(공유 계약 SSOT). `(D-n)` 표시는 그 항목을 정한 intent 결정이다. 코드 근거 기준은 HEAD `4152764`.

## 1. 개요
- **원 요구**: "글자 빨갛게", "모서리 각지게", "글자 하얗고 버튼 파랗고 모서리 각지게"(`color:white; background-color:blue; border-radius:0;`), "버튼 왼쪽으로 3*3 배열로 해줘" 같은 한국어 스타일·레이아웃 요청을 CSS 미리보기로 변환한다(출처: 대화 요청).
- **문제**: 로컬 규칙 파서는 `17종` 인라인 속성(`packages/embed/lib/style-request/dictionary.ts:4-28`)만 해석하고, 미리보기는 문서당 단일 요소 스냅샷(`packages/embed/lib/preview/inline-style.ts:42-183`)이라 복합·레이아웃 요청은 전면 실패한다. `버튼 왼쪽으로 3*3 배열로 해줘`의 현재 결과는 `declarations: []`, `failures: [{ reason: 'unresolved-value', deferredToAgent: true }]`이다(`packages/embed/lib/style-request/parse-style-request.test.ts:1144-1152`).
- **해결**: 1단계(로컬 파서, 동기)를 유지하고, 해석하지 못한 표현이 남을 때만 2단계(데몬이 경량 LLM API 호출)를 비동기로 실행한다. 결과는 선택 요소(`self`)·직계 부모(`parent`)·직계 자식(`children`)의 CSS 선언으로만 받아 검증 후 적용하고, 취소하면 원복한다.
- **그룹 1/2 관계**: 어간·어미 정규화와 정성 프리셋은 `INT-20261224-123629`에서 완료되었다. 이 명세는 그 결과의 `failures` 계약에 연결한다.
- **다음 단계**: §10 질문은 모두 확정되었다. `plan.md` Step 1(CORE §6 선행 갱신)부터 착수한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 공유 계약: 스타일 미리보기 생성·상태 스키마, LLM 선언 검증기와 속성 allowlist, 상수, 오류 코드.
- 데몬: 회사별 API 키 저장과 활성 회사 선택, Anthropic·Google·OpenAI 어댑터 3개, 생성 서비스(상한 시간·중단·호출 제한), 라우트 2개, 키 등록 CLI.
- `csspicker` CLI 프록시: 새 경로의 클라이언트 구분과 연결 종료 전달(§3.3의 실측·판독 근거로 추가).
- embed: 디바운스 자동 호출, 취소, 컨텍스트 수집, 다중 요소 스냅샷·원복, 상태 표시, 확정 처리.
- 단위·통합·E2E 테스트, 사용자 문서.
### Out-of-scope
- 로컬 한국어 규칙 파서의 어간·어미 정규화·정성 프리셋 추가(그룹 1/2 소관).
- DOM 노드 추가·삭제·이동, HTML 구조 변경, `<style>` 규칙 주입 방식의 페이지 전체 적용.
- 실제 소스 코드 파일 반영(기존 에이전트 실행 파이프라인 소관).
- 의사 상태(호버·포커스 등) 스타일의 LLM 미리보기.
- 사용자가 모델을 직접 고르는 기능, 회사 간 자동 전환, Anthropic 조직 범위 키(1차는 워크스페이스 범위 키만).
- 로컬 LLM(Ollama), 기존 코딩 에이전트 CLI 재사용(D-02 폐기 대안).
- 기존 extension 전용 라우트가 CLI 프록시 경유에서 `403`이 되는 문제의 일반 해결(§9 R-2, 별도 intent 후보).

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 intent 인용 라인과 현재 라인
intent 원문 인용을 보존하고, 실제 파일과 다른 것만 현재 라인을 병기한다. 표에 없는 intent 인용은 현재 파일과 일치한다.

| intent 원문 인용 | 현재 라인 | 비고 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/dictionary.ts:153-270` | `:79-120` | 파일 전체가 165행. 색상·모서리·굵기 키워드 |
| `packages/shared/src/schemas/preview.ts:13-69` | `:13-68` | |
| `packages/daemon/src/server.ts:357-377` | `:357-375` | `authOptions` 포함 시 `:376-381`까지 |
| `packages/daemon/src/server.ts:413-435` | `:405-434` | 인증 분기는 `:407-423` |
| `packages/embed/lib/style-request/use-style-request-preview.ts:55-242` | `:56-242` | |
| `packages/embed/lib/messages/install-content.ts:518-570` | `:517-570` | |

- intent의 환경·재현 기록 중 "번들이 구버전 상태"는 그룹 1/2 완료로 현재 해소되었다. 재현 원문은 §9에 보존한다.

### 3.2 변경 대상
| 패키지 | 현재 근거 | 변경 |
| :--- | :--- | :--- |
| CORE 문서 | §6 SSOT 선언, 마지막 하위 절 §6.1.15, §6.4.4 엔드포인트 표·토큰 라우트 목록·429 규칙 | §6.1.16 신설, §6.4.4 표·목록·429 사유 갱신 |
| `shared` | 상수 `packages/shared/src/constants.ts:37-59`, 선언 스키마 `packages/shared/src/schemas/preview.ts:25-28`, 429 사유 `packages/shared/src/schemas/http.ts:251-257`, 재수출 `packages/shared/src/index.ts:289-308` | 새 스키마·검증기 파일, 상수, `rate-limit` 사유, 명시 재수출 |
| `daemon` | 라우트 등록 `packages/daemon/src/server.ts:357-375`, 의존성 주입 `:85-114`(선례 `sourceMapFetch` `:101`·`:194`), 원자 기록 `packages/daemon/src/runtime-file.ts:41-67`, 설정 저장 선례 `packages/daemon/src/runner/agent-config-store.ts:18-103`, 로거 `packages/daemon/src/logger.ts:38-54`, 동시성 제한기 `packages/daemon/src/http/in-flight-limiter.ts:7-34`, 진입점 `packages/daemon/src/bin.ts:13-22` | 키 저장, 어댑터, 서비스, 라우트, `llm` 서브커맨드 |
| `cli` | 프록시 `packages/cli/src/proxy.ts:87-100`·`:177-236`, 데몬 인자 전달 `packages/cli/src/args.ts:327-328` | 프록시만 수정(§3.3). 서브커맨드는 인자가 그대로 전달되어 수정 불필요 |
| `embed` | 훅 `packages/embed/lib/style-request/use-style-request-preview.ts:100-239`, 입력 `packages/embed/components/StyleRequestInput.tsx:69-131`, 적용·원복 `packages/embed/lib/preview/inline-style.ts:112-183`, 메시지 `packages/embed/lib/messages/install-content.ts:517-570`, 패널 연결 `packages/embed/embed/InspectorPanel.tsx:181-202`·`:735-736`, 데몬 호출 `packages/embed/lib/edit-store/daemon-adapter.ts:225-242` → `packages/embed/embed/direct-runtime.ts:27-29` → `packages/embed/embed/auth-client.ts:168-196` | FR-9 ~ FR-19 |
| `mcp-server`·`vite-plugin` | 새 라우트를 사용하지 않음 | 변경 없음 |

### 3.3 설계를 결정하는 현재 동작
1. **CSS 검증기만으로는 안전하지 않다**: `packages/shared/src/css-safety.ts:57-130`은 위험 구문만 막는다. `position:fixed`, `z-index` 최대값, `all:unset`, 값 안의 `;`, `!important`, `src("http://x")`, `-webkit-cross-fade`는 통과한다(조사 단계 실행 확인). 따라서 속성 allowlist와 값 제한을 추가한다(FR-4).
2. **CLI 프록시는 `Origin`을 제거한다**: `packages/cli/src/proxy.ts:87-100`의 제거 목록에 `origin`이 있고 `:181-192`에서 마스터 토큰만 붙인다. 데몬은 `Origin` 유무로 클라이언트를 구분하므로(`packages/daemon/src/security.ts:126`) `npx csspicker` 경유 요청은 `'mcp'`로 분류된다. 새 라우트를 extension 전용으로만 만들면 프록시 모드에서 항상 `403`이다. 이 문제는 FR-8로 해결한다.
3. **CLI 프록시는 응답 대기 중 연결 종료를 전달하지 않는다**: `packages/cli/src/proxy.ts:232-234`는 요청의 `aborted` 이벤트만 본다. 같은 구조를 Node `v24.22.2`에서 재현하면 본문 전송을 마친 뒤 클라이언트가 중단했을 때 `aborted`가 발생하지 않고 상위 연결이 유지되며, 응답 객체의 `close`(`writableFinished=false`)만 발생한다. FR-8에서 고친다.
4. **`401`은 재페어링 신호다**: embed 클라이언트는 `401`을 토큰 만료로 해석해 재시도한다(`packages/embed/embed/auth-client.ts:232-264`). LLM 상위 인증 실패를 `401`로 전달하면 안 된다.
5. **루프백 페이지는 부트스트랩 토큰을 받을 수 있다**: `packages/daemon/src/security.ts:97-105`·`:118-126`. 페이지 스크립트가 생성 라우트를 호출해 비용을 쓸 수 있으므로 호출 제한이 필요하다(FR-7).
6. **패널은 open Shadow DOM이다**: `packages/embed/embed/embed-app.tsx:84`. 같은 페이지 스크립트가 패널 입력값을 읽을 수 있다(D-07의 근거).
7. **미리보기 결과 대조는 `changeId`만 사용한다**: `packages/embed/lib/style-request/use-style-request-preview.ts:211-214`. 비동기 재적용에는 요청 순번이 필요하다.

### 3.4 데이터
- 신규 파일 `~/.csspicker/llm-config.json`(`0600`, 디렉터리 `0700`, Windows 소유자 전용 ACL). DB·기존 파일 형식 변경 없음.
- 미리보기 생성 결과는 데몬에 저장하지 않으며 WS 이벤트도 보내지 않는다.

## 4. 기능 요구사항 (FR-n)
### 공유 계약
- **FR-1 (계약 선행 갱신)**: CORE §6.1.16에 §6의 스키마를 추가하고 §6.4.4의 엔드포인트 표·토큰 인증 라우트 목록·429 사유를 갱신한 뒤에만 `packages/shared`를 수정한다.
- **FR-2 (스키마)**: `packages/shared`는 생성 요청·응답·상태·오류 스키마를 제공한다. 기존 `PreviewTarget`(change/selector)과 별개로 `target: 'self' | 'parent' | 'children'`를 정의한다. `daemon`·`embed`는 이를 재정의하지 않고 import한다.
- **FR-3 (속성 allowlist)**: LLM 선언에 허용할 속성을 `shared` 한 곳에 상수로 정의한다. 로컬 파서 17종을 모두 포함하고 레이아웃 속성을 더한다. `position`, `inset`, `top/right/bottom/left`, `z-index`, `all`, `transform`, `background-image`, `content`, 커스텀 속성(`--*`)은 포함하지 않는다.
- **FR-4 (LLM 선언 검증)**: `validateStylePreviewDeclaration(property, value)`는 다음을 모두 만족할 때만 통과시킨다.
  1. 속성명을 소문자로 정규화한 값이 FR-3 allowlist에 있다.
  2. 값이 1~200자이고 `;`, `{`, `}`, `<`, `>`, 따옴표, 백슬래시, `/*`, 제어문자, `!important`를 포함하지 않는다.
  3. 값에 쓰인 함수가 허용 목록(`calc`, `min`, `max`, `clamp`, `repeat`, `minmax`, `fit-content`, `rgb`, `rgba`, `hsl`, `hsla`)에 있다. `url`, `src`, `image-set`, `-webkit-cross-fade`, `var`, `attr`, `env` 등 목록 밖 함수는 모두 거부한다.
  4. `repeat()`의 첫 인자는 `1`~`24` 정수 또는 `auto-fit`·`auto-fill`이다.
  5. 기존 `validateSafePreviewDeclaration`(`packages/shared/src/css-safety.ts:121-130`)을 통과한다.

### 데몬
- **FR-5 (키 저장과 등록 CLI) (D-06·D-07)**: `csspicker-daemon llm`에 아래 명령을 추가한다(`csspicker daemon llm …`으로도 동작).
  - `llm set [anthropic|google|openai]`: 회사를 생략하면 3곳 중에서 고르게 한다. stdin·stdout이 모두 TTY일 때만 동작하고, 고지(FR-6) 동의 후 키를 화면에 표시하지 않고 입력받는다. 키를 명령 인자나 환경변수로 받지 않는다. 저장한 회사를 활성 회사로 만든다. 이미 있던 키는 바꾸고 다른 회사의 키는 유지한다.
  - `llm use <회사>`: 키가 등록된 회사로 활성 회사를 바꾼다. 등록되지 않은 회사면 저장 없이 실패한다.
  - `llm status`: 회사별 등록 여부와 활성 회사·모델만 출력한다.
  - `llm clear [회사]`: 해당 회사의 키를 지운다. 회사를 생략하면 확인 후 전부 지운다. 활성 회사를 지우면 활성 회사는 없음이 되고, 다른 회사로 자동 전환하지 않는다(다른 회사로 데이터가 몰래 전송되는 것을 막기 위함).
  - 저장은 `writePrivateFileAtomic`(`packages/daemon/src/runtime-file.ts:41-67`)과 `applyOwnerOnlyAcl`을 사용한다. 데몬은 생성·상태 요청마다 파일을 비동기로 다시 읽으므로 재기동 없이 반영된다. 파일이 없거나 손상되었거나 활성 회사가 없으면 미설정으로 처리한다.
- **FR-6 (외부 전송 고지) (D-08)**: 키 등록 때마다 전송 대상 회사, 전송 항목(요청 문장, 이미 적용한 CSS 선언, 브라우저 화면 크기, 직계 자식 수, 선택 요소·직계 부모·직계 자식 최대 12개의 태그 이름·크기·배치 관련 스타일 값), 전송하지 않는 항목(화면 텍스트·URL·속성값·소스 코드와 경로·스크린샷), 비용 발생 가능성을 보여 준다. 저장하지 않도록 요청하더라도 회사 자체 정책에 따라 요청이 일정 기간 보관될 수 있다는 점도 알린다. Anthropic은 워크스페이스 범위 키만 지원함을 함께 안내한다. 동의(`y`)해야 저장하며, 동의는 회사별로 기록한다.
- **FR-7 (생성 라우트)**: `POST /style-previews/generate`는 extension 클라이언트 전용이다.
  - 본문 상한 32 KiB, zod 검증 실패는 `400`.
  - 프로바이더 호출 상한 `8초`, 자동 재시도 `0회`, 동시 호출 상한 `2`, 분당 호출 상한 `20`(최근 60초 이동 구간). 제한 초과는 `429`와 `Retry-After`.
  - 응답을 보내기 전에 클라이언트 연결이 닫히면(`res`의 `close`, 응답 미완료) 프로바이더 요청을 즉시 중단하고 슬롯을 반환한다.
  - 상태 조회 `GET /style-previews/config`도 extension 전용이며 `{ configured, provider, model }`만 반환한다. `GET /agents`에는 이 정보를 넣지 않는다.
- **FR-8 (CLI 프록시)**: `packages/cli/src/proxy.ts`는 `/style-previews/` 경로에 한해 루프백 `Origin`(`http://127.0.0.1:<daemonPort>`)을 상위 요청에 설정해 extension으로 분류되게 한다. 이미 있는 루프백 `Origin`/`Referer` 검증(`:37-56`)을 통과하고, 원 요청이 브라우저의 루프백 페이지에서 왔다는 근거가 있을 때만 적용한다. `POST`는 루프백 `Origin`이 있어야 하고, `GET`은 루프백 `Origin`, 루프백 `Referer`, `Sec-Fetch-Site: same-origin`이면서 루프백 `Host` 중 하나면 된다. 근거가 없으면 설정하지 않아 데몬이 `403`을 준다. 또한 응답 완료 전에 클라이언트 연결이 닫히면 상위 요청을 파기한다. 다른 경로의 `Origin` 처리는 바꾸지 않는다.
- **FR-9 (프로바이더 어댑터) (D-06)**: Anthropic·Google·OpenAI 어댑터 3개를 구현한다.
  - 어댑터는 네트워크를 호출하지 않는 순수 변환 2개만 맡는다: 요청 만들기(경로·헤더·본문), 응답에서 텍스트 꺼내기(정상·잘림·거부 구분).
  - `fetch`, 상한 시간, 중단, HTTP 상태의 오류 변환, 텍스트의 JSON 파싱, zod 검증, 선언 정리는 `service.ts`에 한 번만 둔다.
  - 요청은 활성 회사 1곳에만 보낸다. 실패해도 다른 회사로 보내지 않는다.
  - 외부 SDK 없이 내장 `fetch`를 쓰고 `redirect: 'error'`로 키가 다른 호스트에 전달되지 않게 한다.
  - 정상 종료 표시(Anthropic `end_turn`, Google·OpenAI `completed`)가 있을 때만 텍스트를 파싱한다.
- **FR-10 (결과 정리)**: 데몬은 LLM 선언마다 FR-4를 적용해 위반 선언만 버리고 `droppedCount`로 알린다. `parentAllowed: false`인데 온 `parent` 패치, `childCount: 0`인데 온 `children` 패치는 버린다. 같은 `target`은 하나로 합치고 남은 선언이 0건이면 `no-applicable-declarations`로 실패한다.

### embed
- **FR-11 (자동 실행)**: 입력이 멈추고 `700ms`(허용 범위 `600~800ms`)가 지나면 로컬 파서를 실행해 해석된 선언을 자동 적용한다(D-01·D-04). Enter와 "미리보기 적용" 버튼은 디바운스를 건너뛰고 즉시 실행한다. IME 조합 중에도 입력마다 디바운스를 새로 시작하고, `700ms` 동안 입력이 없으면 조합 상태여도 현재 값으로 실행한다. 값이 바뀌지 않은 조합 종료로는 다시 실행하지 않고, 조합 중 Enter는 무시한다. 입력이 비면 활성 미리보기와 요청을 해제한다.
- **FR-12 (LLM 호출 조건)**: 아래를 모두 만족할 때만 호출한다.
  1. `deferredToAgent: true`인 `failure`가 1건 이상이다. `false`(안전 거부·잘못된 값)만 있으면 호출하지 않는다.
  2. 1을 만족하는 항목 중 의사 상태 표현(`STATE_MODIFIER_KEYWORDS`, `packages/embed/lib/style-request/dictionary.ts:74`)이 아닌 것이 1건 이상이다.
  3. 상태 조회가 `configured: true`다. 결과를 보관하지 않고 자동 실행을 포함해 생성 직전마다 조회하므로 키 등록과 회사 변경이 다음 실행부터 반영된다. 1·2를 만족하지 않으면 조회하지 않는다.
  4. 대상 요소가 정확히 1개로 해석된다(`detached`·`ambiguous`면 호출 안 함).
- **FR-13 (컨텍스트 수집) (D-08)**: 대상 요소의 `self`, `parent`, 최대 12개 `children`에 대해 태그명, 크기, allowlist 중 레이아웃 관련 computed style만 수집한다. 화면 텍스트, `id`, `class`, 속성값, URL, 소스 경로는 수집하지 않는다. FR-4 값 규칙을 통과하지 못하는 computed 값도 제외한다.
- **FR-14 (순번과 중단)**: 요청마다 증가하는 순번을 부여한다. 재입력, 취소, 확정, 선택 변경, 전송, 언마운트 시 진행 중 요청을 `AbortController`로 중단한다. 순번이 최신이 아니거나 중단된 응답은 화면과 상태를 바꾸지 않는다. `signal`은 어댑터 → 런타임 → 인증 클라이언트 → `fetch`까지 전달하며, `401` 후 재시도 전에도 중단 여부를 확인한다. 공용 토큰 갱신 요청은 중단하지 않는다.
- **FR-15 (결과 합치기)**: 로컬 선언을 먼저 적용하고, LLM 응답이 오면 LLM `self` → 로컬 `self` 순으로 적용해 같은 속성은 로컬 값이 이기게 한다. `parent`·`children` 선언을 함께 적용한다. 한 번의 동기 작업으로 원복·재적용해 중간 상태를 그리지 않는다.
- **FR-16 (다중 요소 적용)**: embed는 적용 직전 LLM 선언에 FR-4를 다시 적용한다. `parent`가 없거나 `html`·`body`이면 `parent` 패치를 거부한다. `children`은 직계 요소만 대상으로 하고 `SCRIPT`·`STYLE`과 CSSPicker 자체 요소를 제외하며, 앞에서부터 최대 `50`개(`MAX_PREVIEW_SELECTOR_MATCHES`)에 적용하고 초과분 수를 알린다. DOM 노드는 추가·삭제하지 않는다. 로컬 선언의 기존 검증 규칙은 유지한다.
- **FR-17 (스냅샷과 원복)**: 적용 전에 모든 대상 요소의 `style.cssText`, `style` 속성 유무, 선언 목록(속성·값·우선순위)을 저장한다. 해제 시 §7-1 절차로 원복한다. 적용 중 예외가 나면 이미 바꾼 요소를 모두 원복하고 실패로 보고한다. 문서당 활성 미리보기는 1건을 유지한다.
- **FR-18 (상태 표시와 폴백)**: 생성 중 표시(활성 회사 이름 포함)와 취소를 제공하고, 생성 중에도 로컬 결과는 유지한다. 미설정·시간 초과·호출 제한·상위 오류·거부·적용할 선언 없음은 구분된 문구로 알리며 로컬 결과를 지우지 않는다. 미설정 안내에는 등록 명령을 포함한다. 오류로 자동 재시도하지 않는다.
- **FR-19 (확정) (D-09)**: "확정" 시 로컬·LLM의 `self` 선언만 `edits`에 합친다(`packages/embed/embed/InspectorPanel.tsx:191-201` 경로). `parent`·`children` 선언은 저장하지 않고, 이미 항목에 있는 자연어 요청(`styleRequest`)으로 에이전트에 전달됨을 안내한다. `self` 선언이 없고 `parent`·`children`만 있어도 확정할 수 있으며 이때 `edits`는 바뀌지 않는다. 여러 번 확정하면 나중에 확정한 속성을 `edits`와 전송 순서의 뒤에 둔다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (응답 시간)**: `0.5~1.5초` 응답은 intent의 목표치이며 **측정된 적이 없다**. 합격 조건으로 쓰지 않고, 상한(데몬 `8초`, embed `10초`)만 보장한다. JSON 스키마를 처음 쓰는 요청은 문법 컴파일 때문에 더 느릴 수 있다. 실제 키로 잰 수치가 있으면 회사별 참고값으로만 남긴다.
- **NFR-2 (비밀 보호)**: API 키는 `llm-config.json`과 해당 회사로 보내는 요청 헤더에만 존재한다. 응답·로그·오류·stdout·커밋·E2E 산출물에 남기지 않는다. 키를 읽는 즉시 `logger.addSecret`에 등록하고, 상위 오류 본문은 클라이언트와 로그에 그대로 전달하지 않는다. 에이전트 실행기의 마스킹 목록(`packages/daemon/src/server.ts:317`)에도 등록된 모든 회사의 키를 포함한다. 자식 환경변수 제거 대상은 기존처럼 페어링 토큰만이다.
- **NFR-3 (네트워크 경계)**: 데몬은 `127.0.0.1`에만 바인딩한다. 외부 호출은 사용자가 요청한 미리보기 생성에만 발생한다. 키가 없으면 외부 호출은 0건이다.
- **NFR-4 (의존성)**: 의존 방향 `packages/shared` ← `daemon`·`mcp-server`·`embed`를 지킨다. `shared`는 `zod` 외 런타임 의존성을 추가하지 않고 `embed`는 Node 내장 모듈을 import하지 않는다. LLM SDK를 추가하지 않으므로 `THIRD_PARTY_NOTICES.md` 변경은 없다.
- **NFR-5 (번들)**: `packages/embed/dist/inspector.iife.js`는 현재 `568,041`바이트, 상한 `583,680`바이트(`570 * 1024`), 여유 `15,639`바이트다. 상한은 올리지 않는 것을 목표로 하고, 넘으면 구현을 멈추고 보고한다. CLI 사본 상한은 `600 KiB`, `bin.js`는 `500 KiB`다.
- **NFR-6 (코드 규약)**: `enum`·`namespace` 금지, `import type`, Node 대상 패키지의 `.js` 확장자, named export를 지킨다. 요청 경로에서 동기 fs, `innerHTML`, `process.cwd()`를 쓰지 않는다(`scripts/verify-invariants.mjs`).
- **NFR-7 (런타임)**: Node `>=22.12`에서 동작한다. Windows에서는 ACL 실패 시 기존과 같이 경고 후 계속한다.
- **NFR-8 (접근성)**: 생성 중·성공·실패는 기존 `aria-live="polite"` 영역(`packages/embed/components/StyleRequestInput.tsx:134`)에서 알린다. 디바운스마다 같은 문구를 반복해 알리지 않는다.
- **NFR-9 (파일 규칙)**: UTF-8 No BOM, LF, 파일 끝 개행, 2-space.

## 6. 인터페이스 · 데이터 스키마
> **[확정]** 은 intent 결정이나 코드 제약에서 나온 것, **[초안]** 은 명세 단계에서 정한 이름·수치로 CORE §6.1.16 작성 때 조정할 수 있다.

### 6.1 상수 (`packages/shared/src/constants.ts`) [초안]
```typescript
export const LLM_CONFIG_FILE_NAME = 'llm-config.json' as const;
export const STYLE_PREVIEW_UPSTREAM_TIMEOUT_MS = 8_000 as const;
export const STYLE_PREVIEW_CLIENT_TIMEOUT_MS = 10_000 as const;
export const STYLE_PREVIEW_MAX_CONCURRENT = 2 as const;
export const STYLE_PREVIEW_MAX_PER_MINUTE = 20 as const;
export const MAX_STYLE_PREVIEW_CONTEXT_CHILDREN = 12 as const;
export const MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH = 20 as const;
export const MAX_STYLE_PREVIEW_VALUE_LENGTH = 200 as const;
```
- 디바운스 `700ms`는 embed 전용 상수로 둔다.

### 6.2 스키마 (`packages/shared/src/schemas/style-preview.ts`) [초안, `target` 3종은 확정(D-03)]
```typescript
export const STYLE_PREVIEW_PATCH_TARGETS = ['self', 'parent', 'children'] as const;

export const LLM_PROVIDER_IDS = ['anthropic', 'google', 'openai'] as const; // [확정: D-06]

export const StylePreviewPatchSchema = z.object({
  target: z.enum(STYLE_PREVIEW_PATCH_TARGETS),
  declarations: z.array(PreviewDeclarationSchema).min(1).max(MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH),
}).strict();

const StylePreviewElementContextSchema = z.object({
  tagName: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  styles: z.record(z.enum(STYLE_PREVIEW_CONTEXT_PROPERTIES), z.string().max(MAX_STYLE_PREVIEW_VALUE_LENGTH)),
}).strict();

export const PostStylePreviewGenerateRequestSchema = z.object({
  request: z.string().trim().min(1).max(STYLE_REQUEST_MAX_LENGTH), // 500
  appliedDeclarations: z.array(PreviewDeclarationSchema).max(MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH), // 로컬 파서 결과
  context: z.object({
    viewport: z.object({ width: z.number().positive(), height: z.number().positive() }).strict(),
    self: StylePreviewElementContextSchema,
    parent: StylePreviewElementContextSchema.nullable(),
    parentAllowed: z.boolean(),               // html·body·부재면 false
    childCount: z.number().int().nonnegative(),
    children: z.array(StylePreviewElementContextSchema).max(MAX_STYLE_PREVIEW_CONTEXT_CHILDREN),
  }).strict(),
}).strict();

export const PostStylePreviewGenerateResponseSchema = z.object({
  patches: z.array(StylePreviewPatchSchema).min(1).max(3), // target 중복 없음
  droppedCount: z.number().int().nonnegative(),
}).strict();

export const GetStylePreviewConfigResponseSchema = z.object({
  configured: z.boolean(),
  provider: z.enum(LLM_PROVIDER_IDS).nullable(), // 활성 회사
  model: z.string().nullable(),                  // 활성 회사의 고정 모델
}).strict();

export const STYLE_PREVIEW_ERROR_CODES = [
  'llm-not-configured', 'upstream-auth-failed', 'upstream-rate-limited',
  'upstream-timeout', 'upstream-error', 'invalid-model-output', 'model-refused', 'no-applicable-declarations',
] as const;
export const StylePreviewErrorSchema = z.object({ error: z.enum(STYLE_PREVIEW_ERROR_CODES) }).strict();
```
- `STYLE_PREVIEW_CONTEXT_PROPERTIES`는 컨텍스트로 보낼 레이아웃 속성의 부분집합(allowlist에 포함)이다. `z.record`에 일부 키만 와도 통과해야 하므로 구현 시 zod 4의 부분 레코드(`z.partialRecord`)를 사용하고 테스트로 확인한다.
- `llm-config.json`: `{ activeProvider: LlmProviderId | null, providers: { anthropic?, google?, openai? } }`, 회사별 값은 `{ apiKey, consentedAt }`. 모델은 어댑터의 상수이며 파일에 저장하지 않는다. 이 파일 스키마는 키를 담으므로 `daemon` 내부에만 두고 `shared`에서 export하지 않는다.

### 6.3 속성 allowlist (`packages/shared/src/style-preview-safety.ts`) [초안]
- 로컬 17종: `background-color`, `color`, `border-color`, `border-radius`, `padding`, `margin`, `width`, `height`, `border`, `border-width`, `border-style`, `font-size`, `font-weight`, `text-align`, `box-shadow`, `opacity`, `display`.
- 추가 속성:
  - 그리드: `grid-template-columns`, `grid-template-rows`, `grid-auto-flow`, `grid-auto-columns`, `grid-auto-rows`, `grid-column`, `grid-row`
  - 플렉스·정렬: `flex`, `flex-direction`, `flex-wrap`, `flex-grow`, `flex-shrink`, `flex-basis`, `order`, `justify-content`, `justify-items`, `justify-self`, `align-content`, `align-items`, `align-self`, `place-content`, `place-items`, `place-self`, `gap`, `row-gap`, `column-gap`
  - 크기·간격: `min-width`, `max-width`, `min-height`, `max-height`, `box-sizing`, `aspect-ratio`, `padding-top|right|bottom|left`, `margin-top|right|bottom|left`
  - 글자: `line-height`, `letter-spacing`, `white-space`

### 6.4 HTTP [경로·권한은 명세 단계 가정, §9]
| 메서드·경로 | 요청 | 응답 | 비고 |
| :--- | :--- | :--- | :--- |
| `POST /style-previews/generate` | `PostStylePreviewGenerateRequest` | `200 PostStylePreviewGenerateResponse` | extension 전용. 저장·WS 없음 |
| `GET /style-previews/config` | 없음 | `200 GetStylePreviewConfigResponse` | extension 전용. 키 값·키 일부·파일 경로 미포함 |

| 상황 | 상태 | 본문 |
| :--- | :--- | :--- |
| 본문 초과·JSON·스키마 오류 | `400` | `invalid-request` |
| 페어링 토큰 오류 | `401` | 기존 `unauthorized` |
| MCP 클라이언트 | `403` | 기존 `forbidden` |
| 키 미설정·활성 회사 없음 | `409` | `llm-not-configured` |
| 적용할 선언 0건 | `422` | `no-applicable-declarations` |
| 모델이 응답을 거부 | `422` | `model-refused` |
| 동시·분당 상한 | `429` | `too-many-requests`, 사유 `concurrency-limit` 또는 신규 `rate-limit` |
| 상위 인증 실패(401·403) | `502` | `upstream-auth-failed` |
| 상위 호출 제한(429) | `502` | `upstream-rate-limited` |
| 상위 5xx·네트워크·기타 4xx | `502` | `upstream-error` |
| 출력 잘림·텍스트 없음·JSON·스키마 불일치 | `502` | `invalid-model-output` |
| `8초` 초과 | `504` | `upstream-timeout` |

- `TOO_MANY_REQUESTS_REASONS`에 `rate-limit`을 추가한다. 기존 두 값의 의미는 바꾸지 않는다.

### 6.5 프로바이더 어댑터 (`packages/daemon/src/style-preview/`) [회사 3곳 확정(D-06), 인터페이스 초안]
```typescript
export type LlmRequestInput = {
  readonly apiKey: string;
  readonly system: string;
  readonly user: string;                       // 요청 문장 + 컨텍스트 JSON
  readonly jsonSchema: Readonly<Record<string, unknown>>;
  readonly maxOutputTokens: number;
};
export type LlmHttpRequest = {
  readonly path: string;                       // baseUrl 뒤에 붙는 경로
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Readonly<Record<string, unknown>>;
};
export type LlmTextResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly code: 'invalid-model-output' | 'model-refused' };
export type LlmProviderAdapter = {
  readonly id: LlmProviderId;
  readonly displayName: string;                // 고지·상태 문구용
  readonly model: string;
  readonly baseUrl: string;
  buildRequest(input: LlmRequestInput): LlmHttpRequest;
  extractText(payload: unknown): LlmTextResult;
};
```
- `service.ts`가 `POST`, `content-type: application/json`, `redirect: 'error'`, `signal`을 공통으로 붙인다. 출력 토큰 상한은 `2,048`로 시작한다(초안).
- `DaemonDeps`에 `llmFetch`를 추가한다(기본 내장 `fetch`). 시간 초과와 연결 종료는 `service.ts`의 `AbortController` 하나로 중단하고, 먼저 발생한 원인(`timeout`·`client`)을 변수에 기록해 구분한다.
- **E2E용 상위 주소**: `CSSPICKER_LLM_BASE_URL`은 세 회사의 `baseUrl`을 함께 대체한다. `http`이고 호스트가 `127.0.0.1`·`localhost`·`[::1]`일 때만 허용하고, 그 외 값은 데몬 기동 오류(`DaemonConfigError`)로 처리한다.

#### 회사별 요청·응답 (공식 문서 조회 2026-12-24, 실제 키 호출은 미수행)
| 항목 | Anthropic | Google | OpenAI |
| :--- | :--- | :--- | :--- |
| 모델 | `claude-haiku-5-5` | `gemini-3.5-flash-lite`(안정판, 종료일 미공지) | `gpt-6-luna`(`gpt-5-mini`는 종료됨) |
| 주소 | `POST https://api.anthropic.com/v1/messages` | `POST https://generativelanguage.googleapis.com/v1beta/interactions` | `POST https://api.openai.com/v1/responses` |
| 인증 헤더 | `Authorization` 헤더에 `Bearer <key>`(문서 기본). legacy `x-api-key`와 함께 보내지 않음 | `x-goog-api-key` | `Authorization` 헤더에 `Bearer <key>` |
| 추가 헤더 | `anthropic-version: 2026-10-21` | `Api-Revision: 2026-05-20`(문서 예제에 있음, **필수 여부 미확인**, 넣는다) | 없음 |
| 지시문·입력 | `system`, `messages` | `system_instruction`(문자열), `input`(문자열) | `input`의 `system`·`user` 역할(문서 예제로 확인된 방식) |
| 출력 상한 | `max_tokens`(필수) | `generation_config.max_output_tokens` | `max_output_tokens`(추론 토큰 포함) |
| 추론 최소화 | `thinking: { type: 'disabled' }`(effort `high` 이하에서 허용), `output_config.effort: 'low'` | `generation_config.thinking_level: 'minimal'` | `reasoning: { effort: 'none' }` |
| JSON 형식 | `output_config.format` = `{ type: 'json_schema', schema }` | `response_format` = `{ type: 'text', mime_type: 'application/json', schema }` | `text.format` = `{ type: 'json_schema', name, schema, strict: true }` |
| 저장 안 함 | 해당 설정 없음(조사 범위에서 확인된 것 없음) | `store: false`(기본 `true`로 저장됨) | `store: false`(기본 30일 저장) |
| 보내지 않을 것 | `temperature`, `top_p`, `top_k` | 없음 | 없음 |
| 텍스트 위치 | `content[]` 중 `type: 'text'`의 `text` | `steps[]` 중 `type: 'model_output'` → `content[]` 중 `type: 'text'`의 `text` | `output[]` 중 `type: 'message'` → `content[]` 중 `type: 'output_text'`의 `text` |
| 정상 | `stop_reason: 'end_turn'` | `status: 'completed'` | `status: 'completed'` |
| 잘림 → `invalid-model-output` | `stop_reason: 'max_tokens'` 등 그 외 값 | `status: 'incomplete'` 등 그 외 값 | `status: 'incomplete'`(`incomplete_details.reason`, 예: `max_output_tokens`·필터) |
| 거부 → `model-refused` | `stop_reason: 'refusal'` | **차단 표시 미확인**. `completed`인데 텍스트가 없으면 `invalid-model-output` | `content[]`의 `type: 'refusal'` |

- **Anthropic 키 범위**: 조직 범위 키는 `anthropic-workspace-id` 헤더가 없으면 `400`이므로 1차에서는 워크스페이스 범위 키만 지원한다.
- **Google 미확인**: `generation_config` 안의 `max_output_tokens`·`thinking_level` 위치는 참조 문서의 순서로 추론했고 원문 예제는 확인하지 못했다.
- **표기 주의**: 위 `Authorization` 헤더는 외부 LLM 회사 호출에만 쓴다. CSSPicker 데몬 인증은 기존대로 `X-CSSPicker-Token` 단일 헤더다. 문서 검사(`scripts/verify-docs.mjs` 규칙 2)가 콜론으로 이어 쓴 표기를 데몬 인증의 금지 패턴으로 보므로 표기를 나눠 적었다.
- **공통 JSON 스키마**: 세 회사의 교집합만 쓴다. `object`·`array`·`string`·`enum`만 사용하고, 모든 필드를 `required`로, 모든 object를 `additionalProperties: false`로 둔다. `anyOf`와 길이·개수·범위 제약은 넣지 않는다. 상한은 응답 수신 후 zod로 검증한다.
```json
{ "type": "object", "additionalProperties": false, "required": ["patches"],
  "properties": { "patches": { "type": "array", "items": {
    "type": "object", "additionalProperties": false, "required": ["target", "declarations"],
    "properties": {
      "target": { "type": "string", "enum": ["self", "parent", "children"] },
      "declarations": { "type": "array", "items": {
        "type": "object", "additionalProperties": false, "required": ["property", "value"],
        "properties": { "property": { "type": "string" }, "value": { "type": "string" } } } } } } } } }
```
- 허용 속성 목록은 지시문으로 알린다. `target`과 속성명은 소문자로 바꾼 뒤 검증한다.
- **출처**:
  - Anthropic: `platform.claude.com/docs/en/` 아래 `models/haiku-5-5/overview`, `manage-claude/api-keys`, `build-with-claude/thinking/reference/configuration`, `build-with-claude/structured-outputs/raw-json-schema`, `build-with-claude/handling-stop-reasons`(거부 표시)
  - Google: `ai.google.dev/gemini-api/docs/` 아래 `models/gemini-3.5-flash-lite`, `structured-output`, `migrate-to-interactions`, 그리고 `ai.google.dev/api/interactions-api`
  - OpenAI: `developers.openai.com/api/docs/` 아래 `models/gpt-6-luna`, `guides/structured-outputs`, `guides/reasoning`, `guides/conversation-state`

### 6.6 embed 메시지와 상태 [초안]
- 신규 메시지 `STYLE_PREVIEW_CONTEXT_REQUEST` / `STYLE_PREVIEW_CONTEXT_RESULT`: `{ changeId, requestSeq }`로 대조하고 결과는 컨텍스트 또는 `detached`·`ambiguous`·`unsupported-target`.
- `INLINE_STYLE_PREVIEW_SET`에 선택 필드 `llmPatches?: StylePreviewPatch[]`, `requestSeq?: number`를 추가한다. 기존 `declarations`는 로컬 선언 그대로 사용한다.
- `INLINE_STYLE_PREVIEW_RESULT`에 선택 필드 `requestSeq?`, `llm?: { self, parent, children, droppedCount, truncatedChildren, parentRejected }`(요소·선언 수)를 추가하고, 미적용 사유(`reason`)에 `nothing-applied`를 추가한다(`unsupported-target`은 기존 값).
- `StyleRequestPreviewState`에 선택 필드 `llm?: { phase: 'generating' | 'applied' | 'failed' | 'not-configured'; provider?; reason?; counts? }`(`provider`는 호출한 회사)를 추가하고 기존 `status` 값은 유지한다.
- 데몬 메시지(`DAEMON_REQUEST`)와 `requestJson`에 선택 `signal?: AbortSignal`을 추가한다. 같은 창 안의 객체 전달이라 직렬화하지 않는다.

### 6.7 처리 순서
1. 입력(IME 조합 중 포함) → `700ms` 대기(Enter·버튼은 즉시) → 이전 요청 중단, 순번 증가.
2. 로컬 파서 → 로컬 선언 적용.
3. FR-12 조건 확인(상태 조회는 매번) → 컨텍스트 수집 → `POST /style-previews/generate`.
4. 데몬: 권한 → 본문 검증 → 활성 회사·키 읽기 → 분당·동시 제한 → 어댑터 요청 생성 → 호출 → 텍스트 추출 → 검증·정리 → 응답.
5. embed: 순번 확인 → 재검증 → 스냅샷 원복 후 재적용(LLM `self` → 로컬 `self`, `parent`, `children`) → 상태 갱신.
6. 취소·재입력·선택 변경·전송·언마운트: 요청 중단 → 스냅샷 원복.

### 6.8 용어
- **1단계/2단계**: 로컬 파서 / 데몬 경유 LLM. **LLM 패치**: `target`과 선언 목록 1건. **원복**: `style.cssText`와 `style` 속성 유무가 적용 전과 같아지는 것.

## 7. 예외 · 엣지 케이스
1. **원복 중 페이지가 `style`을 바꾼 경우**: 적용 직후의 `cssText`를 함께 저장한다. 해제 시 현재 값이 그것과 같으면 원래 `cssText`를 통째로 복원하고, 원래 `style` 속성이 없었으면 속성을 제거한다. 다르면 미리보기로 달라진 longhand만 비교해, 현재 값이 미리보기 값 그대로인 것만 원래 값으로 되돌리고 페이지가 바꾼 값은 유지한다. 이 경우 100% 원복 보장 대상이 아니다.
2. **shorthand 유실**: 원본 `padding-top`에 `padding` 미리보기를 적용하면 현재 속성 단위 복원(`packages/embed/lib/preview/inline-style.ts:173-179`)으로는 원본 longhand가 사라질 수 있다(추론, 미실행). 1의 전체 복원으로 해결하고 회귀 테스트로 확인한다.
3. **분리된 노드**: 현재는 복원하지 않는다(`packages/embed/lib/preview/inline-style.ts:166-168`). 프레임워크가 같은 노드를 다시 붙일 수 있으므로 앞으로는 분리된 노드도 복원한다. 새로 만들어진 노드에는 미리보기 스타일이 없으므로 아무것도 하지 않는다.
4. **CSP**: 복원은 `style.cssText`로 한다. `setAttribute('style', …)`는 엄격한 `style-src`에서 막힐 수 있다. 이 때문에 속성 문자열의 공백·순서 표기는 브라우저 정규화 결과와 다를 수 있고, 브라우저가 버리는 잘못된 원본 선언은 복원 대상이 아니다.
5. **`parent`가 `html`·`body`이거나 없음(Shadow 루트 직계 포함)**: `parentAllowed: false`로 보내고 embed에서도 거부한다. 다른 패치는 적용한다.
6. **자식 50개 초과**: 앞 50개에만 적용하고 초과 수를 표시한다. 컨텍스트에는 12개와 전체 수만 보낸다.
7. **부모 패치의 형제 영향**: 부모에 `display: grid`를 걸면 형제 배치도 바뀐다. 의도된 동작이며 상태 문구에 부모 적용 사실을 표시한다.
8. **부분 성공**: `글자 하얗게, 3*3 배열`처럼 일부만 해석되면 로컬 선언이 먼저 보이고 LLM 결과가 더해진다. LLM이 실패해도 로컬 결과는 남는다.
9. **의사 상태만 남은 요청**(`호버 시 버튼 파랗게`): 현재 `deferredToAgent: true`지만 LLM을 호출하지 않고 기존 에이전트 전달 안내를 유지한다.
10. **늦은 응답**: A 요청 중 B를 입력하면 A는 중단된다. 중단보다 먼저 도착한 A 응답도 순번이 달라 무시한다.
11. **적용 전 대상 변경**: 응답이 온 사이 대상이 `detached`·`ambiguous`가 되면 적용하지 않고 기존 문구로 알린다.
12. **키 등록·삭제·회사 변경 시점**: 진행 중 요청은 시작 때 읽은 회사와 키로 끝난다. 다음 요청부터(자동 실행 포함) 새 설정을 쓰고 새 회사 이름을 표시한다. 삭제한 키도 프로세스가 끝날 때까지 로그 마스킹 대상에 남는다(제거 API 없음).
13. **잘못된 모델 출력**: 잘린 출력, 텍스트 없음, JSON 아님, 스키마 불일치는 일부만 살리지 않고 실패로 처리한다. 스키마는 맞고 일부 선언만 안전 규칙을 어기면 그 선언만 버린다.
14. **페이지 데이터의 지시문**: 화면 텍스트와 속성을 보내지 않아 유입 경로가 없다. 그래도 모델 출력은 신뢰하지 않고 데몬과 embed에서 각각 검증한다.
15. **여러 탭**: 제한은 데몬 전체에 적용된다. 한 탭이 상한을 쓰면 다른 탭도 `429`를 받는다.
16. **데몬 종료·연결 불가**: 네트워크 오류는 `status: 0`으로 온다(`packages/embed/embed/auth-client.ts:193-195`). 사용자가 중단한 경우와 구분해 중단은 문구 없이 끝낸다.
17. **활성 회사 장애**: 다른 회사 키가 있어도 자동으로 넘기지 않는다. 문구로 알리고 사용자가 `llm use`로 바꾼다.
18. **Anthropic 조직 범위 키**: 상위 `400`이 `upstream-error`로 표시된다. 상위 본문을 전달하지 않으므로 등록 고지와 README에서 키 종류를 미리 안내한다.

## 8. 수용 기준 (AC-n)
> LLM이 필요한 기준은 모두 가짜 프로바이더 또는 루프백 가짜 서버로 검증한다. 실제 외부 호출은 0건이다.

- **AC-1 (대표 요청)**: `버튼 왼쪽으로 3*3 배열로 해줘` 입력 후 가짜 응답이 `parent`에 `display: grid`, `grid-template-columns: repeat(3, 1fr)`을 주면 직계 부모에 적용되고, 취소하면 원복된다. DOM 노드 수는 변하지 않는다. (FR-10·15·16·17)
- **AC-2 (로컬만으로 끝나는 요청)**: `글자 하얗고 버튼 파랗고 모서리 각지게`는 LLM 호출 0건으로 `700ms` 뒤 자동 적용된다. (FR-11·12)
- **AC-3 (디바운스·IME)**: 가짜 타이머에서 연속 입력은 마지막 입력 `700ms` 후 1회만 실행된다. Enter·버튼은 즉시 1회 실행되고 남은 타이머로 중복 실행되지 않는다. IME 조합 중에도 마지막 입력 `700ms` 후 1회 실행되고, 값이 같은 조합 종료로 추가 실행되지 않으며, 조합 중 Enter로는 실행되지 않는다. (FR-11)
- **AC-4 (호출 조건)**: `deferredToAgent: false`만 있는 경우, 의사 상태만 남은 경우, 미설정, `detached`·`ambiguous`에서 생성 요청이 0건이다. (FR-12)
- **AC-5 (중단·순서)**: 재입력·취소·확정·선택 변경·전송·언마운트 각각에서 `signal`이 중단되고, 늦게 도착한 이전 응답은 DOM과 상태를 바꾸지 않는다. (FR-14)
- **AC-6 (상위 중단)**: 데몬 직접 연결과 CLI 프록시 경유 모두에서, 본문 전송 후 클라이언트가 연결을 끊으면 가짜 프로바이더의 `signal`이 중단되고 동시 호출 슬롯이 반환된다. (FR-7·8)
- **AC-7 (상한 시간·재시도)**: 응답하지 않는 가짜 프로바이더에 대해 `8초` 상한에서 `504 upstream-timeout`을 반환하고 호출 횟수는 1회다. (FR-7)
- **AC-8 (호출 제한)**: 동시 3번째 요청은 `429 concurrency-limit`, 60초 안 21번째 요청은 `429 rate-limit`이며 둘 다 `Retry-After`를 포함하고 프로바이더를 호출하지 않는다. (FR-7)
- **AC-9 (선언 검증)**: `position:fixed`, `z-index`, `all:unset`, `--x`, 값 안의 `;`, `!important`, 따옴표, 백슬래시, `src(`, `url(`, `-webkit-cross-fade(`, `var(`, `repeat(1000, 1fr)`이 `shared` 검증기에서 거부된다. 로컬 17종은 모두 allowlist에 있다. 데몬과 embed는 위반 선언만 버리고, 모두 위반이면 데몬은 `422`, embed는 미적용이다. (FR-3·4·10·16)
- **AC-10 (원복)**: ① 원본 `style` 없음 ② 원본 longhand + shorthand 미리보기 ③ 원본 `!important` ④ `self`·`parent`·`children` 동시 적용 ⑤ 분리된 노드 — 모두 해제 후 `style.cssText`와 속성 유무가 적용 전과 같다. 페이지가 도중에 바꾼 값은 유지된다. (FR-17)
- **AC-11 (대상 제한)**: `parent`가 `body`면 부모 패치가 적용되지 않는다. 자식 51개면 50개에만 적용되고 초과 1개가 보고된다. 손자 요소는 바뀌지 않는다. (FR-16)
- **AC-12 (병합)**: LLM `self`가 로컬과 같은 속성을 주면 로컬 값이 적용된다. 로컬 `padding`과 LLM `padding-top`이 겹쳐도 로컬 `padding`이 이긴다. (FR-15)
- **AC-13 (키 보호) (D-07)**: 회사별 가짜 키로 저장·성공·상위 401(본문에 키 포함)·손상 파일을 실행했을 때 모든 HTTP 응답, 로그, CLI 출력에 키 문자열이 0건이다. POSIX에서 파일 모드는 `0600`이다. 비TTY `llm set`은 저장 없이 0이 아닌 코드로 끝난다. (FR-5, NFR-2)
- **AC-14 (전송 범위·고지) (D-08)**: 화면 텍스트·`id`·`class`·`href`·`data-*`에 표식 문자열을 넣은 페이지에서 프로바이더로 나가는 본문에 표식이 세 회사 모두 0건이다. 고지에 대상 회사 이름과 회사 자체 보관 정책 안내가 있고, 동의하지 않으면 키가 저장되지 않는다. (FR-6·13)
- **AC-15 (권한)**: 두 라우트 모두 `Origin` 없는 마스터 토큰 요청(MCP)은 `403`, 루프백 `Origin`은 허용한다. CLI 프록시 경유 요청은 FR-8의 루프백 페이지 근거가 있으면 두 라우트 모두 `403`이 아니고, 근거가 없으면(헤더 없음, LAN `Host`·`Origin`) `403`이며, 다른 경로에서 프록시가 보내는 헤더는 이전과 같다. (FR-7·8)
- **AC-16 (폴백)**: 미설정, `422`, `429`, `502`, `504`, 데몬 연결 불가에서 로컬 미리보기가 유지되고 원인별 문구가 표시되며 자동 재요청이 없다. 상위 인증 실패가 재페어링 화면을 띄우지 않는다. (FR-18)
- **AC-17 (확정) (D-09)**: 확정 후 `edits`에 `self` 선언만 있고 `styleRequest` 원문이 유지되며, 전송 항목에 `parent`·`children` 선언이 없다. `parent`만 있는 결과를 확정하면 `edits`가 바뀌지 않는다. (FR-19)
- **AC-18 (외부 호출 0건)**: E2E 데몬 프로세스 환경에 `ANTHROPIC_API_KEY`·`OPENAI_API_KEY`·`GEMINI_API_KEY`·`GOOGLE_API_KEY`가 없고, `CSSPICKER_LLM_BASE_URL`에 비루프백·`https` 주소를 주면 데몬이 기동하지 않는다. (NFR-3)
- **AC-19 (전체 검증)**: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e`가 Exit 0이고 embed 번들이 `583,680`바이트 미만이다. 새 런타임 의존성은 0개다. (NFR-4·5·6)
- **AC-20 (계약 순서)**: CORE §6.1.16과 §6.4.4에 새 스키마·경로·`rate-limit`이 기록되어 있고 `packages/shared` 구현과 일치한다. (FR-1·2)
- **AC-21 (회사별 요청)**: 가짜 `fetch`로 세 어댑터의 주소·헤더·본문이 §6.5 표와 정확히 일치함을 확인한다. Google·OpenAI 본문에 `store: false`가 있고, Anthropic 요청에는 `x-api-key`·`temperature`·`top_p`·`top_k`가 없다. 각 키는 해당 회사의 요청에만 들어간다. (FR-9)
- **AC-22 (회사별 응답)**: 세 어댑터 각각에 대해 정상, 잘림, 텍스트 없음, JSON 아님, 스키마 불일치를 가짜 응답으로 검증한다. 정상만 패치를 돌려주고 나머지는 `invalid-model-output`이다. Anthropic·OpenAI의 거부 응답은 `model-refused`다. (FR-9)
- **AC-23 (회사별 오류 변환)**: 세 회사 각각에서 상위 `400`·`401`·`403`·`429`·`500`·네트워크 오류·시간 초과가 §6.4 표의 코드로 바뀌고, 상위 본문은 응답과 로그에 없다. 실패 후 다른 회사 호출은 0건이다. (FR-7·9)
- **AC-24 (회사 선택)**: 두 회사를 등록하면 마지막 등록 회사가 활성이고 앞선 키는 유지된다. `llm use`로 바꾸면 데몬 재기동 없이 다음 요청부터 바뀐다. 미등록 회사로 `use`하면 실패하고 설정은 그대로다. 활성 회사를 `clear`하면 미설정이 되고 다른 회사로 전환되지 않는다. (FR-5)

## 9. 가정과 리스크
### 확정 결정 (intent D-01 ~ D-09)
- **D-01**: 2단계 하이브리드(1단계 로컬 규칙 파서 0ms 즉시 적용 + 2단계 데몬 경유 경량 API LLM 비동기). 근거: 단순 스타일의 즉각 반응과 복합 자연어의 범용성, 규칙 폭발 방지. 폐기 대안: 로컬 단독 확장, 미리보기 전체 LLM 통합.
- **D-02**: `packages/daemon`이 경량 API 모델(Flash-Lite·Haiku·mini 등 사용자 API 키 설정)을 직접 호출하고 키 미설정 시 로컬 파서로 폴백. 근거: `0.5~1.5초` 응답과 JSON 스키마 강제. 폐기 대안: 기존 코딩 에이전트 CLI 재사용(3~10초 부팅 지연), 로컬 LLM(Ollama) 전용.
- **D-03**: 적용 범위는 `self` + 직계 `parent`/`children`의 CSS 선언, DOM 추가·삭제 금지, 취소 시 원복. 폐기 대안: 단일 선택 요소만 허용, 페이지 전체 CSS 룰 주입.
- **D-04**: 미해석 시 `600~800ms` 디바운스 자동 호출 + 재입력 시 `Abort`. 근거: 단순 스타일은 API 비용 `0`. 폐기 대안: 수동 "AI 미리보기" 버튼 전용, Enter 키 트리거(기존 제출 UX 충돌).
- **D-05**: 그룹 1/2(`INT-20261224-123629`)와 분리. 폐기 대안: 1개 대형 intent 통합.
- **D-06**(사용자 결정 2026-12-24): Anthropic·Google·OpenAI 3개를 1차부터 동시 지원. 근거: 보유한 키의 회사와 관계없이 사용 가능. 폐기 대안: 1개 회사만 우선 구현.
- **D-07**(사용자 결정 2026-12-24): API 키는 터미널 명령으로 입력해 파일 저장. 근거: 패널 입력값은 같은 페이지 스크립트가 읽을 수 있음. 폐기 대안: 패널 입력란, 환경변수만 사용.
- **D-08**(사용자 결정 2026-12-24): 키 등록 때 고지·동의, 요청 문장·구조·스타일만 전송. 근거: 화면 텍스트에 개인정보가 섞일 수 있음. 폐기 대안: 패널 켜기 스위치 추가, 화면 텍스트까지 전송.
- **D-09**(사용자 결정 2026-12-24): 확정 시 `self` 선언만 `edits`에 저장하고 `parent`·`children`은 원문 요청으로 전달. 근거: 기존 변경 요청 계약 유지. 폐기 대안: `parent`·`children` 선언도 계약에 포함.

### 명세 단계 가정 (intent에 없어 근거와 함께 정한 기본값)
| # | 가정 | 근거 |
| :--- | :--- | :--- |
| A-1 | `/previews`와 별도 경로를 쓰고 저장·WS 방송을 하지 않는다 | `POST /previews`는 MCP 전용이고(`packages/daemon/src/routes/previews.ts:87-90`) 저장 시 WS를 보낸다(`packages/daemon/src/preview-store.ts:88-95`) |
| A-2 | 검증을 데몬과 embed 양쪽에서 하고 규칙은 `shared` 한 곳에 둔다 | §3.3-1. 두 패키지가 서로 import할 수 없음 |
| A-3 | 위반 선언만 버린다. 로컬 선언의 "1건 거부 시 전체 거부"는 유지 | 모델 출력 일부 오류로 전체를 버리면 성공률이 낮아짐 |
| A-4 | 함수는 금지 목록이 아니라 허용 목록으로 제한하고 `var()`는 1차에서 제외 | 새 리소스 함수 누락 방지. 페이지 변수 값을 알 수 없음 |
| A-5 | 자식 상한 50, 루트 태그 차단 | 기존 선례 `packages/embed/lib/preview/targets.ts:161-220` |
| A-6 | 디바운스 시 로컬 결과도 자동 적용한다(현재는 Enter·버튼에서만 실행, `packages/embed/components/StyleRequestInput.tsx:75-91`·`:96-105`) | D-01의 즉시 적용, D-04의 "추가 클릭 없이". `0ms`는 파서 실행이 동기라는 뜻이며 입력 멈춤 대기는 별도 |
| A-7 | 상한 `8초`, 재시도 0회, 동시 2, 분당 20 | 루프백 페이지의 비용 남용 제한(§3.3-5). 수치는 상수로 조정 가능 |
| A-8 | 상태 조회도 extension 전용이며 `GET /agents`와 분리 | `GET /agents`는 MCP도 읽음(`packages/daemon/src/routes/agents.ts:24-44`) |
| A-9 | CLI 프록시 수정을 범위에 포함 | §3.3-2·3. 없으면 `npx csspicker` 사용자에게 기능이 동작하지 않고 중단도 전달되지 않음 |
| A-10 | 활성 회사는 1개이며 장애·삭제 시 자동 전환하지 않는다 | 동의가 회사별이고, 자동 전환은 사용자가 모르는 회사로 데이터를 보낼 수 있음 |
| A-11 | 모델은 회사별 상수로 고정한다 | 1차 범위 최소화. 모델마다 추론·스키마 옵션 허용값이 달라 임의 모델은 검증할 수 없음 |

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 외부 전송·비용은 이 프로젝트에 선례가 없는 동작 | 높음 | 키 등록 전에는 호출 0건, 고지·동의, 전송 항목 최소화, 호출 제한 |
| R-2 | CLI 프록시 경유에서 기존 extension 전용 라우트(`packages/daemon/src/routes/previews.ts:161`, `agents.ts:50`, `runs.ts:28`·`:63`)도 같은 이유로 `403`일 것으로 보임(코드 판독, 미실행) | 중간 | 이번에는 새 경로만 처리하고 별도 intent로 보고 |
| R-3 | 같은 페이지나 다른 루프백 페이지의 스크립트가 상한 안에서 생성 라우트를 호출. 같은 PC의 프로그램이나, 개발 서버를 LAN에 공개한 경우 LAN 기기도 헤더를 위조해 CLI 프록시로 호출할 수 있음 | 중간 | 분당·동시 제한, FR-8의 루프백 페이지 근거 확인. 헤더는 비브라우저 프로그램이 위조할 수 있어 완전 차단은 불가하며 README §9에 명시 |
| R-4 | 번들 여유 `15,639`바이트 | 중간 | embed 변경 Step마다 크기 측정, 초과 시 보고 |
| R-5 | 목표 `0.5~1.5초` 미달 | 중간 | 로컬 결과 선적용, 생성 중 표시, 취소 |
| R-6 | 프로바이더 API·모델 변경 | 중간 | 회사별 어댑터 파일에 격리 |
| R-7 | 같은 파일을 고치는 planned intent 7건(`INT-20261224-125447`, `125448`, `125449`, `130819`, `130820`, `130821`, `130822`) | 중간 | 착수 직전 최신 코드로 라인 재확인, 먼저 완료된 쪽 기준으로 병합 |
| R-8 | 자동 적용으로 입력 도중 미완성 문장이 미리보기됨 | 낮음 | 디바운스·취소·원복. 문구 반복 알림 억제 |
| R-9 | **실호출 검증 미수행**: 실제 키로 호출해 본 적이 없어 세 회사 모두 문서와 실제 동작이 다를 수 있다. 특히 Google의 `generation_config` 위치·`Api-Revision`·차단 표시는 미확인 | 높음 | 키 보유 사용자의 수동 확인 필요. 확인 전에는 "실호출 미검증"으로 보고. 실패해도 로컬 결과로 폴백 |

### 환경·재현
- 원문 기록: 기존 소스(`packages/embed/lib/style-request/dictionary.ts:153-270`)에는 `빨갛게`·`각지게`가 반영돼 있으나 번들(`packages/embed/dist/inspector.iife.js`, `packages/cli/dist/inspector.iife.js`)이 구버전 상태였고, 최신 소스에서도 연결어미(`-고`)·요소명 단독(`버튼`)·정성 프리셋(`둥글게`)·복합 레이아웃(`"버튼 왼쪽으로 3*3 배열로 해줘"`)이 미리보기에 적용되지 않음.
- 현재(`4152764`): 복합 레이아웃만 미해석으로 남아 있다. `dist`는 git 비추적이라 화면 반영에는 전체 `pnpm build`가 필요하다.

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8, NFR-1 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3.1·§3.2 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-09:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | §6.8·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음), `- D-06:` ~ `- D-09:` | §6.5 미확인 표시·§9 가정·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1, 계약 §6.2·키 보관 FR-5·어댑터 §6.5·원복 FR-17·§7-1 | §3·§6 | 기록 |

- **새 세션 모의 독해**: 통과. 미해결 질문이 없고 세 회사의 요청·응답 형식이 §6.5에 있어, 이 두 문서만으로 Step 1부터 실행할 수 있다. 실제 키 호출 확인만 사용자에게 남는다.

## 10. 미해결 질문 (Open questions)
- [x] **Q-1. 1차로 지원할 LLM 회사 범위는?** → 답변: B) 3개 회사(Anthropic·Google·OpenAI) 동시 구현 (2026-12-24)
  - A) 어댑터 구조는 갖추고 1개 회사만 구현 (질의 당시 권장). 보유한 API 키 기준으로 Anthropic·Google·OpenAI 중 하나를 함께 골라 주세요.
  - B) 3개 회사 동시 구현.
  - 영향: A는 가장 빨리 검증할 수 있다. B는 어댑터·테스트가 3배로 늘고 세 회사의 문서를 모두 확인해야 한다(확인 결과는 §6.5).
- [x] **Q-2. API 키를 어디서 입력할까?** → 답변: A) 터미널 명령으로 입력해 파일에 저장 (2026-12-24)
  - A) 터미널 명령으로 입력해 파일에 저장 (질의 당시 권장). 패널은 같은 페이지 스크립트가 입력값을 읽을 수 있는 구조라 키 입력에 적합하지 않다(`packages/embed/embed/embed-app.tsx:84`).
  - B) 패널 입력란.
  - C) 환경변수만 사용.
  - 영향: B는 편하지만 키 노출 위험이 있고 저장 라우트와 화면이 추가된다. C는 저장 코드가 없어지지만 데몬을 실행할 때마다 설정해야 하고, 실행되는 에이전트에 키가 상속되지 않게 막아야 한다.
- [x] **Q-3. 외부로 보내는 정보와 동의 방식은?** → 답변: A) 키 등록 때 고지·동의, 요청 문장·구조·스타일만 전송 (2026-12-24)
  - A) 키 등록 때 고지하고 동의를 받는다. 요청 문장·구조·스타일 수치만 보내고 화면 텍스트·URL·속성값은 제외 (질의 당시 권장).
  - B) A에 더해 패널에도 켜기 스위치를 둔다.
  - C) 화면 텍스트까지 보낸다.
  - 영향: B는 설정 저장과 화면이 늘지만 끄고 켜기 쉽다. C는 해석 정확도가 오를 수 있으나 화면의 개인정보가 전송될 수 있고 페이지 문구가 모델에 영향을 줄 수 있다.
- [x] **Q-4. "확정"을 누르면 부모·자식 요소의 변경은 어떻게 할까?** → 답변: A) 선택 요소의 선언만 저장, 부모·자식 변경은 원문 요청으로 에이전트에 전달 (2026-12-24)
  - A) 선택 요소의 선언만 저장하고, 부모·자식 변경은 원문 요청으로 에이전트에 전달 (질의 당시 권장).
  - B) 부모·자식 선언도 변경 요청 데이터에 포함.
  - 영향: A는 기존 변경 요청 계약을 그대로 쓰지만, 에이전트가 미리보기와 다르게 구현할 수 있다. B는 미리보기와 결과가 더 가깝지만 `PendingChange` 계약, MCP 응답, 큐 화면, 부모·자식의 소스 위치 탐색까지 바뀐다.
