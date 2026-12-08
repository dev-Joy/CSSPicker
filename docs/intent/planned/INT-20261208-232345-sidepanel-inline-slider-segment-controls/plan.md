# Plan: SidePanel 인라인 슬라이더·세그먼트 조작 컨트롤 (playground UX 접목)
- Intent: [INT-20261208-232345](intent.md) | Tier: 2 | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T23:23:45+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: `packages/extension` 단일 패키지 UI 국소 변경(신규 컴포넌트 2·상수/헬퍼 1~2·DeclarationRow 수정·테스트). `packages/shared` 계약·데몬 변경 0건, 공용 모듈 계약(`DeclarationRowProps`, DraftPatch, 메시지 스키마) 변경 0건, 파괴적 변경 없음.
- 상향 조건: `lib/edit-store/effects.ts` 레벨 throttle(§10 Q1 대안 C) 채택 또는 공유 계약 변경 필요 발생 시 planner가 재산정.
- 하드 게이트 후보 아님(`[배포·계약 자산 경로]` 변경 0건 — `src/prompts/`·`config/`·`scripts/` 등 미해당).

## 2. 실행 순서 (Steps)
경로는 `packages/extension` 기준. 각 Step 롤백 = 해당 파일 `git checkout -- <파일>`/신규 파일 삭제.

- **Step 0 — 착수 전 확인**: 원 요구(playground 플러그인 https://github.com/anthropics/claude-plugins-official/tree/main/plugins/playground 슬라이더·세그먼트 UX 접목, D-01) 확인. spec §10 Q1~Q5 확정(`[x]`) 여부 확인 — 미확정이면 착수 금지. `docs/code-asset-index/COMPONENTS.md` 재사용 자산 확인. 검증: spec §10 `[ ]` 0건.
- **Step 1 — 키워드 상수·범위 헬퍼**: 신규 `lib/diff/keyword-options.ts`(`KEYWORD_OPTIONS` `as const`, Q3 확정 목록)와 `lib/diff/slider-range.ts`(`sliderRangeOf(property, unit, current)`, Q2·Q5 확정 규칙; `lib/diff/units.ts:23` parseNumeric 재사용) 및 옆 `*.test.ts`. 근거: 키워드 옵션 UI 상수 부재, `lib/main-world/dom-clone-snapshot.ts:94` DEFAULT_STYLE_VALUES 재사용 부적합. 검증: 신규 단위 테스트 통과.
- **Step 2 — ValueSlider 컴포넌트**: 신규 `components/ValueSlider.tsx` + `components/ValueSlider.test.tsx`(spec §6 초안 props). 네이티브 `<input type="range">`, `aria-label={\`${property} 슬라이더\`}`, unit `'auto'`·value null이면 disabled, input 이벤트 → `onChange(\`${n}${unit}\`)`. Q1=A 확정 시 rAF 합치기(마지막 값 보존, 언마운트 시 `cancelAnimationFrame`). 검증: spec AC-1~AC-6·AC-10.
- **Step 3 — KeywordSegment 컴포넌트**: 신규 `components/KeywordSegment.tsx` + `components/KeywordSegment.test.tsx`. `role="group"`·`aria-label={\`${property} 선택지\`}`, `<button type="button" aria-pressed>`. 검증: AC-7.
- **Step 4 — DeclarationRow 통합**: `components/DeclarationRow.tsx:53-61` 행에 `numeric`이면 ValueSlider(UnitSelect `:61`과 같은 행), `!numeric && property in KEYWORD_OPTIONS`이면 KeywordSegment 삽입. props(`:7-18`) 시그니처 불변. 텍스트 입력(`:53-60`)은 그대로 단일 소스 `after`. `components/DeclarationRow.test.tsx`에 통합 케이스 추가(기존 3건 유지). 검증: AC-1~AC-8, AC-12.
- **Step 5 — EditPanel·store 경로 확인**: `components/EditPanel.tsx:164-192`는 원칙적으로 무변경(onChange `:178-183`·onUnitChange `:184-189` 재사용). Q4=B 확정 시에만 `:60` `useState(false)` → 기본 펼침 변경 및 `components/EditPanel.test.tsx`(21건) 기대값 조정. `lib/edit-store/effects.test.ts`에 AC-9(드래그 10회 postChanges 0건 → sendPending 1회 최종값 1건) 추가. 검증: AC-9.
- **Step 6 — 전체 검증·수동 확인**: §4 명령 실행. 환경·재현: Chrome 114+ SidePanel, 로컬 데몬 + React 개발 서버, EditPanel의 AdvancedOptions 펼침 후 선언 편집 — 슬라이더 드래그 시 페이지 미리보기 실시간 반영·큐 미기록, "Pending 일괄 전송" 후 1건 기록 확인(가능 시 ego-browser, 선택).

## 3. Intent 태스크 매핑
| Intent 태스크 | Step | 대응 FR/AC |
| :--- | :--- | :--- |
| T-01 [P2] (착수 시 분해 예정) | Step 0~6 | FR-1~FR-9 / AC-1~AC-12 |
- 제안 결과 매핑: 원자 A(인라인 슬라이더·세그먼트·양방향 동기화) = Step 1~4, 원자 B(드래그 중 미리보기만 실시간·pending 최종값 1건, D-04) = Step 2(rAF)·Step 5(AC-9).
- 인계 지시: 다음 세션 첫 행동은 `z_skill_grill_me -s INT-20261208-232345`로 spec §10 Q1~Q5 확정 → 사용자 명시 지시 후 Step 0부터 순차 실행. 중단 지점은 Step 단위(각 Step 테스트 통과 = 재개 지점).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 조건 ① 미충족(변경 파일 >3) / 방식: 1-pass
- 검증 명령(저장소 루트):
  - `pnpm --filter @csspicker/extension test`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm format:check`
  - `git diff --stat -- packages/shared packages/daemon packages/extension/package.json THIRD_PARTY_NOTICES.md` → 0행(AC-11)
- 완료 조건(Tier 2): spec AC-1~AC-12 충족, 위 명령 exit 0, `zAgent-conformance-reviewer` 1-pass `PASS`/근거 있는 `PASS_WITH_NOTES`.
- 브라우저 검증: Tier 2라 선택(가능 시 ego-browser → Aside MCP → Playwright 순). 환경: Chrome 114+ SidePanel, 로컬 데몬 + React 개발 서버.

## 5. 리스크 · 파급
- **문제·영향**: SidePanel 사용자의 수치 반복 입력·값 탐색 지연 해소가 목적. 파급은 `packages/extension` 내 DeclarationRow 하위로 한정.
- **제약 준수**: AGENTS.md §4(Node 내장 import 금지·PascalCase.tsx·kebab-case.ts·`as const`·`import type`·named export·대상 옆 테스트), 신규 외부 라이브러리 0건(도입 시 `THIRD_PARTY_NOTICES.md`), shared·데몬 변경 0건, UTF-8 No BOM·LF·EOF 개행·2-space.
- **결정 승계**: D-01(컨트롤 편집), D-02(DeclarationRow 인라인, 별도 탭 기각), D-03(프리셋 제외), D-04(미리보기만 실시간·pending 최종값 1건, 드래그 종료 자동 기록 기각), D-05(1 intent 묶음).
- **범위 밖·전제**: 프리셋, 별도 컨트롤 탭, playground HTML 생성, 상태 전환 프리뷰, 값 편집 undo 스택, pending 전송 경로 변경.
- **리스크**: R-1 고빈도 PREVIEW_SET(`lib/edit-store/effects.ts:110-116`에 previewEnabled 검사 없음, `:70-76` 프리뷰 OFF여도 전송) → Q1 rAF 합치기 / R-2 매 input reducer 재계산 → 영향 낮음 / R-3 undo 부재 / R-4 AdvancedOptions 접힘으로 발견성 저하(Q4).
- **미확정·가정**: spec §10 Q1~Q5 미확정 시 Step 1·2·5 세부(범위값·선택지·빈도 제어·기본 펼침)가 바뀜 — 확정 전 착수 금지.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 0: spec §10 Q1~Q5 확정 확인] -->|미확정| G[z_skill_grill_me -s INT-20261208-232345]
  G --> A
  A -->|확정| B[Step 1: keyword-options.ts · slider-range.ts]
  B --> C[Step 2: ValueSlider.tsx + rAF 합치기]
  B --> D[Step 3: KeywordSegment.tsx]
  C --> E[Step 4: DeclarationRow 통합]
  D --> E
  E --> F[Step 5: EditPanel 확인 · effects.test AC-9]
  F --> H[Step 6: extension test · typecheck · lint · format:check]
  H -->|실패| E
  H -->|통과| I[conformance 1-pass]
  I --> J[완료 보고]
```
