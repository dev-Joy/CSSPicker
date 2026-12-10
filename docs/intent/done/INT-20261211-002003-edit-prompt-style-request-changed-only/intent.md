---
id: INT-20261211-002003
title: Edit 모드 생성 프롬프트에 자연어 스타일 요청 반영 + 변경된 컨트롤만 출력
status: done
priority: P1
created: 2026-12-11
updated: 2026-12-11
updated_at: 2026-12-11T00:20:03+09:00
---

# Intent: Edit 모드 생성 프롬프트에 자연어 스타일 요청 반영 + 변경된 컨트롤만 출력

## 문제 (Problem)
- 문제1: 사이드패널 편집 탭 "스타일 변경 요청(자연어)"에 "배경색 토마토로"를 입력해도 "생성된 프롬프트"가 바뀌지 않는다(Pending 항목에는 "스타일 요청: 배경색 토마토로"가 표시됨). 사용자가 요청을 넣어도 프롬프트가 고정돼 보인다.
- 문제2: 변경하지 않은 컨트롤의 현재값(margin-bottom: 0px "필드 간격", margin-top: 0px "링크 상단 여백")이 "다음과 같이 조정해줘" 지시 아래 나열돼 변경 지시로 오인된다.
- 영향: 편집 탭에서 생성 프롬프트를 복사해 AI 에이전트에 전달하는 확장 사용자 — 요청 누락·불필요한 변경 지시가 섞인 프롬프트를 받게 된다.

## 제안 결과 (Proposed outcome)
- 자연어 스타일 요청을 입력하면 생성된 프롬프트에 `■ 스타일 변경 요청(자연어)` 블록이 입력 즉시 반영된다(블록 순서: intro → 요청 → 그룹 → 제약).
- 요청이 있을 때 제약 블록에 "스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘." 1줄이 추가된다.
- 그룹 블록에는 변경된 컨트롤만 나열된다(미변경 컨트롤 현재값 미출력).
- 컨트롤 변경 0건이어도 요청이 있으면 프롬프트가 렌더되고, 컨트롤 변경 0건이고 요청도 비면 프롬프트를 렌더하지 않는다.
- 참고 메모(note)는 지시가 아니므로 계속 프롬프트에 포함하지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 사이드패널 편집 탭에서 쉬운말 컨트롤·자연어 요청으로 프롬프트를 만드는 확장 사용자.
- 수정: `packages/extension/lib/plain-controls/generate-edit-prompt.ts`(+`generate-edit-prompt.test.ts`) — EditPromptInput에 styleRequest 수용, 변경분 한정 그룹 생성.
- 수정: `packages/extension/components/EditPanel.tsx`(+`EditPanel.test.tsx`, 특히 `EditPanel.test.tsx:178-197` 기대값 변경) — `item.styleRequest`·`item.changes`를 프롬프트 생성에 전달.
- 선택: `e2e/tests/ui/edit-plain-controls.spec.ts:84` 부근 기대값 갱신.

## 제약 (Constraints)
- `@csspicker/shared`의 `normalizeStyleRequest`를 재사용한다(`STYLE_REQUEST_MAX_LENGTH` 500, 120자 절단 미적용).
- `packages/shared` 계약 변경 없음.
- 프롬프트 생성은 순수·결정적 출력이며 후행 개행이 없다.
- done intent `INT-20261210-222226` 문서(intent·spec·plan·result)는 수정하지 않는다(종결 기록 보존). SD-4 폐기는 본 intent `D-02`로만 기록한다.
- 변경 판정 SSOT는 store `item.changes`(`edit-store/reducer.ts:23-35` collectChanges)이며 프롬프트 모듈에서 baseline 비교로 별도 판정하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "내가 스타일 변경 요청하면 프롬프트가 바뀌어야 하잖아.. 저렇게 고정되면 안되잖아" (출처: 대화 요청 2026-12-11)
- D-01: 분해 — 그룹 1/2: 생성 프롬프트 자연어 요청 반영·변경분 한정 출력 분리, 근거: 사용자 지시(intent A/B 분리) / 폐기 대안: Playground 제거와 단일 intent 병합.
- D-02: done spec SD-4("프롬프트는 노출된 컨트롤 전체의 유효값을 나열한다(변경분 한정 아님)")를 폐기하고 변경된 컨트롤만 나열한다. 변경 판정 SSOT는 store `item.changes`(`edit-store/reducer.ts:23-35` collectChanges). — 근거: 사용자 결정(미변경 현재값이 변경 지시로 오인됨) / 폐기 대안: 현재값을 "■ 현재 값(참고, 변경 아님)" 블록으로 분리 유지, 요청 블록만 추가하고 SD-4 유지.
- D-03: `■ 스타일 변경 요청(자연어)` 블록을 추가해 입력 즉시 반영하고, 블록 순서는 intro → 요청 → 그룹 → 제약, 요청이 있을 때 제약에 "스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘." 1줄을 추가한다. — 근거: 사용자 결정, mcp-server `tools.ts:49` 규칙과 동일 문구 / 폐기 대안: 요청을 프롬프트 밖(Pending 표시)에만 유지.
- D-04: 참고 메모(note)는 지시가 아니므로 프롬프트에 포함하지 않는다(`NoteInput.tsx:18`). — 근거: 사용자 결정 / 폐기 대안: note를 프롬프트 블록으로 추가.
- D-05: 컨트롤 변경 0건이고 요청도 비면 프롬프트를 렌더하지 않는다(요청만 있으면 렌더). — 근거: 사용자 결정, 현행 `generate-edit-prompt.ts:137` `groups.length === 0 → ''`가 요청까지 소멸시키는 원인 / 폐기 대안: 현행 유지.
- 참조: `packages/extension/components/EditPanel.tsx:84-92` `editPromptOf(target, item.baseline, item.edits)`만 호출, `item.styleRequest`는 `:119-122` StyleRequestInput에만 사용.
- 참조: `packages/extension/lib/plain-controls/generate-edit-prompt.ts:37-39` EditPromptInput에 styleRequest 없음, `:136-161` generateEditPrompt/editPromptOf 미수용, `:137` `groups.length === 0 → ''`로 컨트롤 0건이면 요청 있어도 블록 소멸.
- 참조: store 반영은 정상 — `edit-store/types.ts:42`, `QueueItemRow.tsx:35`.
- 참조: `docs/intent/done/INT-20261210-222226-edit-mode-plain-language-controls/spec.md` §1 SD-4 원문.
- 참조: `generate-edit-prompt.ts:110-134` editPromptGroupsOf가 `derive.ts:146-160` plainValuesOf 중 value !== null 전부 수록, `derive.ts:40-41` isPlainControlMatched는 baseline 속성 존재만으로 노출.
- 참조: `edit-store/reducer.ts:23-35` collectChanges(변경 판정 SSOT), mcp-server `tools.ts:49`(요청 해석 규칙 문구 출처), `NoteInput.tsx:18`(note 비지시).
- 범위 밖·전제: 패딩 rem "rem 단위로 지정되어 직접 조정할 수 없습니다"·모서리 "값을 숫자로 해석할 수 없어" 안내(`derive.ts:59-72`, 의도된 동작), 프롬프트 파일 경로의 Vite dev URL·`?t=` HMR 쿼리 정규화.
- 환경·재현: localhost:5173 Vite 앱, ZBCButton(`src/components/ZBCButton.tsx:161:25`) 선택 후 편집 탭 요청 입력 "배경색 토마토로" → 생성된 프롬프트 불변 확인. 검증 명령: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`.
- 인계 지시: 다음 단계 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 산출 → 구현. 예상 Tier 2. `INT-20261211-002004`(Playground 제거)는 본 intent 완료 후 진행한다.
- 관련 intent: INT-20261211-002004

## 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)
- [x] T-01 [P1] `generate-edit-prompt.ts` — EditPromptInput `styleRequest` 수용(`normalizeStyleRequest` 재사용)·`changedProperties` 기반 변경분 한정 그룹·요청 블록(intro 다음)·요청 시 제약 1줄·"그룹 0건 && 요청 없음 → ''" 조건 (plan Step 1, AC-1·2·3·4·5·6) (2026-12-11)
- [x] T-02 [P1] `generate-edit-prompt.test.ts` — 기존 케이스 `changedProperties` 인자 반영·`:93` 단언 변경 + 신규 6건(미변경 제외/요청만/혼합 순서/공백·null/원복/결정성·200자+ 비절단) (plan Step 2) (depends: T-01) (2026-12-11)
- [x] T-03 [P1] `EditPanel.tsx:84-92` — `item.changes`·`item.styleRequest`를 `editPromptOf`에 전달(note 미포함 유지) (plan Step 3, AC-7) (depends: T-01) (2026-12-11)
- [x] T-04 [P1] `EditPanel.test.tsx` — `:178-198` 렌더 단언 갱신·styleRequest 반영/note 미포함 단언 신규·"변경 0건·요청 없음 → textarea 없음" 확인 (plan Step 4) (depends: T-03) (2026-12-11)
- [x] T-05 [P2] `e2e/tests/ui/edit-plain-controls.spec.ts` — 편집 전 hidden 단언·요청 블록 단언 추가(선택, 환경 불가 시 사유 보고) (plan Step 5, AC-8) (depends: T-03) (2026-12-11)
- [x] T-06 [P1] 전체 검증 — extension test·typecheck, 루트 `pnpm lint`·`pnpm format:check` Exit 0 (plan Step 6, AC-9) (depends: T-02, T-04) (2026-12-11)
- [-] T-07 [P3] 수동 재현(선택) — localhost:5173 ZBCButton 요청 "배경색 토마토로" → 요청 블록 표시·미변경 margin 미출력 (plan Step 7) (depends: T-06) — 선택 항목 미실행(단위·E2E가 대체)

## 결과
- 생성 프롬프트에 자연어 스타일 요청 블록 반영·변경된 컨트롤만 출력 완료(커밋 `5893321`, 게이트 `조건부-실행` 1-pass PASS_WITH_NOTES). 완료일: 2026-12-11
- 상세: [result.md](result.md)
