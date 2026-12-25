# Plan: 공통 프리미티브 밖 raw 버튼·입력 컨트롤 어포던스 개선
- Intent: [INT-20261224-125448](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T12:54:48+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: `@csspicker/embed` 한 패키지의 코드 4개와 테스트 2개만 바뀐다. 공개 props·데이터·API 계약과 의존성은 그대로다. 공용 포커스 CSS를 건드리는 시각 변경이라 Tier 1은 아니다.
- **추가 확인**: 결과가 계산 스타일로만 드러나므로 Tier 2 기본 검증에 브라우저 실측과 e2e를 더한다.
- 배포·계약 자산 경로 변경과 규칙 4 사전 승인 사유는 없다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: 버튼과 입력이 조작할 수 있는 것으로 보이고, 현재 노드를 한눈에 알아볼 수 있어야 한다.
- **공통**: 라인은 밀릴 수 있으므로 spec §3의 심볼·클래스 문자열로 위치를 찾는다.

### Step 1. 선행 확인과 변경 전 기록
- **변경 파일**: 없음
- **작업**:
  1. INT-20261224-125447 변경이 커밋됐는지 `git status --short`로 확인한다. 미커밋이면 착수하지 않는다.
  2. spec §3의 위치를 다시 확인한다.
  3. `pnpm build` 후 번들 크기를 기록한다.
  4. 두 호스트에서 FAB 외곽 크기, Breadcrumb 현재 노드의 `box-shadow`, 420px·320px 폭 헤더 배치를 기록한다.
- **검증**: 기준값이 모두 기록됨
- **롤백**: 해당 없음

### Step 2. 공통 CSS
- **변경 파일**: `packages/embed/embed/styles.css`
- **작업**: spec §6 (a)~(d)를 적용한다.
- **검증**: `pnpm --filter @csspicker/embed build` exit 0
- **롤백**: `git checkout -- packages/embed/embed/styles.css`
- **충족**: FR-3, FR-2·FR-4의 스타일

### Step 3. 컴포넌트 교체
- **변경 파일**: `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/components/Breadcrumb.tsx`, `packages/embed/components/PlaygroundNumberField.tsx`
- **작업**: spec §6 (e) → (f) → (g) 순으로 적용한다. `onClick`·문구·`data-*`·`aria-*`는 유지한다.
- **검증**: `pnpm --filter @csspicker/embed typecheck` exit 0, `pnpm --filter @csspicker/embed test` exit 0(기존 단언 무수정)
- **롤백**: 위 3개 파일 `git checkout --`(125447 커밋 뒤에만 안전하다)
- **충족**: FR-1·FR-2·FR-4·FR-5

### Step 4. 단위 테스트
- **변경 파일**: `packages/embed/components/Breadcrumb.test.tsx`, `packages/embed/embed/embed-app.test.tsx`
- **작업**: §4의 U-1·U-2를 추가한다.
- **검증**: `pnpm --filter @csspicker/embed test` exit 0
- **롤백**: 위 2개 파일 `git checkout --`
- **충족**: FR-1·FR-2·FR-4·FR-5

### Step 5. 브라우저 실측과 전체 검증
- **변경 파일**: 없음
- **작업**: §4의 명령과 실측을 모두 실행하고, `git status --short`로 코드 변경이 spec §3의 6개 파일뿐인지 확인한다.
- **검증**: §4 합격 기준 충족
- **롤백**: §5 전체 롤백
- **충족**: AC-1~AC-8

## 3. Intent 태스크 매핑
intent.md에는 `T-01 [P2] (착수 시 분해 예정)`만 있다. `active` 전이 때 아래로 분해한다.

| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] 선행 확인과 변경 전 기록 | 전체(비교 기준) | Step 1 |
| T-02 [P2] 공통 CSS — `styles.css` 포커스 분리·입력 3종·현재 노드·FAB (depends: T-01) | ①(FAB)·②·③ | Step 2 |
| T-03 [P2] 컴포넌트 교체 — `InspectorPanel.tsx`·`Breadcrumb.tsx`·`PlaygroundNumberField.tsx` (depends: T-02) | ①·②(range)·③ | Step 3 |
| T-04 [P2] 단위 테스트 — `Breadcrumb.test.tsx`·`embed-app.test.tsx` (depends: T-03) | ①·③ | Step 4 |
| T-05 [P2] 브라우저 실측과 전체 검증 (depends: T-04) | ①·②·③ | Step 5 |

- 인계 지시(`spec.md`·`plan.md` 선행, 공통 프리미티브 먼저)는 이 두 문서로 충족한다. INT-20261224-124452·INT-20261224-124453·INT-20261224-124920은 완료됐고, INT-20261224-125447 다음에 이 작업을 한다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 6개, 기준 ≤3개)·③(FR 5건 + AC 8건 = 13건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입·린트 | `pnpm typecheck` · `pnpm lint` | exit 0 |
| 포맷 | `pnpm exec oxfmt --check packages/embed/embed/styles.css packages/embed/embed/InspectorPanel.tsx packages/embed/components/Breadcrumb.tsx packages/embed/components/PlaygroundNumberField.tsx packages/embed/components/Breadcrumb.test.tsx packages/embed/embed/embed-app.test.tsx` | exit 0. 전체 `pnpm format:check`는 기존 11개 파일 때문에 exit 1이다 |
| 빌드 | `pnpm build` | exit 0, 번들 583,680B 미만. e2e 전에 반드시 실행 |
| e2e | `pnpm test:e2e --project=ui-shadcn` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

### 단위 테스트
| ID | 파일 | 내용과 기대 |
| :--- | :--- | :--- |
| U-1 | `Breadcrumb.test.tsx`(1건 추가) | `activeIndex={2}`로 렌더하면 `aria-current="true"`인 버튼이 1개이고 텍스트가 `CustomButton`이다. `bg-sky-50`이 있고 `ring-1`이 없다. `activeIndex`를 주지 않으면 `[aria-current]`가 0개다 |
| U-2 | `embed-app.test.tsx`의 `renders FAB, panel dock controls, …` 테스트(단언 추가) | dock 3개·접기·FAB에 `cp-btn`이 있고 FAB에는 `cp-embed-fab`도 있다. 처음에는 `floating`만, 우측 클릭 후에는 `right`만 `aria-pressed="true"`다. 접기의 `aria-label`은 `패널 접기`다 |

CSS 계산값은 단위 테스트로 검증하지 않고 아래 실측으로 확인한다.

### 브라우저 실측 (미등록·등록 두 호스트)
| ID | 대상 | 확인 | AC |
| :--- | :--- | :--- | :--- |
| M-1 | dock·접기·FAB | hover 시 `background-image` 변화, `cursor: pointer`, Tab 포커스 outline `2px rgb(14, 165, 233)`·offset 2px | AC-1·AC-2 |
| M-2 | FAB | 외곽 크기가 Step 1 기록과 1px 이하 차이 | AC-2 |
| M-3 | checkbox·radio·range | 16x16px(checkbox·radio), 같은 `accent-color`·포커스, disabled cursor | AC-3 |
| M-4 | range | 실제 높이, 포커스 링이 패널 `overflow: auto` 경계에서 잘리는지(잘리면 기록하고 INT-20261225-003529로 넘김) | AC-3 |
| M-5 | Breadcrumb | 테두리·링·굵기, 다른 노드 선택 시 강조 이동, 위치 정보 없는 현재 노드의 opacity 1 | AC-4 |
| M-6 | `InstanceImpactBadge`·`ScopeSelector` | `mt-0.5` 입력과 첫 줄 글자의 정렬 | AC-3 |
| M-7 | 420px·320px 폭 헤더 | Step 1 기록과 비교(R-2) | 참고 |
| M-8 | 기존 공통 버튼·입력, 켜진 Pick 버튼 | 포커스 링 유지, 켜진 Pick 버튼은 offset 4px(R-4) | AC-1 |
| M-9 | 콘솔 | 새 오류 0건 | AC-8 |

## 5. 리스크 · 파급
- **파급**: embed 패널을 쓰는 모든 사용자의 화면이 바뀐다. 동작은 바뀌지 않는다.
- **제약**: 6개 파일만 수정하고 공통 `Button`·`ToggleButton`과 레이아웃 구조는 건드리지 않는다. 신규 라이브러리와 Node 내장 모듈 import는 없다.
- **결정 준수**: D-01의 범위와 D-03의 분리를 지킨다. FAB를 공통 `Button`으로 바꾸거나(S-2) 입력 컴포넌트마다 클래스를 붙이지(S-3) 않는다.
- **작업 순서**: INT-20261224-125447과 같은 `InspectorPanel.tsx`를 고친다. 커밋 전에 시작하면 변경이 섞이고, `git checkout --` 롤백이 125447 변경까지 지운다.
- **공용 포커스 규칙(R-4)**: 기존 버튼·입력에도 적용되는 규칙을 옮기므로 M-8로 회귀를 확인한다.
- **후속 작업**: 포커스 링 색 상향(R-1)과 공통 버튼 pointer(R-5)는 후속 후보다. 좁은 폭은 INT-20261224-130822, 링 잘림은 INT-20261225-003529에서 다룬다.
- **가정**: 미등록 호스트에서 기존 링이 보이지 않는다는 것은 실측 전이다. Step 1에서 확인하며 결과와 관계없이 설계는 같다.
- **전체 롤백**: 커밋 전이면 6개 파일을 `git checkout --`으로 되돌리고, 커밋 후면 `git revert`한다. 이후 `pnpm build`로 dist를 다시 만든다. 데이터·설정 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1 선행 확인·변경 전 기록"] --> B1{"125447이 커밋됐는가?"}
  B1 -- "아니오" --> X["대기"]
  B1 -- "예" --> S2["Step 2 공통 CSS"]
  S2 --> S3["Step 3 컴포넌트 교체"]
  S3 --> S4["Step 4 단위 테스트"]
  S4 --> S5["Step 5 실측·전체 검증"]
  S5 -- "불합격" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S5
  S5 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F
  C -- "PASS" --> D["완료 처리"]
```
