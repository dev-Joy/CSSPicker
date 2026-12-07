---
id: INT-20261206-190005
title: Next Webpack 인라인 eval 소스맵 자동 역매핑 및 RSC 서버 원본 라인 좌표 역매핑
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: Next Webpack 인라인 eval 소스맵 자동 역매핑 및 RSC 서버 원본 라인 좌표 역매핑

## 문제 (Problem)
- Next Webpack 인라인 eval 소스맵 자동 역매핑과 RSC 서버 원본 라인 좌표 역매핑이 지원되지 않는다(`INT-20261204-120552` F-1 잔여 후속 범위).
- 영향: Next.js(Webpack·RSC) 프로젝트에서 CSSPicker로 소스 위치를 역매핑하는 사용자·에이전트.

## 제안 결과 (Proposed outcome)
- Next Webpack 인라인 eval 소스맵이 자동 역매핑되고, RSC 서버 컴포넌트의 원본 라인 좌표가 역매핑된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Next.js(Webpack·RSC) 프로젝트 사용자, 반영 에이전트.
- 시스템: 데몬 소스맵 역매핑 경로(`packages/daemon`, 대상 파일은 착수 시 확인 — 코드 조사 없음), Fixture·E2E(INT-20261204-014558 X-14 연관).

## 제약 (Constraints)
- 공유 계약 변경 수반 시 AGENTS.md §4.2 순서 준수.
- 신규 외부 라이브러리 도입 시 `THIRD_PARTY_NOTICES.md` 고지(AGENTS.md §3).
- 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-184012] Next Webpack 인라인 eval 소스맵 자동 역매핑 및 RSC 서버 원본 라인 좌표 역매핑 지원(`INT-20261204-120552` F-1 잔여 후속 범위) — 출처: `docs/intent/done/` 검증(2026-12-06) / 관련: INT-20261204-120552 / 일부 처리: INT-20261204-014558(Next Webpack X-14 인라인 eval 소스맵 해소가 남은 작업에 포함, ## 배경 · 결정 · 참조·인계 지시) — RSC 서버 원본 라인 역매핑은 미포함" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-184012, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- D-02: Next Webpack 인라인 eval 소스맵 자동 역매핑 수정 소유를 본 intent로 확정(RSC 서버 원본 라인 역매핑과 함께 범위), INT-20261204-014558은 해소 후 `test.fail` 제거·E2E 확인만 소유 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), 014558에 수정 담당 부재 / 폐기 대안: 014558에서 처리 중으로 간주해 중복 착수 금지
- 참조: 관련 intent INT-20261204-120552(done — 역매핑 스파이크, F-1 잔여 후속 범위 출처)
- 참조: 관련 intent INT-20261204-014558 `intent.md` ## 배경 · 결정 · 참조(인계 지시) Next Webpack X-14 인라인 eval 소스맵 해소가 남은 작업에 포함(014558은 해소 후 `test.fail` 제거·E2E 확인만 소유, 수정 소유는 본 intent — D-02)
- 범위 밖·전제: INT-20261204-014558(## 배경 · 결정 · 참조·인계 지시)은 Next Webpack X-14 인라인 eval 소스맵 해소 후 기대 실패(`test.fail`) 제거·E2E 확인만 소유하고 수정 담당이 없으므로, Next Webpack 인라인 eval 소스맵 자동 역매핑 수정은 본 intent가 소유하며 RSC 서버 원본 라인 역매핑과 함께 범위다(D-02).
- 환경·재현: (해당 사항 없음) — 출처 `docs/intent/done/` 검증(2026-12-06), 재현 명령 미기록
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → Next Webpack 인라인 eval 소스맵 자동 역매핑·RSC 서버 원본 라인 역매핑 구현(D-02) → INT-20261204-014558에 X-14 `test.fail` 제거·E2E 확인 인계.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `next-eval-sourcemap-resolver` 구현(Next 15/16 eval·Webpack/Turbopack RSC 소스맵 역매핑·보안 경계·캐시) 및 단위 테스트 — plan Step 1, FR-01·FR-04·FR-05·NFR-01·NFR-02 (2026-12-07)
- [x] T-02 [P2] `change-pipeline` 2차 로컬 역매핑 연계·`componentChain`(`resolveChainNode`) 적용·`server.ts` DI 및 통합 테스트 — plan Step 2, FR-02·FR-06·NFR-01 (depends: T-01) (2026-12-07)
- [x] T-03 [P2] `packages/extension` `pickUserFrame`·`isUserLocation` RSC 서버 사용자 프레임 폴백 및 단위 테스트 — plan Step 3, FR-03 (2026-12-07)
- [x] T-04 [P2] `014556/spec.md` §6.6.2 좌표 획득 전략 표(Next Webpack·RSC 서버 행) 동기화 — plan Step 4, FR-07 (depends: T-01, T-02, T-03) (2026-12-07)
- [x] T-05 [P2] 전체 정적/타입/테스트 검증·2-pass 정합성 리뷰·`INT-20261204-014558` X-14 `test.fail` 제거 인계 — plan Step 5, AC-01~AC-08 (depends: T-01, T-02, T-03, T-04) (2026-12-07) — 014558 인계는 result.md 후속 인계로 기록 완료

## 결과
- 완료일: 2026-12-07 — Next Webpack eval·RSC 서버 소스맵 로컬 자동 역매핑 구현(`next-eval-sourcemap-resolver`·`change-pipeline` 2차 로컬 역매핑·extension 서버 프레임 폴백), 커밋 `edb2307`(v0.1.56).
- 검증: daemon 458·extension 676 pass, 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES. X-14 `test.fail` 제거는 INT-20261204-014558로 인계.
- 상세: [result.md](result.md)
