# Plan: 오류 메시지 사용자화·해결 행동 안내
- Intent: [INT-20261224-130820](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T13:08:20+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: `@csspicker/embed` 한 패키지의 문구와 작은 분기 변경이다. 스키마·프로토콜·의존성·공개 계약은 그대로다. 소스 10개(신규 1), 단위 테스트 9개, e2e 1개, 문서 1개로 모두 21개 파일이라 Tier 1은 아니다.
- **추가 확인**: 화면 문구가 e2e 단언에 쓰이고 복구 동작을 실제로 봐야 하므로 e2e 전체와 브라우저 실측을 더한다.
- 배포·계약 자산 경로 변경과 규칙 4 사전 승인 사유는 없다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: CSS 비전문가가 오류를 보고 무엇이 잘못됐고 다음에 무엇을 할지 알 수 있어야 한다.
- **공통**: 약칭은 spec과 같다. 라인이 다르면 spec의 "현재" 문자열로 찾는다. 테스트는 문구 상수를 import하지 않고 문자열을 직접 단언한다.

### Step 1. 선행 확인과 기준 기록
- **변경 파일**: 없음
- **작업**: INT-20261224-130819 변경이 커밋되어 있는지 확인한다(`0ed5bab`). `pnpm build` 후 번들 크기와 `pnpm lint`의 기존 위반을 기록한다. §4의 옛 문구 검사가 변경 전 번들에서 검출되는지도 확인한다.
- **검증**: 기준값이 모두 기록됨
- **롤백**: 해당 없음

### Step 2. 공용 문장·어댑터·프로젝트 폴더
- **변경 파일**: `E/lib/error-messages.ts`(신규), `E/lib/edit-store/daemon-adapter.ts`, `E/lib/edit-store/provider.tsx`, 두 파일의 테스트
- **작업**: spec §6.1, §6.2의 해당 항목, §6.3의 프로젝트 폴더 표를 적용한다. U-1·U-2를 추가하고 `provider.test.tsx` 단언을 고친다.
- **검증**: 해당 테스트 2개 통과. `daemon-adapter.test.ts`의 기존 단언은 고치지 않음
- **롤백**: 신규 파일 삭제, 나머지 `git checkout --`
- **충족**: FR-1·FR-2·FR-4·FR-5·FR-7

### Step 3. 전송 전 검증과 순서 바꾸기
- **변경 파일**: `E/lib/diff/draft.ts`, `E/lib/diff/raw-css.ts`, `E/lib/overlay/dom-move-history.ts`, 테스트 4개(`draft`·`raw-css`·`selectors`·`EditPanel`)
- **작업**: spec §6.2의 `draft.ts` 항목과 §6.3의 해당 표를 적용한다. U-6·U-7을 추가하고 `selectors`·`EditPanel` 단언을 고친다.
- **검증**: 해당 테스트 4개와 `dom-move-history.test.ts` 통과
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-1·FR-2·FR-3·FR-5

### Step 4. 에이전트 미리보기와 스타일 요청
- **변경 파일**: `E/lib/agent-preview/use-agent-previews.ts`, `E/components/AgentPreviewPanel.tsx`, `E/components/StyleRequestInput.tsx`, 테스트 2개(`use-agent-previews`·`StyleRequestInput`)
- **작업**: spec §6.2의 `failureMessage`·`PREVIEW_GONE_HINT`와 §6.3의 해당 표 2개를 적용한다. `FAILURE_REASON_LABELS`와 `StyleRequestInput.tsx:97`은 건드리지 않는다. U-5·U-8을 추가한다.
- **검증**: 해당 테스트와 `style-preview-flow.test.tsx` 통과
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-3

### Step 5. InspectorPanel
- **변경 파일**: `IP`, `E/embed/InspectorPanel.test.tsx`
- **작업**: spec §6.2의 `noticeOfSend`·빈 목록 조건과 §6.3의 전송·패널 표를 적용한다. U-3·U-4를 추가한다.
- **검증**: `pnpm --filter @csspicker/embed test` exit 0
- **롤백**: 위 2개 파일 `git checkout --`
- **충족**: FR-1·FR-3·FR-4·FR-6

### Step 6. e2e 단언과 문서
- **변경 파일**: `e2e/tests/ui/style-preview-llm.spec.ts`, `docs/code-asset-index/COMPONENTS.md`
- **작업**: e2e `:278`의 완전 일치 문구를 새 문구로 바꾼다. `COMPONENTS.md`에 `error-messages.ts`의 상수 3개를 등록한다. README는 바꾸지 않는다.
- **검증**: `pnpm typecheck:e2e` exit 0
- **롤백**: 위 2개 파일 `git checkout --`
- **충족**: AC-7의 준비

### Step 7. 전체 검증
- **변경 파일**: 없음
- **작업**: 빌드 → 옛 문구 검사 → e2e → 브라우저 실측 순으로 §4를 모두 실행한다. 다른 e2e가 실행 중이면 끝난 뒤 시작한다.
- **검증**: §4 합격 기준 충족
- **롤백**: §5 전체 롤백
- **충족**: AC-1~AC-7

## 3. Intent 태스크 매핑
제안 결과 ①은 원문의 사용자 문구 매핑, ②는 모든 실패 문구의 다음 행동 1줄이다.

| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] 선행 확인과 기준 기록 | 전체(비교 기준) | Step 1 |
| T-02 [P2] 공용 문장 `error-messages.ts`, 데몬 400 원문의 콘솔 경고, 프로젝트 폴더 문구·테스트 (depends: T-01) | ①·② | Step 2 |
| T-03 [P2] 전송 전 검증·직접 CSS·순서 바꾸기 문구·테스트 (depends: T-02) | ①·② | Step 3 |
| T-04 [P2] 에이전트 미리보기·스타일 요청 문구·테스트 (depends: T-02) | ② | Step 4 |
| T-05 [P2] InspectorPanel 전송·패널 문구와 빈 목록 표시 조건·테스트 (depends: T-03, T-04) | ①·② | Step 5 |
| T-06 [P2] e2e 단언 1곳과 COMPONENTS.md 갱신 (depends: T-05) | 전체(회귀 방지) | Step 6 |
| T-07 [P2] 빌드·옛 문구 검사·e2e·브라우저 실측 (depends: T-06) | 전체 | Step 7 |

- 인계 지시(`spec.md`·`plan.md` 선행)는 이 두 문서로 충족한다. 권장 순서는 INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447~INT-20261224-125449 → 이 그룹(INT-20261224-130819~INT-20261224-130822)이며, 이 작업은 INT-20261224-130819 다음이다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 21개, 기준 ≤3개·단일 모듈)·③(FR 7건 + AC 7건 = 14건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` · `pnpm typecheck:e2e` | exit 0 |
| 린트 | `pnpm lint` | 새 위반 0건. 다른 intent 문서의 줄번호 참조 4건은 이 작업과 무관한 기존 위반이다 |
| 포맷 | `pnpm exec oxfmt --check <packages 아래 변경 파일>` | exit 0 |
| 빌드 | `pnpm build` 후 `stat -c %s packages/embed/dist/inspector.iife.js` | exit 0, 583,680B 미만 |
| 옛 문구 | `grep -cE '전송 형식 오류\|changes\[\$\{' packages/embed/dist/inspector.iife.js`(표 안의 `\|`는 `|`로 실행) | 0. 변경 전 번들에서는 2다 |
| 공용 문장 | `grep -rnE "보내지 않은 초안은 사라집니다\|인증에 실패했습니다\|위쪽 연결 상태가" packages/embed/components packages/embed/embed packages/embed/lib --include=*.ts --include=*.tsx --exclude=*.test.*`(위와 같음) | `error-messages.ts`에만 있음(AC-6) |
| e2e | `pnpm test:e2e` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

### 고칠 단언
| 파일 | 라인 | 내용 |
| :--- | :--- | :--- |
| `E/lib/diff/draft.test.ts` | 64, 105, 129 | 129는 `color 값을 고치세요`가 있고 `changes[`가 없는지 본다 |
| `E/lib/edit-store/selectors.test.ts` | 114 | 새 CSS 없음 문구 |
| `E/lib/edit-store/provider.test.tsx` | 652, 657-659, 665, 673, 692 | `origin: bad`는 주소 문구가 된다. 652는 목록의 인증 실패라 [인증]이다 |
| `E/components/EditPanel.test.tsx` | 138 | 새 빈 초안 문구 |
| `e2e/tests/ui/style-preview-llm.spec.ts` | 278 | `toHaveText` 완전 일치 |

### 고치지 않고 통과해야 하는 것
- `E/embed/InspectorPanel.test.tsx:459`, `E/components/StyleRequestInput.test.tsx:227`·`:237`, `E/embed/style-preview-flow.test.tsx`: 부분 일치이고 문구 앞부분이 그대로다. `StyleRequestInput.test.tsx:327-338`의 기존 열도 그대로 두고 U-8의 열만 더한다.
- `e2e/tests/ui/daemon-429-notices.spec.ts:88`·`:119`.
- `E/lib/edit-store/daemon-adapter.test.ts:35-50`·`:232-250`: 원문 `issues` 값이 그대로라는 증거다.
- `E/components/BatchQueue.test.tsx`·`E/components/QueueItemRow.test.tsx`·`E/lib/edit-store/reducer.test.ts`의 오류 문자열은 임의 입력값이라 바꾸지 않는다.

### 추가할 단위 테스트 (변경을 되돌리면 실패해야 한다)
| ID | 파일 | 단언 |
| :--- | :--- | :--- |
| U-1 | `daemon-adapter.test.ts` | 400이면 `console.warn`에 `items: Too many items`가 1회 전달된다. 네트워크 실패에는 0회다 |
| U-2 | `provider.test.tsx` | `projectRoot: projectRoot must be an existing absolute directory`이면 폴더 문구이고 `must be`가 없다. `origin:`이면 주소 문구다 |
| U-3 | `InspectorPanel.test.tsx` | `/changes` 전송이 `items` 400이면 `100건까지`, 경로 없는 400이면 `브라우저 콘솔`이 있다. 둘 다 영문 원문이 패널에 없다 |
| U-4 | `InspectorPanel.test.tsx` | 목록 조회가 실패하면 오류는 보이고 `고정된 프로젝트 폴더가 없습니다`는 없다 |
| U-5 | `use-agent-previews.test.ts` | 5개 동작의 네트워크 실패 문구에 §6.3의 다시 누를 대상이 있다. 전환·확정·피드백에는 `시안이 사라졌으면 에이전트에게 미리보기를 다시 요청하세요.`가 있고 되돌리기·닫기에는 없다. 인증 실패는 [인증], 피드백 400은 `1,000자`다 |
| U-6 | `draft.test.ts` | 65,537자 메모와 `fromIndex === toIndex` 이동에서 `issues[0]`이 한국어 문구이고 원문은 `issues[1]` 이후에 있다 |
| U-7 | `raw-css.test.ts` | 3개 문구에 `지우세요`·`붙이세요`·`닫으세요`가 있다 |
| U-8 | `StyleRequestInput.test.tsx` | 이유별 `it.each`에 행동 문구 열을 더한다 |

### 브라우저 실측
| ID | 확인 | AC |
| :--- | :--- | :--- |
| M-1 | 없는 경로와 홈 폴더로 고정하면 폴더 문구가 나오고, 콘솔 경고에 원문이 있음 | AC-1·AC-2 |
| M-2 | 데몬을 끈 뒤 전송하면 통신 실패 문구가 나오고 초안이 남음. 다시 켜고 "연결됨"이 된 뒤 전송하면 성공 | AC-3 |
| M-3 | `/project-roots` GET만 실패시켜 페이지를 열면 목록 오류만 보이고 "없습니다"는 없음. 실패를 풀고 새로고침하면 복구. 패널 스크립트를 데몬이 제공하므로 데몬은 켜 둔다 | AC-3·AC-5 |
| M-4a | 데몬을 켜 둔 채 시안 확정·피드백 요청만 일시 실패시키면 새 문구가 나오고, 실패를 푼 뒤 안내한 버튼으로 복구됨 | AC-3(a) |
| M-4b | 데몬을 끄고 시안 확정이 실패하면 새 문구가 나옴. 데몬을 재시작해 다시 연결되면 시안이 사라지고, 에이전트가 미리보기를 다시 만들면 새 시안이 나옴 | AC-3(b) |
| M-5 | 직접 CSS에 `<`와 닫히지 않은 따옴표를 넣으면 새 문구가 나옴 | AC-3 |
| M-6 | 420px에서 긴 문구가 가로로 넘치지 않고, 콘솔 error 0건(네트워크 리소스 로그 제외) | AC-7 |

## 5. 리스크 · 파급
- **파급**: 모든 embed 패널 사용자의 오류 문구가 바뀐다. 전송 데이터와 API는 그대로다. 표시 조건은 빈 목록 문구 하나만 바뀐다.
- **제약**: 요청 범위만 최소 수정한다. 신규 라이브러리와 Node 내장 모듈 import는 없다. `role`·`aria-*`·폭 CSS는 건드리지 않는다(S-9).
- **결정 준수**: D-01의 제외 범위와 D-03의 분리를 지킨다. 영문 본문을 비교하거나 데몬 계약을 바꾸지 않는다(S-3). 전체 오류 사전을 만들지 않는다(S-5). 데몬에 시안을 저장하지 않는다(S-10).
- **중복 전송(R-1)**: 응답만 유실된 경우의 기존 동작이며 이번에 바꾸지 않는다.
- **비목표**: spec §2의 후속 후보 5건은 구현하지 않고 완료 때 `result.md`의 후속 후보로 옮긴다.
- **후속 작업(R-5)**: INT-20261224-130821·INT-20261224-130822·INT-20261225-011029·INT-20261225-011030·INT-20261225-003524·INT-20261225-003526은 이 작업 뒤 위치를 다시 대조한다.
- **가정**: 번들 증가량은 추정이며 Step 7에서 실측한다. 기존 테스트의 문자열 단언은 위 목록대로 갱신한다.
- **전체 롤백**: 커밋 전이면 변경 파일을 `git checkout --`으로 되돌리고 `E/lib/error-messages.ts`를 지운다. 커밋 후면 `git revert`한다. 이후 `pnpm build`로 번들을 다시 만든다. 저장 데이터·계약 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1 선행 확인·기준 기록"] --> B1{"130819가 커밋됐는가?"}
  B1 -- "아니오" --> X["대기"]
  B1 -- "예" --> S2["Step 2 공용 문장·어댑터·프로젝트 폴더"]
  S2 --> S3["Step 3 전송 전 검증·순서 바꾸기"]
  S2 --> S4["Step 4 에이전트 미리보기·스타일 요청"]
  S3 --> S5["Step 5 InspectorPanel"]
  S4 --> S5
  S5 --> S6["Step 6 e2e 단언·문서"]
  S6 --> S7["Step 7 전체 검증"]
  S7 -- "불합격" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S7
  S7 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F
  C -- "PASS" --> D["완료 처리"]
```
