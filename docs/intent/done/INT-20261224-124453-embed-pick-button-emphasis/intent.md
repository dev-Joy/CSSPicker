---
id: INT-20261224-124453
title: PickToolbar 'Pick 시작' 버튼 주 동작 강조
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-24
updated_at: 2026-12-24T12:49:47+09:00
---

# Intent: PickToolbar 'Pick 시작' 버튼 주 동작 강조

## 문제 (Problem)
- 'Pick 시작'은 가장 먼저 눌러야 하는 핵심 동작인데, 비활성 상태가 흰 배경+연한 테두리(`sky-outline` → `outline` variant)라 버튼으로 인지되지 않는다.
- 영향: embed 패널 사용자(첫 사용 진입점).

## 제안 결과 (Proposed outcome)
- 비활성 시: sky 채움 버튼 + 조준선 아이콘.
- 활성 시: ring 강조 + '선택 중' 점멸 인디케이터.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자(Pick 첫 진입).
- 모듈: `@csspicker/embed` — `packages/embed/components/PickToolbar.tsx`(Pick 토글), 참조 `packages/embed/components/ui/ToggleButton.tsx`·`packages/embed/components/ui/Button.tsx`.

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정(INT-20261224-124452와 동일).
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- 접근성: 모션 최소화 설정(prefers-reduced-motion) 고려(미확정 가정).
- 아이콘: 신규 아이콘 라이브러리 도입 시 루트 `THIRD_PARTY_NOTICES.md` 고지 필요(인라인 SVG면 불필요).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." (출처: 대화 요청) (공통 — INT-20261224-124452)
- D-01: 범위 — 공통 버튼 어포던스(INT-20261224-124452)·Pick 강조(INT-20261224-124453)·패널 시각 위계/입력 경계(INT-20261224-124920) 3개 intent로 분리 수행, 디자인 토큰 전면 개편만 제외 — 근거: 사용자 범위 확장 지시(2026-12-24, 최초 grill_me 선택 '공통 컴포넌트+주요 동작'을 확장) / 폐기 대안: 버튼 한정 범위(최초 결정), 디자인 토큰 전면 개편 (공통 — INT-20261224-124452)
- D-02: 진행 방식 — intent 등록만, 구현은 추후 — 근거: 공통 Button 변경이 전 패널·기존 테스트에 파급되어 intent→spec/plan 경유가 안전 / 폐기 대안: intent 파이프라인 즉시 실행, INBOX 캡처만 (grill_me 2026-12-24 사용자 선택) (공통 — INT-20261224-124452)
- D-03: Pick 강조 방식 — 채운 버튼+아이콘+켜짐 표시 — 근거: 꺼진 상태를 채움 버튼으로 바꿔 클릭 가능성을 즉시 인지, 켜진 상태는 링·점멸로 '선택 중' 구분 / 폐기 대안: outline 유지·테두리만 진하게(sky-500 2px), 전폭 대형 버튼(높이 40px) (grill_me 2026-12-24 사용자 선택)
- D-04: 분해 — 그룹 2/3: Pick 강조 원자 단독 분리, 근거: ①독립 결과 ③영향 경계(PickToolbar.tsx vs Button.tsx·ToggleButton.tsx) ④의존 0 ⑤독립 검증 가능 / 폐기 대안: 공통 버튼 어포던스와 1개 intent로 묶음
- 참조: `packages/embed/components/PickToolbar.tsx:40` `<ToggleButton pressed={active} tone="sky-outline" size="md" ...>`(tone은 `:42`), 라벨 `{active ? 'Pick 끄기' : 'Pick 시작'}`(`:48`)
- 참조: `packages/embed/components/ui/ToggleButton.tsx:3` `TOGGLE_TONES` — `'sky-outline': { active: 'sky', inactive: 'outline' }`(`:7`)
- 참조: `packages/embed/components/ui/Button.tsx:14` `sky: 'bg-sky-600 text-white'`
- 참조: `packages/embed/components/PickToolbar.tsx:51` DOM 이동 토글(같은 `tone="sky-outline"`, `:53`)은 강조 대상 아님 — Pick만 주 동작
- 범위 밖·전제: DOM 이동·Undo/Redo 버튼 스타일 변경, 패널 레이아웃, 패널 시각 위계·입력 경계(신규 intent INT-20261224-124920에서 다룸)
- 환경·재현: embed 패널 PickToolbar 비활성 상태에서 'Pick 시작'이 흰 배경+border-slate-300 outline으로 표시됨
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성 필요(Spec/Plan Gate 선행).
- 관련 intent: INT-20261224-124452, INT-20261224-124920

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `styles.css`에 `.cp-pick`·`.cp-live`·`@keyframes cp-live` CSS와 `container` 유틸리티 제외 선언 추가 (plan Step 1) (2026-12-24)
- [x] T-02 [P2] `PickToolbar.tsx` Pick 버튼을 채움 `Button`+조준선 SVG로 교체하고 활성 시 '선택 중' 표시 추가 (plan Step 2) (depends: T-01) (2026-12-24)
- [x] T-03 [P2] `PickToolbar.test.tsx`에 강조·아이콘·'선택 중' 단위 테스트 1건 추가 (plan Step 3) (depends: T-02) (2026-12-24)
- [x] T-04 [P2] 두 호스트·모션 최소화·320px 폭 브라우저 확인과 `ui-shadcn` E2E 실행 (plan Step 4) (depends: T-01, T-02, T-03) (2026-12-24)
- [x] T-05 [P2] plan §4 전체 명령 실행과 코드 변경 파일 3개 범위 확인 (plan Step 5) (depends: T-04) (2026-12-24)

## 결과
- 완료일: 2026-12-24. 'Pick 시작'을 sky 채움+조준선 아이콘으로 강조하고, 활성 시 ring과 '선택 중' 점멸 표시를 추가했다(AC-1~AC-9 충족, 정합성 `PASS_WITH_NOTES`).
- 상세: [result.md](result.md)
