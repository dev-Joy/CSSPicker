# Plan: embed 패널 시각 위계·입력 요소 경계 개선
- Intent: [INT-20261224-124920](intent.md) | Tier: 2 | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T12:49:20+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: 변경은 `packages/embed` 한 패키지에 한정되고 props·공유 계약·동작은 그대로다. 다만 파일이 18개이고 공통 `Panel`·입력 컴포넌트의 모양이 전 패널에 반영되며, CSS 레이어 우선순위에 의존하므로 Tier 1로 볼 수 없다.
- **추가 확인**: 단위 테스트(happy-dom)는 CSS 계산 결과를 검증하지 못하므로, Tier 2 기본 검증에 브라우저 실측을 더한다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: "경계선도 안보이고", "전반적으로 UI가 불친절한거같아"가 Tailwind를 쓰지 않는 페이지에서 해소되어야 한다.
- **공통**: 착수 직전 `git log`와 spec §3의 라인을 다시 확인한다. 아래 경로는 모두 `packages/embed/` 기준이다. 검증이 exit 0일 때만 다음 Step으로 넘어간다. 클래스는 덧붙이지 말고 교체한다.

### Step 1. 변경 전 기준값 기록
- **변경 파일**: 없음(측정 스크립트는 저장소 밖 임시 폴더에 둔다)
- **작업**:
  1. `pnpm --filter @csspicker/embed build`로 현재 크기를 확인한다(기준 583,568B).
  2. 루트의 `@playwright/test` Chromium으로 측정 스크립트를 만든다. 로컬 HTTP 서버가 빈 HTML과 번들(`/__csspicker/inspector.js`)을 제공한다. 두 응답 모두 `charset=utf-8`을 지정해야 번들이 파싱된다.
  3. 미등록 호스트는 빈 페이지 그대로, 등록 호스트는 번들 CSS의 `@property` 규칙을 문서 `<head>`의 `<style>`에 넣은 페이지로 준비한다.
  4. 패널은 처음부터 열려 있다. `Pick 시작`을 누르고 페이지 요소를 클릭한 뒤 고급 옵션을 펼친다. shadow root가 여러 개이므로 `.cp-embed-panel`이 있는 것을 고른다.
  5. spec §8 항목과 `Button`의 테두리·포커스·hover·active를 두 호스트에서 기록한다.
- **검증**: 미등록 호스트에서 Panel·입력 테두리가 `none 0px`로 재현된다.
- **롤백**: 임시 파일 삭제
- **충족**: AC-9의 비교 기준

### Step 2. 테두리 보정과 입력 요소
- **변경 파일**: `embed/styles.css`(`:18`·`:28`·`:93`), `components/ui/field-base.ts`(신규), `components/ui/Input.tsx`·`Select.tsx`·`Textarea.tsx`(각 `:4`·`:5`), `components/ui/Panel.tsx:7`·`:8`, `components/ui/form-controls.test.tsx:39`·`:54`, `components/ui/display-layout.test.tsx:36`
- **작업**:
  1. spec §6의 CSS와 `FIELD_BASE`를 적용한다. `.cp-btn`의 hover·active 선언과 `@layer base`의 기존 규칙은 그대로 둔다.
  2. 입력 3종에서 `BASE`를 지우고 `cn(FIELD_BASE, ...)`로 바꾼다. `Textarea`는 `cn('w-full', FIELD_BASE, ...)`다.
  3. `Panel` 두 톤의 `border-slate-200`을 `border-slate-300`으로 바꾼다.
  4. 테스트 단언 3건을 새 클래스로 고치고, Textarea 테스트에 `cp-field` 단언을 추가한다.
- **검증**: `pnpm --filter @csspicker/embed typecheck`, `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`(583,680B 미만)
- **롤백**: 위 기존 파일 `git checkout --`, `components/ui/field-base.ts` 삭제
- **충족**: FR-1(Panel·외곽)·FR-2·FR-3

### Step 3. 제목 위계·간격·힌트
- **변경 파일**: `embed/InspectorPanel.tsx:776`·`:783`·`:872`·`:965`·`:969`, `components/EditPanel.tsx:93`·`:162`, `components/ScopeSelector.tsx:73`, `components/AgentPreviewPanel.tsx:112`, `components/PlainControlsSection.tsx:135`, `components/EditPromptPreview.tsx:31`, `components/StyleRequestInput.tsx:132`, `components/RawCssInput.tsx:19`, `components/AdvancedOptions.tsx:29`, `components/PickToolbar.tsx:89`
- **작업**:
  1. spec §6 표대로 제목 클래스를 바꾼다. `px-1.5`·`truncate`·`block`은 유지한다.
  2. `InspectorPanel.tsx:776`과 `:872`의 간격을 `space-y-5`로, `:965`의 테두리를 `border-slate-300`으로 바꾼다.
  3. `PickToolbar.tsx:89`를 `block text-[13px] text-slate-600`으로 바꾼다.
  4. 태그·문구·DOM 순서는 바꾸지 않는다. 길어진 줄은 `oxfmt` 규칙에 맞게 줄바꿈한다(`Input.tsx`·`ScopeSelector.tsx`·`StyleRequestInput.tsx`가 해당).
- **검증**: Step 2와 같은 명령. 빌드 크기는 시제품 실측 583,502B 안팎이어야 한다.
- **롤백**: 위 10개 파일 `git checkout --`
- **충족**: FR-1(`:965`)·FR-4·FR-5·FR-6

### Step 4. 브라우저 실측
- **변경 파일**: 없음
- **작업**: Step 1 스크립트로 §4의 브라우저 항목을 두 호스트에서 잰다. 플로팅 패널 기본 크기에서 스크린샷을 찍어 포커스 링 잘림, 중첩 상자, 스크롤 길이를 확인한다. 화면에 나오지 않는 `Input`은 같은 shadow root에 `cp-field` 요소를 넣어 잰다.
- **검증**: AC-1~AC-6, AC-9 충족
- **롤백**: 불합격이면 Step 2 또는 Step 3으로 돌아간다. 레이어 배치가 예상과 다르면 멈추고 설계로 되돌린다.
- **충족**: AC-1~AC-6, AC-9

### Step 5. 최종 검증
- **변경 파일**: 없음
- **작업**: §4의 명령을 모두 다시 실행하고, `git status --short`로 코드 변경이 18개 파일뿐인지 확인한다. 임시 파일을 삭제한다.
- **검증**: §4 합격 기준 충족
- **롤백**: §5 전체 롤백
- **충족**: AC-7~AC-9

## 3. Intent 태스크 매핑
| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] (착수 시 분해 예정) — (intent.md에 태스크 미분해) | ① `Panel` 테두리 대비 | Step 2·3·4 |
| 〃 | ② 입력 3종 테두리·focus-visible | Step 2·4 |
| 〃 | ③ 제목 위계·섹션 간격 | Step 3·4 |
| 〃 | ④ 힌트 가독성 | Step 3·4 |

- 인계 지시(`z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성, 섹션 제목·간격 대상 컴포넌트 조사)는 이 두 문서로 충족된다. 태스크 분해는 `active` 전이 때 위 Step 기준으로 한다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 18개, 기준 ≤3개)·③(FR 7건 + AC 9건 = 16건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령·방법 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` | exit 0 |
| 빌드 | `pnpm --filter @csspicker/embed build` | exit 0, 583,680B 미만 |
| 린트 | `pnpm lint` (루트) | exit 0 |
| 포맷 | `pnpm format:check` (루트) | 변경한 파일이 목록에 없음. 기존 11개 파일 때문에 지금도 exit 1이다 |
| E2E | `pnpm build` 후 `playwright test --config=e2e/playwright.config.ts --project=ui-shadcn` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

브라우저 계산 스타일(미등록·등록 호스트 각각):

| 항목 | 합격 기준 | AC |
| :--- | :--- | :--- |
| 패널 테두리 | `solid 1px rgb(202, 213, 226)`, 외곽 `solid 1px rgb(203, 213, 225)` | AC-1 |
| 입력 테두리 | `solid 1px`, 흰 배경 대비 3:1 이상 | AC-2 |
| 입력 포커스 | `solid 2px rgb(14, 165, 233)`, offset `2px` | AC-3 |
| 제목 | 17 / 15 / 13px, 굵기 600 | AC-4 |
| 간격 | 최상위·카드 20px, 편집 패널 내부 10px | AC-5 |
| 힌트 | 13px, 대비 4.5:1 이상 | AC-6 |
| 공통 버튼 | Step 1 기준값과 동일 | AC-9 |
| 콘솔 | 새 오류 0건(데몬 미실행에 따른 404·WebSocket 실패 제외) | - |

## 5. 리스크 · 파급
- **파급**: `Panel`·`Input`·`Select`·`Textarea`를 쓰는 전 패널의 모양이 바뀐다. CSS 비전문가를 포함한 embed 패널 전체 사용자에게 보이는 변화다. `--tw-border-style` 보정으로 원시 버튼·Banner·큐 상자의 테두리도 함께 나타난다(R-2).
- **제약**: 요청 범위만 최소 수정한다. 디자인 토큰 개편, 레이아웃 구조 변경, 신규 라이브러리, 번들 상한 상향을 하지 않는다.
- **결정 준수**: D-01·D-03에 따라 공통 버튼(INT-20261224-124452)과 Pick 강조(INT-20261224-124453)의 결과를 바꾸지 않는다. D-02에 따라 구현은 사용자 지시 후 시작한다. 폐기한 접근(색 클래스만 교체, 모든 `--tw-*` 보정, `focus-visible:outline-2`)으로 되돌아가지 않는다.
- **번들 초과(R-1)**: 여유가 178B다. 상한 이상이면 상한을 올리지 말고 중단·보고한다. 이때 선택지는 INT-20261224-223231(번들 여유 확보) 선행이다.
- **후속 작업**: 원시 컨트롤은 INT-20261224-125448, 나머지 안내·빈 상태 문구는 INT-20261224-125449에서 처리한다.
- **가정**: 미확정 항목은 없다. 대상 컴포넌트 목록은 spec §3에서 확정했다.
- **전체 롤백**: 기존 17개 파일을 `git checkout --`으로 되돌리고 `components/ui/field-base.ts`를 삭제한 뒤 다시 빌드한다. 데이터·설정 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["사용자 구현 지시"] --> S1["Step 1 기준값 기록"]
  S1 --> S2["Step 2 테두리 보정·입력 요소"]
  S2 --> B1{"빌드 583,680B 미만?"}
  B1 -- "아니오" --> X["중단·보고"]
  B1 -- "예" --> S3["Step 3 제목·간격·힌트"]
  S3 --> B2{"빌드 583,680B 미만?"}
  B2 -- "아니오" --> X
  B2 -- "예" --> S4["Step 4 브라우저 실측"]
  S4 -- "테두리·포커스 불합격" --> S2
  S4 -- "제목·간격·힌트 불합격" --> S3
  S4 -- "합격" --> S5["Step 5 최종 검증"]
  S5 --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> C
  C -- "PASS" --> D["사용자 확인 후 완료 처리"]
```
