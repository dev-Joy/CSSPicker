# Spec: 오류 메시지 사용자화·해결 행동 안내
- Intent: [INT-20261224-130820](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T13:08:20+09:00

> 코드 위치는 INT-20261224-130819 구현이 커밋된 `0ed5bab` 기준이다. 약칭: `E/` = `packages/embed/`, `IP` = `packages/embed/embed/InspectorPanel.tsx`. "원문"은 데몬이나 zod가 만든 영문 오류, "초안"은 아직 보내지 않은 변경, "대기열"은 화면의 변경 목록이다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 결정(§9)이다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "5개 영역 조사해서 intent 등록해줘"(용어·첫 사용 안내·오류 메시지·접근성·패널 크기 대응) (출처: 대화 요청)
- **문제**: 일부 오류는 데몬·store의 영문 원문을 그대로 보여주고, 일부는 "실패했습니다"로 끝나 다음에 무엇을 해야 할지 알 수 없다. embed 패널 사용자 전체(CSS 비전문가 포함)가 영향을 받는다.
- **해결**: 원문을 사용자 문구로 바꿔 표시하고 원문은 브라우저 콘솔 경고로 옮긴다. 바꾸는 모든 실패 문구에 실제로 통하는 다음 행동을 넣는다.
- **다음 단계**: `plan.md` Step 1부터 진행한다.

### 코드로 확인한 사실
1. **영문 원문이 화면에 나오는 경로는 3개다.**
   - 전송 400: `IP:87`.
   - 프로젝트 폴더 400: `E/lib/edit-store/provider.tsx:78-81`. 고정·해제는 notice, 후보 조회는 `rootNotice`, 목록은 `bindingsError`로 나온다.
   - 전송 전 검증: `E/lib/diff/draft.ts:28-33`·`:68-77`의 zod 원문. `E/lib/edit-store/selectors.ts:39`가 `issues[0]`만 골라 `전송 불가: …`로 표시한다. 65,536자를 넘는 메모가 한 예다(`NoteInput`에 `maxLength`가 없다).
2. **전송 400의 현실적인 원인은 2가지다.** 초안 100건 초과(`packages/shared/src/schemas/http.ts:41`)와 본문 1MiB 초과(`packages/daemon/src/http/json.ts:11`·`:46-49`)다. `sendDrafts`는 나누지 않고 한 번에 보낸다. 나머지는 `buildDraft`가 같은 스키마로 미리 거른다.
3. **폴더 고정 400의 원인은 3가지다**(`packages/daemon/src/routes/project-roots.ts:154-207`). 절대 경로가 아니거나 없는 폴더(`:175-181`), 홈·루트·홈의 상위 폴더(`:188-194`), 루프백이 아닌 주소(`:170-173`)다. 요약 문자열이 `projectRoot:` 또는 `origin:`으로 시작해 영문 본문을 비교하지 않고 구분할 수 있다.
4. **새로고침하면 보내지 않은 초안이 사라진다.** 상태는 `useReducer` 메모리에만 있다. 지금 문구는 이를 알리지 않는다.
5. **고정 폴더 목록에는 재시도 수단이 없다.** `refreshProjectRoots`는 마운트 때(`IP:244-246`)와 고정·해제 성공 뒤에만 호출된다. 오류 중에도 `IP:1007`의 "없습니다"가 함께 나와 모순이다. 패널 스크립트를 데몬이 제공하므로(`packages/daemon/src/routes/static-inspector.ts`) 데몬이 꺼진 채로는 패널이 열리지 않는다. 이 오류는 패널이 열린 뒤 목록 요청만 실패할 때 나온다.
6. **수정 피드백은 실패해도 입력이 지워진다.** `E/components/AgentPreviewPanel.tsx:48-60`이 결과를 기다리지 않고 폼을 닫고 내용을 지운다. 1,000자(`MAX_PREVIEW_FEEDBACK_LENGTH`)를 넘으면 400인데 입력칸에 제한이 없다.
7. **embed에서 지금은 도달하지 않는 문구가 있다.** `E/embed/direct-runtime.ts:27-37`은 기능 메시지를 reject하지 않으므로 `IP:386`·`:635`·`:655`·`:709`·`:751`은 방어 코드다. `IP:493`·`:555`의 `content-unavailable`은 embed가 쓰지 않는 `E/lib/messages/background-router.ts`만 보낸다.
8. **마우스 올림 고정 실패(`IP:751`)는 상태를 되돌리지 않는다.** "다시 누르세요"라고 하면 반대로 바뀐다.
9. **intent의 미확인 가정은 해소됐다.** `parsed.value.warning`(현재 `IP:543`)은 `E/lib/overlay/dom-move-history.ts:7-17`의 한국어 상수 4개다. 원문 노출이 아니다.
10. **e2e는 콘솔 error 0건을 단언한다.** 그래서 원문은 `console.error`가 아닌 `console.warn`으로 남긴다.
11. **데몬을 재시작하면 시안이 사라진다(구현 중 실측).** 시안 세션은 데몬 메모리에만 있다(`packages/daemon/src/preview-store.ts:53`). 다시 연결되면 패널이 빈 목록을 받고, `E/components/AgentPreviewPanel.tsx:40`이 시안·버튼·오류 문구를 모두 숨긴다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- §6.3의 화면 문구와 이를 위한 작은 분기(400 원인 구분, 인증 실패 구분).
- 데몬 400 원문의 콘솔 경고 기록(§6.2).
- 목록 오류 중 "고정된 프로젝트 폴더가 없습니다" 숨김(§6.2).
- 위 변경에 맞춘 단위 테스트, e2e 단언 1곳, `docs/code-asset-index/COMPONENTS.md`.

### Out-of-scope
- **데몬 측 문구**: `packages/daemon/src/runner/runner-service.ts:288` `'Execution timed out'`·`:296-299` `agent exited with code …`/`agent terminated…`.
- **embed에 마운트되지 않는 화면**: AgentRunStatus의 `run.errorMessage`, PairingBanner(D-01).
- 디자인 토큰 전면 개편, 레이아웃 구조 변경(D-01).
- §6.4의 유지 문구.

### 비목표 (후속 후보)
- 100건 초과 초안의 자동 분할 전송.
- 연결 복구 시 고정 폴더 목록 자동 재조회.
- 데몬을 재시작해도 시안이 남도록 저장(S-10).
- 수정 피드백 전송 실패 시 입력 보존.
- 대기열 되돌리기·강제 해제가 실패해도 아무 알림이 없는 문제(`E/lib/edit-store/effects.ts:332-334`·`:343`). 고칠 문구가 없고 알림을 새로 만들어야 한다.

### 다른 intent와의 경계
| intent | 경계 |
| :--- | :--- |
| INT-20261224-130821 | `role`·`aria-live`, Escape·포커스, 단축키 안내는 바꾸지 않는다 |
| INT-20261224-130822 | `flex-wrap`·`min-w-0`·폭 CSS는 바꾸지 않는다. 길어진 문구를 그 작업의 320px 실측 대상에 넣는다 |
| INT-20261225-011029 | `StyleRequestInput.tsx`의 `FAILURE_REASON_LABELS`, 실패 목록, `:97` 문구는 그 작업 소관이다. 같은 파일의 다른 줄이다 |
| INT-20261225-011030 | 같은 파일의 AI 버튼·상태 문구를 바꾼다. 그래서 이번 문구는 버튼 이름 없이 "다시 시도하세요"로 적는다 |
| INT-20261225-003524 | 도달하지 않는 코드의 제거는 그 작업 소관이다 |
| INT-20261225-003526 | `InspectorPanel.tsx`를 분리한다. 이 작업을 먼저 끝낸다 |

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 파일 |
| :--- | :--- |
| 소스(신규 1) | `E/lib/error-messages.ts` |
| 소스(수정 9) | `E/lib/edit-store/daemon-adapter.ts`, `E/lib/edit-store/provider.tsx`, `E/lib/diff/draft.ts`, `E/lib/diff/raw-css.ts`, `E/lib/overlay/dom-move-history.ts`, `E/lib/agent-preview/use-agent-previews.ts`, `E/components/StyleRequestInput.tsx`, `E/components/AgentPreviewPanel.tsx`, `IP` |
| 단위 테스트(9) | `daemon-adapter`, `provider`, `selectors`, `draft`, `raw-css`, `use-agent-previews`, `StyleRequestInput`, `EditPanel`, `InspectorPanel`의 각 테스트 파일 |
| e2e(1) | `e2e/tests/ui/style-preview-llm.spec.ts` |
| 문서(1) | `docs/code-asset-index/COMPONENTS.md` |

- 합계 21개 파일이다. 데이터·API·스키마 변경: (해당 사항 없음).
- `README.md`는 바꾸지 않는다. `README.md:357`이 인용하는 `API 키를 거부했습니다`와 `AI 서비스 오류`가 새 문구에도 남는다.

### intent 인용과 현재 위치
| intent 인용 | 현재 위치 |
| :--- | :--- |
| `packages/embed/embed/InspectorPanel.tsx:87` 양호 사례 | `:90`. 문구는 "대기열이 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요."로 바뀌었다 |
| `packages/embed/embed/InspectorPanel.tsx:84` 원문 노출 | `:87` |
| `packages/embed/lib/edit-store/daemon-adapter.ts:79`·`:83` | `:88`·`:92` |
| `packages/embed/embed/InspectorPanel.tsx:933`·`:940`·`:984`·`:1016` `setNotice(outcome.message)` | `:979`·`:986`·`:1032`·`:1064` |
| `packages/embed/embed/InspectorPanel.tsx:520` | `:543` |
| `packages/embed/embed/InspectorPanel.tsx:612`·`:365`·`:684`·`:632`·`:724` | `:635`·`:386`·`:709`·`:655`·`:751`. 용어는 INT-20261224-130819에서 이미 바뀌었다 |
| `packages/embed/lib/agent-preview/use-agent-previews.ts:296`·`:393` | 동일 |
| `packages/embed/embed/styles.css:4`·`:6` | 동일 |

## 4. 기능 요구사항 (FR-n)
- **FR-1**: 데몬·zod의 영문 원문을 화면에 표시하지 않는다. 대상은 §1의 3개 경로다.
- **FR-2**: 원문을 잃지 않는다. 데몬 400은 콘솔 경고로 남기고(S-1), 전송 전 검증은 `issues` 배열의 뒤쪽에 보존한다(S-2).
- **FR-3**: §6.3의 모든 실패 문구는 다음 행동을 포함하고, 그 행동은 현재 동작에서 실제로 통해야 한다.
- **FR-4**: 400은 이슈 경로의 접두로 원인을 나눠 안내한다(S-3).
- **FR-5**: 새로 새로고침을 권하는 문구에는 보내지 않은 초안이 사라진다고 적는다(S-4).
- **FR-6**: 고정 폴더 목록 조회가 실패하고 목록이 비어 있으면 "고정된 프로젝트 폴더가 없습니다"를 표시하지 않는다(S-7).
- **FR-7**: 여러 파일이 함께 쓰는 문장 3개는 `E/lib/error-messages.ts` 한 곳에 둔다(S-5).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (불변)**: 어댑터의 반환 타입과 `issues` 값, 스키마, 프로토콜, `data-*`, `role`·`aria-*`는 그대로다.
- **NFR-2 (번들)**: 583,680B(`570 * 1024`, `packages/embed/scripts/build-embed.mjs:18`) 미만이어야 한다. 현재 567,444B로 여유는 16,236B이고, 증가량은 약 3~4KB로 추정한다.
- **NFR-3 (콘솔)**: 이 변경이 콘솔 error를 만들지 않는다. 경고에는 이슈 요약만 넣고 토큰이나 요청 본문은 넣지 않는다.
- **NFR-4 (폭)**: 420px 패널에서 긴 문구가 가로로 넘치지 않는다.
- **NFR-5 (의존성)**: 신규 라이브러리와 Node 내장 모듈 import가 없다.

## 6. 인터페이스 · 데이터 스키마
props와 데이터 스키마는 바뀌지 않는다. 아래 코드와 문구는 확정안이다.

### 6.1 공용 문장 `packages/embed/lib/error-messages.ts` (신규)
```ts
/** 여러 화면이 함께 쓰는 오류 안내 문장. 용어는 ui-terms.ts 를 따른다. */
export const RELOAD_LOSES_DRAFTS = '새로고침하면 보내지 않은 초안은 사라집니다.';

export const AUTH_FAILED_MESSAGE = `로컬 서버(데몬) 인증에 실패했습니다. 페이지를 새로고침하세요. 그래도 같으면 CSSPicker를 다시 실행하세요. ${RELOAD_LOSES_DRAFTS}`;

export const CHECK_CONNECTION = "패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤";
```

### 6.2 동작 변경
**`E/lib/edit-store/daemon-adapter.ts`**: `issueSummaries`(`:78`)는 순수 함수로 두고 바로 아래에 추가한다.
```ts
/** 원문은 화면 대신 콘솔에 남긴다. e2e 가 console error 0건을 보므로 warn 을 쓴다. */
const rejectedIssues = (data: unknown): string[] => {
  const issues = issueSummaries(data);
  if (issues.length > 0) {
    console.warn('[CSSPicker] 데몬이 요청을 거부했습니다:', issues);
  }
  return issues;
};
```
- `:150`·`:205`·`:328`·`:434`의 `issueSummaries(...)`를 `rejectedIssues(...)`로 바꾼다.
- `generateStylePreview`의 마지막 return(`:586`)은 상태가 400이면 `rejectedIssues(result.data)`를 부른 뒤 `{ kind: 'invalid' }`를 돌려준다. 그 외는 지금처럼 `{ kind: 'network' }`다.
- `getPreviews`·`clearPreviews`·`getStylePreviewConfig`는 400을 따로 구분하지 않으므로 그대로 둔다.

**`E/lib/edit-store/provider.tsx:71-85`**: 상수 5개(`ROOT_PATH_REJECTED`·`ROOT_ORIGIN_REJECTED`·`ROOT_REQUEST_REJECTED`·`ROOT_NETWORK_FAILED`·`ROOT_LIST_FAILED`)는 이 파일에 두고 export하지 않는다(`:17` 규칙). 값은 §6.3과 같다.
```ts
const rootOutcomeMessage = (outcome: {
  readonly kind: 'pairing-required' | 'invalid' | 'network';
  readonly issues?: readonly string[];
}): string => {
  switch (outcome.kind) {
    case 'pairing-required':
      return AUTH_FAILED_MESSAGE;
    case 'invalid': {
      const issues = outcome.issues ?? [];
      if (issues.some((issue) => issue.startsWith('projectRoot:'))) return ROOT_PATH_REJECTED;
      if (issues.some((issue) => issue.startsWith('origin:'))) return ROOT_ORIGIN_REJECTED;
      return ROOT_REQUEST_REJECTED;
    }
    default:
      return ROOT_NETWORK_FAILED;
  }
};
```
- `:276`의 목록 실패는 `outcome.kind === 'pairing-required' ? AUTH_FAILED_MESSAGE : ROOT_LIST_FAILED`를 쓴다.

**`E/lib/diff/draft.ts`**
- `export const INVALID_DRAFT_MESSAGE`를 추가한다.
- `:28-33`(순서 바꾸기): `issues`를 `[INVALID_DRAFT_MESSAGE, ...new Set(원문)]`으로 만든다. 원문은 지금처럼 `parsed.error.issues`의 `message`다.
- `:64`: `` `${change.property} 값을 고치세요: ${validation.message}` ``. 쓰지 않게 되는 `index`는 지운다.
- `:69` 실패 분기의 첫 줄에 `if (issues.length === 0) issues.push(INVALID_DRAFT_MESSAGE);`를 넣는다. 원문은 지금처럼 뒤에 붙는다.

**`E/lib/agent-preview/use-agent-previews.ts`** (모듈 지역 함수)
```ts
const failureMessage = (
  kind: 'pairing-required' | 'invalid' | 'network',
  failed: string,
  retry: string,
): string =>
  kind === 'pairing-required' ? AUTH_FAILED_MESSAGE : `${failed} ${CHECK_CONNECTION} ${retry}`;
```
- `:268`·`:296`·`:336`·`:373`·`:393`에서 쓴다. `revise`(`:373`)만 `outcome.kind === 'invalid'`를 먼저 처리한다.
- 시그니처는 그대로 쓴다. `:268`·`:296`·`:373`은 `retry` 인자 끝에 아래 모듈 지역 상수를 붙인다. `:336`·`:393`과 `invalid` 문구에는 붙이지 않는다(S-10).
```ts
const PREVIEW_GONE_HINT = '시안이 사라졌으면 에이전트에게 미리보기를 다시 요청하세요.';
```

**`IP:86-87` `noticeOfSend`**
```ts
case 'invalid':
  return result.issues.some((issue) => issue.startsWith('items:'))
    ? `한 번에 ${MAX_ITEMS_PER_REQUEST}건까지 전송할 수 있습니다. 대기열에서 초안을 줄인 뒤 다시 전송하세요.`
    : '데몬이 초안을 받지 않아 전송하지 못했습니다. 긴 메모나 CSS를 줄이거나 최근 초안을 되돌린 뒤 다시 전송하세요. 자세한 원인은 브라우저 콘솔에 있습니다.';
```
- `MAX_ITEMS_PER_REQUEST`는 `@csspicker/shared`에서 import한다. 배열 초과는 `items: …`, 항목 내부 오류는 `items.0.…`라 서로 구분된다.

**`IP:1006-1007`**: 목록이 비어 있을 때 `bindingsError === undefined`이면 지금 문구를, 아니면 `null`을 그린다. 목록이 있으면 오류가 있어도 지금처럼 목록을 그린다.

### 6.3 문구 전수표 (바꾸는 문구)
"[인증]"은 `AUTH_FAILED_MESSAGE` 전체 문장이다. `N`·`M`·`{…}`은 실행 중 값이다. "패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤"는 `CHECK_CONNECTION`을, "새로고침하면 보내지 않은 초안은 사라집니다."는 `RELOAD_LOSES_DRAFTS`를 끼워 넣는다. 용어와 명령은 지금처럼 `UI_TERMS`로 끼워 넣는다.

**전송·패널 (`IP`)**
| 위치 | 현재 | 새 문구 | 발생 조건 |
| :--- | :--- | :--- | :--- |
| `IP:83` | N건 전송, M건은 응답에서 확인되지 않았습니다. | N건을 전송했습니다. M건은 전송 여부를 확인하지 못했습니다. 대기열에 초안으로 남은 항목을 다시 전송하세요. | 응답에 `clientChangeId`가 없음. 해당 항목은 초안으로 남는다 |
| `IP:85` | 데몬 인증에 실패했습니다. 데몬 실행 상태를 확인한 뒤 새로고침하세요. | [인증] | 401, 토큰 갱신 실패 |
| `IP:87` `items:` | 전송 형식 오류: {영문} | 한 번에 100건까지 전송할 수 있습니다. 대기열에서 초안을 줄인 뒤 다시 전송하세요. | 초안 100건 초과 |
| `IP:87` 그 외 | 전송 형식 오류: {영문} 또는 전송 형식 오류: 요청을 확인하세요 | 데몬이 초안을 받지 않아 전송하지 못했습니다. 긴 메모나 CSS를 줄이거나 최근 초안을 되돌린 뒤 다시 전송하세요. 자세한 원인은 브라우저 콘솔에 있습니다. | 그 외 400(1MiB 초과 등) |
| `IP:93` | 데몬에 연결할 수 없어 전송하지 못했습니다. 연결 상태를 확인하세요. | 로컬 서버(데몬)와 통신하지 못해 전송하지 못했습니다. 패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 다시 전송하세요. 초안은 그대로 있습니다. | 연결 실패, 5xx·403, 응답 형식 불일치 |
| `IP:386`·`:709` | 요소 정보를 요청하지 못했습니다. | 요소 정보를 요청하지 못했습니다. 요소를 다시 선택하세요. | 방어 코드 |
| `IP:635` | 요소 선택 모드를 전환하지 못했습니다. | 요소 선택 모드를 전환하지 못했습니다. 버튼을 다시 누르세요. | 방어 코드. 상태를 되돌리므로 다시 누르기가 맞다 |
| `IP:655` | 순서 바꾸기 모드를 전환하지 못했습니다. | 순서 바꾸기 모드를 전환하지 못했습니다. 버튼을 다시 누르세요. | 위와 같음 |
| `IP:751` | 마우스 올림 상태 고정을 전환하지 못했습니다. | 마우스 올림 상태 고정을 전환하지 못했습니다. 고정을 껐다가 다시 켜세요. | 방어 코드. 상태를 되돌리지 않는다 |
| `IP:838` | 데몬 인증에 실패했습니다. 데몬 실행 상태를 확인한 뒤 페이지를 새로고침하세요. | [인증] | `pairing: 'required'` |

**프로젝트 폴더 (`E/lib/edit-store/provider.tsx`)**
| 위치 | 현재 | 새 문구 | 발생 조건 |
| :--- | :--- | :--- | :--- |
| `:77` | 데몬 인증이 필요합니다. | [인증] | 401 |
| `:79-81` `projectRoot:` | {영문} | 이 폴더로 고정할 수 없습니다. 실제로 있는 프로젝트 폴더의 전체 경로를 입력하세요. 홈 폴더와 최상위 폴더는 쓸 수 없습니다. | 절대 경로가 아니거나 없는 폴더, 홈·루트·홈의 상위 폴더 |
| `:79-81` `origin:` | {영문} | 이 페이지 주소에서는 폴더를 고정할 수 없습니다. localhost 또는 127.0.0.1 주소로 페이지를 열고 다시 시도하세요. | 루프백이 아닌 주소 |
| `:79-81` 그 외 | {영문} 또는 요청 형식이 올바르지 않습니다. | 데몬이 요청을 받지 않았습니다. 입력한 경로를 확인한 뒤 다시 시도하세요. 자세한 원인은 브라우저 콘솔에 있습니다. | 그 외 400 |
| `:83` 고정·해제·후보 | 데몬에 연결할 수 없습니다. | 로컬 서버(데몬)와 통신하지 못했습니다. 패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 다시 시도하세요. | 후보 조회에는 "후보 다시 찾기" 버튼이 있다 |
| `:276` 목록 | 데몬에 연결할 수 없습니다. | 고정된 폴더 목록을 불러오지 못했습니다. 패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 페이지를 새로고침하세요. 새로고침하면 보내지 않은 초안은 사라집니다. | 목록에는 재시도 수단이 없다(S-6) |
| `:325` | 고정 해제할 폴더가 없습니다. | 고정 해제할 폴더가 없습니다. 이미 해제되었을 수 있으니 페이지를 새로고침해 목록을 확인하세요. 새로고침하면 보내지 않은 초안은 사라집니다. | `deleted: false`. 상태를 갱신하지 않는다 |

**전송 전 검증과 순서 바꾸기 (`E/lib/`)**
| 위치 | 현재 | 새 문구 | 발생 조건 |
| :--- | :--- | :--- | :--- |
| `diff/draft.ts:16` | 전송할 수 있는 CSS가 없습니다 — @로 시작하는 규칙만으로는 미리보기·전송을 할 수 없습니다 | 전송할 수 있는 CSS가 없습니다 — '속성: 값;' 형식으로 입력하세요. @로 시작하는 규칙만으로는 전송할 수 없습니다 | 해석된 선언 0건. `@`가 없는 `asdf`도 해당해 현재 문구는 원인이 틀릴 수 있다 |
| `diff/draft.ts:18` | 속성 변경, 직접 CSS 입력 또는 스타일 요청이 1개 이상 필요 | 속성 변경, 직접 CSS 입력, 스타일 요청 중 하나를 입력하세요 | 메모만 있음 |
| `diff/draft.ts:20` | 스타일 요청은 500자 이하여야 합니다 | 스타일 요청은 500자 이하여야 합니다 — 문장을 줄이세요 | 길이 초과 |
| `diff/draft.ts:64` | changes[0]: {이유} | color 값을 고치세요: {이유}. `color` 자리에는 해당 속성 이름이 온다 | 값에 `{ } <` 또는 닫히지 않은 따옴표·주석 |
| `diff/draft.ts:32`·`:71` | {zod 영문} | 전송할 수 없는 초안입니다 — 긴 메모나 CSS를 줄이세요. 그래도 같으면 되돌린 뒤 요소를 다시 선택하세요 | 메모·CSS 65,536자 초과 등 |
| `diff/raw-css.ts:23` | "<" 문자는 사용할 수 없습니다 | "<" 문자는 사용할 수 없습니다 — "<"를 지우세요 | 입력값 |
| `diff/raw-css.ts:24` | 주석(/* … */)이 닫히지 않았습니다 | 주석(/* … */)이 닫히지 않았습니다 — 끝에 */를 붙이세요 | 입력값 |
| `diff/raw-css.ts:25` | 따옴표 문자열이 닫히지 않았습니다 | 따옴표 문자열이 닫히지 않았습니다 — 같은 따옴표로 닫으세요 | 입력값 |
| `overlay/dom-move-history.ts:8` | 페이지가 다시 그려져 화면 순서를 바꾸지 못했습니다 | 페이지가 다시 그려져 화면 순서를 바꾸지 못했습니다. 화면 순서가 다르면 페이지를 새로고침하세요. 새로고침하면 보내지 않은 초안은 사라집니다. | 되돌리기·다시 실행·개별 삭제(`:200`·`:221`·`:271`) |

**에이전트 미리보기**: 앞 5행의 위치는 `E/lib/agent-preview/use-agent-previews.ts`다.
| 위치 | 현재 | 새 문구 | 발생 조건 |
| :--- | :--- | :--- | :--- |
| `:268` | 시안 전환을 데몬에 동기화하지 못했습니다. | 바꾼 시안을 저장하지 못했습니다. 패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 시안을 다시 누르세요. 시안이 사라졌으면 에이전트에게 미리보기를 다시 요청하세요. | 화면은 이미 바뀜. 같은 시안을 다시 눌러도 요청된다 |
| `:296` | 시안 확정에 실패했습니다. | 시안을 확정하지 못했습니다. 패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 '마음에 듦 → 소스 반영'을 다시 누르세요. 시안이 사라졌으면 에이전트에게 미리보기를 다시 요청하세요. | 데몬이 유지되면 세션 유지 |
| `:336` | 되돌리기 요청에 실패했습니다. | 시안을 되돌리지 못했습니다. 패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 '되돌리기'를 다시 누르세요. | 페이지에서는 먼저 지워지고 세션은 남는다 |
| `:373` | 수정 피드백 전송에 실패했습니다. | 수정 피드백을 보내지 못했습니다. 패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 '조금만 더 수정'을 눌러 내용을 다시 입력하세요. 시안이 사라졌으면 에이전트에게 미리보기를 다시 요청하세요. | 입력이 지워진다 |
| `:393` | 미리보기 정리에 실패했습니다. | 미리보기를 닫지 못했습니다. 패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 '미리보기 닫기'를 다시 누르세요. | 세션 유지 |
| `:373` `invalid` | 수정 피드백 전송에 실패했습니다. | 수정 피드백을 보내지 못했습니다. 1,000자 이하로 줄여 '조금만 더 수정'에 다시 입력하세요. | 1,000자 초과 |
| 위 5개 동작의 인증 실패 | 각 행의 현재 문구 | [인증] | 401 |
| `E/components/AgentPreviewPanel.tsx:147` | 대상 요소를 찾지 못했습니다: {선택자} | 대상 요소를 찾지 못했습니다. 에이전트에게 미리보기를 다시 요청하세요: {선택자} | 선택자 불일치 |

**스타일 요청 (`E/components/StyleRequestInput.tsx`)**
| 위치 | 현재 | 새 문구 | 발생 조건 |
| :--- | :--- | :--- | :--- |
| `:44` | AI 응답이 늦어 중단했습니다 | AI 응답이 늦어 중단했습니다. 다시 시도하세요 | 시간 초과 2종 |
| `:45` | AI 서비스 오류로 미리보기를 만들지 못했습니다 | AI 서비스 오류로 미리보기를 만들지 못했습니다. 잠시 후 다시 시도하고, 계속되면 API 키를 확인하세요 | 상위 서비스 오류. 지원하지 않는 키 종류도 해당한다(`README.md:357`) |
| `:49` | AI 서비스가 API 키를 거부했습니다. 키를 확인하세요 | AI 서비스가 API 키를 거부했습니다. CSSPicker 폴더에서 `pnpm daemon llm set`을 실행해 키를 다시 등록하세요 | 상위 401. 명령은 `UI_TERMS.daemonCommand`로 끼워 넣는다 |
| `:53` | AI 응답을 해석하지 못했습니다 | AI 응답을 해석하지 못했습니다. 다시 시도하거나 문장을 바꿔 보세요 | `invalid-model-output` |
| `:54` | AI가 이 요청을 거절했습니다 | AI가 이 요청을 거절했습니다. 문장을 바꿔 다시 시도하세요 | `model-refused` |
| `:55` | AI가 적용할 스타일을 찾지 못했습니다 | AI가 적용할 스타일을 찾지 못했습니다. 원하는 모양을 더 구체적으로 적어 보세요 | `no-applicable-declarations` |
| `:56` | AI 미리보기 요청 형식이 맞지 않습니다 | AI 미리보기 요청을 보내지 못했습니다. 문장을 줄이거나 요소를 다시 선택하세요 | 400 |
| `:59` | 데몬에 연결할 수 없어 AI 미리보기를 만들지 못했습니다 | 데몬에 연결할 수 없어 AI 미리보기를 만들지 못했습니다. 연결 상태를 확인한 뒤 다시 시도하세요 | `network` |
| `:99` | 대상 요소를 찾지 못해 미리보기를 적용하지 않았습니다 | 대상 요소를 찾지 못해 미리보기를 적용하지 않았습니다. 요소를 다시 선택하세요 | `detached` |
| `:101` | 대상 요소가 1개가 아니어서 미리보기를 적용하지 않았습니다 | 대상 요소가 1개가 아니어서 미리보기를 적용하지 않았습니다. 요소를 다시 선택하세요 | `ambiguous` |

### 6.4 유지하는 문구
| 대상 | 사유 |
| :--- | :--- |
| `IP:89-91` 429 문구 2개, `IP:397`, `IP:493`, `IP:555`, 연결 실패 배너(`IP:841-846`), `E/lib/diff/raw-css.ts:22`, `E/lib/overlay/dom-move-history.ts:10-17`의 3개, `E/lib/agent-preview/use-agent-previews.ts:348`, `E/components/StyleRequestInput.tsx:50`·`:57`·`:68`, 클립보드 실패, `E/components/QueueItemRow.tsx:148`·`:231`, `E/lib/edit-store/selectors.ts:47`, `ConnectionStatus`, `IP:903`, `E/components/PlainControlsSection.tsx:157` | 행동 안내가 이미 있다 |
| `E/components/StyleRequestInput.tsx:97` "미리보기 실패: 적용 가능한 속성이 없습니다", `FAILURE_REASON_LABELS` | INT-20261225-011029 범위 |
| `E/lib/hover-pin/mode.ts` 폴백 안내, `HoverPinToggle` 제한 안내 | 자동으로 대체된 상태의 안내이고 사용자가 할 일이 없다 |
| `skipReason` 원문 | 에이전트가 쓴 사유 데이터 |
| `E/components/PreviewEmulationToggle.tsx:33-34`, AgentRunStatus, PairingBanner | embed에서 도달하지 않거나 마운트되지 않는다 |
| `E/lib/edit-store/selectors.ts:30`·`:33`·`:39` | 패널은 초안이면서 되돌리지 않은 항목만 편집 화면에 넘기고(`IP:156-163`), `:39`의 대체 문구는 `issues`가 비었을 때만 쓰여 화면에 나오지 않는다 |
| `IP:80`, `E/components/BatchQueue.tsx:135`, `E/components/Breadcrumb.tsx:22`·`:34`, `E/lib/plain-controls/derive.ts:25`·`:68`, `E/components/AgentPreviewPanel.tsx:159` | 실패가 아니라 비어 있음·제한을 알리는 상태 안내 |

## 7. 예외 · 엣지 케이스
1. **원문이 없는 400**: 본문이 스키마와 다르면 `issues`가 빈 배열이다. 일반 문구를 표시하고 경고는 남기지 않는다.
2. **본문 1MiB 초과**: 이슈에 `path`가 없어 접두 없이 원문만 온다. "그 외" 문구가 나온다.
3. **항목 내부 오류와 중복 ID**: `items.0.…` 형태라 100건 안내로 잘못 가지 않는다.
4. **데몬의 `path` 값이 바뀐 경우**: 일반 문구로 떨어지고 영문은 노출되지 않는다.
5. **고정과 해제 모두 `rootOutcomeMessage`를 쓴다**: 해제·후보 조회에는 `origin:`만 올 수 있어 폴더 문구가 나오지 않는다.
6. **여러 검증 실패가 겹친 초안**: 한국어 이유가 이미 있으면 `INVALID_DRAFT_MESSAGE`를 넣지 않는다. 화면은 지금처럼 첫 이유만 보여준다.
7. **목록이 있는데 다시 조회하다 실패한 경우**: 오류와 기존 목록을 함께 보여준다.
8. **데몬 재시작 뒤의 되돌리기·닫기 실패**: 시안이 사라지면 목적이 이루어지므로 추가 안내가 없다(S-10).
9. **응답만 유실된 전송**: 다시 전송하면 중복될 수 있다(R-1).

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1·FR-4): 전송 400, 폴더 400, 전송 전 검증 실패에서 화면에 영문 원문이 없고 §6.3의 원인별 문구가 나온다.
- **AC-2** (FR-2·NFR-3): 데몬 400이면 `console.warn`이 원문과 함께 1회 호출되고, 네트워크 실패에는 0회다. 전송 전 검증 원문은 `issues[1]` 이후에 있다.
- **AC-3** (FR-3): §6.3의 모든 문구가 표와 같고, 안내대로 하면 복구된다.
  - 전송: 데몬을 끈 상태에서 실패한 뒤, 데몬을 다시 켜고 전송하면 성공한다.
  - (a) 데몬이 유지된 채 시안 확정·피드백이 일시 실패: 안내한 버튼으로 복구된다.
  - (b) 데몬 재시작: 시안이 사라지고, 에이전트에게 미리보기를 다시 요청하면 새 시안이 나온다.
- **AC-4** (FR-5): `RELOAD_LOSES_DRAFTS` 문장이 [인증], 목록 실패(`:276`), 해제할 폴더 없음(`:325`), 순서 바꾸기 실패(`dom-move-history.ts:8`)에 들어 있다.
- **AC-5** (FR-6): 목록 조회가 실패하면 오류만 보이고 "고정된 프로젝트 폴더가 없습니다"는 없다. 조회에 성공하고 0건이면 지금처럼 보인다.
- **AC-6** (FR-7·NFR-1): 공용 문장 3개의 정의가 `E/lib/error-messages.ts`에만 있다. `daemon-adapter.test.ts`의 기존 `issues` 단언이 수정 없이 통과한다.
- **AC-7** (NFR-2·NFR-3·NFR-4·NFR-5): 단위·e2e 전체 통과, 번들 583,680B 미만, 번들에 `전송 형식 오류`와 `` changes[${ `` 0건, 420px에서 새 가로 넘침 0건, 콘솔 error 0건(네트워크 리소스 로그 제외), 새 의존성 0건이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 5개 영역 조사(zAgent-researcher) 결과 문제가 확인된 부분을 4개 intent로 등록한다(용어와 첫 사용 안내는 통합). embed에 마운트되지 않는 PairingBanner·AgentRunStatus, 디자인 토큰 전면 개편, 레이아웃 구조 변경은 제외한다. 근거: 사용자 지시 2026-12-24와 조사 결과. 폐기 대안: 5개 영역 각 1 intent.
- **D-02**: intent 등록만 하고 구현은 추후(spec/plan 선행). 폐기 대안: 즉시 구현. 이후 사용자가 전체 구현을 지시했으므로 이 문서로 게이트를 충족한 뒤 진행한다.
- **D-03**: 그룹 2/4, 오류 메시지 사용자화·해결 행동 안내만 단독 분리한다. 근거: 독립 결과, 영향 경계, 의존 0, 독립 검증. 폐기 대안: 단일 intent로 묶음.

### 명세 단계 설계 결정
- **S-1**: 원문은 콘솔 `warn`에 남긴다. 데몬 400만 어댑터 한 곳에서 기록하며, 이슈 문구에는 토큰이 들어가지 않는다. 폐기 대안: 화면 "상세 보기"(새 상태·UI가 필요하고 비전문가에게 소음), `console.error`(e2e의 오류 0건 검사와 충돌).
- **S-2**: 전송 전 검증 원문은 `issues` 배열의 뒤쪽에 보존하고 콘솔에는 남기지 않는다. 근거: `buildDraft`는 렌더마다 모든 항목에 실행되어 로그가 쏟아지고, 입력만으로 재현된다.
- **S-3**: 400은 경로 접두(`items:`·`projectRoot:`·`origin:`)로 구분한다. 폐기 대안: 영문 본문 비교(데몬 문구가 바뀌면 깨짐), 데몬에 오류 코드 추가(공용 계약 변경).
- **S-4**: 새로 새로고침을 권하는 문구에는 초안이 사라진다고 적는다. 이미 새로고침을 안내하던 유지 문구(§6.4)는 바꾸지 않는다. 폐기 대안: 초안 저장 기능(범위 밖).
- **S-5**: 공용 문장은 `error-messages.ts` 하나에 3개만 둔다. 근거: `ui-terms.ts`는 용어만 담기로 했고(INT-20261224-130819), 인증 문장은 3개 파일이 함께 쓴다. 폐기 대안: 전체 오류 사전.
- **S-6**: 목록 조회 실패는 새로고침을 안내한다. 폐기 대안: 연결 복구 시 자동 재조회(동작 변경, 후속 후보).
- **S-7**: 오류 중에는 "고정된 프로젝트 폴더가 없습니다"를 숨긴다. 근거: 문구가 사실과 맞으려면 필요한 유일한 표시 조건 변경이다.
- **S-8**: 도달하지 않는 catch도 문구만 고친다. 근거: 제안 결과 ②가 "모든 실패 문구"다. 코드 제거는 INT-20261225-003524 범위다.
- **S-9**: `role`·`aria-*`는 건드리지 않는다. INT-20261224-130821이 오류와 일반 notice를 구분하려면 `notice`에 종류가 필요하지만 여기서 미리 만들지 않는다.
- **S-10**: 시안 전환·확정·피드백의 네트워크 실패 문구 끝에 "시안이 사라졌으면 에이전트에게 미리보기를 다시 요청하세요."를 붙인다. 근거: 구현 중 실측에서 데몬을 재시작하면 시안과 버튼이 사라져 "다시 누르세요"만으로는 복구되지 않았다(§1 확인 사실 11). 되돌리기·닫기는 시안이 사라지면 목적이 달성되므로 그대로 둔다. 폐기 대안: 데몬에 시안 저장(범위 밖).

### 환경·재현
- 조사 대상은 `packages/embed/{embed,components,lib}/**/*.tsx`(`*.test.tsx` 제외)다. 미마운트 근거는 `packages/embed/embed/styles.css:4` `@source not '../components/AgentRunStatus.tsx';`와 `:6` `@source not '../components/PairingBanner.tsx';`다(조사 2026-12-24).
- 제약: 요청 범위만 최소 수정, `pnpm --filter @csspicker/embed test`로 검증, Node 내장 모듈 import 금지.
- 가정: 기존 테스트의 문자열 단언을 갱신해야 한다. 대상은 `plan.md` §4에 있다.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 응답만 유실된 경우 다시 전송하면 중복될 수 있다. 데몬에서 `clientChangeId` 중복 제거 코드를 찾지 못했다 | 중간 | 지금도 같은 동작이다. 이번에 바꾸지 않는다 |
| R-2 | 접두 구분이 데몬의 `path` 값에 기댄다 | 낮음 | 바뀌면 일반 문구로 떨어진다(§7-4) |
| R-3 | 문구가 길어져 패널이 길어지거나 넘친다 | 낮음 | 420px 실측. 320px은 INT-20261224-130822 |
| R-4 | 원문을 화면에서 치워 문제 신고가 어려워진다 | 낮음 | 일반 문구가 브라우저 콘솔을 안내한다 |
| R-5 | 후속 intent의 `경로:라인`이 어긋난다 | 중간 | §2 경계 표의 intent는 이 작업 뒤 위치를 다시 대조한다 |
| R-6 | 데몬 재시작 뒤 다시 연결되면 오류 문구도 시안과 함께 사라져 안내를 못 볼 수 있다 | 낮음 | 연결이 끊긴 동안에는 보인다. 시안 저장은 후속 후보다 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3(현재 위치 대조)·§6 | §2·§4 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§9 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2·§6.4 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§6.1·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정 2건 | §1(확인 사실 9)·§9 | §4·§5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 | §2(Step 1)·§3 | 기록 |

- **새 세션 모의 독해**: 통과. 문구 전수표, 넣을 코드, 고칠 테스트 위치, 검사 명령이 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
