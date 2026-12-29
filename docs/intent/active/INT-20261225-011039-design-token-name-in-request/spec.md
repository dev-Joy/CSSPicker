# Spec: 프로젝트 색·토큰 이름 해석
- Intent: [INT-20261225-011039](intent.md) | Status: planned | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:39+09:00

## 1. 개요
- `배경 메인 색으로`처럼 프로젝트가 정한 색 이름을 CSS 변수로 해석해 미리보기한다. AI를 부르지 않는다(토큰 0). 에이전트에는 변수 이름과 색값을 함께 넘긴다.
- 원 요구: "더!! 생각나는거 없어?" 뒤 어시스턴트 제안에 "5,6,7,8,9도 해줘"(공통 요구 전문은 intent `원 요구`). 출처: 대화 요청, 2026-12-25.
- INT-20261225-011028의 색 이름 해석과 INT-20261225-011040 뒤에 시작한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In**: 배경색·글자색·테두리색의 이름 → CSS 변수 해석, 후보 고르기, 바꿀 값의 색값 전달.
- **Out**: 새 토큰 만들기, 토큰 값 바꾸기, 소스 파일을 읽어 토큰 찾기, 크기·간격·그림자 토큰.
- 변수 수집(`css-variables.ts`), 값이 같은 토큰 힌트, 기존 값의 토큰 전달은 이미 있으므로 다시 만들지 않는다.

## 3. 영향 시스템 · 모듈 · 데이터
| 위치 | 확인한 사실 |
| :--- | :--- |
| `packages/embed/lib/main-world/css-variables.ts:12` | 변수는 최대 64개만 모은다. 잘렸는지는 알려 주지 않는다 |
| `packages/embed/lib/main-world/css-variables.ts:238` | 다른 출처 스타일시트는 읽지 못하면 건너뛰고 계산값으로 보완한다. 오류는 나지 않는다 |
| `packages/embed/lib/edit-store/draft-from-context.ts:46` | 모은 변수가 선택 항목의 `styleContext.cssVariables`에 있다 |
| `packages/embed/lib/style-request/parse-style-request.ts:281` | `parseColorValue`는 `var()`를 받지 않는다 |
| `packages/embed/embed/InspectorPanel.tsx:183` | 훅을 연결하는 곳. 변수 목록은 아직 넘기지 않는다 |
| `packages/embed/lib/diff/baseline.ts:81` | `matchedToken`은 바꾸기 전 값의 토큰이다 |
| `packages/shared/src/schemas/css-declaration-diff.ts:5` | 변경 1건의 공유 계약 |
| `packages/daemon/src/runner/prompt-builder.ts:56` | 프롬프트에 `property`·`before`·`after`·`matchedToken`만 옮긴다 |
| `packages/mcp-server/src/pending-view.ts:13` | 변경의 필드를 그대로 넘긴다 |
| `packages/shared/src/css-safety.ts:122` | 로컬 미리보기 검증은 `var()`를 막지 않는다. 바꾸지 않는다 |
| `packages/shared/src/style-preview-safety.ts:80` | AI 미리보기는 `var()`를 허용하지 않는다. 바꾸지 않는다 |

- 새 파일: `packages/embed/lib/style-request/token-names.ts`(순수 함수).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (이름 찾기)**: 색 자리의 말을 §6.1 순서로 찾는다. 이미 아는 색 이름이 항상 먼저다.
- **FR-2 (적용)**: 후보가 1개이고 색이면 `var(--이름)`으로 미리보기하고 `after`에도 그대로 쓴다. 화면 값(다크 모드, 조상에서 다시 정의한 값)은 브라우저가 정한다.
- **FR-3 (고르기)**: 후보가 2개 이상이면 이름과 색을 보여 주는 버튼에서 고르게 한다. 고르기 전에는 적용 0건이다. `메인 색으로`처럼 속성이 없으면 배경색·글자색을 고르게 한다.
- **FR-4 (색 확인)**: 변수를 선택 요소에서 계산한 결과가 색이 아니면 적용 0건과 `색이 아닌 변수예요`를 보인다. `222 47% 11%`처럼 HSL 숫자만 있는 변수는 `hsl(var(--이름))`으로 쓴다.
- **FR-5 (못 찾음)**: 비슷한 색을 추측하지 않는다. §7의 세 가지 문구로 구분해 안내한다.
- **FR-6 (전달)**: 변경에 새 선택 필드 `afterTokenValue`(계산한 색값)를 더하고 실행기 프롬프트와 MCP 응답에 함께 넘긴다. `matchedToken`의 뜻은 바꾸지 않는다(D-04).
- **FR-7 (에이전트 지시)**: 프롬프트에 "`after`가 `var(--x)`이면 그 변수를 쓰고 색값을 직접 적지 않는다"를 더한다.
- **FR-8 (AI 미리보기)**: `AI로 미리보기`를 누를 때 이미 적용한 선언의 `var()`는 계산한 색값으로 바꿔 보낸다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 번들**: 예상 증가 약 3,000 bytes(추정, 시제품으로 재지 않음). 상한은 `packages/embed/scripts/build-embed.mjs:19` 786,432 bytes(768 KiB)다. 상한은 737,280(720 KiB)에서 올렸다(사용자 지시, 2026-12-29). 011040까지 넣은 크기는 705,891 bytes, 여유는 80,541 bytes다.
- **NFR-2 계약**: AGENTS.md §4.2 순서로 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.4를 먼저 고친 뒤 `packages/shared`에 반영한다. 선택 필드만 더한다.
- **NFR-3 안전**: 변수 이름은 `--[A-Za-z0-9_-]+`만 허용하고 수집 목록에 있는 것만 쓴다. `var()`의 대체값과 중첩은 받지 않는다. AI의 `var()` 금지는 유지한다.
- **NFR-4 개인정보**: 변수 목록 전체를 새로 보내지 않는다. 고른 변수 1개의 이름과 색값만 변경에 담는다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 찾는 순서 [확정]
1. 아는 색 이름·색값(`파란색`, `#fff`): 지금처럼 처리한다.
2. `var(--primary)` 또는 `--primary`: 그 이름과 정확히 같은 변수.
3. 영어 이름(`primary`): `--primary`와 `--color-primary`.
4. 한국어 이름: 아래 표의 영어 이름마다 3번을 한다.

| 말(`색`·`컬러`·`색상`은 떼고 비교) | 찾는 이름 |
| :--- | :--- |
| `메인`, `주`, `주요` | `primary`, `main` |
| `보조` | `secondary` |
| `강조`, `포인트` | `accent` |
| `브랜드` | `brand` |
| `위험`, `에러`, `오류` | `danger`, `error`, `destructive` |
| `성공` / `경고` | `success` / `warning` |
| `기본 글자`, `본문 글자` | `foreground`, `text` |
| `기본 배경` | `background`, `bg` |
| `기본 테두리` | `border` |
| `흐린` | `muted` |

- 이름의 일부만 같은 변수(`--primary-hover`)는 후보로 넣지 않는다.
- 같은 이름이 여러 범위에 있으면 후보 1개로 본다. 실제 값은 브라우저가 정한다.

### 6.2 함수 [확정]
```ts
export type TokenNameResult =
  | { readonly kind: 'none' }                                  // 토큰 이름이 아닌 말
  | { readonly kind: 'matched'; readonly names: readonly string[] }
  | { readonly kind: 'not-found'; readonly spoken: string };

export const resolveTokenName: (
  value: string,
  variables: readonly CssVariableEntry[],
) => TokenNameResult;
```
- `parseStyleRequest(input, { cssVariables })`처럼 선택 인자로 변수 목록을 받는다. 인자가 없으면 결과가 지금과 같다.
- 색인지 확인하는 일(FR-4)은 화면이 필요하므로 적용 단계(`inline-style.ts`)에서 한다. 계산한 색값은 적용 결과의 선택 필드로 훅에 돌려준다.

### 6.3 공유 계약 [확정]
```ts
// CssDeclarationDiffSchema 에 추가
afterTokenValue: z.string().optional(), // after 가 var(--x) 일 때 화면에서 계산한 색값
```
- 예: `{ property: 'background-color', before: null, after: 'var(--primary)', afterTokenValue: 'rgb(8, 145, 178)' }`
- 옛 데몬은 모르는 필드를 버린다. 이때도 `after`의 변수 이름은 전달된다.

## 7. 예외 · 엣지 케이스
| 상황 | 안내 |
| :--- | :--- |
| 변수가 있고 64개 미만인데 이름이 없음 | `메인 색에 맞는 변수를 찾지 못했어요. 색 이름이나 색값을 적어 주세요` |
| 변수가 64개(상한) | `변수가 많아 일부만 확인했어요. var(--이름)으로 적어 보세요`. 없다고 단정하지 않는다 |
| 변수가 0개(쓰지 않거나 다른 출처라 읽지 못함) | `이 화면에서 색 변수를 찾지 못했어요. 색 이름이나 색값을 적어 주세요` |

- 상한에 걸린 프로젝트에서 `var(--이름)`을 직접 적으면 목록에 없어도 선택 요소의 계산값을 확인해 색일 때만 적용한다. NFR-3의 "수집 목록에 있는 것만"의 유일한 예외다.
- `--blue`가 있어도 `배경 파란색`은 `blue`다.
- `메인 색 말고 보조 색으로 배경`은 011028의 `A 말고 B` 규칙으로 보조 색만 적용한다.
- 미리보기 중 테마를 바꾸면 화면은 새 값으로 바뀌고, `afterTokenValue`는 적용할 때의 값으로 남는다. 에이전트는 변수 이름을 우선한다.
- 미정의 변수는 계산값이 비어 있으므로 적용하지 않는다. 배경이 투명해지는 일을 막는다.

## 8. 수용 기준 (AC-n)
- **AC-1**: `메인 색으로`는 배경색·글자색을 고르기 전 적용 0건이다. (FR-3, 시나리오 1)
- **AC-2**: `--primary`가 있을 때 `배경 메인 색으로`, `배경 메인컬러`, `배경 primary로 해주세요`, `배경 var(--primary)`는 모두 `background-color: var(--primary)`다. (FR-1·FR-2, 2·4·5·6)
- **AC-3**: `글자색 기본 글자색으로`는 `--foreground` 또는 `--text`로 해석한다. (3)
- **AC-4**: `배경색 브랜드색으로 될까요?`는 `--brand`나 `--color-brand`가 있을 때만 적용한다. (7)
- **AC-5**: `--primary`와 `--color-primary`가 모두 있으면 고르기 버튼이 나오고, 닫으면 적용 0건이다. (FR-3, 8·9)
- **AC-6**: 못 찾았을 때 §7의 세 문구가 상황에 맞게 나오고 적용 0건, 콘솔 오류 0건이다. (FR-5, 10·11·19·21)
- **AC-7**: `--blue`가 있든 없든 `배경 파란색`은 `blue`다. (12·13)
- **AC-8**: `배경 메인 색으로, 글자 흰색`은 둘 다 적용하고, `메인 색 말고 보조 색으로 배경`은 보조 색만 적용한다. (14·15)
- **AC-9**: 다크 모드와 조상에서 다시 정의한 변수는 선택 요소에서 계산한 색이 `afterTokenValue`에 들어간다. (FR-2·FR-6, 16·17)
- **AC-10**: `배경 radius로`는 적용 0건과 `색이 아닌 변수예요`다. (FR-4, 18)
- **AC-11**: 전송한 변경에 `after: var(--primary)`와 `afterTokenValue`가 있고, 실행기 프롬프트와 MCP 응답에 둘 다 나온다. 프롬프트에 FR-7 지시가 있다. (FR-6·FR-7, 20)
- **AC-12**: 기존 `기존 토큰 유지 권장` 힌트와 `matchedToken` 테스트가 수정 없이 통과한다. (22)
- **AC-13**: AI 요청의 `appliedDeclarations`에 `var(`가 없고, AI 응답의 `var()`는 계속 버려진다. (FR-8)
- **AC-14**: `afterTokenValue`가 없는 기존 데이터가 스키마 검증을 통과한다. (NFR-2)

## 9. 가정과 리스크
### 결정
- **S-1 (전달 방식)**: `after`에 `var(--x)`를 쓰고 색값은 새 선택 필드에 둔다. 폐기 대안: ① `after`에 색값, 새 필드에 이름. 필드를 모르는 쪽이 색값을 코드에 넣는다. ② `matchedToken` 덮어쓰기(D-04).
- **S-2 (`--blue`와 `파란색`)**: 아는 색 이름이 먼저다. 폐기 대안: 토큰 우선. 되던 문장의 결과가 바뀐다.
- **S-3 (본문 글자색)**: `foreground`, `text`만 찾는다. 둘 다 있으면 고르게 한다. 폐기 대안: `body`의 색과 값이 같은 변수 찾기(값이 우연히 같을 수 있음).
- **S-4 (상한)**: 수집 상한 64개는 그대로 두고 안내로 구분한다. 폐기 대안: 상한 올리기. 전송 데이터가 커지고 공유 계약이 바뀐다.
- **S-5 (이름 일부 일치)**: 후보로 넣지 않는다. 폐기 대안: 포함 검색(`--primary-hover`가 섞여 고르기가 길어짐).
- intent의 D-01~D-04를 그대로 따른다. 근거와 폐기 대안은 intent에 있다.

### 리스크
- 대응표는 흔한 이름을 기준으로 정했으며 실제 프로젝트 조사 결과가 아니다. 맞지 않으면 `var(--이름)`으로 적을 수 있다.
- Tailwind처럼 `--color-blue-500` 형태가 많은 프로젝트는 64개 상한에 쉽게 걸린다.

### 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | 원 요구·추가분 | §1 | §2 | 반영 |
| ② 문제·영향 | 문제 | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | 제안 결과 | §4·§8 | §3 | 반영 |
| ④ 영향 시스템 | 영향·참조 | §3 | §2 | 반영(MCP·AI 요청 경로 추가) |
| ⑤ 제약 | 제약 | §5·§7 | §5 | 반영 |
| ⑥ 결정 | D-01~D-04 | §9 | §5 | 반영 |
| ⑦ 범위 밖·전제 | 범위 밖·전제 | §2 | §5 | 반영 |
| ⑧ 용어·기각 접근 | 폐기 대안 | §6·§9 | §5 | 반영 |
| ⑨ 환경·재현 | 환경·재현 | §9 | §2·§4 | 반영 |
| ⑩ 가정 | 제약의 가정, D-04의 전달 방식 | §6·§7·§9 | §5 | 확정 |
| ⑪ 인계 지시 | 인계 지시 | §1·§6 | §2·§6 | 반영 |

- 환경: CSSPicker 0.1.189, 2026-12-25 빌드, teraplan `http://localhost:5173/user/login`(Playwright headless Chromium). 시나리오 문장은 가상이다.
- 모의 독해: 새 세션이 이 문서와 plan만으로 구현할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
