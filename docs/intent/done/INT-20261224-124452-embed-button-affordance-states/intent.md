---
id: INT-20261224-124452
title: embed 공통 버튼 어포던스(hover·focus·경계선) 개선
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-24
updated_at: 2026-12-24T12:49:47+09:00
---

# Intent: embed 공통 버튼 어포던스(hover·focus·경계선) 개선

## 문제 (Problem)
- embed 패널의 버튼이 클릭 가능한 요소로 인지되지 않는다. 경계선이 안 보이고 hover/focus 피드백이 없다.
- 영향: CSS 비전문가를 포함한 embed 패널 전체 사용자.

## 제안 결과 (Proposed outcome)
- 공통 `Button`/`ToggleButton`에 hover·focus-visible·active 상태, secondary 변형의 테두리(경계선), 은은한 그림자를 추가해 클릭 가능 요소임을 명확히 한다.
- 공통 컴포넌트 수정으로 전 패널에 자동 반영된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 전체 사용자(CSS 비전문가 포함).
- 모듈: `@csspicker/embed` — `packages/embed/components/ui/Button.tsx`, `packages/embed/components/ui/ToggleButton.tsx`(이를 사용하는 전 패널에 파급).
- 테스트: `packages/embed/components/ui/Button.test.tsx`, `packages/embed/components/ui/ToggleButton.test.tsx` 갱신 필요.

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 패널 레이아웃 구조·디자인 토큰 전면 개편 제외(패널 시각 위계·입력 경계는 INT-20261224-124920에서 다룸).
- disabled 상태 기존 동작(`disabled:cursor-not-allowed`·`disabled:opacity-40`) 유지.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- 신규 외부 라이브러리 도입 시 루트 `THIRD_PARTY_NOTICES.md`에 라이선스 고지.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." (출처: 대화 요청)
- D-01: 범위 — 공통 버튼 어포던스(INT-20261224-124452)·Pick 강조(INT-20261224-124453)·패널 시각 위계/입력 경계(INT-20261224-124920) 3개 intent로 분리 수행, 디자인 토큰 전면 개편만 제외 — 근거: 사용자 범위 확장 지시(2026-12-24, 최초 grill_me 선택 '공통 컴포넌트+주요 동작'을 확장) / 폐기 대안: 버튼 한정 범위(최초 결정), 디자인 토큰 전면 개편
- D-02: 진행 방식 — intent 등록만, 구현은 추후 — 근거: 공통 Button 변경이 전 패널·기존 테스트에 파급되어 intent→spec/plan 경유가 안전 / 폐기 대안: intent 파이프라인 즉시 실행, INBOX 캡처만 (grill_me 2026-12-24 사용자 선택)
- D-03: 분해 — 그룹 1/3: 공통 버튼 어포던스 원자 단독 분리, 근거: ①독립 결과 ③영향 경계(Button.tsx·ToggleButton.tsx vs PickToolbar.tsx) ④의존 0 ⑤독립 검증 가능 / 폐기 대안: Pick 강조와 1개 intent로 묶음
- 참조: `packages/embed/components/ui/Button.tsx:4` `const BASE = 'transition-colors disabled:cursor-not-allowed disabled:opacity-40';` — hover·focus-visible 클래스 없음
- 참조: `packages/embed/components/ui/Button.tsx:8` `secondary: 'bg-slate-100 text-slate-700'` — 테두리 없음
- 참조: `packages/embed/components/ui/Button.tsx:9` `outline: 'border border-slate-300 bg-white text-slate-700'`
- 참조: `packages/embed/components/ui/ToggleButton.tsx:3` `TOGGLE_TONES` — pressed→active/inactive variant 매핑
- 참조: `packages/embed/components/ui/Button.test.tsx`, `packages/embed/components/ui/ToggleButton.test.tsx` — 클래스 변경 시 갱신 필요
- 범위 밖·전제: 섹션 카드 경계·구분선·제목 위계·간격 정리(패널 전체 시각 위계)는 신규 intent INT-20261224-124920에서 다룸, 디자인 토큰 전면 개편
- 환경·재현: embed 패널에서 secondary/outline 버튼에 마우스 hover·키보드 Tab 포커스 시 시각 변화 없음(`Button.tsx:4` BASE에 hover/focus 클래스 부재)
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성 필요(Spec/Plan Gate 선행).
- 관련 intent: INT-20261224-124453, INT-20261224-124920

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 변경 전 기준값 기록 — 번들 크기, 미등록·등록 호스트의 테두리·outline 계산 스타일 (plan Step 1) (2026-12-24)
- [x] T-02 [P2] `Button.tsx` 클래스와 `styles.css` `.cp-btn` CSS 추가 (plan Step 2) (depends: T-01) (2026-12-24)
- [x] T-03 [P2] `Button.test.tsx`·`ToggleButton.test.tsx` 단언 보강 (plan Step 3) (depends: T-02) (2026-12-24)
- [x] T-04 [P2] 두 호스트 브라우저 실측과 hover·active 오버레이 값 확정 (plan Step 4) (depends: T-01, T-02, T-03) (2026-12-24)
- [x] T-05 [P2] 전체 명령 재실행·변경 파일 범위 확인·임시 파일 삭제 (plan Step 5) (depends: T-04) (2026-12-24) — 임시 파일은 미삭제(저장소 밖 측정 파일을 사용자 확인용으로 보존), `pnpm format:check`는 이번 변경과 무관한 기존 11개 파일로 exit 1

## 결과
- 완료일: 2026-12-24 — 공통 `Button`에 `cp-btn` CSS를 추가해 Tailwind 없는 호스트에서도 테두리·그림자·hover·active·포커스가 보인다(AC-1~AC-9 충족).
- embed test 1,185건·e2e `ui-shadcn` 24/24 통과, 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`.
- 상세: [result.md](result.md)
