# Plan: 편집 패널 자연어 스타일 요청(styleRequest) 입력란 중심 UX 개편·메모 보조 입력·CSS 속성 편집 고급 옵션화
- Intent: [INT-20261206-185956](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: ① `packages/extension` 편집 패널 UI 개편 및 영향 UI E2E(`e2e/tests/ui/`, `e2e/support/ui.ts`) 갱신으로 국소 다중 파일 수정 범위, ② 선행 의존 `INT-20261206-005538` 완료 후 착수하며 `@csspicker/shared`·`daemon`·`mcp-server` 추가 계약 변경 0건, ③ 보안 경계(`note` 순수 데이터 유지, `styleRequest` 한정 해석)는 `005538` 계약을 그대로 보존하고 신규 보안 정책·배포 자산 경로 변경 없음.
- 교차 검증: 오케스트레이터 사전 등급 Tier 2와 일치. 구현 중 공유 계약 변경이나 다중 패키지 파급이 감지되면 즉시 Tier 3으로 상향한다.

## 2. 실행 순서 (Steps)
- **Step 0 (선행 의존·질문 확정 게이트, 읽기 전용)**:
  - 작업: ① 선행 의존 `INT-20261206-005538`의 완료 상태(`docs/intent/done/INT-20261206-005538-note-only-send-to-pending/` 전이 여부 및 `packages/extension/components/StyleRequestInput.tsx`·`EditItem.styleRequest` 실존 여부) 확인, ② `spec.md` §10 미해결 질문 Q-1~Q-3 확정 답변 확인, ③ 원 요구(`IDEA-20261206-010026`) 및 현재 `EditPanel.tsx` 작업 트리 상태 확인.
  - 검증: `INT-20261206-005538` 미완료 또는 Q-1~Q-3 미확정 시 구현 미착수 중단.
  - 롤백: 해당 없음(읽기 전용).
- **Step 1 (고급 옵션 접기 컴포넌트 및 `EditPanel.tsx` 레이아웃 개편)**:
  - 작업: `packages/extension/components/EditPanel.tsx:67-207`의 입력 위계를 `spec.md` §6 D-S2 및 Q-1~Q-3 확정안대로 재구성한다(`StyleRequestInput` 최상단 주 입력 승격, `NoteInput` 보조 입력 배치, `DeclarationRow` 목록·`RawCssInput` 등 CSS 속성 편집을 기본 접힘 고급 옵션 섹션으로 분리; 필요 시 `packages/extension/components/AdvancedCssSection.tsx` 신설). 접힘 헤더에 `aria-expanded`·`aria-controls`·키보드 토글·변경 요약 배지를 구현하고, `InstanceImpactBadge`·`프리뷰`·`Pending 일괄 전송`·`[data-send-block="true"]` 상시 노출을 유지한다.
  - 검증: `pnpm --filter @csspicker/extension typecheck`.
  - 롤백: `git checkout -- packages/extension/components/EditPanel.tsx` 및 신규 파일 삭제.
- **Step 2 (`NoteInput.tsx` 보조 안내 보강 — 선택·필요 시)**:
  - 작업: Q-3 확정안에 따라 `packages/extension/components/NoteInput.tsx:1-26`의 시각적 위계·보조 문구(순수 데이터·지시 미해석)를 최소 수정한다.
  - 검증: `pnpm --filter @csspicker/extension test`.
  - 롤백: `git checkout -- packages/extension/components/NoteInput.tsx`.
- **Step 3 (`packages/extension` 단위 테스트 갱신·확충)**:
  - 작업: `packages/extension/components/EditPanel.test.tsx:1-315`(및 신규 컴포넌트 분리 시 `AdvancedCssSection.test.tsx`)에 중심 입력 배치·기본 접힘·토글 열기/닫기·접힌 상태 변경 요약 배지·접힌 상태 `styleRequest` 단독 전송 활성·`note` 단독 차단 유지·편집값 보존·Q-1~Q-3 정책 단언을 추가하고, 기존 CSS 선언/Raw CSS 편집 테스트에 고급 옵션 펼침 단계를 반영한다.
  - 검증: `pnpm --filter @csspicker/extension test` Exit 0.
  - 롤백: `git checkout -- packages/extension/components/EditPanel.test.tsx`.
- **Step 4 (E2E 헬퍼 및 영향 UI E2E 테스트 갱신)**:
  - 작업: `e2e/support/ui.ts`에 고급 옵션 펼침 공용 헬퍼를 추가하고, 접힌 영역 입력란에 직접 접근하는 `e2e/tests/ui/token-batch.spec.ts:24-32,43,62`, `e2e/tests/ui/preview-release.spec.ts:31`, `e2e/tests/ui/force-release.spec.ts:20`(및 Q-1 확정 시 `e2e/tests/ui/hover-portal.spec.ts:21,29-35`)에 펼침 호출을 반영한다.
  - 검증: `pnpm typecheck:e2e` Exit 0 및 영향 UI E2E(`pnpm test:e2e`) 통과.
  - 롤백: `git checkout -- e2e/`.
- **Step 5 (종합 정적·빌드·테스트 검증)**:
  - 작업: `packages/extension` 빌드·타입·단위 테스트 및 루트 린트·포맷 검사를 실행한다.
  - 검증: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check` 전부 Exit 0.
  - 롤백: 실패 원인에 따라 해당 Step 파일 원복 후 수정.

## 3. Intent 태스크 매핑
- intent `T-01 [P2] (착수 시 분해 예정)` → Step 0~5 전체. 착수(`planned` → `active`) 시 아래 태스크로 분해 권장:
  - `T-01 [P1]` 선행 의존 `INT-20261206-005538` 완료 및 Q-1~Q-3 확정 확인 (Step 0)
  - `T-02 [P1]` `EditPanel.tsx` 중심 입력·고급 옵션 접힘 개편 및 `NoteInput` 보조 정리 (Step 1~2)
  - `T-03 [P1]` `EditPanel.test.tsx` 단위 테스트 갱신·확충 (Step 3)
  - `T-04 [P2]` E2E 헬퍼·영향 UI E2E 4종 갱신 (Step 4)
  - `T-05 [P1]` 확장 빌드·린트·포맷·테스트 종합 검증 (Step 5)
- intent `- 인계 지시:` 순서(`INT-20261206-005538` 완료 확인 → spec/plan 산출 → 현행 구성 조사 → UX 개편 구현) = Step 0 → Step 1~5.

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: ① 변경 파일 >3개(다중 디렉터리: packages/extension·e2e)·③ FR+AC >3건 미충족 / 방식: 1-pass
- Tier 2 DoD:
  - 단위 테스트: `pnpm --filter @csspicker/extension test` Exit 0 (AC-2~AC-5 전부 단언).
  - 타입·빌드·린트·포맷: `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check` 전부 Exit 0 (AC-6).
  - E2E 검증: `pnpm typecheck:e2e` Exit 0 및 영향 UI E2E(`token-batch`, `preview-release`, `force-release`, `hover-portal`) 통과(브라우저 실행 환경 제약 시 사유 기록).
  - 인코딩·규약: UTF-8 No BOM·순수 LF·파일 끝 개행·2-space(`AGENTS.md §2`), `packages/extension` 외 불필요 수정 0건(`e2e/` 테스트 갱신 제외).
  - 정합성 게이트: `zAgent-conformance-reviewer` 1-pass `PASS` 또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`.

## 5. 리스크 · 파급
- **R-1 (선행 의존 미완료)**: `INT-20261206-005538`이 현재 `planned` 상태(`styleRequest` 심볼 0건) → Step 0 게이트에서 `done` 및 `StyleRequestInput.tsx` 실존 확인 전 구현 착수 금지.
- **R-2 (기존 테스트·E2E 회귀)**: 고급 옵션 기본 접힘으로 인해 `EditPanel.test.tsx` 및 E2E 4종(`token-batch`, `preview-release`, `force-release`, `hover-portal`)이 접힌 입력란 접근 실패 가능 → Step 3·Step 4에서 공용 펼침 헬퍼와 테스트 갱신으로 흡수.
- **R-3 (숨겨진 CSS 편집분 인지 누락)**: 접힌 상태에서도 변경 건수/Raw CSS 요약 배지를 노출하고 Q-2로 자동 펼침 정책 확정.
- **R-4 (보안 경계·UX 혼동)**: `note`를 지시로 오해하거나 해석하지 않도록 `StyleRequestInput`을 최상단 주 입력으로 강조하고 `NoteInput`은 순수 데이터 보조 입력(D-02, `005538` D-04·D-05, `014558` R-11) 유지.
- **결정·범위 밖·미확정 반영**: D-01(1건=1 intent), D-02(`styleRequest` 중심 재정의·메모 순수 데이터·CSS 고급 옵션·`005538` 선행 의존, 폐기 대안: 메모를 자연어 지시로 사용); 범위 밖(`005538` 소관 스키마/전송 불변식/MCP, `shared`/`daemon`/`mcp-server` 수정, 접힘 상태 영속화); 미확정(`spec.md` §10 Q-1~Q-3 및 §6 `[초안]` D-S1~D-S2).

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0 선행 의존(005538) 및 Q-1~Q-3 확정 게이트"] --> S1["Step 1 EditPanel 중심 입력·고급 옵션 개편"]
  S1 --> S2["Step 2 NoteInput 보조 안내 정리(필요 시)"]
  S2 --> S3["Step 3 extension 단위 테스트 갱신·확충"]
  S3 --> S4["Step 4 E2E 헬퍼 및 영향 UI E2E 갱신"]
  S4 --> S5["Step 5 빌드·타입·린트·포맷·테스트 종합 검증"]
  S5 --> G{"정합성 게이트 조건부-실행 1-pass"}
  G -->|PASS| DONE["완료 보고"]
  G -->|FAIL| S1
```
