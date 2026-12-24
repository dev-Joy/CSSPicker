---
id: INT-20261224-223231
title: embed 번들 크기 여유 확보
status: done
priority: P1
created: 2026-12-24
updated: 2026-12-24
updated_at: 2026-12-24T22:32:43+09:00
---

# Intent: embed 번들 크기 여유 확보

## 문제 (Problem)
- `packages/embed/dist/inspector.iife.js`가 583,568B이고 상한은 `570*1024`=583,680B라 여유가 112B뿐이다. 상한 이상이면 빌드가 exit 1로 끝난다.
- 영향: 이 상태로는 planned embed UI intent들(INT-20261224-124920·125448·130819 등 8건)을 구현하는 개발자가 빌드 단계에서 막힌다.

## 제안 결과 (Proposed outcome)
- 상한을 올리지 않고 번들 여유를 12KB 이상 확보한다.
- embed 패널의 기능·화면은 바뀌지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed UI intent를 구현하는 개발자. 패널 사용자에게 보이는 변화는 없다.
- 모듈: `packages/embed/scripts/build-embed.mjs`(JS pass 플러그인), `packages/embed/embed/styles.css`(`@source not inline`), 산출물 `packages/embed/dist/inspector.iife.js`와 CLI 사본.

## 제약 (Constraints)
- 상한 `570*1024`를 유지한다.
- zod 내부 경로에 의존하므로, 스텁 대상 파일이 매칭되지 않으면 빌드를 실패시키는 가드를 반드시 둔다.
- `packages/shared` 계약은 변경하지 않는다.
- vitest는 이 빌드 설정을 거치지 않으므로 실제 번들을 쓰는 e2e로 검증한다.
- 가정: 후속 8건의 추정 필요량은 4~12KB, 그중 124920·125448·130819 합계는 1.5~4.5KB다(모두 추정).
- 가정: 스텁 전후 `safeParse` 비교 1,206건은 차이 0건이지만 대부분 실패 경로라 정상 payload 검증은 약하다. 구현 시 보강한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "embed 번들 여유 확보: 상한까지 112B만 남아 후속 UI intent(INT-20261224-124920·125448·130819)가 빌드에서 막힐 가능성이 큽니다. 이 intent들보다 먼저 처리하는 편이 좋습니다." / "'Pick 끄기' 클릭 현상: 데몬 없는 페이지에서 'Pick 끄기'를 누르면 '선택한 요소' 영역이 나타납니다. 이번 변경 전에도 같았고, 원인은 조사하지 않았습니다." (출처: 대화 요청 2026-12-24, 사용자가 두 항목을 지정)
- D-01: 분해 — 그룹 1/2: 번들 여유 확보 원자 단독 분리, 근거: ①독립 결과 ③영향 경계 ⑤독립 검증 / 폐기 대안: 1개로 묶음
- D-02: 우선순위 P1 — 근거: 사용자가 후속 intent보다 먼저 처리하도록 지정
- D-03: 빌드 플러그인으로 embed가 쓰지 않는 zod의 `core/to-json-schema.js`·`json-schema-processors.js`를 스텁한다 — 근거: 인메모리 빌드 실측 -18,143B, `packages`에 `toJSONSchema` 사용 0건 (zod 4.6.7, 대상 파일은 `v4/core/`) / 폐기 대안: zod/mini(-71,749B 상한 참고치, shared 스키마 재작성과 daemon·mcp-server 파급), manualPureFunctions(-3,505B, 전역 이름 기준이라 부수효과 위험)
- D-04: 오탐 Tailwind 클래스 `visible`·`fixed`·`outline`·`shadow`를 `@source not inline` 방식으로 제외한다 — 근거: 실측 -463B, `styles.css:11`에 같은 방식이 이미 있음 / 폐기 대안: CSS `@property` 제거(-1,279B, INT-20261224-124920의 `--tw-*` 보정과 순서 충돌), preflight 제거(시각 회귀), Tailwind 라이선스 주석 제거(MIT 고지)
- D-05: 상한을 올리지 않는다 — 근거: 직전 intent들의 방침 / 폐기 대안: 상한 상향(올릴 근거 없음)
- 참조: `packages/embed/scripts/build-embed.mjs:18` `const SIZE_LIMIT_BYTES = 570 * 1024;`, 판정 `:108` `bytes >= SIZE_LIMIT_BYTES`이면 exit 1
- 참조: `packages/embed/scripts/build-embed.mjs:35-55` CSS pass, `:57-94` JS pass
- 참조: `packages/embed/embed/styles.css:11` `@source not inline('container');`
- 참조: `packages/cli/scripts/build.mjs:97` 번들을 CLI dist로 복사, `:114-118` CLI 사본 상한 600KiB 판정
- 참조: `docs/intent/done/INT-20261224-123629-local-korean-style-parser-normalization/result.md:6,34` 상한 `550 KiB → 570 KiB` 상향 이력(사용자 승인)
- 참조: 번들 구성 실측 react-dom 206,656 / zod 92,688 / CSS 16,698 (B)
- 범위 밖·전제: 상한 값 변경, 의존성 교체, UI 변경. 이 intent를 INT-20261224-124920·125448·130819보다 먼저 처리한다.
- 환경·재현: HEAD `8f1b7cf`, pnpm 모노레포. 검증 `pnpm --filter @csspicker/embed build` · `pnpm --filter @csspicker/embed test` · `pnpm --filter @csspicker/embed typecheck` · `pnpm lint`, 전체는 `pnpm build` 후 `pnpm test:e2e`
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행). 착수 시 D-04의 4개 클래스가 실제로 안 쓰이는지 다시 확인한다.
- 관련 intent: INT-20261224-223232

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] 변경 전 기준값 기록 — 번들·CSS 크기, 비압축 CSS 저장, 제외 대상 클래스 4개의 미사용 재확인 (plan Step 1) (2026-12-24)
- [x] T-02 [P1] `build-embed.mjs` JS pass에 zod 스텁 플러그인과 매칭 실패 가드 추가, 가드 실패 경로 확인 (plan Step 2) (depends: T-01) (2026-12-24)
- [x] T-03 [P1] `styles.css`에 `@source not inline` 4줄 추가, 번들 571,392B 이하와 CSS 차이 확인 (plan Step 3) (depends: T-01, T-02) (2026-12-24)
- [x] T-04 [P1] 스텁 전후 `safeParse` 비교(정상 payload 포함)와 번들러 경고 0건 확인 (plan Step 4) (depends: T-02) (2026-12-24)
- [x] T-05 [P1] plan §4 전체 명령·e2e 실행, 코드 변경 파일 2개 범위 확인, 임시 파일 삭제 (plan Step 5) (depends: T-03, T-04) (2026-12-24)

## 결과
- 완료일: 2026-12-24. zod JSON Schema 스텁과 Tailwind 유틸리티 4개 제외로 번들을 `565,274B`로 줄여 여유 `18,406B`를 확보했다(상한 불변, AC-1~AC-8 충족, 정합성 `PASS_WITH_NOTES`).
- 상세: [result.md](result.md)
