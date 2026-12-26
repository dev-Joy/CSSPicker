# Plan: 자주 쓰는 CSS 추가와 정도 선택 버튼
- Intent: [INT-20261225-011032](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:32+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: Tier 2 (Standard)
- **근거**: `packages/embed` 한 패키지의 파서·미리보기·화면만 바꾼다. 공유 계약, 데몬, AI 허용 목록은 바꾸지 않는다. 구현 중 `packages/shared` 변경이 필요해지면 멈추고 등급을 다시 정한다.

## 2. 실행 순서 (Steps)
- **공통**: 원 요구는 토큰을 쓰지 않는 CSS 수정이다. 각 Step은 실패하는 테스트를 먼저 쓴다. 아래 검증이 Exit 0일 때 다음으로 간다. 되돌릴 때는 그 Step의 파일만 되돌린다.
- **공통 검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`

### Step 0. 착수 확인
- INT-20261225-011027(구절 하나에서 선언 여러 개), 011028(새로 해석하는 말), 011030(AI 버튼), 011031(간격 해석과 고르기 버튼)의 완료를 확인한다. 빠진 것이 있으면 멈춘다.
- 로컬 속성 수와 `packages/embed/dist/inspector.iife.js` 크기를 잰다. 011028의 코퍼스 테스트(`packages/embed/lib/testing/style-request-corpus.ts`)가 통과하는지 확인한다.
- **착수 조건**: 최신 코드를 빌드해 남은 여유(737,280 − 현재 크기)를 잰다. 이 건의 처음 추정 증가량 3,500 bytes(실제 11,022)보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다(583,680에서 737,280으로 올린 것은 사용자 승인).
- **검증**: `pnpm --filter @csspicker/shared build && pnpm --filter @csspicker/embed build`
- **되돌리기**: 변경 없음

### Step 1. 허용 목록과 값 검사
- **파일**: `packages/embed/lib/style-request/dictionary.ts`, `packages/embed/lib/preview/inline-style.ts`, `packages/embed/lib/style-request/collect-preview-context.test.ts`, `packages/embed/lib/preview/inline-style.test.ts`
- **먼저 실패할 테스트**: 로컬 전용 5종만 예외인지, 정해진 값만 적용되는지, `url(`·`image-set(`·다른 함수가 든 배경이 적용 단계에서 거부되는지
- **작업**: 공유 목록에 있는 12종과 로컬 전용 5종을 나눠 추가한다. 로컬 전용 값 검사는 파서와 적용 단계가 같은 함수를 쓴다.
- **검증**: 공통 검증 + `pnpm --filter @csspicker/shared test`(공유 단언이 그대로인지)
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-12, AC-13·15

### Step 2. 글자·여백·최대 너비 해석
- **파일**: `packages/embed/lib/style-request/dictionary.ts`, `parse-style-request.ts`와 테스트
- **먼저 실패할 테스트**: spec AC-1·3·4·6·14의 문장, 0·음수·단위 없음, `가로 간격`이 `gap`으로 남는지
- **작업**: 해석하게 된 말만 `OUT_OF_SCOPE_KEYWORDS`에서 뺀다. 긴 말(`최대 너비`, `글자 간격`)을 짧은 말보다 먼저 확인한다.
- **검증**: 공통 검증
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-1·2·3·5·8, AC-1·2·3·4·6·14

### Step 3. 고르기 결과와 버튼
- **파일**: `parse-style-request.ts`, `use-style-request-preview.ts`, `packages/embed/components/StyleRequestInput.tsx`, 신규 `packages/embed/lib/style-request/style-choice.ts`·`parse-common.ts`, `packages/embed/components/StyleRequestChoices.tsx`(011031이 만든 파일에 더함), `packages/embed/lib/testing/style-request-corpus.ts`와 테스트
- **먼저 실패할 테스트**: 고르기 전 적용 0건, 마지막 선택만 남음, 입력 삭제·취소·다른 요소 선택 때 사라짐, `둥글게` 8px 유지, AI 호출 0건
- **작업**: 그림자 값은 `SHADOW_VALUE_OF`를 import한다. 011031의 고르기 버튼이 있으면 새 파일을 만들지 않고 그것을 쓴다.
- **코퍼스 기대값**: 011028이 실패로 고정한 `위쪽 여백 10px`, `위아래 여백 10px`, `여백 20px`, `패딩 넓게`, `여백 넓게`, `그림자 넣어줘`, `그림자 연하게`의 기대값을 `적용 0건 + 고르기 표시`로 바꾼다(`CHOICE_REQUESTS`, 구현 때 `배경에 그라데이션 넣어줘`도 더함). 새로 해석되는 `글자에 밑줄 넣어줘`와 `글자 간격 2px`는 기대값을 해당 선언으로 바꾼다. 고르기 전 적용 0건은 유지하고, 나머지 문장의 기대값과 잘못 적용 0건 기준은 바꾸지 않는다.
- **검증**: 공통 검증
- **되돌리기**: 해당 파일 되돌림, 신규 파일 삭제
- **충족**: FR-4·6·7·13·14, AC-5·7·8·9

### Step 4. 말줄임·스크롤·이미지·그라데이션
- **파일**: Step 3의 파일, `packages/embed/lib/messages/types.ts`·`schemas.ts`·`install-content.ts`와 테스트
- **먼저 실패할 테스트**: 세 속성 묶음, 넘치지 않을 때 안내, 이미지가 아닌 대상, 그라데이션의 방향·색 조합과 빠진 값, 확정 후에도 그라데이션 규칙이 보이는지
- **작업**: 넘침 여부는 적용 직후 `scrollWidth`·`clientWidth`와 높이 값을 비교해 회신에 넣는다.
- **검증**: 공통 검증 + `pnpm --filter @csspicker/embed build`로 크기 측정
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-9·10·11·12, AC-10·11·12·13

### Step 5. 브라우저 검증과 문서
- **파일**: 신규 `e2e/tests/ui/style-request-levels.spec.ts`, `README.md`
- **작업**: 그림자 정도 바꾸기, 한쪽 여백 확정·전송, 그라데이션 고르기, 취소 원복을 확인한다. README의 로컬 지원 목록을 갱신한다.
- **검증**: §4 전체 명령
- **되돌리기**: 신규 파일 삭제, 문서 되돌림
- **충족**: AC-4·7·9·12·16

## 3. Intent 태스크 매핑
| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 (완료) | ① 속성 추가 | 1·2 |
| T-02 (완료) | ② 정도 선택 버튼 | 3 |
| T-03 (완료) | ③ CSS 묶음, ④ 그라데이션 고르기 | 1·4 |
| T-04 (완료) | 전체 검증 | 0·5 |

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 3개 초과)·③(FR+AC 3건 초과) 미충족 / 방식: 1-pass
- **전체 명령(모두 Exit 0)**: `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build` → `pnpm typecheck:e2e` → `pnpm test:e2e`
- **브라우저**: `ego-browser` → `Aside MCP` → 프로젝트 E2E 순. intent와 같은 환경은 teraplan `http://localhost:5173/user/login`이다. 실행 중인 서버는 끄지 않는다.

| 시나리오 | AC | 테스트 위치(Step) |
| :---: | :--- | :--- |
| 1 | AC-1 | 2 |
| 2 | AC-2 | 2 |
| 3 | AC-1 | 2 |
| 4 | AC-1 | 2 |
| 5 | AC-1 | 2 |
| 6 | AC-1 | 2 |
| 7 | AC-5 | 3 |
| 8 | AC-3 | 2 |
| 9 | AC-3 | 2 |
| 10 | AC-4 | 2·5 |
| 11 | AC-6 | 2 |
| 12 | AC-7 | 3·5 |
| 13 | AC-7 | 3·5 |
| 14 | AC-7 | 3 |
| 15 | AC-7 | 3 |
| 16 | AC-8 | 3 |
| 17 | AC-9 | 3 |
| 18 | AC-10 | 4 |
| 19 | AC-10 | 4 |
| 20 | AC-11 | 4 |
| 21 | AC-12 | 4·5 |
| 22 | AC-12 | 4 |
| 23 | AC-13 | 1·4 |
| 24 | AC-14 | 2 |
| 25 | AC-14 | 2 |

- AC-15는 Step 1, AC-16은 Step 0·3·5에서 확인한다.

## 5. 리스크 · 파급
- **지켜야 할 것**: `url()` 금지, 공유 AI 허용 목록 불변, 한쪽 여백이 단축 속성을 덮어쓰지 않음, 고르기 전 적용 0건.
- **결정 유지**: D-01~D-05와 S-1~S-7을 따른다. 임의 기본값, AI 보완, 공유 목록 확대, 테스트 단언 삭제로 돌아가지 않는다.
- **범위 밖**: 상태·전환·화면 크기·위치(011034), 색 3개 이상·방사형, 배경 사진, 프리셋 버튼(IDEA-20261208-232447).
- **측정 값**: 번들은 639,427 bytes(+11,022, 상한 737,280)다.
- **용어**: `글자 간격`은 자간이고 `간격`은 `gap`이다.
- **파급**: 011028이 실패 안내로 둔 `그림자 넣어줘` 같은 말의 테스트를 버튼 결과로 바꾼다(Step 3). 011041(자동완성)은 새로 해석되는 문장을 후보로 쓸 수 있다. AI 결과에는 로컬 전용 5종이 없으므로 같은 말을 AI로 보내면 결과가 다를 수 있다.
- **파일 분리**: INT-20261225-003526의 `parse-style-request.ts` 분리는 이 묶음 뒤에 한다.
- **중단 조건**: 번들 상한 초과, 공유 계약 변경 필요, 안전 검증을 느슨하게 해야만 되는 경우 멈추고 보고한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0 앞 작업·번들 확인"] --> S1["Step 1 허용 목록·값 검사"]
  S1 --> S2["Step 2 글자·여백·최대 너비"]
  S2 --> S3["Step 3 고르기 버튼"]
  S3 --> S4["Step 4 말줄임·이미지·그라데이션"]
  S4 --> S5["Step 5 브라우저·문서"]
  S5 --> G["정합성 검증 1-pass"]
  G -- "FAIL" --> F["수정 후 재판정"]
  F --> G
  G -- "PASS" --> N["011033으로 진행"]
```
