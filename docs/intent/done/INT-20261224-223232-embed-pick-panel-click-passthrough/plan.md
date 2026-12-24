# Plan: Pick 중 패널 클릭이 뒤 페이지 요소를 선택하는 문제 수정
- Intent: [INT-20261224-223232](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T22:32:44+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: 제품 코드는 `controller.ts` 1개 파일의 내부 로직만 바뀌고 공개 계약·스키마·의존성 변경이 없다. 다만 입력 이벤트 동작이 바뀌어 설계와 회귀 검증이 필요하므로 Tier 1은 아니다.
- **추가 확인**: 결함이 실제 브라우저 이벤트에서만 드러나므로 Tier 2 기본 검증에 e2e를 더한다.
- 배포·계약 자산 경로 변경과 규칙 4 사전 승인 사유는 없다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: 데몬 없는 페이지에서 'Pick 끄기'를 눌러도 '선택한 요소' 영역이 나타나지 않아야 한다.
- **공통**: 착수 직전 spec §3의 라인을 다시 확인한다.

### Step 1. 테스트 추가와 재현 확인
- **변경 파일**: `packages/embed/lib/overlay/controller.test.ts`, `e2e/tests/ui/pick-panel-passthrough.spec.ts`(신규)
- **작업**:
  1. §4의 U-1~U-10과 E-1~E-7을 추가한다. 기존 테스트는 고치지 않는다.
  2. 단위 테스트: `data-cp-overlay`를 단 `div`에 open shadow와 `button`·`input`을 넣어 `document.body`에 붙인다. `elementsAt`은 `[panelHost, pageButton]`을 반환한다. 이벤트는 `asTrusted`로 만들고, 별도 표기가 없으면 호스트에 dispatch한다.
  3. e2e: `test`·`expect`는 `../../fixtures/stack`, `openSidePanel`은 `../../support/ui`에서 가져온다. 패널은 `locator.click()`·`page.mouse`·`page.keyboard`로만 조작한다(합성 `click()`은 결함을 재현하지 못한다).
- **검증**: 수정 전 코드에서 U-1·U-2·U-4·U-5·U-6·U-8과 E-1~E-4가 실패하고, U-3·U-7·U-9·U-10과 E-5~E-7은 통과한다. D-03의 세 핸들러 재현은 U-4(강조)·U-6(우클릭)·U-8(입력란 키)의 실패로 확인한다. 결과가 다르면 멈추고 설계를 다시 본다.
- **롤백**: 테스트 파일 `git checkout --`, 신규 e2e 파일 삭제

### Step 2. 클릭 통과
- **변경 파일**: `packages/embed/lib/overlay/controller.ts`
- **작업**: spec §6 (b)의 `isOwnEvent`와 (f)를 적용한다. (f)는 메뉴 열림 분기 뒤에 둔다.
- **검증**: `pnpm --filter @csspicker/embed test`에서 U-1·U-2·U-3·U-7 통과
- **롤백**: `git checkout -- packages/embed/lib/overlay/controller.ts`
- **충족**: FR-1·FR-2·FR-7

### Step 3. 강조·우클릭·키 입력
- **변경 파일**: `packages/embed/lib/overlay/controller.ts`
- **작업**: spec §6 (a), (b)의 `isOwnInputEvent`, (c), (d), (e), (g)를 적용한다. (g)는 Escape·메뉴 열림 분기 뒤에 둔다.
- **검증**: `pnpm --filter @csspicker/embed test` exit 0(U-1~U-10과 기존 테스트 전부), `pnpm --filter @csspicker/embed typecheck` exit 0
- **롤백**: Step 2와 같음
- **충족**: FR-3~FR-6

### Step 4. 전체 검증
- **변경 파일**: 없음
- **작업**: §4의 명령을 모두 실행하고, `git status --short`로 코드 변경이 spec §3의 3개 파일뿐인지 확인한다.
- **검증**: §4 합격 기준 충족
- **롤백**: §5 전체 롤백
- **충족**: AC-1~AC-9

## 3. Intent 태스크 매핑
| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] 테스트 추가와 재현 확인 | 전체(검증 기준) | Step 1 |
| T-02 [P2] 클릭 통과 | 패널 조작이 그대로 실행됨, 'Pick 끄기'는 선택 없이 끔 | Step 2 |
| T-03 [P2] 강조·우클릭·키 입력 | 패널 조작이 그대로 실행됨, Escape 취소 유지 | Step 3 |
| T-04 [P2] 전체 검증 | 페이지 요소 선택·Escape 취소가 지금과 같음 | Step 4 |

- 인계 지시(`spec.md`·`plan.md` 작성, D-03의 세 핸들러 재현 확인)는 이 두 문서와 Step 1로 충족한다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 3개지만 `packages/embed`·`e2e` 2개 모듈)·③(FR 7건 + AC 9건 = 16건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` · `pnpm typecheck:e2e` | exit 0 |
| 린트 | `pnpm lint` | exit 0 |
| 포맷 | `pnpm format:check` | 변경한 파일이 목록에 없음(e2e 파일은 검사 대상이 아님) |
| 빌드 | `pnpm build` | exit 0, 번들 583,680B 미만. e2e 전에 반드시 실행 |
| e2e(관련) | `pnpm test:e2e --project=ui-shadcn pick-panel-passthrough layer-cycling hover-portal dom-move-ui` | exit 0 |
| e2e(전체) | `pnpm test:e2e` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

### 단위 테스트
| ID | 내용 | 기대 |
| :--- | :--- | :--- |
| U-1 | 패널 click | `defaultPrevented=false`, 호스트 리스너 호출, `onPick` 0회, `isActive()=true` |
| U-2 | 좌표 (0,0) click(키보드 합성 상당) | U-1과 같음 |
| U-3 | 페이지 요소 click | `defaultPrevented=true`, `onPick` 1회 |
| U-4 | 페이지 pointermove → flush → 패널 pointermove 2회 | `hide`가 1회만 증가, 추가 `show` 없음, 이후 scroll에도 프레임 예약 없음 |
| U-5 | 페이지 pointermove(미flush) → 패널 pointermove | `pendingCount()=0`, `show` 0회 |
| U-6 | 패널 contextmenu | `defaultPrevented=false`, 메뉴 없음, `onRequestLayerStack` 0회 |
| U-7 | 층 메뉴 열림 + 패널 click | 메뉴 닫힘, `defaultPrevented=true`, `onPick` 0회, active 유지 |
| U-8 | 패널 내부 `input`에서 ArrowUp·ArrowDown(`composed:true`, input에 dispatch) | `defaultPrevented=false`, 층 변화 없음 |
| U-9 | 페이지 hover 후 패널 내부 `button`에서 ArrowUp(`composed:true`, button에 dispatch) | `defaultPrevented=true`, 상위 층 강조 |
| U-10 | 패널 내부 `input`에서 Escape(`composed:true`, input에 dispatch) | `onCancel` 1회, 비활성 |

### e2e
| ID | 절차 | 기대 |
| :--- | :--- | :--- |
| E-1 | 'Pick 시작' 클릭 → 'Pick 끄기' 클릭 | 'Pick 시작' 표시, `[aria-label="선택한 요소"]` 0개, "Pick을 시작해 페이지에서" 안내 표시 |
| E-2 | 'Pick 시작' 클릭 → 'Pick 끄기' focus → `Space`. `Enter`로 반복 | E-1과 같음 |
| E-3 | Pick 중 '하단' 클릭 | `[data-cp-embed-panel]`의 `data-dock="bottom"`, 'Pick 끄기' 유지, 선택 없음 |
| E-4 | Pick 중 `nested-layer-6` hover(강조 표시) → 패널로 이동 | `[data-cp-highlight]` 숨김 |
| E-5 | 마우스로 'Pick 시작' → `nested-layer-6` hover → `ArrowUp` | 강조 라벨이 바뀜 |
| E-6 | E-5에 이어 페이지 요소 클릭 | '편집 패널' 표시 |
| E-7 | Pick 중 패널 버튼 focus → `Escape` | 'Pick 시작' 표시, 선택 없음 |

- 결함이 있어도 'Pick 시작' 라벨은 돌아온다. E-1·E-2는 라벨만으로 통과시키지 말고 선택 0개와 안내 문구를 함께 단언한다.

## 5. 리스크 · 파급
- **파급**: Pick 중에 패널을 조작하는 모든 embed 사용자의 동작이 바뀐다. 지금까지 막혀 있던 위치 버튼·접기·'DOM 이동'도 Pick 중에 실행된다.
- **제약**: `onPick`의 의미와 기존 계약을 유지한다. DOM 이동 컨트롤러, Pick 버튼 모양, `onWheel`은 건드리지 않는다. 신규 라이브러리는 없다.
- **결정 준수**: D-02에 따라 `controller.ts`에서 고친다. InspectorPanel에서 선택 결과를 무시하는 방식으로 우회하지 않는다. D-01에 따라 번들 작업(INT-20261224-223231)과 섞지 않는다. D-03의 키 입력은 입력란으로 한정하고(S-1), 메뉴 열림 중 우클릭은 통과시키며(S-2), 클릭은 D-04대로 메뉴만 닫는다.
- **층 순환 회귀(R-1)**: 기존 `layer-cycling.spec.ts`는 합성 `click()`으로 Pick을 켜서 이 회귀를 잡지 못한다. U-9·E-5가 막는다.
- **후속 작업**: INT-20261224-130821은 같은 파일을 다루므로 이 작업 뒤에 라인을 다시 확인한다.
- **가정**: 데몬 연결과 무관한 문제로 본다(연결 상태 재현은 미확인).
- **전체 롤백**: 커밋 전이면 기존 2개 파일을 `git checkout --`으로 되돌리고 신규 e2e 파일을 삭제한다. 커밋 후면 `git revert`한다. 이후 `pnpm build`로 dist를 다시 만든다. 데이터·설정 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1 테스트 추가"] --> B1{"수정 전 실패가 예상과 같은가?"}
  B1 -- "아니오" --> X["중단·설계 재검토"]
  B1 -- "예" --> S2["Step 2 클릭 통과"]
  S2 --> S3["Step 3 강조·우클릭·키 입력"]
  S3 --> S4["Step 4 전체 검증"]
  S4 -- "불합격" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S4
  S4 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F
  C -- "PASS" --> D["완료 처리"]
```
