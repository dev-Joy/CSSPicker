---
id: INT-20261224-130819
title: 사용자 노출 용어·첫 사용 안내 문구 정리
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T13:10:43+09:00
---

# Intent: 사용자 노출 용어·첫 사용 안내 문구 정리

## 문제 (Problem)
- 라벨에 영문·개발 용어가 섞여(약 25개) CSS 비전문가가 의미를 알기 어렵고, 데몬 실행 안내 명령이 화면마다 달라 첫 사용자가 혼란을 겪는다.
- 영향: embed 패널 사용자 전체(특히 CSS 비전문가·첫 사용자).

## 제안 결과 (Proposed outcome)
- ① 핵심 용어가 한국어 쉬운 말로 통일되고 용어집 1곳에서 관리된다.
- ② 같은 개념은 단일 표현으로 표시된다(프리뷰/미리보기).
- ③ 코드 식별자·내부 기술 용어가 노출되지 않는다(또는 쉬운 말이 병기된다).
- ④ 데몬 실행 안내 명령이 1개로 통일된다.
- ⑤ 빈 패널 첫 사용 안내가 단계형(연결 → 요소 선택 → 수정 → 전송)으로 표시된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자(CSS 비전문가 포함).
- 모듈: `@csspicker/embed` — `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/components/PickToolbar.tsx`, `packages/embed/components/QueueItemRow.tsx`, `packages/embed/components/BatchQueue.tsx`, `packages/embed/components/EditPanel.tsx`, `packages/embed/components/RawCssInput.tsx`, `packages/embed/components/HoverPinToggle.tsx`, `packages/embed/components/PreviewEmulationToggle.tsx`, `packages/embed/components/ConnectionStatus.tsx`.

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- embed는 Node 내장 모듈 import 금지(AGENTS.md §4.1).
- 가정: 기존 테스트의 라벨 문자열 단언 갱신이 필요할 수 있다.
- 가정: 용어집 위치·형식(상수 모듈 등)은 spec 단계에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "5개 영역 조사해서 intent 등록해줘"(용어·첫 사용 안내·오류 메시지·접근성·패널 크기 대응) (출처: 대화 요청)
- D-01: 범위 — 5개 영역 조사(zAgent-researcher) 결과 문제 확인분을 4개 intent로 등록(용어+첫 사용 안내 통합), embed에 마운트되지 않는 PairingBanner·AgentRunStatus(`packages/embed/embed/styles.css`에서 `@source not` 제외, import 자기 파일뿐) 관련 문제는 제외, 디자인 토큰 전면 개편·레이아웃 구조 변경 제외 — 근거: 사용자 지시 2026-12-24 + zAgent-researcher 조사 / 폐기 대안: 5개 영역 각 1 intent(용어와 첫 사용 안내 문구가 같은 라벨·같은 용어집을 공유해 결합)
- D-02: 진행 방식 — intent 등록만, 구현은 추후(spec/plan 선행) — 근거: 사용자 지시(intent 등록만) / 폐기 대안: 즉시 구현
- D-03: 분해 — 그룹 1/4: 사용자 노출 용어·첫 사용 안내 문구 원자 단독 분리, 근거: ①독립 결과 ③영향 경계 ④의존 0 ⑤독립 검증 / 폐기 대안: 단일 intent로 묶음
- 참조: `packages/embed/components/PickToolbar.tsx:48` `{active ? 'Pick 끄기' : 'Pick 시작'}`, `:59` `{moveActive ? '이동 끄기' : 'DOM 이동'}`, `:35` `'DOM에서 요소를 선택합니다'`
- 참조: `packages/embed/components/PickToolbar.tsx:70`·`:81` 버튼 텍스트 `Undo`/`Redo`(aria-label만 한국어 `:67` `"DOM 이동 실행 취소"`·`:78` `"DOM 이동 다시 실행"`)
- 참조: `packages/embed/components/QueueItemRow.tsx:312` 버튼 텍스트 `Undo`(aria-label 없음)
- 참조: `packages/embed/components/BatchQueue.tsx:116` `전체 Reset`
- 참조: `packages/embed/components/EditPanel.tsx:194` `<span>상태(pseudoState)</span>`
- 참조: `packages/embed/components/RawCssInput.tsx:7` `'조건부 스타일은 pseudoState·viewportWidth·colorScheme 컨텍스트로 지정하세요'`
- 참조: `packages/embed/components/HoverPinToggle.tsx:59` `aria-label="hover 고정"`, `:72` `{active ? 'hover 고정 해제' : 'hover 고정'}`, `:99` `JS hover 미재현 시 debugger 옵션 사용`
- 참조: `packages/embed/components/EditPanel.tsx:259` `aria-label="프리뷰"`·`:263` `<span>프리뷰</span>` vs `packages/embed/components/PreviewEmulationToggle.tsx:58` `aria-label="미리보기 배경"`("미리보기" 표현)
- 참조: `packages/embed/embed/InspectorPanel.tsx:859` `React Fiber를 찾지 못했습니다 — 컴포넌트 편집을 사용할 수 없습니다. Raw CSS만`…
- 참조: `packages/embed/components/PreviewEmulationToggle.tsx:20` `'스크립트 삽입 모드에서는 브라우저 확장 CDP 기능을 사용할 수 없습니다'`
- 참조: `packages/embed/components/QueueItemRow.tsx:41` `` `[이동] ${item.domMove.movedSelector} → ${item.domMove.referenceSelector} ${posLabel} (${item.domMove.fromIndex}→${item.domMove.toIndex})` ``
- 참조: 첫 사용 `packages/embed/embed/InspectorPanel.tsx:851` `Pick을 시작해 페이지에서 수정할 요소를 선택하세요.`
- 참조: 데몬 안내 `packages/embed/embed/InspectorPanel.tsx:816` ``데몬에 연결되지 않았습니다. CSSPicker 폴더에서 `pnpm daemon`을 실행하면 자동으로 다시``…
- 참조: 데몬 안내 `packages/embed/components/ConnectionStatus.tsx:49` `'csspicker-daemon을 실행하세요'`, `:23` `'pnpm --filter @csspicker/daemon pair 로 다시 연결하세요'`, `:41` `'포트 프로브·재연결을 진행 중입니다'`
- 범위 밖·전제: 문구 색·크기(INT-20261224-125449), Pick 버튼 시각 강조(INT-20261224-124453), 오류 메시지 내용(INT-20261224-130820)
- 환경·재현: 조사 대상 `packages/embed/{embed,components,lib}/**/*.tsx`(`*.test.tsx` 제외), `InspectorPanel.tsx` = `packages/embed/embed/InspectorPanel.tsx`, 미마운트 근거 `packages/embed/embed/styles.css:4` `@source not '../components/AgentRunStatus.tsx';`·`:6` `@source not '../components/PairingBanner.tsx';` (조사 2026-12-24)
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성(Spec/Plan Gate 선행). 권장 구현 순서: INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447~INT-20261224-125449 → 본 그룹(INT-20261224-130819~INT-20261224-130822).
- 관련 intent: INT-20261224-130820, INT-20261224-130821, INT-20261224-130822, INT-20261224-124452, INT-20261224-124453, INT-20261224-124920, INT-20261224-125447, INT-20261224-125448, INT-20261224-125449

## 미해결 질문 (Open questions)
- [x] 핵심 용어를 어떤 한국어로 바꿀지 — 권장안: Pick→"요소 선택", DOM 이동→"순서 바꾸기", Undo/Redo→"되돌리기/다시 실행", Reset→"초기화", hover 고정→"마우스 올림 상태 고정" (대안: 영문 유지+한국어 병기) → 답변: 쉬운 한국어로 통일 — Pick→"요소 선택", DOM 이동→"순서 바꾸기", Undo/Redo→"되돌리기/다시 실행", Reset→"초기화", hover 고정→"마우스 올림 상태 고정" (2026-12-24)

## 작업 (Tasks)
- [x] T-01 [P2] 선행 확인과 기준 기록 (2026-12-25)
- [x] T-02 [P2] 용어집 `ui-terms.ts`와 lib 문구 6개 파일·테스트 (depends: T-01) (2026-12-25)
- [x] T-03 [P2] 선택·편집·대기열 컴포넌트 7개 문구·테스트 (depends: T-02) (2026-12-25)
- [x] T-04 [P2] 연결 상태·미리보기 등 컴포넌트 6개 문구·테스트 (depends: T-02) (2026-12-25)
- [x] T-05 [P2] InspectorPanel 문구와 첫 사용 4단계 안내 (depends: T-03, T-04) (2026-12-25)
- [x] T-06 [P2] e2e 선택자 16개 파일 (depends: T-05) (2026-12-25)
- [x] T-07 [P2] README·COMPONENTS.md 갱신 (depends: T-05) (2026-12-25)
- [x] T-08 [P2] 빌드·옛 용어 검사·e2e·브라우저 실측 (depends: T-06, T-07) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 화면 용어를 쉬운 한국어로 통일해 용어집에 모으고, 빈 패널 4단계 안내를 넣고, 실행 명령을 `pnpm daemon`으로 통일했다(단위 1,228건·e2e 77건 통과, 번들 `567,444B`, 정합성 `PASS_WITH_NOTES`).
- `pnpm lint`는 다른 intent 문서의 기존 위반 4건 때문에 exit 1이다(이번 변경의 새 위반 0건).
- 상세: [result.md](result.md)
