# Result: EditPanel 자연어 스타일 요청 → 선택 요소 DOM 즉시 미리보기
- Intent: [INT-20261218-123839](intent.md) | 완료일: 2026-12-18 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- EditPanel 기존 스타일 요청 입력란에서 로컬 규칙 파서가 명시적 자연어를 CSS 선언으로 해석해 선택 요소 1개의 인라인 스타일로 즉시 미리보기하고, 취소 시 원래 스타일 스냅샷으로 복원하며, 확정 시 기존 편집 큐 아이템의 `edits`에 병합하는 기능을 구현했다.
- `packages/embed` 신규 파서·사전·훅(`lib/style-request/`), 인라인 미리보기(`lib/preview/inline-style.ts`), embed 내부 메시지 3종(`types.ts`·`schemas.ts`·`background-router.ts`·`install-content.ts`), UI(`StyleRequestInput.tsx`·`EditPanel.tsx`·`InspectorPanel.tsx`) 및 관련 테스트 21파일을 추가·수정했다.
- `packages/shared/**`·`lib/edit-store/**`·기존 preview 엔진(`engine.ts`/`rule.ts`/`controller.ts`) diff 0건, Tier 3 전체 검증·2-pass 정합성 게이트 `PASS`로 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/dictionary.ts` | 신규 | 한글/영문 속성·색상·단위 사전 및 허용 속성 화이트리스트 |
| `packages/embed/lib/style-request/parse-style-request.ts` | 신규 | 최상위 쉼표·줄바꿈 분리, 명시적 값 파싱, 실패 사유 분류·`deferredToAgent`·`validateSafePreviewDeclaration` 검증 |
| `packages/embed/lib/style-request/parse-style-request.test.ts` | 신규 | 파서 단위 테스트(AC-01~AC-03·AC-08 파싱) |
| `packages/embed/lib/style-request/use-style-request-preview.ts` | 신규 | 미리보기 상태·메시지 송수신·확정(`edits` 병합) 훅 |
| `packages/embed/lib/style-request/use-style-request-preview.test.tsx` | 신규 | 훅 단위·통합 테스트 |
| `packages/embed/lib/preview/inline-style.ts` | 신규 | 단일 대상 해석·방어적 안전 검증 재수행·인라인 적용·속성 단위 스냅샷 복원·활성 1건 정책 |
| `packages/embed/lib/preview/inline-style.test.ts` | 신규 | 인라인 적용·복원·detached/ambiguous/unsupported-target·생명주기 단위 테스트(AC-05~AC-07) |
| `packages/embed/lib/messages/types.ts` | 수정 | `INLINE_STYLE_PREVIEW_SET`·`CLEAR`·`RESULT` 상수·페이로드 타입 추가(기존 프리뷰 메시지 무변경) |
| `packages/embed/lib/messages/schemas.ts` | 수정 | 신규 3종 메시지 수동 파서·검증 추가 |
| `packages/embed/lib/messages/background-router.ts` | 수정 | `TO_CONTENT_TYPES`/`TO_SIDEPANEL_TYPES` 화이트리스트 등록 |
| `packages/embed/lib/messages/install-content.ts` | 수정 | top frame `INLINE_STYLE_PREVIEW_SET`/`CLEAR` 처리·`RESULT` 회신·`PREVIEW_CLEAR` 경로 연동 |
| `packages/embed/lib/messages/{types,schemas,background-router,install-content}.test.ts` | 수정 | 메시지 스키마·라우터·content 핸들러 테스트(AC-10) |
| `packages/embed/components/StyleRequestInput.tsx` | 수정 | 선택적 미리보기 props(하위 호환), Enter/Shift+Enter/IME 처리, 미리보기 적용·취소·확정 버튼, `aria-live="polite"` 결과·실패 표시 |
| `packages/embed/components/StyleRequestInput.test.tsx` | 수정 | 입력·트리거·접근성·실패 표시 컴포넌트 테스트(AC-04·AC-08) |
| `packages/embed/components/EditPanel.tsx` | 수정 | 미리보기 props 전달·선택 변경/언마운트 정리 연결(기존 전송·체크박스 무변경) |
| `packages/embed/components/EditPanel.test.tsx` | 수정 | EditPanel 연동·회귀 방지 테스트 추가 |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | `use-style-request-preview` 연결·확정 시 `store.updateDraft(changeId, { edits })`·생명주기 정리 |
| `packages/embed/embed/InspectorPanel.test.tsx` | 수정 | 확정 큐 등록·기존 `<style>` 프리뷰 인계·정리 테스트(AC-07·AC-09) |
| `packages/embed/embed/session.test.ts` | 수정 | 스크립트 embed 공유 `document` 모드 적용·복원 테스트(AC-10) |
| `docs/intent/done/INT-20261218-123839-editpanel-natural-language-dom-preview/**` | 이동/신규 | `intent.md`·`spec.md`·`plan.md` 완료 전이(`active/` → `done/`) 및 `result.md` 생성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 설계 명세(FR-01~FR-10·AC-01~AC-11·NFR-01~NFR-06·Step 1~9) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed typecheck` Exit 0, 루트 `pnpm typecheck` Exit 0, 루트 `pnpm lint` Exit 0 — 수정 1회차에 spec/plan `no-line-ref` lint 5건 교정 후 재검증 Pass |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed test` Exit 0 — 126 files / 988 tests passed; 루트 `pnpm test` Exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `zAgent-code-tester`: ego-browser·Aside MCP 미가용으로 프로젝트 E2E Playwright(`ui-shadcn`) Exit 0 — 콘솔 에러 0건, 자연어 적용→시각 반영→취소 복원→확정 큐 등록·`<style id="__csspicker_preview__">` 인계 확인, 기존 `e2e/tests/ui/style-request.spec.ts` pass |
| 전역 배포(sync/Status)·인코딩 | Pass / 빌드 Pass | `pnpm --filter @csspicker/embed build` Exit 0 — `inspector.iife.js` 562,057 bytes(상한 563,200 bytes 미달, 수정 1회차에 566,218 bytes → 562,057 bytes 감량) / 루트 `pnpm build` Exit 0 / 인코딩 UTF-8 No BOM·순수 LF·파일 끝 개행 / 참고: `packages/cli/scripts/build.mjs`의 uncommitted 변경(550KiB→600KiB)은 파이프라인 범위 외 선행 변경으로 미수정 유지 |
| 정합성 게이트 | `필수(하드)` / 근거: 조건 ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) — `zAgent-conformance-reviewer` 2-pass `PASS` |
| zAgent-conformance-reviewer | `PASS` | 1차 순방향 + 2차 반증 전용 2-pass 판정 `PASS`(1회차 지적: 번들 사이즈 566,218→562,057 bytes 감량·spec/plan `no-line-ref` lint 5건 교정 후 재검증 PASS, `PASS_WITH_NOTES` 아님) |

## 잔여 리스크 및 후속
- 후속 intent 후보: `- (해당 사항 없음)`
- 알려진 제약: `packages/cli/scripts/build.mjs` uncommitted 변경(550KiB→600KiB)은 범위 외 선행 변경으로 미수정 유지 / 롤백: `git checkout -- packages/embed`·신규 디렉터리 삭제 및 `docs/intent/` `done/` → `active/` 복원

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미사용(활성 조건 미충족) · 커밋/PR: `- (미확정)`
