---
id: INT-20261215-140845
title: 개발 서버 빌드 타임 data-source 속성 주입 Vite 플러그인 및 1순위 소스 매핑 연동
status: done
priority: P2
created: 2026-12-15
updated: 2026-12-15
updated_at: 2026-12-15T14:19:51+09:00
---

# Intent: 개발 서버 빌드 타임 data-source 속성 주입 Vite 플러그인 및 1순위 소스 매핑 연동

## 문제 (Problem)
- 현재 CSSPicker는 런타임 React Fiber(`_debugSource`/`_debugStack`/`_debugInfo`)와 번들/Next.js Source Map 역매핑(`packages/extension/lib/fiber/resolve-react-target.ts:20-80`, `packages/daemon/src/sourcemap/sourcemap-resolver.ts:1-60`)에 의존하고 있어, React 19+ Source Map 역산 오차, Fragment/HOC 래핑 오차, 비-React 프레임워크(Vue/Svelte/일반 HTML) 정확한 라인 매핑 한계가 존재한다.

## 제안 결과 (Proposed outcome)
- 개발 서버 전용(`apply: 'serve'`, `enforce: 'pre'`) Vite 플러그인을 제공해 원본 `.tsx`/`.jsx` 파일을 수정하지 않고 메모리 변환 단계에서 JSX 여는 태그(Fragment 제외)에 `data-source="<relPath>:<line>:<column>"` 속성을 자동 주입한다.
- 브라우저 인스펙터가 `el.closest('[data-source]')`를 1순위로 읽고 미존재 시 기존 React Fiber/Source Map 경로로 폴백하게 한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 신규 Vite 플러그인 패키지 또는 모듈(`packages/`), `@csspicker/extension`(`packages/extension/lib/fiber/resolve-react-target.ts:20-80` 및 pick 파이프라인), `@csspicker/daemon`(`packages/daemon/src/pipeline/change-pipeline.ts:46-50,97-98`).

## 제약 (Constraints)
- 원본 소스 파일은 무수정이며 프로덕션 빌드(`vite build`)에서는 플러그인이 동작하지 않아야 한다(`apply: 'serve'`).
- `Fragment`/`React.Fragment`/`<>`처럼 실제 DOM 노드가 없는 태그는 주입에서 제외한다.
- `packages/shared`는 `zod` 외 런타임 의존성 금지, `packages/extension`은 Node 내장 모듈 import 금지 규칙을 준수한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고, `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 제안 중 CSSPicker 미구현 항목 전체를 분해해 intent로 등록한다. 현행 확장 로드·데몬 수동 실행·페어링·수동 MCP 호출 등 다단계 절차가 사용성을 크게 떨어뜨리므로("사용성이 너무 불편해.. 사용하기 쉽게"), 설치·설정·적용 과정을 최소화해 누구나 즉시 쓸 수 있는 단순한 사용성(Zero-Config)을 최우선 목표로 한다. (출처: 대화 요청) (공통 — INT-20261215-140844)
- D-01: 기존 CSSPicker 구현(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)은 이미 완료된 기반이므로 재구현하지 않고 미구현 4개 영역만 신규 intent로 분해한다 — 근거: 완료된 기반 기능 중복 구현 방지 및 미구현 영역 집중 / 폐기 대안: 기존 기능 포함 단일 초대형 intent 작성 또는 `<script src>` 단일 항목만 우선 등록. (공통 — INT-20261215-140844)
- D-02: 분해 — 그룹 2/4: 빌드 타임 data-source Vite 플러그인 및 1순위 소스 매핑 분리, 근거: ① 독립 결과·② 단독 완료 가능·③ 영향 경계 분리·④ 선후 의존 없음·⑤ AC 독립 검증 가능 / 폐기 대안: DOM 이동 또는 npx 래퍼와 단일 intent로 묶음.
- 참조: `packages/extension/lib/fiber/resolve-react-target.ts:20-80` 현행 React Fiber 소스 위치 해석
- 참조: `packages/daemon/src/sourcemap/sourcemap-resolver.ts:1-60` 현행 Source Map 역매핑
- 참조: `packages/daemon/src/pipeline/change-pipeline.ts:46-50,97-98` 데몬 파이프라인·앵커 검증
- 범위 밖·전제: Dev Server 자동 래핑(`npx` Zero-Config)은 그룹 4 범위이며, 본 intent는 플러그인 자체와 브라우저 1순위 `data-source` 조회·폴백 연동에 집중한다.
- 환경·재현: CSSPicker pnpm 모노레포(`packages/shared`, `packages/daemon`, `packages/mcp-server`, `packages/extension`), NodeNext ESM, `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존, 데몬 `127.0.0.1` 고정 바인딩. (공통 — INT-20261215-140844)
- 인계 지시: specplan 작성 시 `@babel/parser`·`@babel/traverse`·`magic-string` 도입 시 `THIRD_PARTY_NOTICES.md` 고지 여부와 기존 `verify-invariants`/path traversal 방어(`relPath` 검증) 연동을 점검할 것.
- 관련 intent: INT-20261215-140844, INT-20261215-140846, INT-20261215-140847

## 미해결 질문 (Open questions)
- [x] 1차 플러그인 지원 범위를 Vite + React(`.tsx`/`.jsx`)로 한정할지, Babel/SWC·Vue/Svelte까지 1차에 포함할지? → 답변: 1차는 Vite + React(.tsx/.jsx)로 한정 (2026-12-15)

## 작업 (Tasks)
- [x] T-01 [P2] 공유 계약 문서(spec §6.1.1) 선행 갱신 및 `@csspicker/shared` `SourceResolutionSchema` 확장 (FR-05) (2026-12-15)
- [x] T-02 [P2] `@csspicker/vite-plugin` 패키지 스캐폴딩 및 JSX `data-source` 변환·경로 방어 구현 (FR-01~FR-04) (depends: T-01) (2026-12-15)
- [x] T-03 [P2] `@csspicker/extension` 1순위 `data-source` 해석 및 React Fiber 폴백 연동 (FR-06, FR-07) (depends: T-01) (2026-12-15)
- [x] T-04 [P2] `@csspicker/daemon` 파이프라인 연동 및 경로 방어 회귀 테스트 (FR-08) (depends: T-01) (2026-12-15)
- [x] T-05 [P2] 거버넌스·라이선스·불변량 동기화(`THIRD_PARTY_NOTICES.md`, `.oxlintrc.json`, `verify-invariants.mjs`) (FR-09) (depends: T-02) (2026-12-15)
- [x] T-06 [P2] 전체 모노레포 통합 검증(`lint`/`format`/`typecheck`/`test`/`build`) 및 2-pass 정합성 리뷰 (depends: T-03, T-04, T-05) (2026-12-15)

## 결과
- 완료일: 2026-12-15
- `@csspicker/shared` `SourceResolutionSchema` `'dataSource'`·`isSafeRelativeSourcePath` 추가(`INT-20261204-014556` §6.1.1 선행 갱신), 신규 `@csspicker/vite-plugin`(`apply: 'serve'`, `enforce: 'pre'`) 구현, `@csspicker/extension` `el.closest('[data-source]')` 1순위 조회·Fiber 폴백, `@csspicker/daemon` 회귀 테스트 및 거버넌스 동기화 완료.
- 전체 모노레포 검증(`oxlint`·`lint:invariants` 16/16·`format:check` 444 files·`typecheck` 5/5·`test` 186 files/1,540 tests·`build` 5/5·Playwright Chromium Vite 8.4.1+React 19.3.1 DOM 7/7) 및 정합성 게이트 `필수(하드)` 2-pass(Pass 1 `PASS_WITH_NOTES` + Pass 2 `PASS`) 통과.
- 상세: [result.md](result.md)
