# Plan: 패널 키보드·스크린리더 접근성 보강
- Intent: [INT-20261224-130821](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T13:08:21+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: `@csspicker/embed` 한 패키지의 UI와 키 처리 변경이다. 공용 계약·프로토콜·스키마·의존성은 그대로다. 소스 6개, 단위 테스트 7개, e2e 2개(신규 1)로 모두 15개 파일이라 Tier 1은 아니다.
- **추가 확인**: 페이지와 키를 나눠 쓰므로 단위 테스트에 더해 실제 키 입력을 쓰는 e2e와 브라우저 실측을 한다.
- 배포·계약 자산 경로 변경과 규칙 4 사전 승인 사유는 없다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: 키보드·스크린리더 사용자가 패널을 열고 닫고, 단축키와 오류를 알 수 있어야 한다.
- **공통**: 약칭과 `S-n`·`P-n`은 spec과 같다. 라인이 다르면 spec이 인용한 코드로 찾는다.

### Step 1. 선행 확인과 기준 기록
- **변경 파일**: 없음
- **작업**: INT-20261224-130820이 커밋됐는지 확인한다. 아니면 착수하지 않는다. spec §6의 위치를 커밋된 코드와 다시 대조한다. `pnpm build` 후 번들 크기와 `pnpm lint`의 기존 위반을 기록한다. 다른 에이전트의 e2e가 실행 중이면 빌드 전에 끝나기를 기다린다.
- **검증**: 기준값이 모두 기록됨
- **롤백**: 해당 없음

### Step 2. 전제 실측 (P-1·P-2·P-6)
- **변경 파일**: 없음(임시 스크립트는 저장소 밖에 둔다)
- **작업**: 변경 전 번들에서 실제 `page.keyboard`·`page.mouse`로 확인한다.
  - **P-1**: 전송 버튼과 순서 바꾸기 되돌리기 버튼을 마우스와 키보드로 각각 누른다. `disabled`가 된 뒤의 `document.activeElement`·`shadowRoot.activeElement`와 blur 이벤트 유무를 기록한다.
  - **P-2**: `<select>` 목록을 연 채 Escape를 누르고 패널에 keydown이 오는지 본다.
  - **P-6**: happy-dom에서 `shadowRoot.activeElement`와 `focus()`가 동작하는지 본다.
- **결과별 처리**:
  - P-1 재현 → Step 4에서 spec §6.6을 구현하고 Step 7에서 K-7을 추가한다. 사용자가 옮긴 포커스는 빼앗지 않는다. 미재현 → 처리 코드를 넣지 않는다.
  - P-2 전달됨 → Step 4에서 `select`에 포커스가 있는 Escape만 패널 닫기에서 제외한다. 전달되지 않음 → 변경 없음.
  - P-6 미지원 → U-1·U-2는 `focus` 호출 대상만 보고, 실제 포커스는 K-1·K-2로 확인한다.
- **확인 결과**: P-1 재현됨 → 복원 적용. P-2 열린 `select` 목록이 첫 Escape를 소비 → 변경 없음, Step 7에 e2e 1건 추가. P-6 지원됨 → U-1·U-2 그대로.
- **검증**: 전제 3건의 결과와 선택한 처리가 기록됨
- **롤백**: 해당 없음
- **충족**: AC-8의 실측

### Step 3. 컨트롤러 IME 가드
- **변경 파일**: `E/lib/overlay/controller.ts`, `E/lib/overlay/dom-move-controller.ts`, 두 파일의 테스트
- **작업**: spec §6.5의 가드 2줄을 넣고 U-7·U-8을 추가한다.
- **검증**: 해당 테스트 2개 통과
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-4

### Step 4. 패널 포커스와 키 처리
- **변경 파일**: `IP`, `E/embed/embed-app.test.tsx`, `E/embed/InspectorPanel.test.tsx`
- **작업**: spec §6.3의 ref·effect·`handlePanelKeyDown`·section·FAB 항목을 적용한다. Step 2 결과에 따라 §6.6을 넣고 `select` 예외는 넣지 않는다. U-1~U-4를 추가한다.
- **검증**: 해당 테스트 2개 통과
- **롤백**: 해당 파일 `git checkout --`
- **충족**: FR-1·FR-2·FR-3·FR-5·FR-8

### Step 5. 알림 역할 구분
- **변경 파일**: `IP`, `E/components/QueueItemRow.tsx`, `E/components/BatchQueue.tsx`, 세 파일의 테스트
- **작업**: spec §6.3의 `Notice`·`handleSend`·Banner 항목과 §6.5의 후보 조회 항목을 적용한다. U-5·U-9를 추가하고 기존 단언 2곳을 고친다. S-5가 유지하기로 한 `status`는 바꾸지 않는다.
- **검증**: 해당 테스트 3개 통과
- **롤백**: 이 Step의 변경만 되돌린다(`IP`와 그 테스트는 Step 4 변경을 남긴다)
- **충족**: FR-7

### Step 6. 단축키 안내
- **변경 파일**: `E/components/PickToolbar.tsx`, `E/components/PickToolbar.test.tsx`
- **작업**: spec §6.4를 적용하고 U-6을 추가한다.
- **검증**: `pnpm --filter @csspicker/embed test` exit 0
- **롤백**: 위 2개 파일 `git checkout --`
- **충족**: FR-6

### Step 7. e2e 추가와 P-3 확인
- **변경 파일**: `e2e/tests/ui/panel-keyboard.spec.ts`(신규), `e2e/tests/ui/pick-panel-passthrough.spec.ts`
- **작업**: K-1~K-6을 추가하고, P-1이 재현됐으면 K-7도 추가한다. `pick-panel-passthrough.spec.ts:98`(E-7)에는 패널이 그대로 보인다는 단언 1줄을 더한다. `pnpm build` 뒤 새 파일을 실행한다.
  - **P-2 재확인**: `<select>` 목록을 연 채 Escape를 눌러도 패널이 유지되는지 본다.
  - **P-3**: K-5에서 대화상자가 열린 동안 패널을 눌러 포커스가 유지되는지 본다. 페이지가 되가져가면 고치지 않고 "그 페이지에서는 '접기'를 쓴다"를 한계로 기록한다.
- **확인 결과**: P-3 fixture에서는 충돌 없음 → 변경 없음.
- **검증**: `pnpm typecheck:e2e` exit 0, 새 e2e 통과
- **롤백**: 신규 파일 삭제, 나머지 `git checkout --`
- **충족**: AC-1~AC-6·AC-8

### Step 8. 전체 검증과 P-4·P-5 기록
- **변경 파일**: 없음
- **작업**: 빌드 → e2e 전체 → 브라우저 실측 순으로 §4를 모두 실행한다. 다른 e2e가 실행 중이면 끝난 뒤 시작한다(`workers: 1`, 산출물 최신성 검사 있음).
  - **P-4**: 실제 한글 IME로 조합 중 Escape를 확인한다. 자동화가 어려우면 U-3·U-7·U-8로 갈음하고 수동 확인 항목으로 남긴다. Safari는 미확인으로 적는다.
  - **P-5**: 한글 자판에서 Ctrl/Cmd+Z의 `event.key`를 확인한다. 실측이 불가하면 `event.code` 보조 판정을 추가하지 않고 한계로 기록한다. 합성 이벤트로 `ㅋ`을 보내는 것은 실측으로 치지 않는다.
- **확인 결과**: P-4 CDP 조합으로만 확인, 실제 한글 IME와 Safari는 수동 확인 항목. P-5 실측 불가 → 한계로 기록.
- **검증**: §4 합격 기준 충족, P-1~P-6의 결과가 모두 기록됨
- **롤백**: §5 전체 롤백
- **충족**: AC-1~AC-9

## 3. Intent 태스크 매핑
intent의 T-01은 "(착수 시 분해 예정)"이다. 착수 때 아래처럼 분해한다. 제안 결과 ①은 Escape·포커스, ②는 단축키 안내, ③은 알림 구분이다.

| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] 선행 확인, 기준 기록, 전제 실측(P-1·P-2·P-6) | 전체 | Step 1·2 |
| T-02 [P2] 두 컨트롤러의 IME 가드·테스트 (depends: T-01) | ① | Step 3 |
| T-03 [P2] 패널 포커스·Escape·단축키 재연결과 조건부 포커스 복원·테스트 (depends: T-02) | ①·② | Step 4 |
| T-04 [P2] 알림 `alert`/`status` 구분·테스트 (depends: T-03) | ③ | Step 5 |
| T-05 [P2] 단축키 안내·테스트 (depends: T-03) | ② | Step 6 |
| T-06 [P2] e2e 추가와 P-3 확인 (depends: T-04, T-05) | 전체(회귀 방지) | Step 7 |
| T-07 [P2] 전체 검증과 P-4·P-5 기록 (depends: T-06) | 전체 | Step 8 |

- 인계 지시(`spec.md`·`plan.md` 선행)는 이 두 문서로 충족한다. 권장 순서는 INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447~INT-20261224-125449 → 이 그룹(INT-20261224-130819~INT-20261224-130822)이며, 이 작업은 INT-20261224-130820 다음이다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 15개, 기준 ≤3개·단일 모듈)·③(FR 8건 + AC 9건 = 17건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` · `pnpm typecheck:e2e` | exit 0 |
| 린트 | `pnpm lint` | 새 위반 0건. 다른 intent 문서의 줄번호 참조 4건은 이 작업과 무관한 기존 위반이다 |
| 포맷 | `pnpm exec oxfmt --check <packages 아래 변경 파일>` | exit 0. 전체 `pnpm format:check`는 지금도 8개 파일에서 실패하므로 변경 파일만 본다 |
| 빌드 | `pnpm build` 후 `stat -c %s packages/embed/dist/inspector.iife.js` | exit 0, 583,680B 미만 |
| e2e(대상) | `pnpm exec playwright test --config=e2e/playwright.config.ts --project ui-shadcn --reporter=list` | exit 0 |
| e2e(전체) | `pnpm test:e2e` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

### 고칠 단언
| 파일 | 라인 | 내용 |
| :--- | :--- | :--- |
| `E/components/BatchQueue.test.tsx` | 315 | `[role="status"]` → `[role="alert"]` |
| `E/components/QueueItemRow.test.tsx` | 402 | 위와 같음 |

e2e에는 `role=status`나 PickToolbar 안내 문구를 단언하는 곳이 없다.

### 추가할 단위 테스트 (변경을 되돌리면 실패해야 한다)
| ID | 파일 | 단언 |
| :--- | :--- | :--- |
| U-1 | `embed-app.test.tsx`(`:164` 근처) | 마운트 직후 `shadow.activeElement`가 `null`이다. 접으면 FAB, FAB를 누르면 패널이다 |
| U-2 | 같은 파일 | 패널 안 Escape → 패널 없음, FAB 포커스, document 버블 리스너 호출 0회 |
| U-3 | 같은 파일 | `isComposing`, `repeat`, 미리 `preventDefault`된 Escape 각각에서 패널 유지 |
| U-4 | `InspectorPanel.test.tsx`(`commitDomMove` `:201` 재사용) | 패널에서 Ctrl+Z → `DOM_MOVE_UNDO` 1건, 입력란에서는 0건. redoCount가 1 이상이면 Ctrl+Y → `DOM_MOVE_REDO` |
| U-5 | 같은 파일 `:503` describe | 전송 실패·일부 미확인은 `alert`, 성공은 `status`다. 같은 문장이 두 역할에 동시에 없다. 다시 전송을 시작하면 이전 알림이 사라진다 |
| U-6 | `PickToolbar.test.tsx` | 선택 중 안내에 `↑/↓`가 있다. 기록 0건이면 `[data-move-shortcuts]`가 없고, 1건이면 있으며 `Cmd+Y`는 없다 |
| U-7 | `controller.test.ts`(`:1407` 테스트 뒤) | 조합 중 Escape → `onCancel` 0회, active 유지, `defaultPrevented` false |
| U-8 | `dom-move-controller.test.ts`(`:160` 근처) | 조합 중 Escape → 모드 유지 |
| U-9 | `BatchQueue.test.tsx` | 같은 origin 미확정 2행 → `alert` 1개, 문구는 2행 모두 표시 |

### 추가할 e2e `e2e/tests/ui/panel-keyboard.spec.ts`
`ui-shadcn` 프로젝트가 자동으로 포함한다. 합성 `click()`이 아니라 실제 `page.keyboard`·`page.mouse`를 쓴다.

| ID | 시나리오 | AC |
| :--- | :--- | :--- |
| K-1 | 로드 직후 포커스가 패널 host에 없다 | AC-1 |
| K-2 | 접기 → FAB 포커스 → Enter → 패널 포커스 → Escape → 패널 0개, FAB 포커스 | AC-1·AC-2 |
| K-3 | 요소 선택 중 패널 버튼에 포커스: 첫 Escape는 선택만 취소하고 패널 유지, 둘째 Escape는 패널 닫힘 | AC-3 |
| K-4 | 층 메뉴 열림: Escape 3번에 메뉴 → 선택 모드 → 패널 순으로 닫힘. 마지막 단계 전에 포커스가 패널 안에 있어야 한다 | AC-3 |
| K-5 | '플랜 비교' 대화상자를 열고 페이지 포커스에서 Escape: 대화상자만 닫히고 패널 유지 | AC-2 |
| K-6 | `dom-move-ui.spec.ts`의 드래그 절차 뒤 순서 바꾸기를 끄고 패널 빈 곳 클릭 → Ctrl+Z로 원복, Ctrl+Shift+Z로 재적용, Ctrl+Z 후 Ctrl+Y로 재적용. 입력란 포커스에서는 순서가 그대로다 | AC-5 |
| K-7 | 전송·되돌리기 버튼을 누른 뒤 패널 `section`에 포커스가 있고 Escape로 닫힌다. 반대 사례: 전송 응답 전에 페이지 입력란이나 빈 곳으로 포커스를 옮기면 되가져오지 않는다. 페이지 click 핸들러가 200ms 블로킹하는 동안 100ms 뒤 빈 곳을 클릭해도(버튼이 비활성이 된 뒤 브라우저가 포커스를 빼기 전) 되가져오지 않는다 | AC-8 |
| P-2 | `<select>` 목록을 연 채 첫 Escape는 목록만 닫고 패널 유지, 다음 Escape는 패널 닫힘 | AC-3 |

### 브라우저 실측
| ID | 확인 | AC |
| :--- | :--- | :--- |
| M-1 | 패널 위치 3종에서 키보드로 열 때 포커스 링이 보이고 마우스로 열 때는 보이지 않음 | AC-1 |
| M-2 | 420px에서 새 안내가 줄바꿈되고 가로로 넘치지 않음 | AC-9 |
| M-3 | 접근성 트리에서 전송 실패는 alert, 성공은 status로 구분됨 | AC-7 |
| M-4 | 위 과정에서 콘솔 error 0건 | AC-9 |

## 5. 리스크 · 파급
- **파급**: 모든 embed 패널 사용자에게 Escape 닫기와 단축키가 새로 생긴다. 전송 데이터와 API는 그대로다.
- **제약**: 요청 범위만 최소 수정한다. 신규 라이브러리와 Node 내장 모듈 import는 없다. 폭 CSS와 오류 문구는 건드리지 않는다.
- **결정 준수**: D-01의 제외 범위와 D-03의 분리를 지킨다. document·window에 키 리스너를 달지 않고(S-1·S-2), 포커스를 가두지 않으며(S-4), CSS를 추가하지 않는다(S-9).
- **포커스를 빼앗을 위험(R-3)**: spec §6.6의 세 조건을 모두 만족할 때만 되돌린다. 사용자 입력과의 구분은 blur의 `sourceCapabilities`로 하고, 지원하지 않는 브라우저에서는 되돌리지 않는다.
- **알려진 한계**: 페이지가 Escape를 먼저 막는 경우(R-1), 같은 인증 문장의 중복 낭독(R-2), 한글 자판과 실제 IME(P-4·P-5), `sourceCapabilities` 미지원 브라우저의 포커스 미복원(R-6)은 `result.md`에 남긴다.
- **비목표**: spec §2의 비목표 7건은 구현하지 않는다.
- **완료 보고 필수**: intent 문구와 다른 결정 2건을 사용자에게 알린다. 사라진 단축키를 패널 포커스 안에서만 다시 연결한 것(S-1)과 일부 오류를 `status`로 유지한 것(S-5)이다.
- **후속 작업(R-5)**: INT-20261224-130822·INT-20261225-003526·INT-20261225-011040·INT-20261225-011041은 이 작업 뒤 위치와 전제를 다시 대조한다.
- **전체 롤백**: 커밋 전이면 변경 파일을 `git checkout --`으로 되돌리고 `e2e/tests/ui/panel-keyboard.spec.ts`를 지운다. 커밋 후면 `git revert`한다. 이후 `pnpm build`로 번들을 다시 만든다. 저장 데이터·계약 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1 선행 확인·기준 기록"] --> B1{"130820이 커밋됐는가?"}
  B1 -- "아니오" --> X["대기"]
  B1 -- "예" --> S2["Step 2 전제 실측 P-1·P-2·P-6"]
  S2 --> S3["Step 3 컨트롤러 IME 가드"]
  S3 --> B2{"P-1이 재현됐는가?"}
  B2 -- "예" --> S4A["Step 4 포커스·키 처리 + 포커스 복원"]
  B2 -- "아니오" --> S4B["Step 4 포커스·키 처리"]
  S4A --> S5["Step 5 알림 역할"]
  S4B --> S5
  S5 --> S6["Step 6 단축키 안내"]
  S6 --> S7["Step 7 e2e·P-3"]
  S7 --> S8["Step 8 전체 검증·P-4·P-5"]
  S8 -- "불합격" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S8
  S8 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F
  C -- "PASS" --> D["완료 처리"]
```
