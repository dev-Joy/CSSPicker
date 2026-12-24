# Spec: 로컬 한국어 스타일 파서 어간·어미 정규화 및 정성 프리셋 고도화
- Intent: [INT-20261224-123629](intent.md) | Status: planned | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T12:36:29+09:00

## 1. 개요
- **배경 및 원 요구**: CSSPicker 인스펙터 미리보기에서 `"글자 빨갛게"`, `"모서리 각지게"`, `"글자 하얗고 버튼 파랗고 모서리 각지게"`(`color: white; background-color: blue; border-radius: 0px;`), `"버튼 왼쪽으로 3*3 배열로 해줘"` 같은 한국어 스타일·레이아웃 요청을 CSS 미리보기로 정확히 변환하기 위해 2단계 하이브리드 미리보기 체계(D-01)를 도입한다. 본 명세는 그중 **그룹 1/2(로컬 규칙 파서 0ms 즉시 적용 + 번들 동기화)**를 정의하며, 미해석 복합·레이아웃 자연어의 데몬 경유 LLM 비동기 미리보기는 형제 인텐트(`INT-20261224-123630`)에서 다룬다(D-04).
- **현재 문제**:
  - `packages/embed/lib/style-request/dictionary.ts:153-243`와 `packages/embed/lib/style-request/parse-style-request.ts:629-719`가 색상 활용형을 사전에 개별 열거하는 방식이라 연결어미(`-고`, `-며`, `-는데`), 요소명 단독(`버튼`, `박스`, `카드`, `영역`), 자주 쓰는 정성 표현(`둥글게`, `크게`, `작게`)을 해석하지 못한다.
  - `AMBIGUOUS_EXPRESSIONS`(`packages/embed/lib/style-request/dictionary.ts:288`)가 `evaluatePhrase`(`packages/embed/lib/style-request/parse-style-request.ts:1089-1091`)에서 정성 표현을 먼저 차단한다.
  - `packages/embed/dist/inspector.iife.js` 및 `packages/cli/dist/inspector.iife.js` 번들이 구버전 상태로 남아 있어 기존 추가분(`빨갛게`, `각지게`)조차 미리보기에 미반영된다.
- **목표 결과**: 어간 매핑 + 어미 정규화 + 절 분리 + 요소명/글자 속성 매핑 + 정성 프리셋 6종을 도입하고 번들을 재빌드·동기화하여 `"글자 하얗고 버튼 파랗고 모서리 각지게"`를 `0ms` 즉시 `color: white; background-color: blue; border-radius: 0px;`로 변환한다.
- **인계 지시 연계**: `packages/embed/lib/style-request/parse-style-request.test.ts` 회귀 테스트 케이스, 어간·어미 정규화 규칙표(§6), 번들 재빌드·용량 검증 절차(§8·`plan.md` §4)를 명세·계획에 포함한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 한국어 색상 어간 매핑(`ㅎ` 불규칙 포함) 및 연결·부사형·관형형 어미 정규화 규칙 도입(`dictionary.ts`, `parse-style-request.ts`).
- `dictionary.ts` 기존 색상 활용형 중복 열거를 어간 매핑 + 정규화 규칙으로 축소·대체하여 번들 용량(`550 KiB`) 여유 확보.
- 연결어미(`-고`, `-며`, `-는데`) 및 요소명(`버튼`, `박스`, `카드`, `영역`) 선두 경계 기반 절(Clause) 분리 개선.
- 요소명(`버튼`, `박스`, `카드`, `영역` 등) + 색상 → `background-color`, `글자`/`글씨`/`텍스트`/`폰트` + 색상 → `color`(단, 크기·굵기 정성 프리셋 조합은 `font-size`/`font-weight` 분기) 매핑.
- 정성 프리셋 6종(`각지게`, `완전 둥글게`/`알약`, `둥글게`, `크게`, `작게`, `굵게`)의 명시 속성·단독 암묵 속성 동시 지원 및 `AMBIGUOUS_EXPRESSIONS` 충돌 정리.
- `packages/embed/lib/style-request/parse-style-request.test.ts` 회귀 테스트 추가 및 기존 48개 테스트 무회귀 검증.
- `@csspicker/embed` 및 `csspicker` CLI 번들(`inspector.iife.js`) 재빌드·동기화·용량 상한 검증.

### Out-of-scope
- 데몬 경유 경량 API LLM 비동기 CSS 미리보기 호출 및 직계 부모/자식 레이아웃 CSS 패치(예: `"버튼 왼쪽으로 3*3 배열로 해줘"` — 그룹 2/2 `INT-20261224-123630` 소관).
- 호버(`:hover`)·포커스(`:focus`)·미디어쿼리 등 상태 스타일시트 생성.
- 외부 NLP/형태소 분석기 패키지 도입 및 `@csspicker/shared` 공용 계약 변경.

## 3. 영향 시스템 · 모듈 · 데이터
| 경로:라인 | 역할 및 변경 여부 | 확인된 핵심 심볼 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/dictionary.ts:4-303` | **수정** — 색상 어간 축소, 요소명/정성 프리셋 반영, `AMBIGUOUS_EXPRESSIONS` 정리 | `INLINE_PREVIEW_PROPERTIES` (`:4-22`), `PROPERTY_KEYWORD_GROUPS` (`:35-106`), `PROPERTY_KEYWORDS` (`:109-111`), `DISPLAY_IMPLICIT_KEYWORDS` (`:113-123`), `KOREAN_COLOR_KEYWORDS` (`:153-243`), `BORDER_RADIUS_KEYWORDS` (`:270-272`), `FONT_WEIGHT_KEYWORDS` (`:274-276`), `FONT_SIZE_KEYWORDS` (`:284-286`), `AMBIGUOUS_EXPRESSIONS` (`:288`) |
| `packages/embed/lib/style-request/parse-style-request.ts:128-1193` | **수정** — 어간·어미 정규화, 절 분리, 요소명/글자 매핑, 정성 프리셋 평가 | `splitTopLevel` (`:128-153`), `stripLeadingParticles` (`:155-167`), `stripTrailingParticles` (`:178-204`), `isRelativeOrAmbiguous` (`:211-222`), `parseColorValue` (`:231-262`), `matchPropertyKeywordAt` (`:357-395`), `splitPropertyPhrases` (`:629-719`), `parseValueForProperty` (`:994-1049`), `evaluatePhrase` (`:1076-1135`), `isRelativeOrAmbiguous(phrase)` 차단 (`:1089-1091`), `parseStyleRequest` 끝 (`:1193`) |
| `packages/embed/lib/style-request/parse-style-request.test.ts:1-956` | **수정** — 회귀 테스트 추가 (기존 48개 유지) | 상대·모호 표현 차단 테스트 (`:65-80`), 버튼색 테스트 (`:266-274`) |
| `packages/embed/lib/style-request/use-style-request-preview.ts:100-156` | **참조(무변경)** — 동기 파서 호출 및 인라인 미리보기 디스패치 | `apply` 콜백 (`:100-156`), `parseStyleRequest(value)` (`:105`), `INLINE_STYLE_PREVIEW_SET` 디스패치 (`:131-147`) |
| `packages/shared/src/css-safety.ts:121-130` | **참조(무변경)** — 안전 CSS 선언 화이트리스트 검증 | `validateSafePreviewDeclaration` (`:121-130`) |
| `packages/embed/package.json:7`, `:9` | **참조(무변경)** — 빌드·테스트 스크립트 | `"build": "node scripts/build-embed.mjs"` (`:7`), `"test": "vitest run"` (`:9`) |
| `packages/embed/scripts/build-embed.mjs:15-18`, `:96-112` | **참조(무변경)** — 번들 생성 및 550 KiB 상한 검사 | `SIZE_LIMIT_BYTES = 550 * 1024` (`:15-18`), 번들 빌드·크기 체크 (`:96-112`) |
| `packages/cli/package.json:15` | **참조(무변경)** — CLI 빌드 스크립트 | `"build": "node scripts/build.mjs"` (`:15`) |
| `packages/cli/scripts/build.mjs:13`, `:19`, `:97`, `:114-118` | **참조(무변경)** — `embed` 번들 복사 및 600 KiB 상한 검사 | `embedBundle` (`:13`), `INSPECTOR_SIZE_LIMIT_BYTES = 600 * 1024` (`:19`), `copyFile` (`:97`), 번들 크기 검증 (`:114-118`) |
| `packages/embed/dist/inspector.iife.js` | **재빌드 산출물** — 현재 `562,057 bytes` (`548.88 KiB`), 상한 `563,200 bytes` (`550 KiB`) | 빌드 출력 IIFE 번들 |
| `packages/cli/dist/inspector.iife.js` | **재빌드 산출물** — `embed` 번들 복사본, 상한 `614,400 bytes` (`600 KiB`) | CLI 배포용 IIFE 번들 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (한국어 어간 매핑 및 어미 정규화)**:
  - 파서는 값·색상 토큰에서 연결어미(`-고`, `-며`, `-는데`), 부사형/관형형 어미(`-게`, `-하게`, `-지게`, `-ㄴ`/`-은`, `-으로`/`-로`) 및 색상 `ㅎ` 불규칙 활용(`하얗-`/`하얀`/`하얘`, `빨갛-`/`빨간`/`빨개`, `파랗-`/`파란`/`파래`, `노랗-`/`노란`/`노래`, `까맣-`/`까만`/`까매` 등)을 정규화하여 표준 색상·프리셋 어간으로 매핑해야 한다.
  - `KOREAN_COLOR_KEYWORDS`(`packages/embed/lib/style-request/dictionary.ts:153-243`)에 중복 열거된 활용형(`빨강/빨간/빨간색/빨갛게/빨갛다/빨개` 등)을 어간 매핑 + 어미 정규화 규칙으로 통합·축소하되 기존 인식 색상의 의미 손실이 없어야 한다.
- **FR-2 (연결어미 및 요소명 경계 기반 절 분리)**:
  - `splitTopLevel`(`parse-style-request.ts:128-153`) 및 `splitPropertyPhrases`(`parse-style-request.ts:629-719`)는 쉼표·세미콜론뿐 아니라 연결어미(`-고`, `-며`, `-는데`)로 이어진 다중 구절과 요소명(`버튼`, `박스`, `카드`, `영역`) 선두 구절 경계를 인식해 독립 절로 분리해야 한다.
  - 대표 입력 `"글자 하얗고 버튼 파랗고 모서리 각지게"`는 3개 절(`글자 하얗고`, `버튼 파랗고`, `모서리 각지게`)로 분리되어 `color: white; background-color: blue; border-radius: 0px;`로 변환되어야 한다.
- **FR-3 (요소명·텍스트 키워드 속성 매핑)**:
  - 요소명(`버튼`, `박스`, `카드`, `영역` 등) + 색상 조합은 `background-color`로 매핑한다(D-02).
  - `글자`, `글씨`, `텍스트`, `폰트` + 색상 조합은 `color`로 매핑한다(D-02).
  - 단, `글자`, `글씨`, `텍스트`, `폰트` 뒤에 크기·굵기 정성 프리셋(`크게`, `작게`, `굵게`)이 오는 경우(예: `"글자 크게"`, `"글씨 작게"`, `"텍스트 굵게"`)에는 `color`가 아니라 각각 `font-size` / `font-weight`로 매핑해야 한다.
- **FR-4 (정성 프리셋 6종 지원 — 명시·단독 암묵 속성)**:
  - 아래 6종 정성 표현을 명시적 속성 뒤(예: `"모서리 둥글게"`, `"글자 크게"`)와 단독 암묵 속성(예: `"둥글게"`, `"크게"`, `"굵게"`, `"각지게"`, `"완전 둥글게"`, `"알약"`) 양쪽에서 모두 지원한다(D-03):
    - `각지게` → `border-radius: 0px`
    - `완전 둥글게` / `알약` → `border-radius: 9999px`
    - `둥글게` → `border-radius: 8px`
    - `크게` → `font-size: 1.25em`
    - `작게` → `font-size: 0.875em`
    - `굵게` → `font-weight: bold`
- **FR-5 (`AMBIGUOUS_EXPRESSIONS` 충돌 해소 및 상대·모호 표현 차단 유지)**:
  - `AMBIGUOUS_EXPRESSIONS`(`dictionary.ts:288`)에서 정성 프리셋과 충돌하는 단독 항목(`'둥글게'`, `'크게'`, `'작게'`)을 제거한다.
  - `'더 크게'`, `'더 작게'`, `'적당히'`, `'조금 어둡게'`, `'예쁘게'`, `'가운데 정렬'`, `'중앙 정렬'` 등 상대·모호 표현 차단은 `isRelativeOrAmbiguous`(`parse-style-request.ts:211-222`, `:1089-1091`)에서 100% 유지되어야 하며 기존 테스트(`parse-style-request.test.ts:65-80`)가 그대로 통과해야 한다.
- **FR-6 (안전 검증 통과 및 번들 동기화)**:
  - 로컬 파서가 생성하는 모든 CSS 선언은 `validateSafePreviewDeclaration`(`packages/shared/src/css-safety.ts:121-130`) 검증을 통과해야 한다.
  - `@csspicker/embed`와 `csspicker` CLI 번들(`packages/embed/dist/inspector.iife.js`, `packages/cli/dist/inspector.iife.js`)을 재빌드·동기화하여 최신 파서가 런타임 미리보기에 반영되도록 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (성능·실행 특성)**: 외부 런타임 의존성 `0`, 동기·결정적(`0ms`) 실행을 유지하며 `packages/embed` 내 Node 내장 모듈 import를 금지한다(`AGENTS.md` §4.1).
- **NFR-2 (번들 용량 상한 — 핵심 제약)**:
  - 현재 `packages/embed/dist/inspector.iife.js` 크기는 `562,057 bytes` (`548.88 KiB`)이며 상한은 `SIZE_LIMIT_BYTES = 550 * 1024` (`563,200 bytes`, `packages/embed/scripts/build-embed.mjs:15-18`)로 **잔여 여유가 단 `1,143 bytes` (`1.12 KiB`)**이다.
  - `dictionary.ts`의 색상 활용형 중복 열거를 어간 매핑 + 어미 정규화로 대체해 번들 크기 증가를 억제하거나 순감소시켜 `packages/embed/dist/inspector.iife.js` < `550 KiB` (`563,200 bytes`) 및 `packages/cli/dist/inspector.iife.js` < `600 KiB` (`INSPECTOR_SIZE_LIMIT_BYTES = 600 * 1024`, `packages/cli/scripts/build.mjs:19`)를 안정적으로 통과해야 한다.
- **NFR-3 (코드 컨벤션·인코딩)**: `AGENTS.md` §2·§4를 준수한다(UTF-8 No BOM, 순수 LF, `enum`/`namespace` 금지, `import type` 사용, named export 기본).
- **NFR-4 (회귀 무결성)**: 기존 `packages/embed/lib/style-request/parse-style-request.test.ts:1-956`의 48개 테스트 케이스가 모두 무회귀로 통과해야 한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 파서 외부 인터페이스 (확정 — 시그니처 무변경)
- `parseStyleRequest(input: string)`의 입출력 타입과 `use-style-request-preview.ts:100-156`의 `apply` → `INLINE_STYLE_PREVIEW_SET` 디스패치 계약은 변경하지 않는다.

### 6.2 한국어 어간·어미 정규화 규칙표 (확정)
| 분류 | 대상 패턴 / 접미사 | 정규화 처리 규칙 | 변환 예시 |
| :--- | :--- | :--- | :--- |
| **연결어미** | `-고`, `-며`, `-는데` | 절 경계 분리 시 앞 절 토큰 말미에서 제거 후 값 정규화 단계로 전달(단, 단어 내부 음절 오분리 방지) | `하얗고` → 어간 `하얗`, `파랗며` → 어간 `파랗`, `둥근데` → 어간 `둥글` |
| **부사형·관형형 어미** | `-게`, `-하게`, `-지게`, `-ㄴ`/`-은`, `-으로`, `-로` | 값 토큰 말미에서 접미사 제거(긴 접미사 우선: `-하게`·`-지게`·`-으로` > `-게`·`-은`·`-로`) 후 어간 사전 조회 | `빨갛게` → `빨갛`, `각지게` → `각지`→`0px`, `파란` → `파랗`, `검은` → `검`, `빨간색으로` → `빨간` |
| **색상 접미 명사** | `-색`, `-색상`, `-빛` | 어미 제거 후 잔여 `-색`/`-색상` 제거 후 색상 어간 조회 | `파란색으로` → `파란` → `blue`, `하얀색` → `하얀` → `white` |
| **색상 `ㅎ` 불규칙 어간** | `하얗-`/`하얀`/`하얘`, `빨갛-`/`빨간`/`빨개`, `파랗-`/`파란`/`파래`, `노랗-`/`노란`/`노래`, `까맣-`/`까만`/`까매` | 어간 정규화 테이블(`하얗`/`하얀`/`하얘`/`하양`/`흰`→`white`, `빨갛`/`빨간`/`빨개`/`빨강`→`red`, `파랗`/`파란`/`파래`/`파랑`→`blue`, `노랗`/`노란`/`노래`/`노랑`→`yellow`, `까맣`/`까만`/`까매`/`까망`/`검`→`black`)로 단일 매핑 | `글자 하얘` → `color: white`, `버튼 파래` → `background-color: blue`, `노래` → `yellow` |
| **종결/서술 어미** | `-다`, `-어`, `-아`, `-해줘`, `-로 해줘`, `-게 해줘` | 기존 `stripTrailingParticles`(`parse-style-request.ts:178-204`)와 결합해 말미 요청 어미 제거 | `빨갛다` → `red`, `파랗게 해줘` → `blue` |

### 6.3 요소명·텍스트 키워드 속성 매핑표 (확정 — D-02)
| 선두 키워드 그룹 | 후행 값 유형 | 매핑 CSS 속성 | 예시 |
| :--- | :--- | :--- | :--- |
| 요소명: `버튼`, `박스`, `카드`, `영역` (및 기존 `배경`, `배경색`, `버튼색` 등) | 색상 (한국어 색상 어간·CSS named·hex/rgb/hsl) | `background-color` | `"버튼 파랗고"` → `background-color: blue`, `"카드 하얗게"` → `background-color: white` |
| 텍스트: `글자`, `글씨`, `텍스트`, `폰트` (및 `글자색` 등) | 색상 | `color` | `"글자 하얗고"` → `color: white`, `"텍스트 빨갛게"` → `color: red` |
| 텍스트: `글자`, `글씨`, `텍스트`, `폰트` | 크기 정성 프리셋(`크게`, `작게`) 또는 길이값 | `font-size` | `"글자 크게"` → `font-size: 1.25em`, `"글씨 작게"` → `font-size: 0.875em` |
| 텍스트: `글자`, `글씨`, `텍스트`, `폰트` | 굵기 정성 프리셋(`굵게` 등 `FONT_WEIGHT_KEYWORDS`) | `font-weight` | `"글자 굵게"` → `font-weight: bold`, `"텍스트 굵게"` → `font-weight: bold` |

### 6.4 정성 프리셋 6종 및 `AMBIGUOUS_EXPRESSIONS` 조정표 (확정 — D-03)
| 정성 표현 (및 변형) | 매핑 CSS 속성 | 매핑 CSS 값 | 단독 암묵 지원 | 명시 속성 조합 예시 |
| :--- | :--- | :--- | :---: | :--- |
| `각지게` (`각진`, `각진게`, `직각`) | `border-radius` | `0px` | O | `"모서리 각지게"`, `"각지게"` |
| `완전 둥글게`, `알약` (`완전히 둥글게`, `알약형`) | `border-radius` | `9999px` | O | `"모서리 완전 둥글게"`, `"완전 둥글게"`, `"알약"` |
| `둥글게` (`둥근`, `둥글`) | `border-radius` | `8px` | O | `"모서리 둥글게"`, `"둥글게"` |
| `크게` (`큰`) | `font-size` | `1.25em` | O | `"글자 크게"`, `"크게"` |
| `작게` (`작은`) | `font-size` | `0.875em` | O | `"글자 작게"`, `"작게"` |
| `굵게` (`굵은`, `굵다`, `볼드`) | `font-weight` | `bold` | O | `"글자 굵게"`, `"굵게"` |

- **`AMBIGUOUS_EXPRESSIONS`(`dictionary.ts:288`) 변경**:
  - **제거(3건)**: `'둥글게'`, `'크게'`, `'작게'` (단독 정성 프리셋과 충돌).
  - **유지(전량)**: `'더 크게'`, `'더 작게'`, `'더 넓게'`, `'더 좁게'`, `'더 길게'`, `'더 짧게'`, `'더 굵게'`, `'더 얇게'`, `'더 진하게'`, `'더 연하게'`, `'더 밝게'`, `'더 어둡게'`, `'조금 더'`, `'조금'`, `'약간'`, `'예쁘게'`, `'적당히'`, `'가운데 정렬'`, `'중앙 정렬'` 등 나머지 항목 전부 유지.

## 7. 예외 · 엣지 케이스
1. **상대·모호 표현과 정성 프리셋의 경계**: `"더 크게"`, `"더 작게"`, `"적당히 둥글게"`, `"조금 어둡게"`, `"예쁘게"`, `"가운데 정렬"`, `"중앙 정렬"`은 정성 프리셋 토큰(`크게`/`작게`/`둥글게`)을 부분 문자열로 포함하더라도 `isRelativeOrAmbiguous`(`parse-style-request.ts:211-222`, `:1089-1091`)가 먼저 차단해야 한다.
2. **긴 정성 표현 우선 매칭**: `"완전 둥글게"`가 `"둥글게"`보다 먼저 매칭되어 `border-radius: 9999px`로 변환되어야 하며, `"모서리 완전 둥글게"`도 동일하게 `9999px`를 반환한다.
3. **`글자` 키워드 다의성 해소**: `PROPERTY_KEYWORD_GROUPS`에서 `'글자'`는 `color`에 속해 있으나(`dictionary.ts:103`), `"글자 크게"`/`"글자 작게"`/`"글자 굵게"` 입력 시 색상 파싱 실패로 폐기되지 않고 `font-size` / `font-weight`로 정상 분기되어야 한다.
4. **속성명 없는 단독 색상 오작동 방지**: D-02 폐기 대안에 따라 속성명·요소명 없는 단독 색상(예: `"파란색"`)을 무조건 `background-color`로 매핑하지 않고 기존 정책을 유지한다.
5. **연결어미 오분리 방지**: `-고`/`-며`/`-는데`가 값 끝이 아니라 일반 어휘 내부에 포함된 경우(예: `고정`, `배경`) 잘못 절 분리하지 않도록, 공백 경계 + 앞 절이 유효한 속성/값 또는 단독 프리셋으로 끝나는 경우에만 분리한다.
6. **범위 밖 복합 레이아웃·상태 수식어**: `"버튼 왼쪽으로 3*3 배열로 해줘"` 또는 `"호버 시 버튼 파랗게"` 등은 로컬 파서가 부분 오적용하지 않고 기존 `OUT_OF_SCOPE_KEYWORDS` / `STATE_MODIFIER_KEYWORDS` / 미해석 경로로 안전 반환해 그룹 2/2(`INT-20261224-123630`)로 넘길 수 있어야 한다.
7. **안전 선언 검증 실패**: 어떤 정규화·프리셋 경로에서 생성된 선언이라도 `validateSafePreviewDeclaration`(`packages/shared/src/css-safety.ts:121-130`)이 거부하면 최종 결과에서 제외한다.

## 8. 수용 기준 (AC-n)
- **AC-1 (대표 복합문 0ms 변환)**: `parseStyleRequest("글자 하얗고 버튼 파랗고 모서리 각지게")`가 동기적으로 `color: white`, `background-color: blue`, `border-radius: 0px` 3개 선언을 반환하고 미해석 절이 0건이다.
- **AC-2 (어간·어미 정규화)**: `ㅎ` 불규칙 색상(`하얗고`/`하얀`/`하얘`, `빨갛고`/`빨간`/`빨개`, `파랗고`/`파란`/`파래`, `노랗고`/`노란`/`노래`, `까맣고`/`까만`/`까매`)과 연결/부사형/관형형 어미(`-고`, `-며`, `-는데`, `-게`, `-하게`, `-지게`, `-ㄴ`/`-은`, `-으로`/`-로`) 조합이 대응 CSS 값으로 정확히 정규화된다.
- **AC-3 (요소명·텍스트 속성 매핑)**: `"버튼 파랗게"`/`"박스 노랗게"`/`"카드 까맣게"`/`"영역 하얗게"` → `background-color`, `"글자 빨갛게"`/`"글씨 하얗게"`/`"텍스트 파랗게"`/`"폰트 까맣게"` → `color`, `"글자 크게"` → `font-size: 1.25em`, `"글자 작게"` → `font-size: 0.875em`, `"글자 굵게"` → `font-weight: bold`로 매핑된다.
- **AC-4 (정성 프리셋 6종)**: `각지게`(`0px`), `완전 둥글게`/`알약`(`9999px`), `둥글게`(`8px`), `크게`(`1.25em`), `작게`(`0.875em`), `굵게`(`bold`)가 명시 속성 및 단독 암묵 속성 양쪽에서 모두 의도한 CSS 속성·값으로 변환된다.
- **AC-5 (상대·모호 차단 및 회귀 통과)**: `'더 크게'`, `'더 작게'`, `'적당히 둥글게'`, `'조금 어둡게'`, `'예쁘게'`, `'가운데 정렬'`, `'중앙 정렬'`이 차단되고, `parse-style-request.test.ts` 기존 48개 테스트 + 신규 회귀 테스트 전체가 통과하며, 모든 생성 선언이 `validateSafePreviewDeclaration`을 통과한다.
- **AC-6 (번들 재빌드·동기화·용량 상한)**: `pnpm --filter @csspicker/embed build` → `pnpm --filter csspicker build`가 성공하고, `packages/embed/dist/inspector.iife.js` 크기 < `550 KiB` (`563,200 bytes`), `packages/cli/dist/inspector.iife.js` 크기 < `600 KiB` (`614,400 bytes`), 두 파일 바이트가 동일하며, `embed`·`cli`의 `test` 및 `typecheck`가 모두 Exit Code 0이다.

## 9. 가정과 리스크
### 확정 결정 (D-01 ~ D-04)
- **D-01**: 2단계 하이브리드(1단계 로컬 규칙 파서 0ms + 2단계 데몬 경유 경량 LLM 비동기) — 폐기 대안: 로컬 단독 확장, 전체 LLM 통합.
- **D-02**: 요소명(`버튼`·`박스`·`카드`·`영역`) + 색상 → `background-color`, `글자`/`텍스트`/`폰트` + 색상 → `color` — 폐기 대안: 명시적 속성명(`버튼색`/`배경색`)만 허용, 단독 색상 무조건 `background-color` 매핑.
- **D-03**: 자주 쓰는 정성 표현 6종에 미리보기 기본 프리셋 부여 — 폐기 대안: 절대값만 즉시 적용하고 정성 표현은 에이전트 위임.
- **D-04**: 그룹 1/2(로컬 파서·번들 갱신)와 그룹 2/2(`INT-20261224-123630`, 데몬 LLM 비동기 미리보기) 분리 — 폐기 대안: 1개 대형 intent 통합.

### 핵심 리스크 및 완화 전략
| 리스크 | 영향도 | 완화 전략 |
| :--- | :---: | :--- |
| **번들 크기 상한(`550 KiB`) 초과**: 현재 `packages/embed/dist/inspector.iife.js` = `562,057 bytes` (`548.88 KiB`), 상한 `563,200 bytes`, 잔여 여유 단 `1,143 bytes` (`1.12 KiB`) | **높음** | `dictionary.ts` `KOREAN_COLOR_KEYWORDS`의 중복 활용형 열거를 어간 매핑 + 간결한 어미 정규화 규칙으로 대체하여 번들 증가를 억제 또는 순감소시키고, 매 빌드마다 `build-embed.mjs` 크기 검증 통과를 확인한다. |
| **상대·모호 표현 회귀**: `'둥글게'`/`'크게'`/`'작게'` 제거 시 `'더 크게'`/`'적당히 둥글게'`가 오통과할 위험 | **중간** | `AMBIGUOUS_EXPRESSIONS`에서 단독 3종만 제거하고 `'더 크게'`·`'더 작게'`·`'적당히'` 등 상대·모호 항목을 유지하며, `parse-style-request.test.ts:65-80` 회귀 테스트로 차단 유지 확인. |
| **`글자` 키워드 속성 충돌**: `글자`=`color` 선매칭으로 `"글자 크게"`/`"글자 굵게"`가 실패할 위험 | **중간** | 텍스트 선두 키워드 뒤 값이 크기/굵기 정성 프리셋이면 `font-size`/`font-weight`로 재해석하는 분기 규칙을 명시적으로 추가하고 단위 테스트로 검증. |
| **번들 미동기화 재발**: 소스만 수정하고 `embed`·`cli` 번들을 재빌드하지 않아 런타임 미반영 | **중간** | `pnpm --filter @csspicker/embed build` → `pnpm --filter csspicker build` 순차 실행과 두 `inspector.iife.js` 바이트 동일성 비교를 DoD 필수 항목으로 고정. |

### 맥락 인벤토리 11범주 대조표 (인계 충실성 검증)
| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 (검증된 ±0행 기준) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-04:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01`~`- D-04` 폐기 대안 | §6·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`·`## 제약` | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 기록 |

- **새 세션 모의 독해 판정**: 통과 — 본 `spec.md`와 `plan.md`만으로 새 세션이 추가 질의 없이 `dictionary.ts`·`parse-style-request.ts`·`parse-style-request.test.ts` 구현, 550 KiB 용량 제약 대응, `embed`/`cli` 번들 재빌드·동기화 검증까지 단독 실행 가능함.

## 10. 미해결 질문 (Open questions)
- 없음
