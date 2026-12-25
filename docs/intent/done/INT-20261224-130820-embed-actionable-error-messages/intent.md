---
id: INT-20261224-130820
title: 오류 메시지 사용자화·해결 행동 안내
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T13:08:20+09:00
---

# Intent: 오류 메시지 사용자화·해결 행동 안내

## 문제 (Problem)
- 일부 오류가 데몬·store 원문(영문·경로 표기)을 그대로 노출하고, 일부는 해결 행동 없이 "실패했습니다"만 표시해 사용자가 다음에 무엇을 해야 할지 알 수 없다.
- 영향: embed 패널 사용자 전체(CSS 비전문가 포함).

## 제안 결과 (Proposed outcome)
- ① 원문 오류가 사용자 문구로 매핑되어 표시된다(원문은 상세 보기/콘솔로 이동).
- ② 모든 실패 문구에 다음 행동 1줄이 포함된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자(CSS 비전문가 포함).
- 모듈: `@csspicker/embed` — `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/lib/edit-store/daemon-adapter.ts`, `packages/embed/lib/agent-preview/use-agent-previews.ts`.

## 제약 (Constraints)
- Surgical Changes(AGENTS.md §3) — 요청 범위만 최소 수정.
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- embed는 Node 내장 모듈 import 금지(AGENTS.md §4.1).
- 가정: 기존 테스트의 라벨 문자열 단언 갱신이 필요할 수 있다.
- 가정: `InspectorPanel.tsx:520` `parsed.value.warning`의 실제 내용은 미확인 — spec 단계에서 확인한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "5개 영역 조사해서 intent 등록해줘"(용어·첫 사용 안내·오류 메시지·접근성·패널 크기 대응) (출처: 대화 요청) (공통 — INT-20261224-130819)
- D-01: 범위 — 5개 영역 조사(zAgent-researcher) 결과 문제 확인분을 4개 intent로 등록(용어+첫 사용 안내 통합), embed에 마운트되지 않는 PairingBanner·AgentRunStatus(`packages/embed/embed/styles.css`에서 `@source not` 제외, import 자기 파일뿐) 관련 문제는 제외, 디자인 토큰 전면 개편·레이아웃 구조 변경 제외 — 근거: 사용자 지시 2026-12-24 + zAgent-researcher 조사 / 폐기 대안: 5개 영역 각 1 intent(용어와 첫 사용 안내 문구가 같은 라벨·같은 용어집을 공유해 결합) (공통 — INT-20261224-130819)
- D-02: 진행 방식 — intent 등록만, 구현은 추후(spec/plan 선행) — 근거: 사용자 지시(intent 등록만) / 폐기 대안: 즉시 구현 (공통 — INT-20261224-130819)
- D-03: 분해 — 그룹 2/4: 오류 메시지 사용자화·해결 행동 안내 원자 단독 분리, 근거: ①독립 결과 ③영향 경계 ④의존 0 ⑤독립 검증 / 폐기 대안: 단일 intent로 묶음
- 참조: 양호 사례 `packages/embed/embed/InspectorPanel.tsx:87` `'대기 큐가 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요.'`
- 참조: 원문 노출 `packages/embed/embed/InspectorPanel.tsx:84` `` `전송 형식 오류: ${result.issues.length === 0 ? '요청을 확인하세요' : result.issues.join(' / ')}` ``
- 참조: 원문 생성 `packages/embed/lib/edit-store/daemon-adapter.ts:79` `` `${record.path.join('.')}: ${record.message}` ``, `:83` `` `issue ${index + 1}` ``
- 참조: 원문 노출 `packages/embed/embed/InspectorPanel.tsx:933`·`:940`·`:984`·`:1016` `setNotice(outcome.message)`
- 참조: `packages/embed/embed/InspectorPanel.tsx:520` `setNotice(parsed.value.warning)`(내용 미확인)
- 참조: 행동 안내 없음 `packages/embed/embed/InspectorPanel.tsx:612` `'Pick 모드를 전환하지 못했습니다.'`, `:365`·`:684` `'편집 컨텍스트를 요청하지 못했습니다.'`, `:632` `'DOM 이동 모드를 전환하지 못했습니다.'`, `:724` `'hover 고정을 전환하지 못했습니다.'`
- 참조: 행동 안내 없음 `packages/embed/lib/agent-preview/use-agent-previews.ts:296` `'시안 확정에 실패했습니다.'`, `:393` `'미리보기 정리에 실패했습니다.'`
- 범위 밖·전제: AgentRunStatus `run.errorMessage`(embed 미마운트), 데몬 측 문구 변경(`packages/daemon/src/runner/runner-service.ts:288` `'Execution timed out'`·`:296-299` `agent exited with code …`/`agent terminated…`), 오류 알림 role(INT-20261224-130821)
- 환경·재현: 조사 대상 `packages/embed/{embed,components,lib}/**/*.tsx`(`*.test.tsx` 제외), `InspectorPanel.tsx` = `packages/embed/embed/InspectorPanel.tsx`, 미마운트 근거 `packages/embed/embed/styles.css:4` `@source not '../components/AgentRunStatus.tsx';`·`:6` `@source not '../components/PairingBanner.tsx';` (조사 2026-12-24) (공통 — INT-20261224-130819)
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성(Spec/Plan Gate 선행). 권장 구현 순서: INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447~INT-20261224-125449 → 본 그룹(INT-20261224-130819~INT-20261224-130822).
- 관련 intent: INT-20261224-130819, INT-20261224-130821, INT-20261224-130822, INT-20261224-124452, INT-20261224-124453, INT-20261224-124920, INT-20261224-125447, INT-20261224-125448, INT-20261224-125449

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 선행 확인과 기준 기록 (2026-12-25)
- [x] T-02 [P2] 공용 문장 `error-messages.ts`, 데몬 400 원문의 콘솔 경고, 프로젝트 폴더 문구·테스트 (depends: T-01) (2026-12-25)
- [x] T-03 [P2] 전송 전 검증·직접 CSS·순서 바꾸기 문구·테스트 (depends: T-02) (2026-12-25)
- [x] T-04 [P2] 에이전트 미리보기·스타일 요청 문구·테스트 (depends: T-02) (2026-12-25)
- [x] T-05 [P2] InspectorPanel 전송·패널 문구와 빈 목록 표시 조건·테스트 (depends: T-03, T-04) (2026-12-25)
- [x] T-06 [P2] e2e 단언 1곳과 COMPONENTS.md 갱신 (depends: T-05) (2026-12-25)
- [x] T-07 [P2] 빌드·옛 문구 검사·e2e·브라우저 실측 (depends: T-06) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 데몬·검증 원문을 한국어 안내로 바꾸고 원문은 콘솔 경고로 옮겼으며, 실패 문구마다 다음 행동을 넣었다(단위 1,254건·e2e 77건 통과, 번들 `570,649B`, 정합성 `PASS_WITH_NOTES`).
- `pnpm lint`는 다른 intent 문서의 기존 위반 4건 때문에 exit 1이다(이번 변경의 새 위반 0건).
- 상세: [result.md](result.md)
