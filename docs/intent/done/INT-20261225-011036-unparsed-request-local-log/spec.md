# Spec: 해석 실패 문장 로컬 수집
- Intent: [INT-20261225-011036](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:36+09:00

## 1. 개요
- 원 요구: "더!! 생각나는거 없어?" → 어시스턴트 제안 → "5,6,7,8,9도 해줘" (2026-12-25 대화).
- 문제: 파서 사전을 넓힐 근거가 어시스턴트가 만든 가상 문장뿐이다. 실제로 무엇이 실패하는지 모른다.
- 결과: 사용자가 켰을 때만 실패한 구절과 이유를 사용자 컴퓨터의 파일 1개에 모은다. 패널에서 보고 모두 지울 수 있다. 외부로 보내지 않는다.
- 순서: INT-20261225-011028·011035 다음, 011037 앞.

## 2. 범위 (In-scope / Out-of-scope)
- In-scope: 켜기·끄기, 저장, 목록 보기, 전체 삭제, 상한, 데몬 경로와 파일, README.
- Out-of-scope: 외부 분석 서비스 전송, 성공한 문장 수집, 자동 사전 갱신, 항목별 삭제, 내보내기, MCP 도구 추가.

## 3. 영향 시스템 · 모듈 · 데이터
| 대상 | 근거 | 변경 |
| :--- | :--- | :--- |
| 공유 계약 | `packages/shared/src/schemas/style-preview.ts`, `packages/shared/src/constants.ts`, `packages/shared/src/index.ts` export | 스키마·파일 이름·상한 추가 |
| 계약 문서 | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.16·§6.4.4 | 코드보다 먼저 갱신(AGENTS.md §4.2) |
| 저장소 | `packages/daemon/src/runtime-file.ts` `writePrivateFileAtomic` 재사용 | 새 파일 `packages/daemon/src/style-preview/unparsed-log-store.ts` |
| 경로 | `packages/daemon/src/routes/style-previews.ts` `createStylePreviewsRoutes`, `packages/daemon/src/server.ts` | 경로 4개 추가 |
| 데몬 호출 | `packages/embed/lib/edit-store/daemon-adapter.ts` `DaemonAdapter` | 메서드 4개 추가 |
| 해석 결과 전달 | `packages/embed/lib/style-request/use-style-request-preview.ts` | 변경 없음. 아래 독립 훅이 `parseStyleRequest`를 직접 부른다 |
| 저장 시점 판단 | 새 파일 `packages/embed/lib/style-request/use-unparsed-log.ts` | 훅 |
| 화면 | 새 파일 `packages/embed/components/UnparsedLogSection.tsx`, `packages/embed/components/EditPanel.tsx` `AdvancedOptions` | 표시 |
| 연결 | `packages/embed/embed/InspectorPanel.tsx`의 `handleSend`와 `EditPanel` 연결부 | 훅과 화면 연결 |
| 문서 | `README.md` 경로 표, 5.5, 보안 절 | 경로 표·기능·파일 권한·원복 범위 |

- intent는 `StyleRequestInput.tsx`를 대상으로 적었지만 고치지 않는다. 좁은 입력란에 설정까지 넣지 않고 `고급 옵션`에 둔다.
- 새 데이터: `~/.csspicker/unparsed-requests.json`(0600). 켜기 전에는 만들지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-1**: 기본은 꺼짐이다. 파일이 없거나 읽을 수 없으면 꺼짐으로 본다. 꺼짐이면 embed는 보내지 않고, 데몬도 받은 내용을 저장하지 않는다.
- **FR-2**: 켜져 있으면 실패한 구절과 이유만 저장한다. 해석된 구절은 저장하지 않는다.
- **FR-3**: 안전 거부가 하나라도 있는 입력은 전체를 저장하지 않는다. 계약의 이유 목록에도 `safety-rejected`를 넣지 않아 데몬이 거부한다. 따옴표가 든 문장은 화면 문구일 수 있어 안전 거부가 아니어도 통째로 저장하지 않는다.
- **FR-4**: 저장 시점은 Enter·`미리보기 적용`·`AI로 미리보기`·전송, 또는 해석 뒤 5초 동안 입력이 없을 때다. 그 전에 다시 입력하면 이전 후보를 버린다. 요소를 바꾸거나 패널을 닫으면 아직 저장하지 않은 후보를 버린다.
- **FR-5**: 같은 구절은 새 항목을 만들지 않고 횟수를 1 늘려 맨 뒤로 옮긴다. 같은 요소에서 같은 문장이 연달아 확정돼도 한 번만 센다. 요소를 바꾼 뒤 같은 문장을 쓰면 다시 센다. 직전에 저장된 구절이 새 구절의 앞부분이면 새 구절로 바꾼다.
- **FR-6**: 최대 200개다. 넘으면 가장 오래전에 나온 것부터 지운다.
- **FR-7**: 패널에서 목록(구절·이유·횟수)을 보고, 확인을 한 번 거쳐 모두 지울 수 있다. 지워도 켜기 상태는 유지한다.
- **FR-8**: 끄면 이후 저장이 0건이다. 이미 모은 목록은 지울 때까지 남는다.
- **FR-9**: 저장·조회가 실패해도 미리보기는 그대로 동작한다. 자동 저장 실패는 조용히 버리고, 사용자가 누른 켜기·보기·지우기 실패만 알린다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 개인정보**: 페이지 텍스트·URL·소스 경로·프로젝트 이름·시각을 저장하지 않는다. 켜는 자리에 개인정보를 적지 말라는 안내를 둔다.
- **NFR-2 외부 전송 없음**: AI 요청과 MCP 응답에 이 목록을 넣지 않는다. 경로는 인스펙터 전용이고 MCP 클라이언트는 `403`이다.
- **NFR-3 로그**: 데몬 로그·stdout에 구절을 남기지 않는다. 파일이 깨졌을 때 `JSON.parse` 오류도 넘기지 않는다(`packages/daemon/src/style-preview/llm-config-store.ts`과 같은 이유).
- **NFR-4 파일**: 디렉터리 0700, 파일 0600, 원자적 쓰기. 데몬 안에서 쓰기를 한 줄로 세워 동시 요청이 서로 덮지 않게 한다.
- **NFR-5 번들**: 예상 증가 약 3,200 bytes(추정). 상한은 `packages/embed/scripts/build-embed.mjs` 655,360 bytes. embed에서는 새 zod 스키마 대신 기존 `isRecord`로 응답을 확인해 늘어나는 양을 줄인다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 공유 계약 [확정]
```ts
export const UNPARSED_REQUESTS_FILE_NAME = 'unparsed-requests.json';
export const MAX_UNPARSED_REQUESTS = 200;
export const MAX_UNPARSED_REQUESTS_PER_POST = 20;
export const UNPARSED_REQUEST_REASONS = [
  'unsupported-property', 'unresolved-value', 'relative-or-ambiguous', 'invalid-value',
] as const; // safety-rejected 와 no-border(011027, 화면 상태로 판정)는 의도적으로 뺀다

UnparsedRequestInputSchema  = { text: string(trim, 1~500), reason }          // strict
PostUnparsedRequestsSchema  = { entries: UnparsedRequestInput[1..20] }       // strict
PutUnparsedRequestsSchema   = { enabled: boolean }                           // strict
UnparsedRequestsStateSchema = { enabled: boolean, entries: (Input & { count: int >= 1 })[0..200] }
```
- 추가만 하므로 기존 항목·응답과 호환된다.

### 6.2 HTTP [확정]
| 요청 | 응답 | 동작 |
| :--- | :--- | :--- |
| `GET /style-previews/unparsed` | `200` 상태 | 상태와 목록 |
| `PUT /style-previews/unparsed` | `200` 상태 | 켜기·끄기 |
| `POST /style-previews/unparsed` | `200 { recorded: number }` | 꺼짐이면 `recorded: 0`, 파일 변경 없음 |
| `DELETE /style-previews/unparsed` | `200` 상태 | 항목만 모두 삭제 |

- `/style-previews/` 아래에 두는 이유: CLI 프록시(`packages/cli/src/proxy.ts`)는 이 접두사의 요청에 `isFromLoopbackPage`를 적용해, 루프백 페이지에서 온 근거가 있을 때만 루프백 Origin을 붙인다. 근거가 없으면 데몬이 `403`으로 거부한다. 다른 API보다 엄격한 이 규칙을 그대로 받아, 근거 없는 요청이 저장된 문장을 읽거나 켜지 못하게 한다. 헤더를 위조하는 로컬 프로그램까지는 막지 못한다.
- 본문 상한은 기존 32 KiB(`packages/daemon/src/routes/style-previews.ts` `STYLE_PREVIEW_BODY_LIMIT_BYTES`)를 쓴다. 저장 전에 `normalizeStyleRequest`로 제어 문자를 지운다.

### 6.3 파일 [확정]
- `{ "enabled": boolean, "entries": [{ "text", "reason", "count" }] }`. 뒤쪽이 최근이다. 파일 형식은 §6.1의 상태와 같다.

### 6.4 화면 [확정]
- 위치: `고급 옵션` 안 맨 아래. 순서 공통 규칙은 INT-20261225-011030 spec §6.4.
- 체크박스: `실패한 문장 모으기(이 컴퓨터에만 저장)`
- 안내: `바로 미리보기하지 못한 말과 이유만 이 컴퓨터에 저장해요. 다른 곳으로 보내지 않아요. 이름·연락처 같은 개인정보는 적지 마세요`
- 버튼: `모은 문장 보기`, `전체 삭제` → `모두 지울까요?` `지우기`·`취소`
- 상태는 패널을 열 때와 데몬 연결이 돌아왔을 때 1회 읽고, `모은 문장 보기`를 누르면 다시 읽는다.

## 7. 예외 · 엣지 케이스
- 데몬 연결 끊김: 그동안의 실패는 저장하지 않고 쌓아 두지도 않는다. 켜기·보기·지우기는 `데몬에 연결할 수 없습니다. 연결 상태를 확인하세요`로 알린다.
- 탭 여러 개: 한 탭에서 꺼도 데몬이 저장을 거부하므로 다른 탭의 오래된 상태는 문제가 되지 않는다.
- 파일 손상: 꺼짐·빈 목록으로 본다. 다시 켜면 새로 쓴다. 경고 로그에는 파일 이름만 적는다.
- 공간·권한 부족: `POST`는 실패하고 embed는 무시한다. 원자적 쓰기라 기존 파일은 남는다.
- 5초 넘게 멈춘 뒤 이어 쓰면 조각이 저장될 수 있다. 앞부분 규칙(FR-5)이 대부분 바꾸지만, 한글 조합 중간 글자(`예쁙`)로 저장된 조각은 남을 수 있다.
- 앞부분 규칙 때문에 직전의 짧은 정상 기록(`글자`)이 긴 기록으로 바뀔 수 있다. 사전 근거로는 긴 쪽이 더 쓸모 있어 받아들인다.
- `글자 "로그인"으로 바꿔줘` 같은 따옴표 문장은 해석 결과와 관계없이 문장 전체를 저장하지 않는다(FR-3). 011038이 이를 해석하게 바꿀 때도 글자 내용을 저장하지 않아야 한다.
- 조건이 붙은 문장이나 여러 요청이 섞인 문장도 실패 구절이면 저장한다. 적용은 0건이고 이 컴퓨터에만 남는다.
- 켜기·보기·지우기·저장은 누른 순서대로 하나씩 보내고 10초가 지나면 실패로 본다. 그 뒤 데몬이 처리하면 화면과 파일이 잠시 다르며, `모은 문장 보기`로 맞춘다.
- 데몬이 `500`을 돌려줘도 연결 실패와 같은 문구를 보인다.

## 8. 수용 기준 (AC-n)
- **AC-1**: 설치 직후 실패 문장을 입력하면 `POST`가 0건이고 파일이 생기지 않는다. (FR-1)
- **AC-2**: 켜고 `예쁘게 해줘`를 입력한 뒤 5초 멈추면 구절과 `relative-or-ambiguous` 1건이 저장된다. (FR-2·4)
- **AC-3**: 한 문장을 5초 안쪽으로 여러 번 멈추며 입력하면 마지막 문장만 저장된다. `예쁘` 저장 뒤 `예쁘게 해줘`가 오면 1건으로 남는다. (FR-4·5)
- **AC-4**: 다른 입력을 한 뒤 같은 실패 구절을 다시 입력하면 항목은 1개이고 횟수가 2다. Enter 뒤 5초가 지나도 다시 세지 않는다. (FR-5)
- **AC-5**: `배경색 토마토, 예쁘게`는 `예쁘게`만 저장된다. (FR-2)
- **AC-6**: `color: red; <script>`와 `position: fixed, 예쁘게`는 0건 저장된다. 데몬에 `safety-rejected`를 직접 보내면 `400`이다. (FR-3)
- **AC-7**: 목록과 파일에 구절·이유·횟수·켜기 상태 외의 항목이 없다. MCP 클라이언트 요청은 4개 경로 모두 `403`이다. (FR-7, NFR-1·2)
- **AC-8**: 전체 삭제는 확인을 거치고, 새로고침해도 목록이 비어 있으며 켜기 상태는 남는다. `취소`하면 그대로다. (FR-7)
- **AC-9**: 끄면 이후 저장이 0건이고 기존 목록은 남는다. (FR-8)
- **AC-10**: 200개에서 1개를 더하면 200개이고 가장 오래된 것이 빠진다. (FR-6)
- **AC-11**: 쓰기 실패와 데몬 연결 끊김에서 미리보기 결과가 그대로이고 자동 저장 오류 문구가 없다. (FR-9)
- **AC-12**: 파일 권한은 0600이고, 쓰기 실패·손상 파일·정상 저장 어느 경우에도 로그에 구절이 없다. (NFR-3·4)
- **AC-13**: 서로 다른 두 Origin에서 저장해도 목록은 하나이고 어느 프로젝트인지 표시하지 않는다. (NFR-1)

## 9. 가정과 리스크
- D-01 로컬 우선 / 폐기: 실패를 모두 AI로 보완. D-02 그룹 K 분리. D-03 위험한 동작 제외. D-04 기본 꺼짐 / 폐기: 자동 수집.
- **S-1 저장 위치는 데몬 파일로 정한다.**

| 기준 | 데몬 파일(채택) | 브라우저 저장소(폐기) |
| :--- | :--- | :--- |
| 같은 페이지 스크립트 | 토큰을 발급받아 CSSPicker 경로를 일부러 호출해야 읽음 | 모든 스크립트가 바로 읽음. 저장소를 통째로 수집하는 외부 도구에 섞일 수 있음 |
| 다른 PC 사용자 | 0600으로 막음 | 브라우저 프로필 권한에 따름 |
| 모이는 범위 | 모든 프로젝트가 한 곳 | Origin(포트 포함)마다 흩어짐 |
| 지우기 | 한 번에 삭제 | Origin마다 따로 삭제 |
| 연결 끊김 | 저장 못 함 | 저장 가능 |
| 비용 | 계약·경로·파일 추가 | 작음 |

- 데몬 파일도 완전히 막지는 못한다. 다른 루프백 페이지의 스크립트가 부트스트랩 토큰으로 `GET`을 부르면 읽을 수 있다. 이미 `GET /changes/pending`이 같은 방식으로 요청 문장을 돌려주므로 새로운 종류의 노출은 아니다. README에 이 한계를 적는다.
- S-2 저장 시점은 확정 동작 또는 5초. 폐기: 0.7초마다(조각이 쌓임), 확정 동작만(시나리오 2의 "입력 후 멈춤"을 못 채움). 5초는 측정값이 아니라 판단이다.
- S-3 중복은 횟수로 센다. 폐기: 모두 저장(상한을 빨리 채움), 무시(자주 실패하는 말을 알 수 없음).
- S-4 상한 200개, 오래된 것부터 삭제. 폐기: 가득 차면 멈춤(새 근거가 안 쌓임).
- S-5 프로젝트별로 나누지 않는다. 나누려면 URL이나 경로를 저장해야 한다.
- 가정: 이 기능은 어시스턴트의 제안이며 실제 사용자 요구 데이터에 근거하지 않는다. 기존에 실패 문장을 저장하는 기능은 찾지 못했다(intent 기록).
- 리스크: 사용자가 구절에 직접 적은 개인정보는 걸러지지 않는다. `홍길동 010-1234-5678 크게`는 지금 `unresolved-value`라 저장 대상이다. 안내 문구·기본 꺼짐·전체 삭제로 줄인다.
- 전제: 011030의 `requestAi`와 로컬 해석 경로가 있다. 사전을 넓힌 011028 뒤라야 의미 있는 문장이 모인다.
- 환경: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium).

| 범주 | intent 기록 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | 원 요구(추가분) | §1 | §2 | 기록 |
| ② 문제·영향 | 문제 | §1 | §5 | 기록 |
| ③ 제안 결과 | 제안 결과 | §4·§8 | §3 | 기록 |
| ④ 시스템·위치 | 영향·참조 | §3 | §2 | 기록 |
| ⑤ 제약 | 제약 | §5 | §5 | 기록 |
| ⑥ 결정·폐기 대안 | D-01~D-04 | §9 | §5 | 기록 |
| ⑦ 범위 밖 | 범위 밖·전제 | §2 | §5 | 기록 |
| ⑧ 용어·기각 접근 | D-04 | §6·§9 | §5 | 기록 |
| ⑨ 환경·재현 | 환경·재현 | §9 | §4 | 기록 |
| ⑩ 가정 | 제약의 가정 2건 | §6.4·§9 S-1·S-4 | §5 | 기록 |
| ⑪ 인계 지시 | 인계 지시 | §1·§9 S-1 | §2·§6 | 기록 |

- 모의 독해: 새 세션이 §6 계약과 plan 순서만으로 착수할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
