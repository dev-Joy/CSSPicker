# Spec: 사이드패널 긴 소스 경로 줄바꿈 미적용으로 가로 넘침
- Intent: [INT-20261206-005537](intent.md) | Status: done | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T01:00:17+09:00

## 1. 개요
- 원 요구(출처: 대화 요청, 2026-12-06): "컴포넌트위치가 너무 길면 익스텐션에서 보일때 word-break? 이거 적용안된거 같아 너무 길에 width로 뻗어져나가고 …" — 본 spec은 원 요구 중 원자 A(긴 소스 경로 줄바꿈)만 다룬다(D-01).
- 문제: 정의 위치·선택 요소 경로처럼 공백 없는 긴 문자열이 줄바꿈되지 않아 사이드패널 width 밖으로 뻗어나가 가독성 저하·가로 스크롤이 발생한다.
- 목표: 긴 경로가 패널 폭 안에서 줄바꿈되어 가로 넘침 0, 경로 전체 텍스트는 화면에서 확인 가능하게 유지(D-02).
- 인계 지시: 착수 시 `ScopeSelector.tsx:69` `<fieldset>` 폭 확장 여부를 긴 slotSelector로 먼저 재현 확인(확인 시 `min-w-0` 적용). 구현은 본 spec/plan 기반으로 4단계 파이프라인에 위임한다.

## 2. 범위 (In-scope / Out-of-scope)
- In-scope
  - `packages/extension/components/QueueItemRow.tsx` 정의 위치(`definitionLocationText`) 텍스트 줄바꿈.
  - `packages/extension/components/EditPanel.tsx` 선택 요약의 소스 위치(`formatSourceLocation(...)`) 텍스트 줄바꿈.
  - `packages/extension/components/ScopeSelector.tsx` `<fieldset>` 폭 확장 재현 시 `min-w-0` 적용 및 slotSelector 설명 텍스트 줄바꿈(재현된 경우에 한함).
  - 위 3개 컴포넌트의 회귀 테스트(`*.test.tsx`) 추가.
- Out-of-scope
  - `packages/shared` 계약·`formatSourceLocation` 출력 형식(`file:line:col`) 변경.
  - 메모 단독 전송·pending 버튼 활성화(관련 intent INT-20261206-005538 소관).
  - `QueueItemRow.tsx:56` 큐 행 상단 경로의 기존 `truncate` 처리 변경(비교 기준으로만 사용, §9 가정 A-1).
  - `entrypoints/sidepanel/style.css` 전역 word-break 규칙 추가(컴포넌트 국소 클래스 우선, §9 D-S1).

## 3. 영향 시스템 · 모듈 · 데이터
- 패키지: `packages/extension` (`packages/extension/package.json:2` `"name": "@csspicker/extension"`, :9 `"typecheck": "wxt prepare && tsc --noEmit"`, :10 `"test": "vitest run"`).
- `packages/extension/components/QueueItemRow.tsx:71-78` — 71: `<p className="text-[11px] text-slate-500">`, 75: `· 정의 위치: <code>{item.definitionLocationText}</code>` (break/truncate/min-w-0 없음) → 변경 대상.
- `packages/extension/components/EditPanel.tsx:73-78` — 75: `<span className="ml-1 text-slate-400">`, 76: `{formatSourceLocation(item.reactTarget.location)}` (줄바꿈 처리 없음) → 변경 대상.
- `packages/extension/components/QueueItemRow.tsx:54-60` — 55: `<div className="min-w-0 space-y-0.5">`, 56: `<p className="truncate font-mono text-[11px] text-slate-700">` (비교 기준, 기존 처리, 변경 없음).
- `packages/extension/components/ScopeSelector.tsx:69` — `<fieldset className="space-y-2 rounded border border-slate-200 p-2 text-xs">` (min-w-0 없음) → 재현 시 변경 대상.
- `packages/extension/components/ScopeSelector.tsx:62` — `` ? `정의 파일 내부 대상(${slotSelector})을 수정합니다.` `` (긴 slotSelector 유입 지점), 표시 위치 `ScopeSelector.tsx:93` `<span className="block text-slate-500">{option.description}</span>`.
- `packages/extension/entrypoints/sidepanel/style.css:1` — `@import 'tailwindcss';` (파일 전체 1줄, 전역 word-break 없음, 변경 없음).
- `packages/shared/src/normalize/source-location-format.ts:13` `formatSourceLocation`, :14 `` `${file}:${line}:${column ?? 1}` `` (변경 없음).
- 테스트: `packages/extension/components/{QueueItemRow,EditPanel,ScopeSelector}.test.tsx`.
- 데이터·스키마: 변경 없음.

## 4. 기능 요구사항 (FR-n)
- FR-1: `QueueItemRow`의 정의 위치 텍스트(`<code>{item.definitionLocationText}</code>` 또는 이를 감싼 요소)에 Tailwind `break-all` 또는 `[overflow-wrap:anywhere]`를 적용해 공백 없는 긴 경로가 패널 폭 안에서 줄바꿈되고 전체 텍스트가 노출된다(`truncate` 사용 금지).
- FR-2: `EditPanel`의 선택 요약 소스 위치(`<span className="ml-1 text-slate-400">`)에 동일 방식(`break-all` 또는 `[overflow-wrap:anywhere]`)을 적용해 전체 경로가 줄바꿈 노출된다.
- FR-3: `ScopeSelector`에 긴 slotSelector(공백 없는 200자 이상)를 주입해 `<fieldset>`(`:69`) 폭 확장이 재현되면 `<fieldset>`에 `min-w-0`을, 설명 텍스트(`:93`)에 FR-1과 동일 줄바꿈 클래스를 적용한다. 재현되지 않으면 무변경으로 두고 그 사실을 구현 보고에 1줄 기록한다.

## 5. 비기능 요구사항 (NFR-n)
- NFR-1: 순수 extension 스타일(클래스) 변경만 허용 — `packages/shared` 계약·`formatSourceLocation` 출력 형식 불변.
- NFR-2: `AGENTS.md §4` 코드 컨벤션 준수(named export, `import type`, 테스트는 대상 옆 `*.test.tsx`).
- NFR-3: 인코딩 UTF-8 No BOM·LF·파일 끝 개행·2-space 들여쓰기.
- NFR-4: 검증 명령 — `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check` 전부 exit 0.
- NFR-5: 재현 환경(§9 환경·재현)과 동일한 실제 길이의 경로에서 시각적 회귀(기존 큐 행 상단 truncate 표시) 없음.

## 6. 인터페이스 · 데이터 스키마
- (확정) 컴포넌트 props·공유 스키마 변경 없음. `formatSourceLocation` 시그니처·출력(`file:line:col`) 불변.
- (확정) 변경은 JSX `className` 추가만이며, 줄바꿈 방식은 `break-all` 또는 `[overflow-wrap:anywhere]` 중 택1(D-02, 기각: `truncate`).
- (초안) 구현자는 두 후보 중 하나를 세 컴포넌트에 일관 적용한다. 권장: `[overflow-wrap:anywhere]`(구분자 `/`·`:` 외 문자 중간 분리를 최소화) — 단 Tailwind v4 arbitrary property가 lint/format에서 문제되면 `break-all`로 대체.

## 7. 예외 · 엣지 케이스
- E-1: `item.definitionLocationText === undefined`이면 정의 위치 `<span>` 자체가 렌더되지 않으므로 클래스 적용 대상 없음(기존 분기 `QueueItemRow.tsx:73` 유지).
- E-2: 짧은 경로는 줄바꿈 클래스가 있어도 표시 변화 없음.
- E-3: 공백 없는 200자 이상 경로(예: `/Users/dev-juhee/dev-Joy/teraplan/src/components/ZBCButton.tsx:160:8` 반복 확장)에서 가로 넘침 0.
- E-4: flex 자식 내부 요소는 `min-w-0` 부재 시 줄바꿈 클래스가 있어도 min-content로 부모 폭을 확장할 수 있음 — 상위 flex/grid 컨테이너에 `min-w-0` 필요 여부를 구현 시 확인.
- E-5: `<fieldset>`의 기본 `min-inline-size: min-content`로 인해 내부 긴 텍스트가 fieldset 폭을 넓힐 수 있음(FR-3 재현 대상).
- E-6: jsdom(vitest)은 레이아웃을 계산하지 않아 `scrollWidth`/`clientWidth`가 0 — 단위 테스트로는 넘침 수치 검증 불가(§9 R-1).
- 금지: `truncate`로 경로 일부를 숨기는 방식(D-02 기각), shared 계약 변경.

## 8. 수용 기준 (AC-n)
- AC-1: `QueueItemRow.test.tsx`·`EditPanel.test.tsx`(FR-3 적용 시 `ScopeSelector.test.tsx` 포함)에 공백 없는 200자 이상 경로를 넣은 테스트가 추가되어, 경로 텍스트 요소에 `break-all` 또는 `[overflow-wrap:anywhere]` 클래스가 존재하고 `truncate` 클래스가 없으며 전체 경로 문자열이 DOM 텍스트로 노출됨을 단언하고, `pnpm --filter @csspicker/extension test` exit 0.
- AC-2: 실제 브라우저(사이드패널 또는 동등 폭 렌더) 에서 200자 이상 경로 표시 시 사이드패널 컨테이너 가로 넘침 0(`scrollWidth <= clientWidth`)을 확인한다(브라우저 체인 `ego-browser → Aside MCP → 프로젝트 E2E(Playwright)` 중 가용 수단, 미가용 시 미수행 사유 보고).
- AC-3: `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check` exit 0, `packages/shared` diff 0건.

## 9. 가정과 리스크
- D-01(intent): 분해 — 그룹 1/2: 원자 A(긴 소스 경로 줄바꿈) 단독 분리, 근거: ① 독립 결과·③ 영향 경계 분리·④ 의존 0 / 폐기 대안: 단일 intent 묶음.
- D-02(intent): 줄바꿈 방식은 `break-all`/`[overflow-wrap:anywhere]`(경로 전체 노출) — 근거: 소스 경로는 전체 노출 필요 / 폐기 대안: truncate(정보 손실).
- D-S1(spec): 전역 `style.css` 규칙 대신 컴포넌트 국소 클래스 적용 — 근거: Minimal Diff·영향 범위 한정 / 폐기 대안: `style.css` 전역 `word-break`.
- A-1(가정): `QueueItemRow.tsx:56` 상단 경로의 기존 `truncate`는 intent가 "비교 기준"으로 명시했으므로 유지한다(D-02의 truncate 기각은 신규 적용 대상에 한정).
- A-2(가정): intent 원문 AC의 "컴포넌트 테스트 … 또는 E2E"를 클래스 단언(AC-1) + 실브라우저 수치 확인(AC-2)으로 분리 해석한다.
- R-1(리스크): jsdom 레이아웃 미계산으로 단위 테스트에서 `scrollWidth <= clientWidth`는 항상 참(0<=0) — 위양성 방지를 위해 AC-1은 클래스 단언, 수치 검증은 AC-2(실브라우저)로 분리.
- R-2(리스크): flex 부모에 `min-w-0` 누락 시 줄바꿈 미동작(E-4) — 구현 시 부모 체인 확인.
- R-3(리스크): `break-all`은 경로 중간 임의 위치에서 분리되어 가독성이 다소 저하될 수 있음 — `[overflow-wrap:anywhere]` 우선 권장.
- 환경·재현(intent 원문): 대상 앱 teraplan(http://localhost:5173), 선택 요소 `http://localhost:5173/src/components/ZBCButton.tsx:125:25`, 정의 위치 `/Users/dev-juhee/dev-Joy/teraplan/src/components/ZBCButton.tsx:160:8`, scope: component, 영향 인스턴스: 2개, 큐 행 상태 "반영 중"(claimed) 화면에서 관찰.
- 정정: intent :63 → 실측 :62 정정 (`ScopeSelector.tsx:62` slotSelector 문구, zAgent-researcher ±0행 확인; intent.md는 미수정).
- 관련 intent: INT-20261206-005538 (메모 단독 전송 — 범위 밖).
- 모의 독해: 새 세션이 본 spec·plan만으로 대상 파일·라인·적용 클래스·검증 명령·재현 환경을 특정해 구현·검증 가능 — 통과.

### 인계 충실성 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 | §2 Step 0 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과`(AC 포함) | §4 FR-1~3·§8 AC-1~3 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 …` + `- 참조:` | §3(±0행 재실존) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-1~4·§7 금지 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 D-01·D-02 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02: … 폐기 대안: truncate` | §6·§7 금지 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-5·§9 환경·재현 | §2 Step 0·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` 확인 대상(추정 단계) | §9 A-1·A-2·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` 2건 | §1·§9 모의 독해 | §3·§6 | 통과 |

## 10. 미해결 질문 (Open questions)
- 없음
