---
id: INT-20261224-123629
title: 로컬 한국어 스타일 파서 어간·어미 정규화 및 정성 프리셋 고도화
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-24
updated_at: 2026-12-24T12:36:29+09:00
---

# Intent: 로컬 한국어 스타일 파서 어간·어미 정규화 및 정성 프리셋 고도화

## 문제 (Problem)
- 현재 로컬 규칙 파서(`packages/embed/lib/style-request/dictionary.ts:153-243`, `packages/embed/lib/style-request/parse-style-request.ts:629-719`)는 활용형을 사전에 개별 열거하는 방식이라 `"글자 하얗고 버튼 파랗고 모서리 각지게"`의 연결어미(`-고`)·요소명 단독(`버튼`)·정성 표현(`둥글게`, `크게`, `작게`)을 해석하지 못한다.
- `AMBIGUOUS_EXPRESSIONS`(`packages/embed/lib/style-request/dictionary.ts:288`)가 정성 표현을 먼저 차단(`packages/embed/lib/style-request/parse-style-request.ts:1089`)하고 있으며, 번들(`packages/embed/dist/inspector.iife.js`, `packages/cli/dist/inspector.iife.js`)도 재빌드되지 않아 기존 추가분(`빨갛게`, `각지게`)조차 미리보기에 미적용된다.

## 제안 결과 (Proposed outcome)
- 한국어 어간 매핑 + 연결/부사형 어미(`-고`, `-게`, `-며`, `-는데`, `-으로`, `-하게`, `-지게` 등) 분리 및 절(Clause) 분리 규칙을 도입해 `"글자 하얗고 버튼 파랗고 모서리 각지게"`를 `0ms` 즉시 `color: white; background-color: blue; border-radius: 0px;`로 변환한다.
- 요소명(`버튼`, `박스`, `카드`, `영역` 등) + 색상 조합을 `background-color`로 매핑하고, `글자`·`글씨`·`텍스트`·`폰트` + 색상은 `color`로 구분한다.
- 자주 쓰는 정성 표현에 미리보기 기본 프리셋(`각지게=0px`, `완전 둥글게`/`알약=9999px`, `둥글게=8px`, `크게=1.25em`, `작게=0.875em`, `굵게=bold`)을 부여하고 `AMBIGUOUS_EXPRESSIONS` 충돌을 정리한다.
- `embed`·`cli` 번들(`inspector.iife.js`)을 재빌드·동기화하고 용량 상한(`550 KiB` / `600 KiB`)을 통과한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- CSSPicker 인스펙터 편집 패널에서 한국어 자연어로 스타일 미리보기를 입력하는 사용자
- `packages/embed/lib/style-request/dictionary.ts:4-303` (속성/색상/값 사전 및 `AMBIGUOUS_EXPRESSIONS`)
- `packages/embed/lib/style-request/parse-style-request.ts:128-1193` (절 분리·어미 제거·값 파싱·평가 파이프라인)
- `packages/embed/lib/style-request/use-style-request-preview.ts:96-152` (동기 파서 호출 및 `INLINE_STYLE_PREVIEW_SET` 디스패치)
- `packages/embed/package.json:7`, `packages/embed/scripts/build-embed.mjs:15-18`, `packages/embed/scripts/build-embed.mjs:95-112` (번들 빌드 및 `SIZE_LIMIT_BYTES = 550 * 1024`)
- `packages/cli/package.json:14`, `packages/cli/scripts/build.mjs:13`, `packages/cli/scripts/build.mjs:19`, `packages/cli/scripts/build.mjs:94`, `packages/cli/scripts/build.mjs:111-115` (`inspector.iife.js` 복사 및 `INSPECTOR_SIZE_LIMIT_BYTES = 600 * 1024`)

## 제약 (Constraints)
- 외부 의존성 `0`, 동기·결정적(`0ms`) 실행 유지 및 `embed`에서 Node 내장 모듈 import 금지(`AGENTS.md` §4.1).
- 모든 생성 선언은 `validateSafePreviewDeclaration`(`packages/shared/src/css-safety.ts:121-130`) 검증을 통과해야 한다.
- 번들 크기 상한(`@csspicker/embed` `550 KiB`, `csspicker` CLI `600 KiB`) 준수.
- 정성 프리셋 추가 시 `AMBIGUOUS_EXPRESSIONS`(`packages/embed/lib/style-request/dictionary.ts:288`)와의 우선순위 충돌(`packages/embed/lib/style-request/parse-style-request.ts:1089`)을 해소해야 한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 미리보기에서 "글자 빨갛게", "모서리 각지게", "글자 하얗고 버튼 파랗고 모서리 각지게"(`color:white; background-color:blue; border-radius:0;`), "버튼 왼쪽으로 3*3 배열로 해줘" 같은 한국어 스타일·레이아웃 요청을 CSS 미리보기로 잘 변환할 수 있도록 2단계 하이브리드 미리보기 체계로 고도화한다. (출처: 대화 요청)
- D-01: 한국어 → CSS 미리보기 변환 아키텍처는 2단계 하이브리드(1단계: 로컬 규칙 파서 0ms 즉시 적용 + 2단계: 미해석 복합·레이아웃 자연어는 데몬 경유 경량 API LLM으로 비동기 CSS 미리보기 생성)로 확정한다 — 근거: 단순 스타일의 0ms 즉각 반응과 복합 자연어의 범용성을 동시에 확보하며 규칙 폭발을 방지 / 폐기 대안: 로컬 규칙 파서 단독 확장(자유 자연어 미지원), 미리보기 전체 LLM 통합(단순 색상 변경에도 지연·의존성 발생).
- D-02: 요소명(`버튼`·`박스`·`카드`·`영역` 등) 뒤에 색상이 오면 `background-color`로 매핑하고 글자색은 `글자`/`텍스트`/`폰트` 키워드로 구분한다 — 근거: 선택한 버튼/카드 대상 자연어 패턴과 일치하며 글자색과 명확히 구분됨 / 폐기 대안: 명시적 속성명(`버튼색`·`배경색`)만 허용(`"버튼 파랗고"` 미지원), 속성명 없는 단독 색상 무조건 `background-color` 매핑(텍스트 요소 오작동 위험).
- D-03: 자주 쓰는 정성 표현에도 미리보기 기본 프리셋(`둥글게=8px`, `크게=1.25em`, `작게=0.875em`, `완전 둥글게`/`알약=9999px`, `각지게=0px`, `굵게=bold`)을 부여한다 — 근거: 타이핑 시 미리보기 체감 반응률 극대화 / 폐기 대안: 절대값 표현만 즉시 적용하고 `둥글게`/`크게`는 에이전트 위임, 정성 표현 전부 위임.
- D-04: 분해 — 그룹 1/2: 로컬 한국어 규칙 파서 정규화·요소명 매핑·정성 프리셋·번들 갱신 분리, 근거: ① 독립 결과·② 단독 완료 가능·③ 영향 경계 분리(`packages/embed/lib/style-request/` 한정)·④ 선후 의존 없음·⑤ AC 독립 검증 / 폐기 대안: 경량 LLM 비동기 미리보기와 1개 대형 intent 통합(로컬 동기 파서와 데몬 LLM 파이프라인의 변경 범위·검증 주기 혼재).
- 참조: `packages/embed/lib/style-request/dictionary.ts:4-303` 속성·색상·값 사전(`153-270`에 `빨갛게`·`각지게` 반영, `288` `AMBIGUOUS_EXPRESSIONS` 정의)
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:128-1193` 절 분리·어미 제거(`629-719`)·평가 파이프라인(`1089` 모호 표현 우선 차단)
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:96-152` 동기 파서 호출 및 `INLINE_STYLE_PREVIEW_SET` 디스패치
- 참조: `packages/shared/src/css-safety.ts:121-130` `validateSafePreviewDeclaration` 안전 선언 검증 함수
- 참조: `packages/embed/package.json:7`, `packages/embed/scripts/build-embed.mjs:15-18`, `packages/embed/scripts/build-embed.mjs:95-112` `inspector.iife.js` 빌드 및 `SIZE_LIMIT_BYTES = 550 * 1024`
- 참조: `packages/cli/package.json:14`, `packages/cli/scripts/build.mjs:13`, `packages/cli/scripts/build.mjs:19`, `packages/cli/scripts/build.mjs:94`, `packages/cli/scripts/build.mjs:111-115` `inspector.iife.js` 복사 및 `INSPECTOR_SIZE_LIMIT_BYTES = 600 * 1024`
- 범위 밖·전제: 데몬 경유 LLM 비동기 호출 및 직계 부모/자식 레이아웃 CSS 패치(그룹 2/2 소관), 호버/미디어쿼리 등 상태 스타일시트 생성.
- 환경·재현: 기존 소스(`packages/embed/lib/style-request/dictionary.ts:153-270`)에는 `빨갛게`·`각지게`가 반영돼 있으나 번들(`packages/embed/dist/inspector.iife.js`, `packages/cli/dist/inspector.iife.js`)이 구버전 상태였고, 최신 소스에서도 연결어미(`-고`)·요소명 단독(`버튼`)·정성 프리셋(`둥글게`)·복합 레이아웃(`"버튼 왼쪽으로 3*3 배열로 해줘"`)이 미리보기에 적용되지 않음.
- 인계 지시: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성 시 `packages/embed/lib/style-request/parse-style-request.test.ts` 회귀 테스트 케이스와 어간·어미 정규화 규칙표, 번들 재빌드 검증 절차를 포함하라.
- 관련 intent: INT-20261224-123630

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 사전(`dictionary.ts`) 어간 축소·요소명·정성 프리셋·모호 표현 정리 (2026-12-24)
- [x] T-02 [P2] 어간·어미 정규화 및 절 분리(`parse-style-request.ts`) 고도화 (depends: T-01) (2026-12-24)
- [x] T-03 [P2] 속성 매핑 분기 및 정성 프리셋 평가(`parse-style-request.ts`) 통합 (depends: T-02) (2026-12-24)
- [x] T-04 [P2] 회귀 테스트 케이스 추가 및 단위·타입 검증 (depends: T-03) (2026-12-24)
- [x] T-05 [P2] `embed`·`cli` 번들 재빌드·동기화 및 용량·통합 검증 (depends: T-04) (2026-12-24)

## 결과
- 완료일: 2026-12-24 — 한국어 어간·어미 2단계 정규화(`lookupKoreanKeyword`), `groupMap` 기반 `KOREAN_COLOR_KEYWORDS` 축소, 연결어미(`-고` 등)·요소명(`버튼`/`박스`/`카드`/`영역`) 절 분리 및 `background-color` 매핑, 텍스트 키워드 다의성 분기, 정성 프리셋 6종·`AMBIGUOUS_EXPRESSIONS` 충돌 정리, `embed`/`cli` 번들 재빌드·동기화 완료(사용자 명시 승인으로 `embed` `SIZE_LIMIT_BYTES` `550 KiB → 570 KiB` 조정, `cli` `600 KiB` 이내 유지).
- `@csspicker/embed` 126 files / 1,103 tests(`parse-style-request.test.ts` 130 passed)·`csspicker` 15 files / 180 tests·양 패키지 `typecheck` Exit 0, 양 번들 `568,041 bytes` (`554.73 KiB`) `cmp` 동일, 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`.
- 상세: [result.md](result.md)
