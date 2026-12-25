# Plan: 사용자 노출 용어·첫 사용 안내 문구 정리
- Intent: [INT-20261224-130819](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T13:10:43+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: `@csspicker/embed` 한 패키지의 표시 문구 변경이다. 스키마·메시지·의존성·저장 데이터는 바뀌지 않는다. 소스 21개와 테스트 33개에 걸치고 e2e 선택자가 바뀌므로 Tier 1은 아니다.
- **추가 확인**: 라벨이 e2e 선택자로 쓰이므로 e2e 전체와 브라우저 실측을 더한다.
- 배포·계약 자산 경로 변경과 규칙 4 사전 승인 사유는 없다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: CSS 비전문가가 버튼 이름만 보고 무엇을 하는지 알고, 첫 화면에서 다음 행동을 알 수 있어야 한다.
- **공통**: 약칭은 spec과 같다. 라인이 다르면 spec의 "현재" 문자열로 찾는다.
- **커밋**: Step 2~6은 한 커밋으로 묶는다. 라벨과 e2e 선택자가 어긋난 중간 상태를 남기지 않기 위해서다.

### Step 1. 선행 확인과 기준 기록
- **변경 파일**: 없음
- **작업**: INT-20261224-125449 변경이 커밋되어 있는지 확인한다. 커밋 전이면 같은 파일의 변경이 섞이고 롤백이 그 변경까지 지우므로 착수하지 않는다. `pnpm build` 후 번들 크기, `pnpm lint`의 기존 위반, 420px 화면을 기록한다. §4의 옛 용어 검사가 변경 전 번들에서 검출되는지도 확인한다.
- **검증**: 기준값이 모두 기록됨
- **롤백**: 해당 없음

### Step 2. 용어집과 lib 문구
- **변경 파일**: `L/ui-terms.ts`(신규), spec §6.4의 lib 6개, `L/` 테스트 4개
- **작업**: spec §6.1과 §6.4를 적용한다.
- **검증**: `pnpm --filter @csspicker/embed typecheck` exit 0, 해당 테스트 4개 통과
- **롤백**: 신규 파일 삭제, 나머지 `git checkout --`
- **충족**: FR-2, FR-7

### Step 3. 선택·편집·대기열 컴포넌트
- **변경 파일**: `C/`의 PickToolbar·BatchQueue·QueueItemRow·StatusBadge·EditPanel·RawCssInput·HoverPinToggle과 테스트 8개(`QueueItemRow.dom-move.test.tsx` 포함)
- **작업**: spec §6.2의 해당 행을 적용한다. 순번은 표시할 때만 +1 한다. option `value`와 `data-*`는 바꾸지 않는다. §4의 U-2·U-3을 추가한다.
- **검증**: 해당 테스트 통과
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-1·FR-3·FR-4

### Step 4. 나머지 컴포넌트
- **변경 파일**: `C/`의 ConnectionStatus·PreviewEmulationToggle·AgentPreviewPanel·Breadcrumb·PlainControlsSection·StyleRequestInput과 테스트 4개
- **작업**: spec §6.2의 해당 행을 적용한다. §4의 U-4를 추가한다.
- **검증**: 해당 테스트 통과
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-3·FR-4·FR-5

### Step 5. InspectorPanel과 첫 사용 안내
- **변경 파일**: `IP`, `packages/embed/embed/InspectorPanel.test.tsx`
- **작업**: spec §6.3과 §6.5를 적용하고 §4의 U-1을 추가한다.
- **검증**: `pnpm --filter @csspicker/embed test` exit 0
- **롤백**: 위 2개 파일 `git checkout --`
- **충족**: FR-1·FR-4·FR-5·FR-6

### Step 6. e2e 선택자
- **변경 파일**: §4 e2e 목록의 16개
- **작업**: 45곳을 새 라벨로 바꾼다. 테스트 제목과 주석은 바꾸지 않는다.
- **검증**: `pnpm typecheck:e2e` exit 0. `grep -rnE "Pick 시작|Pick 끄기|배치 큐|전체 Reset|Pending 일괄|프리뷰\"" e2e --include='*.ts'` 결과가 주석·제목뿐임
- **롤백**: 해당 파일 `git checkout --`
- **충족**: AC-7의 준비

### Step 7. 문서
- **변경 파일**: `README.md`, `docs/code-asset-index/COMPONENTS.md`
- **작업**: spec §6.8을 적용한다.
- **검증**: `grep -n "프리뷰\|DOM 이동" README.md` 0건
- **롤백**: 위 2개 파일 `git checkout --`
- **충족**: FR-3·FR-5의 문서 반영

### Step 8. 전체 검증
- **변경 파일**: 없음
- **작업**: 빌드 → 옛 용어 검사 → e2e → 브라우저 실측 순으로 §4를 모두 실행한다. 다른 e2e가 실행 중이면 끝난 뒤 시작한다.
- **검증**: §4 합격 기준 충족
- **롤백**: §5 전체 롤백
- **충족**: AC-1~AC-7

## 3. Intent 태스크 매핑
intent.md에는 `T-01 [P2] (착수 시 분해 예정)`만 있다. `active` 전이 때 아래로 분해한다.

| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] 선행 확인과 기준 기록 | 전체(비교 기준) | Step 1 |
| T-02 [P2] 용어집 `ui-terms.ts`와 lib 문구 6개 파일·테스트 (depends: T-01) | ①·③ | Step 2 |
| T-03 [P2] 선택·편집·대기열 컴포넌트 7개 문구·테스트 (depends: T-02) | ①·②·③ | Step 3 |
| T-04 [P2] 연결 상태·미리보기 등 컴포넌트 6개 문구·테스트 (depends: T-02) | ②·③·④ | Step 4 |
| T-05 [P2] InspectorPanel 문구와 첫 사용 4단계 안내 (depends: T-03, T-04) | ①·③·④·⑤ | Step 5 |
| T-06 [P2] e2e 선택자 16개 파일 (depends: T-05) | 전체(회귀 방지) | Step 6 |
| T-07 [P2] README·COMPONENTS.md 갱신 (depends: T-05) | ②·④ | Step 7 |
| T-08 [P2] 빌드·옛 용어 검사·e2e·브라우저 실측 (depends: T-06, T-07) | 전체 | Step 8 |

- 인계 지시(`spec.md`·`plan.md` 선행)는 이 두 문서로 충족한다. 권장 순서는 INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447~INT-20261224-125449 → 이 그룹(INT-20261224-130819~INT-20261224-130822)이며, 이 작업은 INT-20261224-125449 다음이다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 56개, 기준 ≤3개·단일 모듈)·③(FR 7건 + AC 7건 = 14건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` · `pnpm typecheck:e2e` | exit 0 |
| 린트 | `pnpm lint` | 새 위반 0건. 다른 intent 문서의 줄번호 참조 4건은 이 작업과 무관한 기존 위반이다 |
| 포맷 | `pnpm exec oxfmt --check <packages 아래 변경 파일>` | exit 0. 전체 `pnpm format:check`는 새 위반 0건 |
| 빌드 | `pnpm build` 후 `stat -c %s packages/embed/dist/inspector.iife.js` | exit 0, 583,680B 미만 |
| 옛 용어 | 아래 AC-1 명령 | 출력 없음(exit 1) |
| 실행 명령 | `grep -rn "pnpm daemon" packages/embed/components packages/embed/embed packages/embed/lib --include=*.ts --include=*.tsx --exclude=*.test.*` | 용어집, `packages/embed/embed/constants.ts:7`, 주석뿐임(AC-2) |
| e2e | `pnpm test:e2e` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

### AC-1 옛 용어 검사
주석과 미마운트 컴포넌트가 빠진 번들을 검사한다. `Portal`은 react-dom 내부 문자열을 피하려고 `children:`을 붙여 찾는다.
```bash
LC_ALL=C.UTF-8 grep -oP 'Pick (시작|끄기|모드)|Pick을|Pick하세요|DOM 이동|이동 끄기|`Undo`|`Redo`|\(Undo로|전체 Reset|Pending 일괄|hover 고정|JS hover|프리뷰|Raw CSS|원시 CSS|상태\(pseudoState\)|pseudoState·|stylesheet-clone( \(|만)|chrome-debugger \(|`Light`|`Dark`|`Desktop`|Mobile 390|React Fiber를|CDP 기능|포트 프로브|재페어링|데몬 미발견|csspicker-daemon을|--filter @csspicker/daemon|npx csspicker|프로젝트 루트|루트 미확정|루트 밖|배치 큐|대기 큐|인스펙터|at-rule|DOM 원복|DOM에서|플로팅|컴포넌트 체인|children:`Portal`|타깃 분리됨|debugger ?(모드|옵션|연결|로 )|바인딩|\[이동\]|편집 컨텍스트|페어링 확인|스타일 복제|실행 취소|이후 이동이|이동 기록이|일부 이동을|목록 키 힌트|부모: |미리보기 뷰포트|복제할 수 없습니다' packages/embed/dist/inspector.iife.js
```

### 고칠 단위 테스트 (17개 파일, 94곳)
단언은 용어 상수를 import하지 않고 새 문자열을 직접 적는다.

| 파일 | 건수 | 라인 |
| :--- | :---: | :--- |
| `C/BatchQueue.test.tsx` | 7 | 37, 86, 89, 108, 111, 120, 137 |
| `C/EditPanel.test.tsx` | 22 | 60, 117, 134, 138, 154, 188, 231, 239, 372, 377, 395, 411, 487, 524, 525, 527, 531, 590, 592, 644, 650, 697 |
| `C/QueueItemRow.test.tsx` | 5 | 63, 75, 214, 224, 340 |
| `C/QueueItemRow.dom-move.test.tsx` | 4 | 47, 48, 64, 71 |
| `C/Breadcrumb.test.tsx` | 3 | 67, 78, 104 |
| `C/ConnectionStatus.test.tsx` | 3 | 20, 21, 25 |
| `C/HoverPinToggle.test.tsx` | 9 | 17, 20, 31, 52, 54, 57, 76, 85, 102 |
| `C/PreviewEmulationToggle.test.tsx` | 14 | 51, 63, 64, 71, 80, 89, 93, 97, 122, 126, 127, 128, 129, 134 |
| `C/RawCssInput.test.tsx` | 2 | 14(힌트), 26(오류) |
| `C/StatusBadge.test.tsx` | 2 | 51, 62 |
| `C/StyleRequestInput.test.tsx` | 1 | 346 |
| `C/PickToolbar.test.tsx` | 4 | 17, 21, 57, 58 |
| `packages/embed/embed/InspectorPanel.test.tsx` | 10 | 89, 170, 386, 488, 554, 642, 643, 682, 683, 702 |
| `L/diff/draft.test.ts` | 3 | 64, 96, 105 |
| `L/edit-store/selectors.test.ts` | 1 | 114 |
| `L/edit-store/provider.test.tsx` | 3 | 652, 673, 692 |
| `L/hover-pin/mode.test.ts` | 1 | 25(`스타일 복제` → `기본 방식`) |

- **놓치기 쉬운 곳**: `C/EditPanel.test.tsx` 188·377·697, `C/QueueItemRow.test.tsx` 224, `C/QueueItemRow.dom-move.test.tsx` 48은 부정 단언이거나 제외 선택자다. 옛 문구를 남겨도 통과하거나 다른 요소를 잡을 수 있으므로 반드시 바꾼다. `C/QueueItemRow.dom-move.test.tsx` 48은 `$="프리뷰"`를 `^="미리보기"`로 바꾼다.
- `C/EditPanel.test.tsx` 395와 `L/diff/draft.test.ts` 96은 `L/diff/raw-css.ts:22`의 새 **오류** 문구에 맞춘다.
- **고치지 않는 것**: `generate-edit-prompt.test.ts`, `catalog.test.ts`, `PlainControlsSection.test.tsx`. 프롬프트가 바뀌지 않았다는 증거로 쓴다. `packages/embed/embed/InspectorPanel.test.tsx:277`의 `pnpm daemon`, `packages/embed/embed/style-preview-flow.test.tsx:439`의 `llm set`, `C/QueueItemRow.test.tsx:245`의 `git init` 단언도 그대로 통과해야 한다.

### 추가할 단위 테스트
| ID | 파일 | 내용과 기대 |
| :--- | :--- | :--- |
| U-1 | `packages/embed/embed/InspectorPanel.test.tsx` | 빈 패널의 `[data-first-steps]`에 `li` 4개. 미연결이면 첫째, 연결되면 둘째만 `aria-current="step"`. 요소를 선택하면 목록이 없음 |
| U-2 | `C/EditPanel.test.tsx` | 요소 상태의 option `value`가 `default`·`hover`·`focus`·`active`이고 글자는 새 라벨 |
| U-3 | `C/QueueItemRow.test.tsx` | 미리보기 체크박스의 `aria-label`이 `미리보기: `로 시작하고 `changeId`가 없음 |
| U-4 | `C/ConnectionStatus.test.tsx` | "인증 필요" 상태에 `pnpm`과 `pair`가 없음 |

### 고칠 e2e (16개 파일, 45곳)
| 파일 | 건수 | 라인 |
| :--- | :---: | :--- |
| `e2e/support/inspector.ts` | 8 | 401, 427, 449, 451, 472, 479, 491, 492 |
| `e2e/support/ui.ts` | 3 | 109, 110, 119 |
| `e2e/tests/single-html/document-target.spec.ts` | 1 | 26 |
| `e2e/tests/ui/agent-preview-ui.spec.ts` | 1 | 14 |
| `e2e/tests/ui/daemon-429-notices.spec.ts` | 2 | 54, 88 |
| `e2e/tests/ui/dom-move-ui.spec.ts` | 6 | 53, 54, 83, 85, 91, 93 |
| `e2e/tests/ui/edit-plain-controls.spec.ts` | 3 | 23, 38, 40 |
| `e2e/tests/ui/force-release.spec.ts` | 2 | 50, 58 |
| `e2e/tests/ui/hover-portal.spec.ts` | 3 | 22, 31, 32 |
| `e2e/tests/ui/layer-cycling.spec.ts` | 4 | 13, 14, 83, 187 |
| `e2e/tests/ui/pick-panel-passthrough.spec.ts` | 3 | 10, 11, 23(문구 대신 `[data-first-steps]` 로케이터 사용) |
| `e2e/tests/ui/project-root-candidates.spec.ts` | 3 | 39, 119, 175 |
| `e2e/tests/ui/project-root-unresolved.spec.ts` | 2 | 32, 85 |
| `e2e/tests/ui/style-preview-llm.spec.ts` | 1 | 252 |
| `e2e/tests/ui/style-request.spec.ts` | 1 | 25 |
| `e2e/tests/ui/token-batch.spec.ts` | 2 | 15, 33 |

`e2e/tests/ui/layer-cycling.spec.ts:87`의 `nav[aria-label*="컴포넌트"]`는 고치지 않고 통과해야 한다.

### 브라우저 실측
| ID | 확인 | AC |
| :--- | :--- | :--- |
| M-1 | 420px 패널의 PickToolbar 버튼 4개: 횟수 없음·있음, 선택 중·순서 바꾸기 중의 줄바꿈과 넘침 | AC-7 |
| M-2 | 고급 옵션 안 HoverPinToggle이 켜짐·꺼짐 모두 한 줄 | AC-7 |
| M-3 | 큐 행의 긴 배지(`프로젝트 폴더 미확정`, `화면에서 찾을 수 없음`)와 요약이 겹치지 않음 | AC-7 |
| M-4 | 데몬을 멈추면 배너·상태 문구가 바뀌고, `pnpm daemon`을 다시 실행하면 자동 연결되며 단계 표시가 바뀜 | AC-3·AC-4 |
| M-5 | 빈 패널 안내: 세 가지 패널 위치에서의 모양, 요소 선택 후 사라짐 | AC-4 |
| M-6 | "마우스 올림"을 고르고 전송한 `pseudoState`가 `hover` | AC-6 |

## 5. 리스크 · 파급
- **파급**: 모든 embed 패널 사용자의 화면 문구가 바뀐다. 동작과 전송 데이터는 그대로다.
- **제약**: 요청 범위만 최소 수정한다. 신규 라이브러리와 Node 내장 모듈 import는 없다. 색·크기·레이아웃은 건드리지 않는다.
- **결정 준수**: D-01의 제외 범위와 D-03의 분리를 지킨다. "데몬"을 없애거나(S-1), `npx csspicker`를 안내하거나(S-2), "패딩"을 바꾸지(S-3) 않는다.
- **프롬프트 오염(R-3)**: `UI_TERMS`를 프롬프트 생성 코드에서 쓰지 않는다. AC-5로 확인한다.
- **e2e(R-1·R-2)**: 빌드 후에만 실행하고, 부정 단언과 제외 선택자까지 바꾼다.
- **후속 작업(R-5)**: 같은 파일을 고치는 INT-20261224-130820·INT-20261224-130821·INT-20261224-130822·INT-20261225-011029·INT-20261225-003524는 이 작업 뒤 위치를 다시 대조한다.
- **가정**: 버튼 폭과 번들 증가량은 추정이며 Step 8에서 실측한다.
- **전체 롤백**: 커밋 전이면 변경 파일을 `git checkout --`으로 되돌리고 `L/ui-terms.ts`를 지운다. 커밋 후면 `git revert`한다. 이후 `pnpm build`로 번들을 다시 만든다. 저장 데이터·계약 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1 선행 확인·기준 기록"] --> B1{"125449가 커밋됐는가?"}
  B1 -- "아니오" --> X["대기"]
  B1 -- "예" --> S2["Step 2 용어집·lib"]
  S2 --> S3["Step 3 선택·편집·대기열"]
  S2 --> S4["Step 4 나머지 컴포넌트"]
  S3 --> S5["Step 5 InspectorPanel·첫 사용 안내"]
  S4 --> S5
  S5 --> S6["Step 6 e2e 선택자"]
  S5 --> S7["Step 7 문서"]
  S6 --> S8["Step 8 전체 검증"]
  S7 --> S8
  S8 -- "불합격" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S8
  S8 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F
  C -- "PASS" --> D["완료 처리"]
```
