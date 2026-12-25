# Spec: 빈·로딩·비활성·선택 상태 피드백 명확화
- Intent: [INT-20261224-125449](intent.md) | Status: active | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T12:54:49+09:00

> 코드 근거는 INT-20261224-125447(커밋 `51858b8`)과 INT-20261224-125448 적용 후의 코드다. 라인이 밀렸으면 함께 적은 문자열로 찾는다. "큐 행"은 배치 큐의 항목 하나, "초안"은 아직 전송하지 않은 항목, "사유 연결"은 사유 문단의 `id`를 입력의 `aria-describedby`로 가리키는 것, "미마운트"는 패널 화면에 렌더되지 않는다는 뜻이다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 설계 결정(§9)이다. 대비는 계산값이며 화면 동작은 `plan.md` Step 4에서 실측한다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "미점검 화면도 조사해서 추가 intent 등록해줘" (출처: 대화 요청)
- **문제**: 빈 상태·로딩·비활성 사유·선택 상태가 옅고 작은 글씨뿐이거나 표시되지 않아 현재 상태를 알기 어렵다. embed 패널 사용자 전체(CSS 비전문가 포함)가 영향을 받는다.
- **현재 동작**: 큐 행에는 편집 중 표시가 없다. 후보 경로 로딩은 회색 문구뿐이다. `ScopeSelector`의 비활성 사유는 화면에 있지만 `opacity-50`으로 흐려져 대비가 1.97:1이다. 빈 상태 문구의 slate-400은 흰 배경에서 2.63:1이다.
- **해결**: 편집 중인 큐 행을 글자와 테두리로 표시하고, 로딩에 움직이는 점과 `aria-busy`를 붙이고, 비활성 사유를 읽을 수 있게 하고, 상태 문구의 색과 크기를 올린다.
- **다음 단계**: `plan.md` Step 0부터 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- ① 편집 패널이 열린 초안의 큐 행 표시.
- ② 큐의 후보 경로 탐색 로딩 표시.
- ③ `ScopeSelector` 비활성 사유의 가독성, 쉬운말 컨트롤의 숫자 입력·range와 사유의 연결.
- ④ 마운트된 화면의 `text-slate-400`·`text-[11px]` 문구 상향(§6 (d)).

### Out-of-scope
- **미마운트 컴포넌트** `AgentRunStatus`, `ValueSlider`, `DeclarationRow`, `PairingBanner`, `UnitSelect`. 이유는 아래 표에 있다.
- 공통 프리미티브 `components/ui`, 디자인 토큰 전면 개편, 레이아웃 구조 변경(D-01).
- PickToolbar hint(INT-20261224-124920 ④에서 처리), raw 컨트롤 스타일(INT-20261224-125448).
- 문구 내용(INT-20261224-130819), `role="status"` 추가 등 키보드·접근성 확장(INT-20261224-130821), 좁은 폭 구조 대응(INT-20261224-130822).
- 후속 후보:
  1. 큐 행을 클릭해 편집 대상을 바꾸는 기능. `편집할 초안을 선택하세요.`라고 안내하지만 큐에서 고를 방법이 없다.
  2. 프로젝트 루트 목록을 불러오는 중에도 `고정된 프로젝트 루트가 없습니다.`가 보이는 문제.
  3. 공통 `Badge`·`Textarea`의 11px 글자.

### intent가 대상으로 적었지만 제외하는 두 파일
| 파일 | intent 기록 | 제외 이유 |
| :--- | :--- | :--- |
| `packages/embed/components/AgentRunStatus.tsx` | ②의 탐지 중 표시, ④의 `text-[10px]` 로그 | 테스트 외에 import하는 곳이 없어 사용자에게 보이지 않는다. INT-20261225-003524에서 사용자가 `AgentRunStatus.tsx`·`use-agent-run.ts`·`agent-run-state.ts`를 정리 대상에서 빼고 그대로 두기로 했다 |
| `packages/embed/components/ValueSlider.tsx` | ③의 auto 비활성 사유 | 미마운트인 `DeclarationRow`만 import한다. INT-20261225-003524의 정리 대상이다 |

두 파일 모두 `packages/embed/embed/styles.css:4-8`의 `@source not`에 있어, 고쳐도 해당 클래스의 CSS가 생성되지 않는다. 따라서 intent ②는 큐 후보 경로에만, ③은 `ScopeSelector`와 `RangeInput`에만 적용한다.

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (프로덕션 15개 + 테스트 5개)
경로는 `packages/embed/` 기준이다.
| 파일 | 현재 근거 | 변경 | 제안 |
| :--- | :--- | :--- | :---: |
| `embed/InspectorPanel.tsx` | `:155-162` `selectedDraft`, `:938` `<BatchQueue`, `:874`·`:902`·`:984` 빈 상태 | prop 전달, 문구 색·크기 | ①④ |
| `embed/styles.css` | `:78-83` `.cp-btn[aria-current]`, `:95-107` `.cp-live` | 편집 중 행 규칙 추가 | ① |
| `components/BatchQueue.tsx` | `:138` `<QueueItemRow`, `:131` 빈 상태 | prop 전달, 문구 색·크기 | ①④ |
| `components/QueueItemRow.tsx` | `:93` `<Panel as="li"`, `:143-146` 루트 영역, `:166` 로딩 | 편집 중·로딩 표시 | ①② |
| `components/ScopeSelector.tsx` | `:79` `opacity-50`, `:94`·`:96`·`:98` 글자 | 흐림 제거, 사유 색 | ③④ |
| `components/RangeInput.tsx` | `:37` `<input` | `ariaDescribedBy` | ③ |
| `components/PlaygroundNumberField.tsx` | `:51` `<Input`, `:63` 단위, `:71` `<RangeInput` | `describedBy`, 단위 색 | ③④ |
| `components/PlainControlsSection.tsx` | `:48` 사유 문단, `:59` `<PlaygroundNumberField` | 문단 `id`와 연결 | ③ |
| `components/HoverPinToggle.tsx` | `:92`, `:127` | 색·크기 | ④ |
| `components/PreviewEmulationToggle.tsx` | `:108` | 색·크기 | ④ |
| `components/ConnectionStatus.tsx` | `:61` | 색 | ④ |
| `components/Breadcrumb.tsx` | `:22` | 색 | ④ |
| `components/EditPanel.tsx` | `:165` | 색 | ④ |
| `components/NoteInput.tsx` | `:19` | 크기 | ④ |
| `components/AgentPreviewPanel.tsx` | `:85` | 크기·투명도 제거 | ④ |

- 테스트: `components/QueueItemRow.test.tsx`, `components/BatchQueue.test.tsx`, `components/ScopeSelector.test.tsx`, `components/PlainControlsSection.test.tsx`, `embed/InspectorPanel.test.tsx`.
- **intent 모듈 목록에 없는 파일**: `styles.css`(①), `PlaygroundNumberField`·`PlainControlsSection`(③의 실제 사용처), `EditPanel`·`NoteInput`·`AgentPreviewPanel`(④의 사용처).

### 관련 흐름 (변경하지 않음)
- 편집 대상: `selectedDraft`는 `draft`이고 실행 취소되지 않은 현재 탭 항목만 고른다. 전송하면 `embed/InspectorPanel.tsx:769` `setSelectedId(pair.toId);`로 id가 바뀌지만 상태가 `pending`이라 `selectedDraft`는 null이 된다.
- 편집 패널은 `selection`이 있을 때만 나온다(`embed/InspectorPanel.tsx:879`). DOM 이동은 선택이 없어도 `:519`에서 `selectedId`를 정한다.
- 마운트된 range 경로: `EditPanel` → `PlainControlsSection` → `PlaygroundNumberField` → `RangeInput`.
- 비활성 사유 문구: `lib/plain-controls/derive.ts:25`(숫자로 해석 불가, `auto` 포함), `:68`(`%`·`rem`). 숫자 컨트롤이 비활성이면 사유가 항상 있다.
- 데이터·API: (해당 사항 없음). 공유 스키마, 메시지, 저장 데이터를 바꾸지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-1** (제안 ①): 편집 패널이 열린 초안의 큐 행 하나만 `편집 중` 글자, 왼쪽 막대와 테두리, `aria-current="true"`로 표시한다.
- **FR-2** (제안 ①): 편집 패널이 없으면 어떤 행도 표시하지 않는다.
- **FR-3** (제안 ②): 후보 경로를 찾는 동안 움직이는 점과 문구를 보이고 영역에 `aria-busy="true"`를 둔다. 모션 감소 설정에서는 움직이지 않는다.
- **FR-4** (제안 ③): `ScopeSelector`의 비활성 사유는 흐려지지 않은 글자로 보인다.
- **FR-5** (제안 ③): 비활성 숫자 입력과 range는 화면의 사유 문구와 `aria-describedby`로 연결된다.
- **FR-6** (제안 ④): §6 (d)의 문구는 12px 이상, 대비 4.5:1 이상이다.
- **FR-7**: 기존 문구, `role`, `title`, `data-*`, disabled 동작을 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (번들)**: 583,680B(`570 * 1024`, `packages/embed/scripts/build-embed.mjs:18`) 미만이어야 하고 상한은 바꾸지 않는다. 증가량은 1KB 미만으로 추정한다. 기준값은 `plan.md` Step 0에서 기록한다.
- **NFR-2 (의존성)**: 신규 라이브러리가 없고(`THIRD_PARTY_NOTICES.md` 변경 없음) Node 내장 모듈을 import하지 않는다.
- **NFR-3 (호스트 독립)**: 새 스타일은 페이지의 Tailwind·`@property` 유무에 의존하지 않는다.
- **NFR-4 (범위)**: §3의 20개 파일만 수정한다. `components/ui`와 미마운트 컴포넌트는 수정하지 않는다.

## 6. 인터페이스 · 데이터 스키마
데이터 스키마 변경은 없다. 아래는 확정 사양이고, 새 prop은 모두 선택값이다.

**(a) 편집 중 행**
```tsx
// InspectorPanel.tsx, <BatchQueue …>에 추가
editingChangeId={selection === null ? null : (selectedDraft?.changeId ?? null)}

// BatchQueue.tsx — 기본값 null
readonly editingChangeId?: string | null;
// <QueueItemRow editing={item.changeId === editingChangeId} … />

// QueueItemRow.tsx — 기본값 false
readonly editing?: boolean;
```
- `QueueItemRow.tsx:93`의 `<Panel as="li" …>`에 `aria-current={editing ? 'true' : undefined}`를 추가한다.
- `QueueItemRow.tsx:96`의 위치 문단 앞에 `{editing ? <p className="text-xs font-semibold text-sky-700">편집 중</p> : null}`를 넣는다.
- `styles.css`의 `.cp-btn[aria-current]` 규칙 뒤에 넣는다.
```css
[data-change-id][aria-current] {
  border-color: var(--color-sky-700);
  box-shadow: inset 3px 0 0 var(--color-sky-700);
}
```

**(b) 로딩**(`QueueItemRow.tsx`)
- `:143-146`의 `data-root-controls="project-root"` div에 `aria-busy={rootCandidatesLoading || undefined}`를 추가한다.
- `:166`의 문단 클래스를 `cp-live text-slate-600`으로 바꾼다. 문구 `후보 경로를 찾는 중…`은 그대로다.
- `.cp-live`는 `●`를 앞에 붙이고 `prefers-reduced-motion: no-preference`일 때만 깜빡인다. `components/PickToolbar.tsx:87`이 이미 쓴다. 새 CSS는 없다.

**(c) 비활성 사유**
| 위치(`ScopeSelector.tsx`) | 변경 |
| :--- | :--- |
| `:79` label | `'cursor-not-allowed opacity-50'` → `'cursor-not-allowed'` |
| `:94` 이름 | `text-slate-700` → 비활성일 때 `text-slate-500` |
| `:96` 위치 설명 | `text-slate-400` → `text-slate-500` |
| `:98` 설명 | `text-slate-500` → 비활성일 때 `text-amber-700`. `block`과 `[overflow-wrap:anywhere]`는 유지 |

- `RangeInput`: `readonly ariaDescribedBy?: string`을 추가해 `aria-describedby={ariaDescribedBy}`로 넘긴다.
- `PlaygroundNumberField`: `readonly describedBy?: string`을 추가해 `Input`(`:51`)과 `RangeInput`(`:71`)에 넘긴다.
- `PlainControlsSection`: 사유 문단(`:48`)에 ``id={`plain-reason-${value.key}`}``를 주고, `unsupportedReason`이 있을 때만 같은 값을 `describedBy`로 넘긴다. `value.key`에 점이 있으므로(예: `card.paddingPx`) 테스트에서는 `#id` 선택자 대신 속성 값을 비교한다.

**(d) 색·크기**
원칙은 상태·빈 상태·안내 slate-600, 보조 정보 slate-500, 글자 12px 이상이다.
| 위치 | 내용 | 변경 |
| :--- | :--- | :--- |
| `InspectorPanel.tsx:874`, `:902` | 빈 상태 | `text-slate-400` → `text-slate-600` |
| `InspectorPanel.tsx:984` | 빈 상태 | `text-xs text-slate-400` → `text-slate-600`(부모 13px 상속) |
| `BatchQueue.tsx:131` | 빈 상태 | 위와 같음 |
| `Breadcrumb.tsx:22` | 빈 상태 | `text-slate-400` → `text-slate-600` |
| `ConnectionStatus.tsx:61` | 상태 안내 | `text-slate-400` → `text-slate-600` |
| `HoverPinToggle.tsx:92` | 꺼짐/고정 중 | `text-[11px] text-slate-400` → `text-slate-600`(부모 12px 상속) |
| `HoverPinToggle.tsx:127` | 권한 안내 | 위와 같음. embed에서는 렌더되지 않지만 마운트된 파일이고 intent가 인용해 함께 맞춘다 |
| `PreviewEmulationToggle.tsx:108` | 미지원 안내 | `text-[11px] text-slate-400` → `text-xs text-slate-600` |
| `EditPanel.tsx:165` | 소스 위치 | `text-slate-400` → `text-slate-500` |
| `PlaygroundNumberField.tsx:63` | 단위 | `text-slate-400` → `text-slate-500` |
| `ScopeSelector.tsx:96` | 위치 설명 | (c)에서 처리 |
| `AgentPreviewPanel.tsx:85` | 수정 피드백 | `text-[11px] opacity-80` 제거(부모 `Banner` 12px 상속, 대비 3.77 → 5.49) |
| `NoteInput.tsx:19` | 메모 안내 | `text-[11px]` → `text-xs` |

유지하는 곳: `Breadcrumb.tsx:39`의 `›` 구분자(장식, `aria-hidden`), `StatusBadge.tsx:42`(자체 글자가 없고 안의 `Badge`가 크기를 정함), `components/ui`, 미마운트 컴포넌트.

**(e) 대비(계산값)**
| 색 | 흰색 | slate-50 | sky-50 |
| :--- | :--- | :--- | :--- |
| slate-400(현재) | 2.63 | 2.51 | 2.47 |
| slate-500 | 4.76 | 4.55 | 4.47 |
| slate-600 | 7.58 | 7.25 | 7.11 |
| amber-700 | 5.03 | 4.81 | 4.72 |
| sky-700 | 5.86 | 5.60 | 5.49 |

## 7. 예외 · 엣지 케이스
1. **새 Pick 직후**: 이전 초안이 지워지고 새 초안이 오기 전까지 표시하지 않는다.
2. **전송·삭제·Undo·Reset 후**: 편집 패널이 닫히므로 표시하지 않는다.
3. **선택 없이 DOM 이동만 함**: `selectedId`는 생기지만 편집 패널이 없으므로 표시하지 않는다.
4. **선택이 있는 상태의 DOM 이동**: 편집 패널이 새 이동 초안으로 바뀌므로 그 행을 표시한다.
5. **모션 감소 설정**: 점과 문구는 남고 깜빡임만 없다.
6. **후보 조회 완료·실패**: `aria-busy`와 로딩 문구가 사라지고 기존 목록·오류 문구가 나온다.
7. **`var(...)`·`auto`·`%`·`rem` 값**: 숫자 입력과 range가 비활성이고 기존 사유 문구에 연결된다. 정상 값이면 `aria-describedby`가 없다.
8. **그림자·테두리 컨트롤**: 비활성으로 만들지 않으므로 연결 대상이 아니다.
9. **React 정보를 찾지 못한 화면**: 컴포넌트·안쪽 영역 두 행이 비활성이고 각각 사유가 보인다.

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1): 초안 생성 후 큐의 `[aria-current="true"]`가 1개이고 `편집 중`이 보인다. 막대 3px과 sky-700 테두리는 브라우저 계산값으로 확인한다.
- **AC-2** (FR-2): 새 Pick 직후, 전송 후, 선택 없는 DOM 이동 후에 0개다.
- **AC-3** (FR-3): 로딩 중 `aria-busy="true"`와 `.cp-live`가 있고 끝나면 없다. 모션 감소 설정에서 `animation-name`이 `none`이다.
- **AC-4** (FR-4): 비활성 행의 `opacity`가 1이고 사유 대비가 4.5:1 이상이다.
- **AC-5** (FR-5): 두 입력의 `aria-describedby`가 사유 문단 `id`와 같고, 정상 값이면 속성이 없다.
- **AC-6** (FR-6): 마운트된 파일의 `text-slate-400`은 `Breadcrumb.tsx`의 `›` 1곳만 남고, §6 (d)의 변경 지점은 12px 이상, 4.5:1 이상이다.
- **AC-7** (FR-7): embed 단위 테스트가 exit 0이고 기존 단언을 고치지 않는다.
- **AC-8** (NFR-1): 빌드 exit 0, 번들 583,680B 미만.
- **AC-9** (NFR-2~NFR-4): typecheck exit 0, 린트 새 위반 0건, 변경 파일 포맷 통과, `ui-shadcn` e2e 통과, 새 콘솔 오류 0건, 코드 변경은 §3의 20개 파일뿐이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 기존 3개 intent(INT-20261224-124452·INT-20261224-124453·INT-20261224-124920)가 다루지 않는 공통 프리미티브 밖 화면을 3개 intent로 추가한다. 디자인 토큰 전면 개편·레이아웃 구조 변경은 제외한다. 근거: 사용자 지시 2026-12-24와 조사 결과. 폐기 대안: INT-20261224-124920에 병합(범위 과대·검증 결합).
- **D-02**: 당시에는 intent 등록만 하고 구현은 spec/plan 뒤로 미룬다. 근거: 사용자 지시. 폐기 대안: 즉시 구현. 이후 사용자가 구현을 지시해 이 문서로 착수한다.
- **D-03**: 상태 피드백만 단독으로 분리한다(그룹 3/3). 근거: 독립 결과, 영향 경계(상태 표시·문구 vs raw 컨트롤 스타일·`lib/overlay`), 의존 0, 독립 검증. 폐기 대안: 단일 intent로 묶음.

### 명세 단계 설계 결정
- **S-1**: "편집 중"은 편집 패널이 지금 열려 있는 초안으로 정의하고 `selectedDraft`와 `selection`으로 판별한다. 폐기 대안: `selectedId`를 그대로 전달(편집 패널이 없는 DOM 이동에서도 표시됨).
- **S-2**: 행 표시는 글자·왼쪽 막대·테두리로 하고 `aria-current`에 연결한 CSS를 쓴다. 글자는 별도 줄이라 가로 폭을 쓰지 않는다. 폐기 대안: `border-sky-700` 유틸리티(`cn`이 단순 join이라 `Panel`의 `border-slate-300`과 순서 경쟁), sky-50 배경(행 안의 slate-500 글자가 4.47:1로 떨어짐).
- **S-3**: 로딩은 기존 `.cp-live`를 재사용한다. 폐기 대안: 새 스피너(CSS 추가, 모션 감소 처리 중복).
- **S-4**: `ScopeSelector`에는 `aria-describedby`를 추가하지 않는다. radio가 `<label>` 안에 있어 사유가 이미 접근 가능한 이름에 들어간다. `title`은 유지한다(`packages/embed/components/ScopeSelector.test.tsx:118`이 단언).
- **S-5**: 사유 색은 쉬운말 컨트롤과 같은 amber-700, 빈 상태 문구는 13px로 통일한다.

### INT-20261224-125447·INT-20261224-125448 적용 후 대조
**설계를 바꿀 충돌은 없다.**
| 확인 항목 | 결과 |
| :--- | :--- |
| `.cp-btn[aria-current]`(`packages/embed/embed/styles.css:78`) | 충돌 없음. 큐 행은 `cp-btn`이 아니고, 새 규칙은 `data-change-id`가 있는 요소에만 적용된다 |
| `Breadcrumb`도 `aria-current`를 쓴다 | 테스트의 선택 범위를 `section[aria-label="배치 큐"]` 안으로 한정한다 |
| checkbox·radio·range 공통 스타일(`packages/embed/embed/styles.css:46-63`) | 충돌 없음. `ScopeSelector` radio의 크기·커서를 정하며, 이번에는 글자와 label의 흐림만 바꾼다 |
| `PlaygroundNumberField`의 range 클래스 | `:79`가 `w-full disabled:opacity-40`으로 바뀌었다. 이번에는 이 클래스를 건드리지 않는다 |
| dock·접기 버튼의 `text-[11px]` | 125448이 공통 버튼으로 바꿔 사라졌다. 이번 변경 대상이 아니다 |
| 패널을 접을 때 선택 박스 해제(125447) | 영향 없음. 선택 상태와 초안은 그대로다 |

### intent 기록과 현재의 차이 (intent.md의 해당 기록은 수정하지 않음)
| intent 기록 | 현재 |
| :--- | :--- |
| `InspectorPanel.tsx:850`·`:878`·`:959` | `:874`·`:902`·`:984` |
| `ScopeSelector.tsx:77`, `title` `:79` | className `:79`, `title` `:81`(label)·`:90`(input) |
| `ScopeSelector` 사유가 `title`만 있음 | 사유는 `:98-100`에 화면 텍스트로도 있다. 문제는 `opacity-50`으로 흐려진 것이다 |
| `RangeInput.tsx:37`의 `disabled:opacity-40` | 클래스는 호출부 `PlaygroundNumberField.tsx:79`에 있다 |
| range auto 비활성 이유 미표시 | 마운트된 화면에서는 사유 문구가 이미 보인다. 입력과의 연결만 없다 |
| `AgentRunStatus`·`ValueSlider`를 대상으로 기재 | 미마운트라 제외한다(§2) |
| raw `<button>` 3개(771·787·1040) | 1개(FAB, `InspectorPanel.tsx:1065`) |
| 옅은·작은 글자 26건 | 23건(같은 집계 기준) |

그 밖의 인용(`QueueItemRow.tsx:93`·`:166`, `BatchQueue.tsx:131`, `HoverPinToggle.tsx:92`·`:93`·`:127`, `PreviewEmulationToggle.tsx:108`, `ConnectionStatus.tsx:61`, `Breadcrumb.tsx:22`, `ValueSlider.tsx:65`, `AgentRunStatus.tsx:83`·`:115`)은 그대로 유효하다.

### 환경·재현
- 집계 대상은 `packages/embed/{embed,components,lib}/**/*.tsx`(test·`components/ui` 제외)다.
- 재현: Pick으로 초안을 만들면 큐에 행이 생기지만 편집 중 표시가 없다. 안쪽 영역이 없는 요소를 고르면 `ScopeSelector`의 세 번째 행이 흐리게 보인다. `padding: 5%` 같은 값이면 숫자 입력이 비활성이고 사유가 아래에 나온다.
- pnpm 모노레포. 기본 검증은 `pnpm --filter @csspicker/embed test`이며 전체 명령은 `plan.md` §4에 있다.

### 가정·미확인
- 번들 증가량(1KB 미만)은 추정값이다.
- 스크린리더가 `●`를 읽을 수 있다. Pick 표시와 같은 기존 동작이라 유지한다.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | `opacity-50`을 없애 비활성 행이 활성처럼 보일 수 있다 | 중간 | 이름 slate-500, 사유 amber-700, 비활성 radio, `not-allowed` 커서로 구분. 스크린샷 확인 |
| R-2 | 125448과 같은 파일 4개(`InspectorPanel`·`Breadcrumb`·`PlaygroundNumberField`·`styles.css`)를 고친다 | 중간 | 순차 진행, 문자열로 위치 확인 |
| R-3 | 글자가 커져 좁은 폭에서 줄바꿈이 늘 수 있다 | 낮음 | 420px·320px 전후 비교, 구조 대응은 INT-20261224-130822 |
| R-4 | slate-500은 slate-50 위에서 4.55:1로 여유가 작다 | 낮음 | `ScopeSelector` hover 배경에서 실측 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` ①~④ | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3·§6·§9(정정) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5 | §4·§5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정, `## 미해결 질문`(없음) | §6(확정)·§9·§10 | §2(Step 4)·§5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`·`- 관련 intent:` | §1·§2 | §2·§3 | 기록 |

- **새 세션 모의 독해**: 통과. prop, 삽입 위치, 클래스 교체 표, 테스트 사례, 검증 명령이 있어 이 두 문서만으로 Step 0부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
