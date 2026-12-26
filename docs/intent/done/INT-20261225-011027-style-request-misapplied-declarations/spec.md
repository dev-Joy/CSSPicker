# Spec: 테두리·상대 크기 요청이 잘못 적용되는 문제 수정
- Intent: [INT-20261225-011027](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:27+09:00

## 1. 개요
- 테두리의 색·두께·모양 중 말한 것만 바꾼다. 숫자와 `크게`가 붙은 말은 추측해 적용하지 않는다.
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" 등 사용자 요청 4건(전문은 intent `원 요구`). 출처: 대화 요청, 2026-12-25.
- 이 intent를 16건 중 가장 먼저 구현한다. 한 구절에서 선언 여러 개를 내는 파서 구조도 여기서 정하며 뒤의 intent가 쓴다.

## 2. 범위 (In-scope / Out-of-scope)
- **In**: 테두리 값을 나눠 내기, 구절 1개 → 선언 여러 개 구조, 숫자+크기 표현 실패 처리, 테두리가 없는 요소의 안내.
- **Out**: 문장을 더 알아듣게 하는 일과 `배경 파란색 크게`처럼 숫자가 없는 `크게`(INT-20261225-011028), 증감 계산(INT-20261225-011040), 한쪽 변만 바꾸기.
- `글자색 빨강, 글자색 파랑`처럼 같은 속성을 두 번 말하면 마지막 값을 쓰는 동작은 유지한다.

## 3. 영향 시스템 · 모듈 · 데이터
| 위치 | 확인한 사실 |
| :--- | :--- |
| `packages/embed/lib/style-request/parse-style-request.ts` | `parseBorderValue`가 있는 값만 이어 붙여 `border`로 돌려준다. 빠진 값은 CSS 초기값이 되어 테두리가 사라진다 |
| `packages/embed/lib/style-request/parse-style-request.ts` | `SinglePhraseResult`는 선언 1개만 담는다. `evaluatePhrase`에 검증 후 선언을 만드는 같은 코드가 5번 있다 |
| `packages/embed/lib/style-request/parse-style-request.ts` | 구절 나누기에서 `크게` 등을 만나면 앞부분이 해석될 때 구절을 나눈다. 그래서 `2px`와 `크게`가 갈라진다 |
| `packages/embed/lib/style-request/parse-style-request.ts` | `parseStyleRequest`의 `byProperty`가 같은 속성은 마지막 선언만 남긴다 |
| `packages/embed/lib/style-request/use-style-request-preview.ts` | `apply`의 적용 개수(`appliedCount`)는 선언 개수다. 선언이 2개면 `2개 속성`으로 나오므로 바꿀 것이 없다 |
| `packages/embed/lib/style-request/use-style-request-preview.ts` | `confirm`은 `active.declarations` 배열 전체를 저장한다. 선언이 늘어도 그대로 동작한다 |
| `packages/embed/embed/InspectorPanel.tsx` | `useStyleRequestPreview`에 넘기는 확정 처리에서 확정한 속성을 뒤로 옮겨 저장해 단축 속성과 겹쳐도 나중 값이 이긴다 |
| `packages/embed/lib/preview/inline-style.ts` | `self`를 만들 때 AI 선언을 먼저, 로컬 선언을 나중에 적용한다 |
| `packages/embed/lib/style-request/llm-declarations.ts` | `withoutLocallyCovered`는 로컬 `border`가 있으면 AI의 `border-*`를 버린다. 로컬이 `border-color`뿐이면 AI의 `border-width`·`border-style`·`border`는 남고, 로컬 색이 뒤에 적용돼 이긴다. 바꿀 필요가 없다 |
| `packages/embed/lib/messages/types.ts`, `packages/embed/lib/messages/schemas.ts`, `packages/embed/lib/messages/install-content.ts` | 미리보기 적용 결과를 훅에 돌려주는 경로. 결과 검증기는 아는 필드만 옮긴다 |

- 공유 계약(`packages/shared`)은 바꾸지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-1**: 테두리 구절은 말한 값만 낸다. 색 → `border-color`, 두께 → `border-width`, 모양 → `border-style`. 두 값이면 선언 2개, 세 값이면 기존처럼 `border` 1개.
- **FR-2**: 모양 `없음`(`none`)만 말하면 `border: none`을 낸다.
- **FR-3**: 구절 1개가 선언 여러 개를 낼 수 있다. 각 선언은 `validateSafePreviewDeclaration`을 거치고, 하나라도 거부되면 그 구절 전체를 `safety-rejected`로 처리한다.
- **FR-4**: 숫자 바로 뒤에 크기 표현(§6.2)이 오면 나누지 않고 구절 전체를 `relative-or-ambiguous`로 실패시킨다. `글자 20px 굵게`는 지금처럼 두 속성으로 적용한다.
- **FR-5**: 테두리가 보이지 않는 요소에는 테두리 색·두께·모양 중 일부만 말한 선언을 적용하지도 저장하지도 않는다. 대신 `no-border` 실패로 안내한다. 두께와 모양을 함께 말했거나 `border`가 있으면 적용한다.
- **FR-6**: 일부 변에만 테두리가 있으면 색은 적용한다. 두께만 또는 모양만 말한 선언은 말하지 않은 변에 테두리를 만들 수 있으므로 FR-5와 같이 처리한다. 값이 `0px`·`none`·`hidden`이면 테두리를 만들지 않으므로 적용한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 번들**: 예상 증가 약 1,000 bytes(추정). 파서 부분은 시제품으로 23,315 → 23,555 bytes(+240)를 쟀다. 측정 조건: rolldown 1.3.4 minify, 파서와 사전만 묶음. 나머지는 적용 단계와 문구의 추정이다. 상한은 `packages/embed/scripts/build-embed.mjs` 583,680 bytes, 현재 565473 bytes, 여유 18,207 bytes.
- **NFR-2**: 외부 의존성을 더하지 않고 안전 검증을 바꾸지 않는다.
- **NFR-3**: 파서는 문장만 받는 동기 함수로 유지한다. 화면 상태는 적용 단계에서만 읽는다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 파서 내부 구조 [확정]
```ts
type PropertyValue = { readonly property: InlinePreviewProperty; readonly value: string };

type SinglePhraseResult =
  | { readonly ok: true; readonly declarations: readonly ParsedStyleDeclaration[] }
  | { readonly ok: false; readonly failure: StyleRequestFailure };

const parseDeclarationsForProperty: (
  property: InlinePreviewProperty,
  rawValue: string,
) => ParseOutcome<readonly PropertyValue[]>;
```
- `evaluatePhrase` 안에 검증과 `source` 부착을 맡는 `emit(declarations)` 하나를 두고 반복 코드 5곳을 바꾼다.
- `declarations`는 1개 이상이다. 같은 구절의 선언은 모두 같은 `source`를 갖는다.
- 공개 타입 `StyleRequestParseResult`는 바뀌지 않는다.
- 뒤의 intent가 여러 선언을 낼 때는 `parseDeclarationsForProperty`에 분기를 더한다.

### 6.2 숫자 뒤 크기 표현 [확정]
- 앞 토큰: 조사를 뗀 뒤 `isNumericValueToken`이 참인 것.
- 뒤 토큰의 시작: `더`, `조금`, `약간`, `크게·크고·크며·크는데·큰`, `작게·작고·작며·작은`, `넓게·넓은·좁게·좁은`, `길게`, `짧게`.
- 구절 나누기와 `evaluatePhrase`가 같은 함수를 쓴다.

### 6.3 적용 결과 [확정, embed 내부]
```ts
// InlineStyleApplyResult, InlineStylePreviewResultPayload 에 추가
readonly skippedProperties?: readonly string[];
```
- `STYLE_REQUEST_FAILURE_REASONS`에 `no-border`를 더한다. 문구: `테두리가 없는 부분이 있어요. "테두리 1px 실선 빨강"처럼 두께와 모양을 함께 적어보세요`
- 훅은 `skippedProperties`에 든 선언을 `active.declarations`에서 빼고, 같은 `source`마다 `no-border` 실패 1건을 더한다. `deferredToAgent`는 `false`로 두어 AI 대상이 되지 않게 한다.

### 6.4 테두리 보임 판정 [확정]
- 이전 미리보기를 지운 뒤 새 값을 적용하기 전에 `getComputedStyle`로 네 변을 본다. 모양이 `none`·`hidden`이 아니고 두께가 0보다 크면 보이는 변이다.
- AI 선언과 합친 결과(`self`)에 `border`가 있거나 `border-width`와 `border-style`이 모두 있으면 판정하지 않고 적용한다.

## 7. 예외 · 엣지 케이스
| 입력 | 결과 |
| :--- | :--- |
| `테두리 1px 회색` | `border-width: 1px; border-color: gray` |
| `테두리 1px 실선` | 두께와 모양. 테두리가 없던 요소에도 보인다(색은 글자색을 따른다) |
| `테두리 0 none` | `border-width: 0px; border-style: none` |
| `border: red`(CSS 표기) | 한국어와 같은 규칙으로 `border-color: red` |
| `글자 2px 더 크게` | 실패. 현재는 `font-size: 2px`가 적용되는 오적용이다(파서 출력 확인) |
| `글자 2px 크게 배경 빨강` | 쉼표가 없으므로 전체 실패(기존의 "처음 막힌 곳부터 전달" 규칙). `글자 2px 크게, 배경 빨강`은 배경만 적용 |
| `글자 20px 더 굵게`, `글자 굵기 700 크게` | 전체 실패로 바뀐다. 뜻이 분명한 경우도 있지만 드물어 규칙을 나누지 않는다 |
| Tailwind처럼 `solid`에 두께 0인 요소 | 두께가 0이므로 보이지 않는 변이다 |
| 테두리 두께에 전환 효과가 걸린 요소 | 미리보기를 고쳐 쓰는 순간의 중간 두께를 읽을 수 있다. 잔여 위험으로 둔다 |

## 8. 수용 기준 (AC-n)
- **AC-1**: `테두리 빨간색으로 해줘`·`테두리 빨간색`은 `border-color: red`만 낸다. `1px solid rgb(8, 145, 178)` 요소에서 두께와 모양이 유지된다. (FR-1, 시나리오 1)
- **AC-2**: `테두리 두껍게` → `border-width: thick`, `테두리 점선으로` → `border-style: dotted`만 낸다. (FR-1, 2·3)
- **AC-3**: `테두리색 빨간색`, `테두리 2px solid 빨강`의 출력이 지금과 같다. (4·5)
- **AC-4**: `테두리 1px 회색`은 §7처럼 2개를 내고 화면에 `2개 속성`으로 나오며, 확정하면 2개가 저장된다. (FR-3, 6)
- **AC-5**: 테두리가 없는 요소에 `테두리 빨간색`은 적용 0건, `no-border` 안내, `확정` 비활성이다. `테두리 빨간색, 배경 흰색`은 배경만 적용·저장된다. (FR-5, 7)
- **AC-6**: `테두리 없음`은 `border: none`이다. (FR-2, 8)
- **AC-7**: `글자 2px 크게`·`패딩 5px 크게`·`글자 2px 더 크게`는 적용 0건, `relative-or-ambiguous`다. `글자 20px 굵게`는 두 속성이 적용된다. (FR-4, 9·10)
- **AC-8**: `테두리 빨간색, 테두리 점선으로`는 색과 모양이 적용되고 두께가 유지된다. (11)
- **AC-9**: 취소하면 원래 값으로 돌아오고, `테두리 파란색`으로 고치면 파랑만 남으며, 다른 요소를 고르면 앞 요소가 원복되고 새 요소는 바뀌지 않는다. (12·13·14)
- **AC-10**: 위쪽에만 테두리가 있는 요소에 `테두리 빨간색`은 위쪽 색만 바뀐다. `테두리 점선으로`는 `no-border` 안내가 나오고 다른 변이 생기지 않는다. (FR-6, 15)
- **AC-11**: 기존 `parse-style-request.test.ts` 130건이 수정 없이 통과한다. 1차 177문장의 잘못 적용이 4 → 0이다.

## 9. 가정과 리스크
### 결정
- **S-1 (두 값)**: 개별 속성 2개로 낸다. 폐기 대안: 빠진 모양을 `solid`로 채우기(말하지 않은 값을 정함).
- **S-2 (테두리 없는 요소)**: 적용 단계에서 판정한다. 파서는 화면을 모르고, 적용 단계는 이미 대상 요소를 찾으므로 결과 필드 1개만 늘리면 된다. 폐기 대안: `1px solid` 자동 추가(임의 생성), 적용 뒤 경고만 표시(보이지 않는 값이 저장됨).
- **S-3 (`글자 2px 크게`)**: 실패로 둔다. 폐기 대안: 현재 값에 2px 더하기(절대값과 증감 중 무엇인지 문장만으로 정할 수 없음).
- **S-4 (CSS 표기 `border: red`)**: 같은 규칙을 쓴다. 폐기 대안: CSS 뜻 그대로 적용(테두리가 사라짐).
- intent 결정: D-01 로컬 해석 우선, D-02 16건 분해, D-03 위험한 동작 제외(확인 없는 소스 수정, 요청하지 않은 외부 전송, 안전 검증 완화, 애매한 말의 추측 적용, 요소 추가·삭제)를 따른다. 근거와 폐기 대안은 intent에 있다.

### 측정 근거
- 저장소 밖 시제품(FR-1~FR-4만 구현)으로 1차 177문장을 쟀다. 온전 68 → 72, 잘못 적용 4 → 0, 일부 2, 실패 103. 기존 파서 테스트 130건 통과.
- FR-5·FR-6은 시제품으로 확인하지 않았다. happy-dom의 `getComputedStyle`이 변마다 두께와 모양을 돌려주는 것만 확인했다(테두리가 없으면 빈 문자열).

### 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | 원 요구 | §1 | §2 | 반영 |
| ② 문제·영향 | 문제 | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | 제안 결과 | §4·§8 | §3 | 반영 |
| ④ 영향 시스템 | 영향·참조 | §3 | §2 | 반영(적용 단계·훅·입력란 파일 추가) |
| ⑤ 제약 | 제약 | §5·§7 | §5 | 반영 |
| ⑥ 결정 | D-01~D-03 | §9 | §5 | 반영 |
| ⑦ 범위 밖·전제 | 범위 밖·전제 | §2 | §5 | 반영 |
| ⑧ 용어·기각 접근 | 폐기 대안 | §6·§9 | §5 | 반영 |
| ⑨ 환경·재현 | 환경·재현 | §9 | §2·§4 | 반영 |
| ⑩ 가정 | 제약의 가정 2건 | §9 S-1·S-2 | §5 | 확정 |
| ⑪ 인계 지시 | 인계 지시 | §1 | §2·§6 | 반영 |

- 환경: CSSPicker 0.1.189, 2026-12-25 빌드, teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium).
- 모의 독해: 새 세션이 이 문서와 plan만으로 구현할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
