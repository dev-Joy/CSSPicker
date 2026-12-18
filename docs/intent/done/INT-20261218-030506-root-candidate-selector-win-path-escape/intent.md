---
id: INT-20261218-030506
title: project-root-candidates E2E 선택자 Windows 경로 무이스케이프로 Windows 네이티브 실패
status: done
priority: P2
created: 2026-12-18
updated: 2026-12-18
updated_at: 2026-12-18T16:05:32+09:00
---

# Intent: project-root-candidates E2E 선택자 Windows 경로 무이스케이프로 Windows 네이티브 실패

## 문제 (Problem)
- `e2e/tests/ui/project-root-candidates.spec.ts:128-129,138`이 CSS 속성 선택자 `[data-project-root-candidate="${stack.workspaceRoot}"]`에 경로를 이스케이프 없이 삽입해, Windows 네이티브에서 백슬래시(`\`)가 CSS 이스케이프로 해석되어 후보 요소를 찾지 못하고 실패한다.
- 제품 결함이 아닌 INT-20261217-182318 소관 신규 테스트의 결함으로, Windows 네이티브 E2E 잔여 16건 중 1건(원인 ④)을 차지한다.
- 영향: Windows 네이티브 E2E 회귀 검증(위양성 Fail).

## 제안 결과 (Proposed outcome)
- Windows 네이티브에서 `project-root-candidates.spec.ts`가 Pass하고 WSL·macOS 결과는 그대로 유지된다.
- 경로 값을 선택자에 넣을 때 OS 무관하게 안전한 방식(값 이스케이프 또는 속성 값 비교 기반 locator)을 사용한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Windows 네이티브 E2E를 실행하는 개발자.
- 시스템: `e2e/tests/ui/project-root-candidates.spec.ts`(테스트 코드만, 제품 코드 무변경).

## 제약 (Constraints)
- 제품 코드(`packages/*`)·공유 계약 변경 금지 — 테스트 코드만 수정.
- WSL 대조군 60/60 Pass 회귀 금지.
- INT-20261217-182318 문서(done)는 수정하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 모 intent INT-20261217-193005 재실측에서 분류된 잔여 원인 ④(신규 `project-root-candidates.spec.ts` CSS 속성 선택자 Windows 경로 무이스케이프)를 별도 후속 intent로 분리 (출처: 사용자 결정 D-B=B2, 2026-12-18, 대화 요청)
- D-01: 원인 ③(single-html)과 분리해 독립 intent로 등록 — 근거: ④는 테스트 결함(테스트 코드만 수정), ③은 제품 한계(R-04)로 성격·수정 경계·검증 방식이 다름 / 폐기 대안: ③④를 1건으로 묶음
- 참조: `e2e/tests/ui/project-root-candidates.spec.ts:128-129,138` `[data-project-root-candidate="${stack.workspaceRoot}"]` 선택자에 경로 원문 삽입
- 범위 밖·전제: 원인 ①②(fixture 상대경로·PowerShell 지연)는 INT-20261217-193005, 원인 ③(single-html)은 INT-20261218-030507 소관.
- 환경·재현: 2026-12-18, HEAD e875c38, Windows 네이티브 E2E 44 passed/16 failed(결정적), WSL 60/60 (공통 — INT-20261217-193005)
- 인계 지시: ① 실패 원인(백슬래시 CSS 이스케이프 해석) 재현 확인 → ② 수정 방식 결정(미해결 질문) → ③ `z_skill_intent_to_specplan`
- 관련 intent: 모 intent [INT-20261217-193005](../../done/INT-20261217-193005-win32-native-port-root-unresolved/intent.md), INT-20261218-030507, 원 테스트 도입 [INT-20261217-182318](../../done/INT-20261217-182318-project-root-auto-resolve-and-recovery/intent.md)

## 미해결 질문 (Open questions)
- [x] 수정 방식: 선택자 값 이스케이프(`CSS.escape` 상당 헬퍼) vs 속성 값 필터 기반 locator(`locator(CANDIDATE).filter(...)`/`getAttribute` 비교) 중 무엇을 표준으로 할지? 동일 패턴의 다른 E2E 스펙 존재 여부 점검 포함 여부? → 답변: 선택자 값 이스케이프(CSS.escape 상당 헬퍼)를 표준으로 하고, 다른 E2E 스펙의 동일 패턴(경로 등 백슬래시 포함 값을 CSS 속성 선택자에 직접 삽입)도 점검·보정 범위에 포함 (2026-12-18)

## 작업 (Tasks)
- [x] T-01 [P2] Windows 네이티브 실패 재현·원인 확인
- [x] T-02 [P2] 선택자 수정(테스트 코드만) (depends: T-01)
- [x] T-03 [P2] Windows 네이티브 해당 스펙 Pass·WSL 60/60 회귀 없음 확인 (depends: T-02)

## 결과
- 완료일: 2026-12-18 — `e2e/support/selector.ts` `escapeCssAttrValue`(`\`·`"` 이스케이프)를 `project-root-candidates.spec.ts` 선택자 4곳에 적용(테스트 코드만, `packages/**` 변경 0건), Windows 네이티브 ui-shadcn 15/15·WSL 60 passed.
- 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`(비차단 NOTE 3건); 후속: dom-move·symlink Windows 플레이크 관찰, single-html은 INT-20261218-030507.
- 상세: [result.md](result.md)
