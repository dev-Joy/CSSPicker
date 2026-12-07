---
id: INT-20261207-165903
title: styleRequest 비가시 문자 정제 범위 확대
status: done
priority: P2
created: 2026-12-07
updated: 2026-12-07
updated_at: 2026-12-07T16:59:03+09:00
---

# Intent: styleRequest 비가시 문자 정제 범위 확대

## 문제 (Problem)
- `INT-20261206-005538` spec의 제어문자 정제 집합 밖 비가시 문자(U+3164·U+115F·U+FFA0·U+2800·U+034F·U+FE0F·U+FFF9, variation selector 등)만으로 구성된 `styleRequest`가 정제를 통과해 사실상 빈 요청이 전송될 수 있다.
- 결과적으로 전송 불변식(`changes`·`rawCss`·`styleRequest` 중 ≥1)이 형식적으로는 충족되지만 소비자에게는 반영할 내용이 없는 항목이 전달된다.

## 제안 결과 (Proposed outcome)
- `normalizeStyleRequest`의 정제 집합이 확장되어 비가시 문자만으로 된 입력이 `undefined`(미입력 취급)로 정규화된다.
- 공유 계약 문서(`014556` spec §6.1.6)와 단위 테스트가 같은 집합을 기술해 계약·구현·테스트가 일치한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 자연어 스타일 요청(`styleRequest`) 입력자, 해당 항목을 소비하는 에이전트/MCP 클라이언트.
- 시스템: `packages/shared`(정제 함수·스키마), `packages/daemon`(저장 전 정제), `packages/extension`(`draftInputOf` 정제) 및 계약 문서.

## 제약 (Constraints)
- 공유 계약 변경이므로 `AGENTS.md §4.2` 순서를 따른다 — `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영한다.
- Unicode 정규화(NFKC) 적용 유지 여부는 spec 단계에서 결정한다(본 intent에서 확정하지 않는다).
- extension·daemon 이중 방어 구조를 유지하고, 정제는 zod 외 런타임 의존성 없이 수행한다.
- 소스 코드는 본 intent의 착수 게이트 통과 후에만 수정한다(현재 단계는 문서 등록만).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 제어문자 정제 집합 밖 비가시 문자만으로 구성된 `styleRequest`가 빈 요청으로 전송되지 않도록 정제 범위를 확장하고 계약 문서·테스트를 동반 갱신한다. (출처: `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:42` 「잔여 리스크 및 후속」 ②, 사용자 요청 2026-12-07)
- D-01: 정제 집합 확장은 `014556` spec §6.1.6 선갱신 → `packages/shared` 반영 → extension·daemon·테스트 정합화 순서로 진행한다 — 근거: `AGENTS.md §4.2` 공유 계약 변경 순서 / 폐기 대안: 패키지 선수정 후 문서 후행(계약 SSOT 위반).
- 참조: `packages/shared/src/normalize/style-request.ts:3-5` 현행 `STYLE_REQUEST_DISALLOWED_CHARS_RE`(C0 일부·DEL·C1·`U+00AD`·`U+061C`·`U+180E`·`U+200B–U+200F`·BiDi·`U+2060–U+206F`·`U+FEFF`·Unicode Tag) — 문제의 비가시 문자는 이 집합에 없다.
- 참조: `packages/shared/src/normalize/style-request.ts:7-15` `sanitizeStyleRequest`(제거) → `normalizeStyleRequest`(제거 후 trim, 빈 값이면 `undefined`).
- 참조: `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/spec.md` §5 NFR-5(정제 집합 정의)·§7 E-2(제어문자만 입력 시 미입력 취급).
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.6 `PendingChange`(단일 버전 통합) — 선갱신 대상 계약 섹션.
- 범위 밖·전제: `note`·`rawCss` 정제 정책 변경, 표시 계층 `summaryOf` `slice(0,40)` 서로게이트 분할(005538 잔여 리스크 ③)은 범위 밖. NFKC 적용 여부는 미확정 전제로 남긴다.
- 환경·재현: `packages/shared` 정제 함수는 순수 함수이므로 Node/vitest 단위 테스트로 재현 가능. 재현 입력 예: `"\u3164"`, `"\u115F\uFFA0"`, `"\u2800"`, `"\u034F"`, `"\uFE0F"`, `"\uFFF9"` 단독/조합 → 현행은 trim 후 비어있지 않아 통과.
- 인계 지시: 착수 시 `014556` spec §6.1.6 정제 집합을 먼저 갱신하고, 확정된 집합을 `style-request.ts` 정규식 주석과 동일 문구로 맞춘 뒤 단위 테스트(비가시 문자 단독 → `undefined`)를 추가한다.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] `014556` spec §6.1.6에 확장 정제 집합(비가시 문자·variation selector·NFKC 적용 여부 결정 포함) 선갱신
- [x] T-02 [P1] `packages/shared/src/normalize/style-request.ts` 정제 집합 확장 및 비가시 문자 단독 입력 회귀 테스트 추가
- [x] T-03 [P2] extension `draftInputOf`·daemon 저장 전 정제 경로와 `005538` spec NFR-5/AC 문구 정합화

## 결과
- 완료일: 2026-12-07 — `STYLE_REQUEST_DISALLOWED_CHARS_RE`에 D4 비가시 문자·variation selector 추가, `014556` §6.1.6 D-06④·`005538` NFR-5/AC-1 동기화, shared·daemon·extension 회귀 테스트 보강(커밋 `c7940b1`, version 0.1.48). `typecheck`·`test`·`build`·`format:check` Exit 0, `lint` exit 1은 `verify-docs` 기존 결함(r4=13·draft=18), E2E 신규 회귀 0, 게이트 `필수(하드)` 2-pass `PASS_WITH_NOTES`.
- 잔여: 문서 선갱신 순서 이력 미증명·`verify-docs` 기존 결함·`U+FFFA`/`U+FFFB` 미정제 등 후속 — result.md 참조.
- 상세: [result.md](result.md)
