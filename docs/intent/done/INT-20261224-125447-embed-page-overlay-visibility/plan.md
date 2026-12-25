# Plan: 페이지 오버레이 하이라이트·레이어 메뉴 식별성 개선
- Intent: [INT-20261224-125447](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T12:54:47+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: 제품 코드는 `@csspicker/embed` 한 패키지만 바뀐다. 공유 스키마·메시지 형식·의존성은 그대로이고, `createHighlight`는 선택 인자만 늘어 기존 호출과 호환된다. 새 상태와 리스너가 생기므로 Tier 1은 아니다.
- **추가 확인**: 배치와 색은 단위 테스트(happy-dom)로 확인할 수 없어 e2e와 브라우저 실측을 더한다.
- 배포·계약 자산 경로 변경과 규칙 4 사전 승인 사유는 없다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: 페이지에서 무엇을 가리키고 무엇을 선택했는지 경계선만 보고 알 수 있어야 한다.
- **공통**: 착수 직전 spec §3·§6의 라인을 다시 확인한다. 기준 번들은 565,473B다. 단위 테스트에서는 `getBoundingClientRect`·`offsetWidth`·`offsetHeight`를 스텁한다.
- **의존**: Step 1과 2는 독립이다. 3은 1에, 4는 3에, 5는 4에 의존한다.

### Step 1. 하이라이트 모양과 라벨
- **변경 파일**: `packages/embed/lib/overlay/highlight.ts`, `packages/embed/lib/overlay/highlight.test.ts`
- **작업**: spec §6 (a)의 `variant`, (e)의 시각 사양, (f)의 라벨 위치를 적용한다.
- **검증**: U-1~U-3과 기존 3건 통과
- **롤백**: 두 파일 `git checkout --`
- **충족**: FR-1·FR-2·FR-5·FR-6

### Step 2. 층 메뉴 focus 표시
- **변경 파일**: `packages/embed/lib/overlay/layer-menu.ts`, `packages/embed/lib/overlay/layer-menu.test.ts`
- **작업**: spec §6 (e)의 focus·blur 외곽선을 적용한다.
- **검증**: U-4와 기존 3건 통과
- **롤백**: 두 파일 `git checkout --`
- **충족**: FR-7

### Step 3. 선택 박스 추적 모듈
- **변경 파일**: `packages/embed/lib/overlay/selection-highlight.ts`(신규), `packages/embed/lib/overlay/selection-highlight.test.ts`(신규), `packages/embed/lib/overlay/controller.ts`
- **작업**: spec §6 (b)를 구현한다. `controller.ts`는 `defaultLabelOf`에 `export`를 붙이고 `:357` 주석을 고친다. 그 밖의 로직은 바꾸지 않는다.
- **검증**: U-5와 `controller.test.ts` 통과
- **롤백**: `controller.ts` `git checkout --`, 신규 파일 2개 삭제
- **충족**: FR-3·FR-4(모듈)

### Step 4. 연결
- **변경 파일**: `packages/embed/lib/messages/install-content.ts`·`install-content.test.ts`, `packages/embed/embed/InspectorPanel.tsx`·`InspectorPanel.test.tsx`
- **작업**: spec §6 (c)·(d)를 적용한다. hover를 먼저 생성하고, 선택 박스는 `requestPick` 전에 띄운다. `install-content.test.ts:536`의 선택자를 바꾼다.
- **검증**: `pnpm --filter @csspicker/embed test`와 `pnpm --filter @csspicker/embed typecheck` exit 0(U-6·U-7 포함)
- **롤백**: 네 파일 `git checkout --`. Step 1·2의 결과는 그대로 동작한다.
- **충족**: FR-3·FR-4

### Step 5. e2e 수정과 추가
- **변경 파일**: `e2e/tests/ui/layer-cycling.spec.ts`, `e2e/tests/ui/pick-panel-passthrough.spec.ts`
- **작업**: E-1~E-3을 반영한다. 실행 전 `pnpm build`로 dist를 새로 만든다.
- **검증**: §4의 관련 e2e exit 0
- **롤백**: 두 파일 `git checkout --`
- **충족**: AC-3·AC-5

### Step 6. 브라우저 실측과 전체 검증
- **변경 파일**: 없음
- **작업**: §4의 명령과 브라우저 실측을 수행하고, `git status --short`로 코드 변경이 spec §3의 13개 파일뿐인지 확인한다.
- **검증**: §4 합격 기준 충족
- **롤백**: §5 전체 롤백
- **충족**: AC-1~AC-9

## 3. Intent 태스크 매핑
| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] 하이라이트 모양과 라벨 | ①·②·③ | Step 1 |
| T-02 [P2] 층 메뉴 focus 표시 | ④ | Step 2 |
| T-03 [P2] 선택 박스 추적 모듈 | ② | Step 3 |
| T-04 [P2] 연결 | ② | Step 4 |
| T-05 [P2] e2e 수정과 추가 | ② | Step 5 |
| T-06 [P2] 브라우저 실측과 전체 검증 | 전체 | Step 6 |

- 인계 지시(`spec.md`·`plan.md` 선행 작성, 공통 프리미티브 INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 다음에 구현)는 충족했다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 13개, `packages/embed`·`e2e` 2개 모듈)·③(FR 7건 + AC 9건 = 16건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` · `pnpm typecheck:e2e` | exit 0 |
| 린트 | `pnpm lint` | oxlint·invariants 위반 0건. `verify-docs`는 기존 4건(INT-20261225-003522 2건·INT-20261225-003523 1건·INT-20261225-003527 1건) 외 새 위반 0건 |
| 포맷 | `pnpm format:check` | 변경한 파일이 목록에 없음(기존 11개 파일 때문에 exit 1. e2e는 검사 대상이 아님) |
| 빌드 | `pnpm build` | exit 0, 번들 583,680B 미만. e2e 전에 반드시 실행 |
| e2e(관련) | `pnpm test:e2e --project=ui-shadcn layer-cycling pick-panel-passthrough hover-portal dom-move-ui` | exit 0 |
| e2e(전체) | `pnpm test:e2e` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

### 단위 테스트
| ID | 파일 | 내용 |
| :--- | :--- | :--- |
| U-1 | `highlight.test.ts` | variant별 테두리·외곽선·속성, 선택 라벨의 `선택됨 · ` 접두 |
| U-2 | `highlight.test.ts` | 라벨에 `nowrap`·`ellipsis` 없음, 12px |
| U-3 | `highlight.test.ts` | 라벨 위치 4가지: 위, 아래, 안쪽, 좌우 보정 |
| U-4 | `layer-menu.test.ts` | focus/blur 외곽선, 다른 항목 hover와 공존, `pointerleave` 후 외곽선 유지 |
| U-5 | `selection-highlight.test.ts` | 추적 표시, 스크롤 후 재측정(프레임당 1회), 분리된 요소는 숨김, rect 상태는 스크롤 시 숨김, `hide` 후 리스너 해제 |
| U-6 | `install-content.test.ts` | 확정 후 hover `none`·선택 `block`, 실패 결과면 숨김, 새 Pick의 hover·Esc 후 유지, 패널 진입 시 hover만 숨김, `destroy` 후 정리 |
| U-7 | `InspectorPanel.test.tsx` | 패널을 접으면 `nodeId: null` 전송, 층이 화면 밖이면 null 전송 |

### e2e
| ID | 파일 | 내용 |
| :--- | :--- | :--- |
| E-1 | `layer-cycling.spec.ts:64-74` | 선택 박스 라벨을 읽어, Breadcrumb 클릭 후 컴포넌트 이름으로 바뀌는지 확인한다. 표시 여부만 보면 항상 참이다 |
| E-2 | `layer-cycling.spec.ts` | 확정 후 선택 박스 표시, 스크롤 후 요소 위치와 ±1px |
| E-3 | `pick-panel-passthrough.spec.ts:80` | 선택자를 `[data-cp-highlight="hover"]`로 바꾼다 |

### 브라우저 실측
- AC-1: 흰색·`#0f172a`·`#2563eb`·`#c2410c` 배경에서 두 박스 스크린샷.
- AC-6·AC-7: 480px보다 긴 라벨, 화면 네 모서리 요소의 라벨 위치.
- AC-8: 층 메뉴를 열고 Tab으로 이동해 focus 외곽선 확인, 다른 항목 hover와 동시 표시.
- 패널이 선택 박스보다 위에 그려지는지, 콘솔 오류가 0건인지 확인한다.

## 5. 리스크 · 파급
- **파급**: 요소를 고르는 모든 embed 사용자에게 보인다. 선택 후 박스가 계속 남는 것이 가장 큰 변화이며, 패널을 접으면 사라진다.
- **제약**: 요청 범위만 최소 수정한다. Shadow DOM 인라인 스타일을 유지하고 호스트 페이지 스타일에 간섭하지 않는다. embed에서 Node 내장 모듈을 import하지 않는다. 신규 라이브러리가 없어 `THIRD_PARTY_NOTICES.md`는 바꾸지 않는다.
- **결정 준수**: D-01·D-03에 따라 패널 컴포넌트의 모양은 바꾸지 않는다. `InspectorPanel.tsx`는 메시지 전송만 더한다. `title` 툴팁(S-3)과 `data-cp-mount` 추적(S-2)은 쓰지 않는다.
- **223232 회귀**: 패널 진입 시 hover 정리와 클릭 통과를 바꾸지 않는다. `pick-panel-passthrough.spec.ts`가 막는다.
- **알려진 한계**: 형제 요소 증감처럼 위치만 바뀌면 다음 스크롤·메시지까지 박스가 어긋날 수 있다(R-2).
- **후속 작업**: INT-20261224-130821과 INT-20261225-011037은 `controller.ts` 라인을 인용하므로 착수 때 다시 확인한다. 층 메뉴의 방향키 이동은 후속 후보다.
- **전체 롤백**: 커밋 전이면 기존 11개 파일을 `git checkout --`으로 되돌리고 신규 파일 2개를 삭제한다. 커밋 후면 `git revert`한다. 이후 `pnpm build`로 dist를 다시 만든다. 데이터·설정 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1 하이라이트 모양·라벨"] --> S3["Step 3 선택 박스 추적 모듈"]
  S2["Step 2 층 메뉴 focus"] --> S6["Step 6 실측·전체 검증"]
  S3 --> S4["Step 4 연결"]
  S4 --> S5["Step 5 e2e"]
  S5 --> S6
  S6 -- "불합격" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S6
  S6 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F
  C -- "PASS" --> D["완료 처리"]
```
