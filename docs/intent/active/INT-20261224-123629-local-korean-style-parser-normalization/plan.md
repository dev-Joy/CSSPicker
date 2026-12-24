# Plan: 로컬 한국어 스타일 파서 어간·어미 정규화 및 정성 프리셋 고도화
- Intent: [INT-20261224-123629](intent.md) | Tier: 2 | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T12:36:29+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**:
  - 변경 코드가 `packages/embed/lib/style-request/`(사전·파서·테스트) 단일 기능 모듈에 국한되며, 공용 계약(`@csspicker/shared`), 데몬, MCP 서버, DB 스키마, UI 아키텍처 변경이 없다.
  - 다만 한국어 다중 파서 규칙(어간·어미 정규화, 절 분리, 정성 프리셋 6종, 모호 표현 충돌 해소)과 2개 패키지(`@csspicker/embed` → `csspicker` CLI) 번들 재빌드·용량 상한(`550 KiB` / `600 KiB`, 현재 여유 `1,143 bytes`) 검증이 필요하므로 Tier 1이 아닌 **Tier 2**로 산정한다.

## 2. 실행 순서 (Steps)
### Step 1. 사전(`dictionary.ts`) 어간 축소·요소명·정성 프리셋·모호 표현 정리
- **대상**: `packages/embed/lib/style-request/dictionary.ts:4-303`
- **작업 내용**:
  1. `KOREAN_COLOR_KEYWORDS`(`:153-243`)에서 활용형 중복 열거(`빨강/빨간/빨간색/빨갛게/빨갛다/빨개`, `파랑/파란/파란색/파랗게/파랗다/파래`, `하양/하얀/하얀색/하얗게/하얗다` 등)를 어간 중심 매핑으로 축소해 번들 용량 여유를 확보한다.
  2. `PROPERTY_KEYWORD_GROUPS`(`:35-106`) 및 요소명 키워드 집합에 `버튼`, `박스`, `카드`, `영역`을 `background-color` 색상 매핑 대상으로 반영하고, `글자`, `글씨`, `텍스트`, `폰트`를 텍스트 키워드로 정리한다.
  3. 정성 프리셋 6종(`각지게=0px`, `완전 둥글게`/`알약=9999px`, `둥글게=8px`, `크게=1.25em`, `작게=0.875em`, `굵게=bold`)을 `BORDER_RADIUS_KEYWORDS`(`:270-272`), `FONT_WEIGHT_KEYWORDS`(`:274-276`), `FONT_SIZE_KEYWORDS`(`:284-286`) 및 단독 암묵 프리셋 매핑에 반영한다.
  4. `AMBIGUOUS_EXPRESSIONS`(`:288`)에서 단독 `'둥글게'`, `'크게'`, `'작게'` 3건만 제거하고 상대·모호 표현(`'더 크게'`, `'더 작게'`, `'적당히'`, `'조금 어둡게'`, `'예쁘게'`, `'가운데 정렬'`, `'중앙 정렬'` 등)은 100% 유지한다.
- **검증**: `pnpm --filter @csspicker/embed typecheck`
- **롤백**: `git checkout -- packages/embed/lib/style-request/dictionary.ts`

### Step 2. 어간·어미 정규화 및 절 분리(`parse-style-request.ts`) 고도화
- **대상**: `packages/embed/lib/style-request/parse-style-request.ts:128-719`
- **작업 내용**:
  1. 한국어 어미 정규화 헬퍼를 추가해 연결어미(`-고`, `-며`, `-는데`), 부사형/관형형 어미(`-게`, `-하게`, `-지게`, `-ㄴ`/`-은`, `-으로`/`-로`), 색상 접미 명사(`-색`/`-색상`), 색상 `ㅎ` 불규칙 어간(`하얗-`/`하얀`/`하얘`, `빨갛-`/`빨간`/`빨개`, `파랗-`/`파란`/`파래`, `노랗-`/`노란`/`노래`, `까맣-`/`까만`/`까매`)을 정규화한다(`parseColorValue` `:231-262`, `stripTrailingParticles` `:178-204` 연계).
  2. `splitTopLevel`(`:128-153`) 및 `splitPropertyPhrases`(`:629-719`)를 개선해 연결어미(`-고`, `-며`, `-는데`) 경계와 요소명(`버튼`, `박스`, `카드`, `영역`)·속성 키워드 선두 경계에서 다중 구절을 정확히 분리한다(일반 단어 내부 음절 오분리 방지).
- **검증**: `pnpm --filter @csspicker/embed typecheck`
- **롤백**: `git checkout -- packages/embed/lib/style-request/parse-style-request.ts`

### Step 3. 속성 매핑 분기 및 정성 프리셋 평가(`parse-style-request.ts`) 통합
- **대상**: `packages/embed/lib/style-request/parse-style-request.ts:994-1193`
- **작업 내용**:
  1. `parseValueForProperty`(`:994-1049`) 및 `evaluatePhrase`(`:1076-1135`)에서 텍스트 키워드(`글자`/`글씨`/`텍스트`/`폰트`) 뒤 값이 크기·굵기 정성 프리셋(`크게`/`작게`/`굵게`)이면 `color`가 아닌 `font-size` / `font-weight`로 매핑되도록 분기한다.
  2. 요소명(`버튼`/`박스`/`카드`/`영역`) + 색상을 `background-color`로 매핑하되, 속성명 없는 단독 색상의 무조건 `background-color` 매핑은 방지한다(D-02).
  3. 정성 프리셋 6종의 단독 암묵 표현(`"각지게"`, `"완전 둥글게"`, `"알약"`, `"둥글게"`, `"크게"`, `"작게"`, `"굵게"`)을 `evaluatePhrase`에서 긴 표현 우선(`완전 둥글게` > `둥글게`)으로 평가하되, `isRelativeOrAmbiguous(phrase)`(`:1089-1091`) 상대·모호 표현 차단이 선행되도록 유지한다.
  4. 모든 생성 선언이 `validateSafePreviewDeclaration`(`packages/shared/src/css-safety.ts:121-130`) 검증을 통과하는지 확인한다.
- **검증**: `pnpm --filter @csspicker/embed test`
- **롤백**: `git checkout -- packages/embed/lib/style-request/parse-style-request.ts`

### Step 4. 회귀 테스트 케이스 추가 및 단위·타입 검증
- **대상**: `packages/embed/lib/style-request/parse-style-request.test.ts:1-956`
- **작업 내용**:
  1. 기존 48개 테스트(`:65-80` 상대·모호 표현, `:266-274` 버튼색 등)를 수정 없이 유지한다.
  2. 신규 회귀 테스트 추가:
     - 대표 복합문: `"글자 하얗고 버튼 파랗고 모서리 각지게"` → `color: white; background-color: blue; border-radius: 0px;`
     - 색상 `ㅎ` 불규칙 및 어미 변형(`하얗고`/`하얀`/`하얘`, `빨갛고`/`빨간`/`빨개`, `파랗고`/`파란`/`파래`, `노랗고`/`노란`/`노래`, `까맣고`/`까만`/`까매`, `-며`, `-는데`, `-으로`/`-로`)
     - 요소명(`버튼`, `박스`, `카드`, `영역`) + 색상 → `background-color`, `글자`/`글씨`/`텍스트`/`폰트` + 색상 → `color`
     - 텍스트 + 정성 프리셋(`"글자 크게"`, `"글씨 작게"`, `"텍스트 굵게"`) → `font-size`/`font-weight`
     - 정성 프리셋 6종 단독·명시 조합(`각지게`, `완전 둥글게`, `알약`, `둥글게`, `크게`, `작게`, `굵게`)
     - 상대·모호 표현 차단 유지(`"더 크게"`, `"더 작게"`, `"적당히 둥글게"`, `"조금 어둡게"`, `"예쁘게"`, `"가운데 정렬"`, `"중앙 정렬"`) 및 범위 밖 레이아웃(`"버튼 왼쪽으로 3*3 배열로 해줘"`) 안전 미해석 확인.
- **검증**: `pnpm --filter @csspicker/embed test && pnpm --filter @csspicker/embed typecheck`
- **롤백**: `git checkout -- packages/embed/lib/style-request/parse-style-request.test.ts`

### Step 5. `embed`·`cli` 번들 재빌드·동기화 및 용량·통합 검증
- **대상**: `packages/embed/dist/inspector.iife.js`, `packages/cli/dist/inspector.iife.js`
- **작업 내용**:
  1. `pnpm --filter @csspicker/embed build` 실행 (`packages/embed/scripts/build-embed.mjs:96-112`가 `SIZE_LIMIT_BYTES = 550 * 1024` 자동 검증).
  2. `pnpm --filter csspicker build` 실행 (`packages/cli/scripts/build.mjs:97`, `:114-118`이 `embedBundle` 복사 및 `INSPECTOR_SIZE_LIMIT_BYTES = 600 * 1024` 자동 검증).
  3. 두 `inspector.iife.js` 파일의 바이트 크기와 해시 동일성을 실측 확인한다.
  4. `pnpm --filter csspicker test` 및 `pnpm --filter csspicker typecheck`를 실행한다.
- **검증**: 위 4개 명령 모두 Exit Code 0 + `embed` 번들 `< 550 KiB` (`563,200 bytes`) + `cli` 번들 `< 600 KiB` (`614,400 bytes`) + 두 번들 바이트 일치.
- **롤백**: `git checkout -- packages/embed/dist/inspector.iife.js packages/cli/dist/inspector.iife.js`

## 3. Intent 태스크 매핑
> `intent.md` 본문은 수정하지 않으며, 현재 `intent.md`의 미분해 플레이스홀더(`T-01`)를 아래 Step에 매핑한다(구현 착수 `active` 전이 시 `T-01`~`T-05`로 분해 권장).

| Intent 태스크 | Plan Step | 비고 |
| :--- | :--- | :--- |
| `T-01 [P2] (착수 시 분해 예정)` | `Step 1` ~ `Step 5` 전체 | 착수 시 `T-01`(사전 정리), `T-02`(어간·어미 정규화/절 분리), `T-03`(속성 매핑/정성 프리셋), `T-04`(회귀 테스트), `T-05`(번들 재빌드·동기화 검증)으로 분해 |

## 4. 검증 계획 (DoD)
- **단위 테스트 및 타입 검사 (`@csspicker/embed`)**:
  - `pnpm --filter @csspicker/embed test` (기존 48개 + 신규 회귀 테스트 100% Pass)
  - `pnpm --filter @csspicker/embed typecheck` (Exit Code 0)
- **번들 재빌드·동기화·용량 검증**:
  - `pnpm --filter @csspicker/embed build` (`packages/embed/dist/inspector.iife.js` < `550 KiB` / `563,200 bytes`)
  - `pnpm --filter csspicker build` (`packages/cli/dist/inspector.iife.js` < `600 KiB` / `614,400 bytes` 및 `copyFile` 동기화)
  - `cmp packages/embed/dist/inspector.iife.js packages/cli/dist/inspector.iife.js` 및 `stat -c '%s %n'`으로 바이트 동일성·실측 크기 기록
- **CLI 패키지 테스트 및 타입 검사 (`csspicker`)**:
  - `pnpm --filter csspicker test` (Exit Code 0)
  - `pnpm --filter csspicker typecheck` (Exit Code 0)
- **안전·제약 확인**:
  - `packages/embed` 내 외부 의존성 추가 0건, Node 내장 모듈 import 0건, 모든 생성 선언 `validateSafePreviewDeclaration` 통과.
- **정합성 게이트 (§A 기록 4필드)**:
  - `게이트: 조건부-실행 / 근거: 다중 파서 규칙·정성 프리셋·번들 용량 상한(550 KiB) 검증 필요 / 방식: 1-pass / 미검증: 해당 없음`

## 5. 리스크 · 파급
- **번들 크기 여유 극소 (`1,143 bytes` / `1.12 KiB`)**: 현재 `packages/embed/dist/inspector.iife.js`가 `562,057 bytes`(`548.88 KiB`)로 상한(`563,200 bytes`)에 근접해 있다. Step 1의 `KOREAN_COLOR_KEYWORDS` 활용형 중복 제거로 바이트를 먼저 절감한 뒤 Step 2~3 로직을 간결하게 작성해야 하며, 빌드 후 상한 초과 시 사전 문자열 압축(`keywordMap` 패턴 재사용)으로 추가 절감한다.
- **상대·모호 표현 회귀 파급**: `AMBIGUOUS_EXPRESSIONS` 조정 시 `'더 크게'`·`'적당히 둥글게'` 등 기존 차단 케이스(`parse-style-request.test.ts:65-80`)가 깨질 수 있으므로 상대 표현 우선 차단 순서(`evaluatePhrase:1089-1091`)를 유지한다.
- **형제 인텐트(`INT-20261224-123630`, 그룹 2/2) 경계 파급**: 로컬 파서가 범위 밖 복합 레이아웃(`"버튼 왼쪽으로 3*3 배열로 해줘"`)이나 상태 수식어(`호버`)를 부분 오매칭하지 않도록 기존 out-of-scope/미해석 반환 계약을 보존한다.
- **폐기 대안 재유입 방지**: 명시 속성만 허용하거나 단독 색상을 무조건 `background-color`로 매핑하는 방식(D-02 폐기 대안), 정성 표현을 전부 LLM 위임하는 방식(D-03 폐기 대안)을 채택하지 않는다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: dictionary.ts 정리 (어간 축소·요소명·정성 프리셋·AMBIGUOUS 조정)"] --> S2["Step 2: parse-style-request.ts 어간·어미 정규화 및 절 분리"]
  S2 --> S3["Step 3: 속성 매핑 분기 및 정성 프리셋 6종 평가 통합"]
  S3 --> S4["Step 4: parse-style-request.test.ts 회귀 테스트 추가 및 embed test/typecheck"]
  S4 --> S5["Step 5: embed build -> cli build 동기화 및 550/600 KiB 용량 검증"]
  S5 --> V["DoD 검증: cli test/typecheck + 번들 바이트 동일성 + 정합성 리뷰 1-pass"]
```
