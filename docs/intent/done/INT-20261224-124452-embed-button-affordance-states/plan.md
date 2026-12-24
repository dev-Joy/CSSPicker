# Plan: embed 공통 버튼 어포던스(hover·focus·경계선) 개선
- Intent: [INT-20261224-124452](intent.md) | Tier: 2 | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T12:49:47+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: 변경은 `packages/embed` 한 패키지의 4개 파일이고 props·공유 계약은 그대로다. 다만 공통 `Button`의 모양이 전 패널에 반영되고 CSS 레이어 우선순위에 의존하므로 Tier 1로 볼 수 없다.
- **추가 확인**: 단위 테스트(happy-dom)는 CSS 계산 결과를 검증하지 못하므로, Tier 2 기본 검증에 브라우저 확인을 더한다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: "경계선도 안보이고", "버튼인지도 잘 모르겠어"가 Tailwind를 쓰지 않는 페이지에서 해소되어야 한다.
- **공통**: 착수 직전 `git log`와 spec §3의 라인을 다시 확인한다. 검증이 exit 0일 때만 다음 Step으로 넘어간다.

### Step 1. 변경 전 기준값 기록
- **변경 파일**: 없음(측정 스크립트는 저장소 밖 임시 폴더에 둔다)
- **작업**:
  1. `pnpm --filter @csspicker/embed build`로 현재 크기를 확인한다(기준 582,836B).
  2. 루트에 이미 있는 `@playwright/test`의 Chromium으로 측정 스크립트를 만든다. 로컬 HTTP 서버가 빈 HTML과 `packages/embed/dist/inspector.iife.js`(`/__csspicker/inspector.js` 경로)를 제공하고, 열린 shadow root 안 요소의 계산 스타일을 읽는다.
  3. 두 호스트를 준비한다. 미등록 호스트는 빈 페이지 그대로, 등록 호스트는 번들 CSS의 `@property` 규칙을 문서 `<head>`의 `<style>`에 넣은 페이지다.
  4. Panel·Input·원시 버튼의 테두리와 `Button`의 테두리·outline을 두 호스트에서 기록한다.
- **검증**: 미등록 호스트에서 `Button` 테두리가 `none 0px`로 재현된다.
- **롤백**: 임시 파일 삭제
- **충족**: AC-9의 비교 기준

### Step 2. `Button` 클래스와 `.cp-btn` CSS
- **변경 파일**: `packages/embed/components/ui/Button.tsx:4`·`:8`, `packages/embed/embed/styles.css`(`:12-15` `:host` 규칙 뒤)
- **작업**: spec §6의 클래스와 CSS를 추가한다. 기존 클래스는 지우지 않는다. `ToggleButton.tsx`는 수정하지 않는다.
- **검증**: `pnpm --filter @csspicker/embed typecheck`, `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`(583,680B 미만)
- **롤백**: `git checkout -- packages/embed/components/ui/Button.tsx packages/embed/embed/styles.css`
- **충족**: FR-1~FR-7, AC-8

### Step 3. 단위 테스트 보강
- **변경 파일**: `packages/embed/components/ui/Button.test.tsx`, `packages/embed/components/ui/ToggleButton.test.tsx`
- **작업**: 기존 단언은 그대로 두고 추가만 한다.
  - `Button`: 기본 렌더링에 `cp-btn`과 `border-slate-300`이 있고, `primary`·`ghost`에도 `cp-btn`이 있으며, disabled 클래스 2개가 유지된다.
  - `ToggleButton`: pressed 전환 전후 모두 `cp-btn`이 있다.
- **검증**: `pnpm --filter @csspicker/embed test`
- **롤백**: `git checkout -- packages/embed/components/ui/Button.test.tsx packages/embed/components/ui/ToggleButton.test.tsx`
- **충족**: AC-7

### Step 4. 브라우저 실측과 오버레이 값 확정
- **변경 파일**: 필요할 때만 `packages/embed/embed/styles.css`의 오버레이 값
- **작업**: Step 1 스크립트로 §4의 브라우저 항목을 두 호스트에서 측정한다. 패널에 나타나지 않는 variant는 같은 shadow root에 해당 클래스의 버튼을 넣어 측정한다. hover 대비가 4.5:1 미만이면 값을 낮추고 다시 빌드·측정한다. 레이어 배치가 예상과 다르면 구현을 멈추고 설계로 되돌린다.
- **검증**: AC-1~AC-6, AC-9 충족. 스크린샷으로 전폭 `ghost` 버튼의 모서리·포커스 링 잘림과 좁은 폭 줄바꿈을 확인한다.
- **롤백**: Step 2와 동일
- **충족**: AC-1~AC-6, AC-9

### Step 5. 최종 검증
- **변경 파일**: 없음
- **작업**: §4의 명령을 모두 다시 실행하고, `git diff --stat`에서 코드 변경이 4개 파일뿐인지 확인한다. 임시 파일을 삭제한다.
- **검증**: 전 명령 exit 0
- **롤백**: 4개 파일 `git checkout --`
- **충족**: AC-7~AC-9

## 3. Intent 태스크 매핑
| intent 태스크 | Step | 제안 결과 |
| :--- | :--- | :--- |
| T-01 [P2] (착수 시 분해 예정) — (intent.md에 태스크 미분해) | Step 1~5 | hover·focus-visible·active 상태, secondary 테두리, 은은한 그림자, 전 패널 자동 반영 |

- 인계 지시("구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성")는 이 두 문서로 충족된다. 태스크 분해는 `active` 전이 때 위 Step 기준으로 한다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 4개, 기준 ≤3개)·③(FR 7건 + AC 9건 = 16건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령·방법 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` | exit 0 |
| 빌드 | `pnpm --filter @csspicker/embed build` | exit 0, 583,680B 미만 |
| 린트 | `pnpm lint` (루트) | exit 0 |
| 포맷 | `pnpm format:check` (루트) | exit 0 |

브라우저 계산 스타일(미등록·등록 호스트 각각):

| 항목 | 합격 기준 | AC |
| :--- | :--- | :--- |
| 테두리 | `secondary`·`outline`은 `solid 1px` slate-300, 나머지는 `solid 1px` 투명 | AC-1·2 |
| 토글 폭 | pressed 전환 전후 폭·높이 차이 0px | AC-2 |
| 그림자 | `ghost`만 `none`. 등록 호스트에서 `ring-1` 링 표시 | AC-3 |
| 포커스 | Tab 이동 시 `solid 2px rgb(14, 165, 233)`, offset `2px` | AC-4 |
| hover·active | 오버레이 표시, hover < active, hover 대비 4.5:1 이상(`warning`·`sky` 제외) | AC-5 |
| disabled | hover해도 `background-image: none`, `opacity: 0.4` | AC-6 |
| 범위 밖 요소 | Panel·Input·원시 버튼 테두리가 Step 1 기준값과 동일 | AC-9 |
| 콘솔 | 새 오류 0건 | - |

## 5. 리스크 · 파급
- **파급**: `Button`·`ToggleButton`을 쓰는 전 패널의 모양이 바뀐다. CSS 비전문가를 포함한 패널 전체 사용자에게 보이는 변화다.
- **제약**: 요청 범위만 최소 수정한다. disabled 동작을 유지하고, 신규 라이브러리를 도입하지 않으며, 번들 상한을 올리지 않는다.
- **결정 준수**: D-01·D-03에 따라 Pick 강조(INT-20261224-124453)와 패널 위계·입력 경계(INT-20261224-124920)는 건드리지 않는다. D-02에 따라 구현은 사용자 지시 후 시작한다. 폐기한 접근(variant별 hover 클래스, 전역 `--tw-*` 보정, `focus-visible:outline-2`)으로 되돌아가지 않는다.
- **번들 초과(R-2)**: 여유가 844B뿐이다. 넘으면 CSS 선언을 합치거나 줄이고, 그래도 넘으면 중단하고 보고한다.
- **레이어 조합 미실측(R-1)**: Step 4에서 실패하면 우선순위가 어긋난 선언의 레이어만 조정한다. 전역 보정이 필요하다고 판단되면 범위 변경이므로 보고한다.
- **후속 작업**: 같은 원인을 다루는 INT-20261224-124920에 spec §9 인계 메모를 전달한다. 원시 버튼과 Breadcrumb 링은 INT-20261224-125448에서 처리한다.
- **전체 롤백**: 4개 파일을 `git checkout --`으로 되돌리고 다시 빌드한다. 데이터·설정 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["사용자 구현 지시"] --> S1["Step 1 기준값 기록"]
  S1 --> S2["Step 2 Button 클래스·CSS"]
  S2 --> B{"빌드 583,680B 미만?"}
  B -- "아니오" --> R["CSS 축소"]
  R --> S2
  B -- "예" --> S3["Step 3 단위 테스트"]
  S3 --> S4["Step 4 브라우저 실측"]
  S4 -- "대비·우선순위 불합격" --> S2
  S4 -- "합격" --> S5["Step 5 최종 검증"]
  S5 --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> C
  C -- "PASS" --> D["사용자 확인 후 완료 처리"]
```
