---
id: INT-20261224-124920
title: embed 패널 시각 위계·입력 요소 경계 개선
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T12:49:20+09:00
---

# Intent: embed 패널 시각 위계·입력 요소 경계 개선

## 문제 (Problem)
- 버튼 외 패널 UI도 불친절하다. 패널·섹션 경계선이 거의 안 보이고, 입력 요소 경계·포커스가 약하며, 섹션 제목 위계·간격이 정리되지 않아 시선 흐름이 불분명하고, 안내 힌트 문구가 작은 회색 글씨라 잘 안 읽힌다.
- 영향: CSS 비전문가를 포함한 embed 패널 전체 사용자.

## 제안 결과 (Proposed outcome)
- ① `Panel` 테두리 대비 강화 — 경계선이 흰 배경에서 식별 가능하다.
- ② `Input`/`Select`/`Textarea` 테두리·focus-visible 상태 강화.
- ③ 섹션 제목 크기·굵기 위계와 섹션 간 간격 정리.
- ④ 상태 안내 힌트 문구 가독성 개선.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 전체 사용자(CSS 비전문가 포함).
- 모듈: `@csspicker/embed` — `packages/embed/components/ui/Panel.tsx`, `packages/embed/components/ui/Input.tsx`, `packages/embed/components/ui/Select.tsx`, `packages/embed/components/ui/Textarea.tsx`, 섹션 제목·간격을 가진 패널 컴포넌트, `packages/embed/components/PickToolbar.tsx`(힌트 문구).

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 디자인 토큰 전면 개편 제외.
- 공통 버튼(INT-20261224-124452)·Pick 강조(INT-20261224-124453) 범위와 중복 수정 금지.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- 신규 외부 라이브러리 도입 시 루트 `THIRD_PARTY_NOTICES.md`에 라이선스 고지.
- 가정: 섹션 제목·간격 정리 대상 컴포넌트 목록은 미조사 — spec 단계에서 대상 컴포넌트 조사 필요.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." (출처: 대화 요청) (공통 — INT-20261224-124452)
- D-01: 범위 — 공통 버튼 어포던스(INT-20261224-124452)·Pick 강조(INT-20261224-124453)·패널 시각 위계/입력 경계(INT-20261224-124920) 3개 intent로 분리 수행, 디자인 토큰 전면 개편만 제외 — 근거: 사용자 범위 확장 지시(2026-12-24, 최초 grill_me 선택 '공통 컴포넌트+주요 동작'을 확장) / 폐기 대안: 버튼 한정 범위(최초 결정), 디자인 토큰 전면 개편 (공통 — INT-20261224-124452)
- D-02: 진행 방식 — intent 등록만, 구현은 추후 — 근거: 공통 Button 변경이 전 패널·기존 테스트에 파급되어 intent→spec/plan 경유가 안전 / 폐기 대안: intent 파이프라인 즉시 실행, INBOX 캡처만 (grill_me 2026-12-24 사용자 선택) (공통 — INT-20261224-124452)
- D-03: 분해 — 그룹 3/3: 패널 시각 위계·입력 경계 원자 단독 분리, 근거: ①독립 결과 ③영향 경계(Panel/Input/Select/Textarea·섹션 컴포넌트 vs Button/ToggleButton/PickToolbar) ④의존 0 ⑤독립 검증, 사용자 지시(2026-12-24 범위 확장) / 폐기 대안: INT-20261224-124452에 병합
- 참조: `packages/embed/components/ui/Panel.tsx:7` `default: 'border border-slate-200',`
- 참조: `packages/embed/components/ui/Panel.tsx:8` `muted: 'border border-slate-200 bg-slate-50',`
- 참조: `packages/embed/components/ui/Input.tsx:4` `const BASE =` — 입력 공통 스타일(`:5` `'rounded border border-slate-300 bg-white text-slate-700 disabled:cursor-not-allowed disabled:opacity-40'`, focus 클래스 없음)
- 참조: `packages/embed/components/ui/Select.tsx`, `packages/embed/components/ui/Textarea.tsx` — Input과 BASE 공유 구조
- 참조: `packages/embed/components/PickToolbar.tsx:31` `const hint = active` — 상태 안내 문구, 렌더 `:85` `<span className="block text-xs text-slate-400">{hint}</span>`
- 범위 밖·전제: 버튼 스타일(INT-20261224-124452), Pick 버튼 강조(INT-20261224-124453), 디자인 토큰 전면 개편, 기능·레이아웃 구조 변경
- 환경·재현: embed 패널에서 Panel default 테두리(`border-slate-200`)가 흰 배경에서 거의 식별되지 않음
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성 필요(Spec/Plan Gate 선행). spec 단계에서 섹션 제목·간격 대상 컴포넌트 조사 필요(가정).
- 관련 intent: INT-20261224-124452, INT-20261224-124453

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 변경 전 기준값 기록 — 번들 크기, 미등록·등록 호스트의 패널·입력·`Button` 계산 스타일 (plan Step 1) (2026-12-25)
- [x] T-02 [P2] 테두리 보정과 입력 요소 — `styles.css`, `FIELD_BASE` 신규, 입력 3종·`Panel` 테두리·포커스, 테스트 단언 갱신 (plan Step 2) (depends: T-01) (2026-12-25)
- [x] T-03 [P2] 섹션 제목 위계·간격·`PickToolbar` 힌트 가독성 정리 (plan Step 3) (depends: T-02) (2026-12-25)
- [x] T-04 [P2] 두 호스트 브라우저 실측으로 AC-1~AC-6·AC-9 확인 (plan Step 4) (depends: T-01, T-02, T-03) (2026-12-25)
- [x] T-05 [P2] plan §4 전체 명령 재실행, 코드 변경 파일 18개 범위 확인, 임시 파일 삭제 (plan Step 5) (depends: T-04) (2026-12-25)

## 결과
- 완료일: 2026-12-25. Tailwind가 없는 페이지에서도 Panel·입력 테두리가 보이게 하고, 입력 포커스·제목 위계·간격·Pick 힌트를 개선했다(번들 `565,211B`, AC-1~AC-9 충족, 정합성 `PASS_WITH_NOTES`).
- 상세: [result.md](result.md)
