# Plan: 경량 LLM 기반 2단계 비동기 복합·레이아웃 CSS 미리보기
- Intent: [INT-20261224-123630](intent.md) | Tier: 3 | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T16:03:18+09:00
- Spec: [spec.md](spec.md)

> spec §10의 질문 4건은 모두 확정되었고(intent D-06 ~ D-09) 이 계획은 그 결정을 따른다. CORE는 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`다.

## 1. Tier 산정
- **선정 등급**: **Tier 3 (Strict)**
- **근거**:
  - `shared`·`daemon`·`cli`·`embed` 4개 패키지와 CORE 공유 계약을 함께 바꾼다.
  - 새 HTTP 경로·오류 코드·`429` 사유를 추가하는 공개 계약 변경이다.
  - 회사 3곳의 API 키 저장과 첫 외부 인터넷 호출이 들어간다.
  - 페이지 DOM 스타일을 여러 요소에 적용하고 원복하므로 브라우저 검증이 필요하다.

## 2. 실행 순서 (Steps)
- **공통**: 착수 직전 `git log`와 spec §3 라인을 다시 확인한다. Step은 순서대로 진행하고, 검증이 Exit 0일 때 다음으로 넘어간다. 롤백은 해당 Step의 변경 파일만 되돌리고 신규 파일은 삭제한다. `packages/shared`를 되돌리면 이후 Step도 되돌린다.
- **원 요구 기준 예문**: `버튼 왼쪽으로 3*3 배열로 해줘`, `글자 하얗고 버튼 파랗고 모서리 각지게`.

### Step 1. CORE 공유 계약 선행 갱신
- **변경 파일**: CORE
- **작업**: §6.1.15 뒤에 §6.1.16(스타일 미리보기 생성 스키마·상수·검증 규칙·오류 코드)을 추가한다. §6.4.4 표에 `POST /style-previews/generate`, `GET /style-previews/config`를 넣고, 토큰 인증 라우트 목록에 `/style-previews*`, 429 사유에 `rate-limit`과 대상 라우트를 추가한다. CLI 프록시의 `Origin` 설정 예외도 기록한다.
- **검증**: `pnpm lint:docs`, spec §6과 수동 대조
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`
- **충족**: FR-1, AC-20

### Step 2. `shared` 스키마·검증기
- **변경 파일**: 신규 `packages/shared/src/schemas/style-preview.ts`, `packages/shared/src/style-preview-safety.ts`와 각 `*.test.ts`; 수정 `packages/shared/src/constants.ts`, `packages/shared/src/schemas/http.ts:251-257`, `packages/shared/src/index.ts`
- **작업**: spec §6.1~§6.3을 구현하고(`LLM_PROVIDER_IDS`는 `anthropic`·`google`·`openai`) `index.ts`에 명시적으로 재수출한다. 검증기는 기존 `validateSafePreviewDeclaration`을 호출하며 `css-safety.ts`는 바꾸지 않는다. AC-9의 우회 입력을 표 형식 테스트로 작성한다.
- **검증**: `pnpm --filter @csspicker/shared test`, `pnpm test`, `pnpm typecheck`, `pnpm lint:invariants`
- **롤백**: 수정 3개 파일 `git checkout --`, 신규 파일 삭제
- **충족**: FR-2·3·4, AC-9

### Step 3. 데몬 키 저장과 `llm` 서브커맨드
- **변경 파일**: 신규 `packages/daemon/src/style-preview/llm-config-store.ts`, `packages/daemon/src/llm-cli.ts`와 테스트; 수정 `packages/daemon/src/bin.ts:13-22`·`:80-95`, `packages/daemon/src/bin.test.ts`
- **작업**: `agent-config-store.ts`와 같은 원자 기록·ACL 방식을 쓰되, 데몬은 요청마다 비동기로 읽는다. 읽은 키는 즉시 `addSecret`에 등록한다. 회사별 키와 활성 회사 1개를 저장하며 `set`·`use`·`status`·`clear`를 구현한다. `llm set`은 TTY 확인 → 회사 선택(인자로 지정하면 생략) → 회사별 전송 고지·동의 → 화면에 표시되지 않는 키 입력 → 저장·활성화 순서다. `pair` 이외의 미지 인자를 시작으로 처리하는 기존 동작은 유지한다. 입력 도중 중단해도 터미널 표시 상태를 되돌린다.
- **검증**: `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/daemon typecheck`
- **롤백**: `git checkout -- packages/daemon/src/bin.ts packages/daemon/src/bin.test.ts`, 신규 파일 삭제. 실제로 등록한 키는 `csspicker-daemon llm clear` 또는 `~/.csspicker/llm-config.json` 삭제
- **충족**: FR-5·6, AC-13·14·24

### Step 4. 프로바이더 어댑터와 생성 서비스
- **변경 파일**: 신규 `packages/daemon/src/style-preview/provider.ts`(인터페이스·공통 JSON 스키마·어댑터 목록), `providers/anthropic.ts`, `providers/google.ts`, `providers/openai.ts`, `payload.ts`(응답 본문 읽기 도우미), `prompt.ts`, `service.ts`와 각 `*.test.ts`
- **작업**:
  1. `service.ts`를 먼저 만든다. `fetch`, `8초` 상한과 외부 `signal` 결합, 분당 이동 구간 제한(`now` 주입), 동시 제한(`createInFlightLimiter(2)`), HTTP 상태의 오류 변환, JSON 파싱, zod 검증, 선언 정리를 여기에만 둔다. 상위 오류 본문은 읽어서 전달하지 않는다.
  2. 어댑터 3개는 spec §6.5 표대로 요청 만들기와 텍스트 꺼내기만 구현한다.
  3. 세 회사에 같은 테스트 표를 적용하고(정상·잘림·거부·텍스트 없음·JSON 아님·스키마 불일치·대소문자 차이·400·401·403·429·5xx·네트워크·시간 초과·중단), 회사별 요청 본문은 개별로 비교한다.
  4. spec §6.5의 "미확인" 항목은 코드 주석 1줄로 표시한다.
- **검증**: `pnpm --filter @csspicker/daemon test`(가짜 `fetch`), `pnpm --filter @csspicker/daemon typecheck`
- **롤백**: `packages/daemon/src/style-preview/`에서 이 Step의 신규 파일 삭제
- **충족**: FR-9·10, AC-7·8·9·21·22·23

### Step 5. 데몬 라우트와 서버 연결
- **변경 파일**: 신규 `packages/daemon/src/routes/style-previews.ts`와 테스트; 수정 `packages/daemon/src/server.ts:85-114`·`:176-200`·`:317`·`:357-375`, `packages/daemon/src/config.ts`와 `config.test.ts`, `packages/daemon/src/runner/runner-service.ts`와 테스트, `packages/daemon/src/testing/daemon-harness.ts:142-150`
- **작업**: 라우트 2개를 등록하고 `client !== 'extension'`이면 `403`. `res`의 `close`에서 응답이 끝나지 않았으면 중단한다(요청의 `aborted`에 의존하지 않는다). `DaemonDeps.llmFetch`를 추가하고 테스트 하네스 기본값은 호출 시 실패하는 함수로 둔다. `CSSPICKER_LLM_BASE_URL`은 루프백 `http`만 허용한다. `CSSPICKER_LLM_BASE_URL`은 세 회사 주소를 함께 대체한다. 실행기 `secrets`(출력 마스킹)에 등록된 모든 회사의 키를 포함하되, 환경변수 제거 대상(`envSecrets`)은 기존처럼 페어링 토큰만 둔다.
- **검증**: `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/daemon typecheck`, `pnpm lint:invariants`
- **롤백**: 수정 파일 `git checkout --`, 신규 라우트 삭제
- **충족**: FR-7, AC-6·7·8·13·15·18

### Step 6. CLI 프록시
- **변경 파일**: `packages/cli/src/proxy.ts:177-236`, `packages/cli/src/proxy.test.ts`
- **작업**: `/style-previews/` 경로에서 원 요청이 루프백 페이지에서 왔다는 근거(spec FR-8: `POST`는 루프백 `Origin`, `GET`은 루프백 `Origin`·`Referer` 또는 `Sec-Fetch-Site: same-origin`과 루프백 `Host`)가 있을 때만 `origin: http://127.0.0.1:<daemonPort>`를 설정한다. `res`의 `close`에서 `writableFinished`가 `false`면 상위 요청을 파기한다. 먼저 실패하는 테스트로 두 문제를 재현한 뒤 고친다. 다른 경로의 헤더가 그대로인지도 테스트한다.
- **검증**: `pnpm --filter csspicker test`, `pnpm --filter csspicker typecheck`
- **롤백**: `git checkout -- packages/cli/src/proxy.ts packages/cli/src/proxy.test.ts`
- **충족**: FR-8, AC-6·15

### Step 7. embed 데몬 호출과 중단 전달
- **변경 파일**: `packages/embed/embed/auth-client.ts:21-68`·`:168-280`, `packages/embed/lib/edit-store/daemon-adapter.ts:207-242`와 각 테스트. `direct-runtime.ts:27-29`는 메시지를 그대로 넘기므로 변경하지 않고 테스트만 추가
- **작업**: 선택 `signal`을 `fetch`까지 전달하고 `401` 재시도 전 중단 여부를 확인한다. 어댑터에 생성·상태 조회 메서드를 추가하고 spec §6.4 오류를 구분된 결과로 바꾼다. 클라이언트 상한 `10초`를 적용한다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-14, AC-5·16

### Step 8. 컨텍스트 수집
- **변경 파일**: 신규 `packages/embed/lib/style-request/collect-preview-context.ts`와 테스트; 수정 `packages/embed/lib/messages/types.ts:20-60`, `packages/embed/lib/messages/schemas.ts`, `packages/embed/lib/messages/install-content.ts:517-570`, `packages/embed/lib/preview/inline-style.ts:79-110`(대상 해석 함수 공유)와 각 테스트
- **작업**: 미리보기와 같은 대상 해석 함수를 사용해 `self`·`parent`·`children` 구조와 스타일만 수집한다. 표식 문자열 테스트(AC-14)를 작성한다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`
- **롤백**: 수정 파일 `git checkout --`, 신규 파일 삭제
- **충족**: FR-13, AC-4·14

### Step 9. 다중 요소 스냅샷·적용·원복
- **변경 파일**: `packages/embed/lib/preview/inline-style.ts:10-183`, `packages/embed/lib/preview/inline-style.test.ts`, `packages/embed/lib/messages/schemas.ts:416-458`, `types.ts:204-223`, `install-content.ts:517-553`와 테스트
- **작업**: 먼저 shorthand 유실 재현 테스트를 작성한다. 원복 순서는 다음과 같다.
  1. 대상 요소 목록 확정(`self`, 허용된 `parent`, 직계 `children` 최대 50)
  2. 요소마다 `cssText`·속성 유무·선언 목록 저장
  3. LLM `self` → 로컬 `self` → `parent` → `children` 적용, 적용 직후 `cssText` 저장
  4. 예외 시 저장한 요소를 역순으로 복원
  5. 해제 시 역순으로 spec §7-1 절차 수행(분리된 노드 포함)
- 기존 해제 경로(`PREVIEW_RESET_TAB`, `PREVIEW_CLEAR`, `destroy`)는 같은 함수를 호출하므로 다중 요소도 원복되는지 테스트로 확인한다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-15·16·17, AC-1·10·11·12

### Step 10. 훅: 디바운스·순번·상태
- **변경 파일**: `packages/embed/lib/style-request/use-style-request-preview.ts:28-242`, `use-style-request-preview.test.tsx`, `packages/embed/lib/style-request/parse-style-request.ts:96-101`(상태 타입의 선택 필드만); 신규 `packages/embed/lib/style-request/llm-declarations.ts`와 테스트
- **작업**: 자동 실행 예약, 즉시 실행, 순번, `AbortController`, 호출 조건, 생성 직전 상태 조회(보관 없음), 결과 합치기, 확정 시 `self`만 전달을 구현한다. 타이머는 주입 가능하게 한다(선례 `packages/embed/lib/messages/runtime.ts:16-28`). 파서 규칙은 바꾸지 않는다.
- **검증**: `pnpm --filter @csspicker/embed test`(가짜 타이머), `pnpm --filter @csspicker/embed typecheck`
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-11·12·14·15·19, AC-2·3·4·5·12·17

### Step 11. UI와 패널 연결
- **변경 파일**: `packages/embed/components/StyleRequestInput.tsx`, `packages/embed/components/EditPanel.tsx:176-189`, `packages/embed/embed/InspectorPanel.tsx:181-202`·`:735-736`·`:902-907`, `packages/embed/lib/edit-store/reducer.ts`·`types.ts`(확정 속성 순서), `packages/embed/lib/plain-controls/draft-patch.ts`(단위 초기화 함수 공개)와 각 테스트
- **작업**: 입력 변경 시 자동 실행 예약, IME 조합 중 자동 실행(조합 중 Enter 무시), 생성 중 표시(활성 회사 이름)와 취소, 원인별 문구, 등록 명령 안내, 부모·자식 적용 안내, 확정 버튼 활성 조건을 연결한다. UI 작성 전 같은 파일을 고치는 planned intent의 진행 상태를 확인한다.
- **검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`, `pnpm --filter @csspicker/shared build && pnpm --filter @csspicker/embed build`(번들 크기 기록)
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-11·18·19, AC-3·16·17, NFR-5·8

### Step 12. E2E
- **변경 파일**: 수정 `e2e/fixtures/daemon.ts:23-52`, `e2e/fixtures/stack.ts`, `e2e/fixtures/temp-home.ts`; 신규 `e2e/fixtures/fake-llm-server.ts`, `e2e/tests/ui/style-preview-llm.spec.ts`
- **작업**: 데몬 환경에서 개발자 API 키 변수를 제거하고, 임시 홈에 가짜 키 설정 파일을 만들고, 루프백 가짜 LLM 서버 주소를 넘긴다. 가짜 서버는 세 회사의 경로와 응답 형식을 지원한다. 시나리오: 대표 요청 적용·취소 원복(회사 3곳 각 1회), 재입력 중단, 미설정 폴백, 시간 초과 문구, 확정 후 전송 내용. 인라인 미리보기 E2E가 없었으므로 로컬 자동 적용 1건도 추가한다.
- **검증**: `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e`
- **롤백**: 수정 파일 `git checkout --`, 신규 파일 삭제
- **충족**: AC-1·2·5·14·16·17·18

### Step 13. 문서와 전체 검증
- **변경 파일**: `README.md`(회사별 키 등록·전환·삭제, 전송 범위, 회사 자체 보관 정책, 비용, Anthropic 키 종류, §9 보안, 환경변수, 실호출 수동 확인 절차), `docs/code-asset-index/COMPONENTS.md`(신규 공통 자산)
- **작업**: 문서를 갱신하고 §4 전체 명령을 실행한다. 의존성 추가가 0건인지 `pnpm-lock.yaml` diff로 확인한다. 실제 키 호출은 하지 않고 "실호출 미수행"으로 보고한다.
- **검증**: §4 전체
- **롤백**: `git checkout -- README.md docs/code-asset-index/COMPONENTS.md`
- **충족**: AC-19, NFR 전체

## 3. Intent 태스크 매핑
- intent의 태스크는 아래 `T-01` ~ `T-07`로 분해를 마쳤고 `intent.md`에 반영되어 있다. 제안 결과 3건은 모두 이 분해에 배정했다.

| 태스크 | 우선순위 | Step | 선행 | intent 제안 결과 |
| :--- | :---: | :--- | :--- | :--- |
| T-01 공유 계약(CORE §6 → `shared`) | P1 | 1·2 | 없음 | 안전한 CSS 패치 스키마 |
| T-02 데몬 키 저장·어댑터 3개·라우트 | P1 | 3·4·5 | T-01 | 데몬 미리보기 엔드포인트 |
| T-03 CLI 프록시 경유 지원 | P1 | 6 | T-02 | 데몬 미리보기 엔드포인트 |
| T-04 embed 중단 전달·컨텍스트 수집 | P2 | 7·8 | T-01 | 최소 DOM·Computed Style 전달 |
| T-05 다중 요소 스냅샷·원복 | P1 | 9 | T-01 | `self`·`parent`·`children` 확장과 원복 |
| T-06 자동 호출·취소·폴백 UI | P2 | 10·11 | T-04, T-05 | 디바운스 자동 호출·폴백 |
| T-07 E2E·문서·전체 검증 | P2 | 12·13 | T-01 ~ T-06 | 전체 |

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경, ④ 자격증명 / 방식: 2-pass
- **전체 명령(모두 Exit 0)**: `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build` → `pnpm typecheck:e2e` → `pnpm test:e2e`
  - `dist`는 git 비추적이고 E2E는 자동 빌드하지 않으므로 `pnpm build`를 E2E보다 먼저 실행한다.
- **번들**: `packages/embed/dist/inspector.iife.js` < `583,680`바이트(현재 `568,041`), `packages/cli/dist/inspector.iife.js`와 바이트 동일.
- **비밀 검사**: 테스트용 가짜 키 문자열이 로그·응답·Playwright 산출물·git diff에 0건.
- **외부 호출**: 단위 테스트는 가짜 `fetch`, E2E는 루프백 서버만 사용. 실제 LLM 호출 0건.
- **실호출 검증**: 미수행, 키 보유 사용자의 수동 확인 필요. 회사마다 `llm set` → `버튼 왼쪽으로 3*3 배열로 해줘` 입력 → 적용·취소를 확인한다. 이 항목은 자동 검증 합격을 막지 않지만, 완료 보고와 `result.md`에 회사별로 "실호출 미검증"을 남긴다.
- **브라우저 검증**: `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright) 순. 직접 연결(`inspector.js` 스크립트)과 `npx csspicker` 프록시 두 방식에서 콘솔 오류 0건과 원복을 확인한다.
- **AC 추적**: AC-1 ~ AC-24는 Step의 "충족" 항목으로 확인한다. 정합성 검증 결과가 `PASS` 또는 비차단 근거가 있는 `PASS_WITH_NOTES`일 때만 완료한다.

## 5. 리스크 · 파급
### 확정된 결정의 구현 영향
| 결정 | 내용 | 반영 Step | 하지 않는 것 |
| :--- | :--- | :--- | :--- |
| D-06 | Anthropic·Google·OpenAI 동시 지원, 활성 회사 1개 | 2·3·4·12 | 회사 간 자동 전환, 모델 직접 선택 |
| D-07 | 터미널 명령으로 키 입력, 파일 저장 | 3·5·13 | 키 저장 라우트, 패널 입력란, 환경변수 키 |
| D-08 | 등록 때 고지·동의, 요청 문장·구조·스타일만 전송 | 3·8·13 | 화면 텍스트·URL·속성값 전송, 패널 켜기 스위치 |
| D-09 | 확정 시 `self`만 저장 | 10·11 | `PendingChange`·MCP 응답·큐 화면 변경 |

### 제약과 파급
- **지켜야 할 것**: 의존 방향, CORE §6 선행 갱신, `127.0.0.1` 바인딩, 키 파일 `0600`과 Windows ACL, 키·토큰 노출 금지, DOM 노드 추가·삭제 금지, 모든 LLM 선언의 `validateSafePreviewDeclaration` 검증.
- **결정 D-01 ~ D-09와 폐기 대안**은 spec §9를 따른다. 구현 중 코딩 에이전트 CLI 재사용, Ollama 전용, 페이지 전체 CSS 주입, 수동 버튼 전용 방식으로 바꾸지 않는다.
- **범위 밖**: 로컬 파서 규칙 추가, HTML 구조 변경, 소스 파일 반영, 기존 라우트의 프록시 `403` 문제(spec §9 R-2).
- **해결하는 문제**: 복합·레이아웃 요청의 미리보기 전면 실패. 키가 없는 사용자는 자동 적용 외에 기존과 같은 결과를 본다.
- **사용자에게 보이는 변화**: 지금은 Enter·버튼을 눌러야 미리보기가 적용되지만, 변경 후에는 입력을 멈추면 자동 적용된다.
- **미확정**: 응답 시간 `0.5~1.5초`는 측정 전이며 합격 조건이 아니다. 세 회사 모두 실제 키 호출은 확인되지 않았고, Google의 일부 형식은 문서로도 확정하지 못했다(spec §6.5).
- **동시 작업 충돌**: planned `INT-20261224-125447`, `125448`, `125449`, `130819`, `130820`, `130821`, `130822`가 embed UI 파일을 함께 고친다. Step 8·9·11 착수 전에 상태를 확인하고, `active`인 것이 있으면 순서를 조정한다.
- **중단 조건**: 번들 상한 초과, 공식 문서가 spec §6.5와 다른 것이 발견됨, CORE 계약과 충돌, 새 의존성이 필요한 경우 멈추고 보고한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["결정 D-01~D-09 확정·구현 승인"] --> S1["Step 1 CORE §6"]
  S1 --> S2["Step 2 shared"]
  S2 --> S3["Step 3 키 저장·CLI"]
  S3 --> S4["Step 4 서비스·어댑터 3개"]
  S4 --> S5["Step 5 라우트"]
  S5 --> S6["Step 6 CLI 프록시"]
  S6 --> S7["Step 7 embed 중단 전달"]
  S7 --> S8["Step 8 컨텍스트 수집"]
  S8 --> S9["Step 9 다중 요소 원복"]
  S9 --> S10["Step 10 훅"]
  S10 --> S11["Step 11 UI"]
  S11 --> S12["Step 12 E2E"]
  S12 --> S13["Step 13 문서·전체 검증"]
  S13 --> C["정합성 검증 2-pass"]
  C -- "FAIL" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> C
  C -- "PASS" --> V["회사별 실호출 수동 확인 안내"]
  V --> D["사용자 확인 후 완료 처리"]
```
