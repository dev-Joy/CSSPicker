# Plan: 좁은 패널 폭 대응(버튼 줄바꿈·넘침 방지)
- Intent: [INT-20261224-130822](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T13:08:22+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: `@csspicker/embed` 한 패키지의 클래스·CSS 변경이다. 공용 계약·스키마·의존성·export 시그니처는 그대로다. 소스 12개, 단위 테스트 5개, 신규 e2e 1개로 모두 18개 파일이라 Tier 1은 아니다. P-1과 P-3의 재현을 반영한 뒤에도 파일 수는 같다.
- **추가 확인**: 배치는 단위 테스트로 증명할 수 없으므로 브라우저 e2e와 실측을 더한다.
- 배포·계약 자산 경로 변경과 규칙 4 사전 승인 사유는 없다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: 좁은 창에서도 버튼과 상태를 읽고 누를 수 있어야 한다.
- **공통**: 약칭과 `S-n`·`P-n`은 spec과 같다. 라인이 다르면 spec이 인용한 코드로 찾는다.

### Step 1. 선행 확인과 변경 전 실측 (P-1~P-4)
- **변경 파일**: 없음(임시 스크립트는 저장소 밖에 둔다)
- **작업**:
  - INT-20261224-130821이 커밋됐는지 확인한다. 아니면 착수하지 않는다. 다른 에이전트의 e2e가 실행 중이면 끝나기를 기다린다.
  - spec §6.1의 위치를 커밋된 코드와 다시 대조한다. `pnpm build` 후 번들 크기와 `pnpm lint`의 기존 위반을 기록한다.
  - 맑은 고딕을 `FONTCONFIG_FILE=<fonts.conf>`로 적용한다. `e2e/fixtures/browser.ts`가 환경 변수를 브라우저에 넘긴다. 앞선 작업의 설정은 세션 scratchpad의 `m-130820/fonts.conf`에 있다. 없으면 `system-ui`와 `sans-serif`에 Segoe UI와 Malgun Gothic을 우선하는 fontconfig를 다시 만든다.
  - Tailwind가 있는 fixture `vite-react19-shadcn-tw4`와 없는 fixture `single-html-static`에서 vp 303·320·360·420, 위치 3종을 spec §6.4의 `layoutIssues`로 잰다. 상태는 N-1~N-3과 같게 만든다. `IP:892`는 vp 240~260도 잰다.
- **결과별 처리**:

  | 전제 | 확인할 것 | 처리 |
  | :--- | :--- | :--- |
  | P-1 | `ignoreDefaultArgs: ['--hide-scrollbars']`로 띄운 브라우저에서 띄우기 패널 왼쪽이 화면 밖인지 | 재현: Step 3에서 spec §6.2 적용. 미재현: 그대로 |
  | P-2 | spec §6.1의 각 행이 접히거나 넘치는지 | vp 303~420에서 재현 안 되면 그 변경과 테스트를 뺀다. `BatchQueue`는 유지(S-8) |
  | P-3 | 표에 없는 행이 잡히는지(spec §9의 후보 5곳) | 접힘·넘침: 같은 방식의 클래스 1개만 추가하고 spec에 기록. 여백만 부족: 그대로. vp 320 미만에서만 잡히고 클래스 1개로 안 풀림: 고치지 않고 그 시나리오의 훑기 시작 폭만 올림 |
  | P-4 | 긴 오류 문구와 `[data-move-shortcuts]`가 vp 320에서 넘치는지 | 세로로만 늘어남: 변경 없음. 넘침: Step 3의 `break-word` 뒤 재확인 |

- **검증**: 기준값, 전제 4건의 결과와 선택한 처리, 변경 전 표가 기록됨. P-3으로 파일이 늘면 §4의 파일 수도 고친다
- **결과**: P-1 재현(§6.2 적용), P-2 재현(`BatchQueue`는 S-8대로 유지), P-3 일부 재현(`IP:892`에 `flex-wrap` 추가, `EditPanel` 2곳은 vp 240에서만 걸려 미수정), P-4 넘침 없음. 수치는 spec §9에 있다
- **롤백**: 해당 없음

### Step 2. e2e를 먼저 작성
- **변경 파일**: `e2e/tests/ui/panel-narrow.spec.ts`(신규)
- **작업**: §4의 N-1~N-5를 쓴다. Step 1의 번들로 실행해 실패를 확인한다.
- **검증**: `pnpm typecheck:e2e` exit 0. N-1~N-5가 접힘·넘침 때문에 실패한다. 기본 글꼴에서 통과하는 것이 있으면 맑은 고딕으로 실패를 확인하고 기록한다
- **롤백**: 신규 파일 삭제
- **충족**: AC-1~AC-3의 검증 수단

### Step 3. 패널 공통
- **변경 파일**: `E/embed/styles.css`, `IP`, `C/ConnectionStatus.tsx`, `C/PreviewEmulationToggle.tsx`, `C/PickToolbar.tsx`, `C/PickToolbar.test.tsx`, `C/ConnectionStatus.test.tsx`
- **작업**: spec §6.1의 해당 행을 적용한다. P-1이 재현됐으면 §6.2도 적용한다. U-2·U-3을 추가한다.
- **검증**: 해당 테스트 2개 통과
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-1·FR-2·FR-3·FR-4·FR-5

### Step 4. 큐
- **변경 파일**: `C/BatchQueue.tsx`, `C/StatusBadge.tsx`, `C/QueueItemRow.tsx`, `C/StatusBadge.test.tsx`
- **작업**: spec §6.1의 해당 행을 적용하고 U-1을 추가한다.
- **검증**: 세 컴포넌트의 테스트 통과
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-1·FR-2·FR-4

### Step 5. 편집·시안
- **변경 파일**: `C/HoverPinToggle.tsx`, `C/PlainControlsSection.tsx`, `C/Breadcrumb.tsx`, `C/AgentPreviewPanel.tsx`, `C/PlainControlsSection.test.tsx`, `C/AgentPreviewPanel.test.tsx`
- **작업**: spec §6.1의 해당 행을 적용하고 U-4·U-5를 추가한다. '미리보기 중' 배지는 건드리지 않는다(S-9).
- **검증**: `pnpm --filter @csspicker/embed test` exit 0
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-1·FR-2·FR-4

### Step 6. 전체 검증과 변경 후 실측
- **변경 파일**: 없음
- **작업**: e2e는 빌드된 번들을 쓰므로 빌드를 먼저 하고 §4를 모두 실행한다. 이어서 변경을 하나씩 되돌려 해당 테스트의 실패를 확인한다. 맑은 고딕으로 Step 1을 다시 재서 전후 표와 스크린샷을 저장소 밖에 남긴다.
- **검증**: §4 합격 기준 충족, spec §6.3의 계산값과 실측의 차이가 기록됨
- **롤백**: §5 전체 롤백
- **충족**: AC-1~AC-5

## 3. Intent 태스크 매핑
intent의 T-01~T-06은 아래처럼 Step에 대응한다. 제안 결과 ①은 버튼 행의 줄바꿈, ②는 좁은 폭에서 가로 넘침 0건이다.

| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] 선행 확인과 변경 전 실측(P-1~P-4) | 전체 | Step 1 |
| T-02 [P2] 좁은 폭 e2e 작성과 실패 확인 (depends: T-01) | ② | Step 2 |
| T-03 [P2] 패널 공통 행 수정·테스트 (depends: T-02) | ①·② | Step 3 |
| T-04 [P2] 큐 행과 상태 배지 수정·테스트 (depends: T-02) | ①·② | Step 4 |
| T-05 [P2] 편집·시안 행 수정·테스트 (depends: T-02) | ①·② | Step 5 |
| T-06 [P2] 전체 검증과 변경 후 실측 (depends: T-03, T-04, T-05) | 전체 | Step 6 |

- 인계 지시(`spec.md`·`plan.md` 선행)는 이 두 문서로 충족한다. 권장 순서는 INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447~INT-20261224-125449 → 이 그룹(INT-20261224-130819~INT-20261224-130822)이며, 이 작업은 INT-20261224-130821 다음이다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 18개·최상위 디렉터리 2개, 기준 ≤3개·단일 모듈)·③(FR 5건 + AC 5건 = 10건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` · `pnpm typecheck:e2e` | exit 0 |
| 린트 | `pnpm lint` | 새 위반 0건. 다른 intent 문서의 줄번호 참조 4건은 이 작업과 무관한 기존 위반이다 |
| 포맷 | `pnpm format:check` | 변경 파일 위반 0건. 무관한 기존 위반으로 실패하면 `pnpm exec oxfmt --check <packages 아래 변경 파일>`이 exit 0이어야 한다 |
| 빌드 | `pnpm build` 후 `stat -c %s packages/embed/dist/inspector.iife.js` | exit 0, 583,680B 미만 |
| e2e(대상) | `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn panel-narrow` | exit 0 |
| e2e(전체) | `pnpm test:e2e` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

- **기존 단언**: 깨질 것으로 예상되는 단언은 없다. 단위 테스트의 클래스 단언은 바꾸는 클래스와 겹치지 않고, `C/Breadcrumb.test.tsx:70`·`:81`의 `parentElement`는 구조가 그대로다. e2e는 역할과 라벨로 요소를 찾는다.

### 추가할 단위 테스트
변경을 되돌리면 실패해야 한다. 배치를 증명하지는 않는다.

| ID | 파일 | 단언 |
| :--- | :--- | :--- |
| U-1 | `C/StatusBadge.test.tsx` | 묶음에 `whitespace-nowrap`, `[data-skip-reason]`에 `whitespace-normal`이 있다 |
| U-2 | `C/PickToolbar.test.tsx` | 되돌리기와 다시 실행의 `parentElement`가 같고, 요소 선택 버튼의 부모와 다르다 |
| U-3 | `C/ConnectionStatus.test.tsx` | 점과 라벨에 `shrink-0`이 있다 |
| U-4 | `C/PlainControlsSection.test.tsx` | `[data-fallback-key]`에 `shrink-0`이 있다. 기존 `CARD_BASELINE`은 그림자가 단계와 일치해 배지가 나오지 않는다. 단계와 맞지 않는 `box-shadow` 값의 baseline을 따로 만든다 |
| U-5 | `C/AgentPreviewPanel.test.tsx`(`:171` 테스트 재사용) | 수정 안내의 '닫기' 버튼에 `shrink-0`이 있다 |

### 추가할 e2e `e2e/tests/ui/panel-narrow.spec.ts`
`ui-shadcn` 프로젝트가 자동으로 포함한다. 측정은 spec §6.4의 `layoutIssues`를 쓴다.

- 한글 글꼴이 없으면 글자 폭이 좁아 고정 폭 하나로는 되돌려도 통과할 수 있다. 그래서 vp 240~440을 20px 간격으로 훑고 글꼴과 무관한 조건을 단언한다. N-2의 띄우기·우측만 260부터 훑는다(P-3).
- 요소 선택은 기본 1280×900에서 끝낸 뒤 `setViewportSize`로 줄인다. 좁은 화면에서는 패널이 페이지를 덮는다.
- 모든 시나리오에서 콘솔 error 0건도 단언한다.

| ID | 상태 | 단언 | 되돌리면 실패하는 변경 | AC |
| :--- | :--- | :--- | :--- | :--- |
| N-1 | 초기 화면. 띄우기·우측은 전 구간, 하단은 320·360·420 | `overflow`·`folded` 모두 `[]`, 되돌리기·다시 실행의 y가 같음 | 헤더, 미리보기 토글, PickToolbar, (한글 글꼴이 있을 때만) BatchQueue·헤더 버튼 묶음 | AC-1·AC-2·AC-3 |
| N-2 | 요소 선택 → 고급 옵션 열기 → 마우스 올림 상태 고정 켜기. 띄우기·우측은 vp 260~440, 하단은 320·360·420 | `overflow`·`folded` 모두 `[]`, '초안' 배지 1줄, '고정 중' 1줄 | HoverPin 두 행, StatusBadge | AC-1·AC-2 |
| N-3 | 전송 → `list_pending_changes`(`claim: true`) → '강제 해제' 클릭. `e2e/tests/ui/force-release.spec.ts`의 흐름을 따른다 | `overflow`·`folded` 모두 `[]` | QueueItemRow | AC-1·AC-2 |
| N-4 | N-3의 항목을 공백 없는 60자 사유로 skip 처리. `mark_changes_applied`에 `ids: []`, `skipped: [{ id, reason }]`, 선점 때 받은 `claimToken`을 넘긴다 | vp 320 `overflow` `[]` | skip 사유 배지 | AC-1 |
| N-5 | Breadcrumb 버튼과 `[data-selection-summary]`의 글자를 60자 영문으로 바꿈 | vp 320 `overflow` `[]` | `overflow-wrap` 두 곳 | AC-1 |

- N-3과 N-4는 같은 항목을 이어 쓰므로 한 테스트로 묶는다.
- N-1~N-5는 Tailwind가 있는 fixture에서만 돈다. AC-4는 Step 1·6에서 `single-html-static`과 비교한 실측으로 확인한다.
- **회귀 탐지 한계**: BatchQueue와 헤더 버튼 묶음은 한글 글꼴이 있는 환경에서만 e2e가 잡는다. 연결 상태의 점·라벨, '기본값' 배지, 수정 안내의 '닫기'는 단위 테스트(U-3~U-5)로만 지킨다. P-1은 자동 테스트가 없어 실측으로만 확인한다.

## 5. 리스크 · 파급
- **파급**: embed 패널 사용자의 화면 배치만 바뀐다. 폭이 420px인 평소 화면에서도 되돌리기·다시 실행이 함께 둘째 줄에 놓인다. 전송 데이터와 API는 그대로다.
- **제약**: 요청 범위만 최소 수정한다. 신규 라이브러리와 Node 내장 모듈 import는 없다. 문구와 토큰은 건드리지 않는다.
- **결정 준수**: D-01의 제외 범위, D-03의 분리, D-04(크기 조절 제외)를 지킨다. 공통 `Badge`와 `.cp-btn`은 바꾸지 않고(S-1·S-2), `min-width`와 컨테이너 쿼리를 넣지 않는다(S-6).
- **패널 높이(R-1)**: 줄이 늘어 길어진다. 실측 후 수용한다.
- **글꼴 차이(R-2)**: 줄 수를 단언하지 않는다. N-2의 훑기 시작 폭을 260으로 올렸으므로 되돌리기 검증에서 N-2가 여전히 실패하는지 다시 본다.
- **동시 변경(R-3)**: INT-20261224-130821 커밋 뒤에만 착수한다.
- **경로 말줄임(R-4)**: vp 320에서 큐 행 왼쪽 글이 더 짧게 잘린다. 수용한다.
- **비목표**: spec §2의 비목표는 구현하지 않는다.
- **완료 보고 필수**: intent 모듈 목록 밖 소스 7개가 포함된 것, `EditPanel`을 바꾸지 않은 것, §4의 회귀 탐지 한계를 사용자에게 알린다.
- **후속 작업**: INT-20261225-003526·INT-20261225-003529·INT-20261225-003530은 이 작업 뒤 위치를 다시 대조한다.
- **전체 롤백**: 커밋 전이면 변경 파일을 `git checkout --`으로 되돌리고 `e2e/tests/ui/panel-narrow.spec.ts`를 지운다. 커밋 후면 `git revert`한다. 이후 `pnpm build`로 번들을 다시 만든다. 저장 데이터·계약 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  B1{"130821이 커밋됐는가?"} -- "아니오" --> X["대기"]
  B1 -- "예" --> S1["Step 1 변경 전 실측 P-1~P-4"]
  S1 --> S2["Step 2 e2e 작성·실패 확인"]
  S2 --> B2{"P-1이 재현됐는가?"}
  B2 -- "예" --> S3A["Step 3 패널 공통 + 100% 폭"]
  B2 -- "아니오" --> S3B["Step 3 패널 공통"]
  S3A --> S4["Step 4 큐"]
  S3B --> S4
  S4 --> S5["Step 5 편집·시안"]
  S5 --> S6["Step 6 전체 검증·변경 후 실측"]
  S6 -- "불합격" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S6
  S6 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F
  C -- "PASS" --> D["완료 처리"]
```
