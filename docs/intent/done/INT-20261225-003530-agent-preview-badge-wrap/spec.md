# Spec: 긴 미리보기 제목 옆 '미리보기 중' 배지 접힘 수정
- Intent: [INT-20261225-003530](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:30+09:00

## 1. 개요
- **원 요구·출처**: 미리보기 제목이 길면 옆의 '미리보기 중' 배지가 3줄로 접힘 — `packages/embed/components/AgentPreviewPanel.tsx`, `INT-20261224-124920` 검증 중 발견(변경 전부터 존재, 2026-12-25) (출처: `IDEA-20261225-002823`, 관련 intent: `INT-20261225-003529`, `INT-20261224-130822`).
- **배경 및 문제**: `packages/embed/components/AgentPreviewPanel.tsx`의 미리보기 헤더 행은 `flex items-center justify-between gap-2.5` 컨테이너 안에 제목 `<h2>`와 상태 `<Badge>`를 나란히 배치한다. 공통 `Badge` 컴포넌트(`packages/embed/components/ui/Badge.tsx`)의 `BASE` 클래스(`inline-flex items-center`)에 `shrink-0`과 `whitespace-nowrap`이 없고, 호출부에서도 이를 지정하지 않아 긴 제목이 들어오면 배지가 함께 수축하며 '미리보기 중' 텍스트가 3줄로 접힌다(`docs/intent/done/INT-20261224-124920-embed-panel-visual-hierarchy/result.md` "잔여 리스크 및 후속" 절, 모의 데이터로 측정 — "비차단 NOTE" 절).
- **목표**: 미리보기 제목이 길어져도 옆의 상태 배지('미리보기 중' / '확정됨')는 항상 한 줄을 유지하며 수축하지 않고, 공간이 부족할 때 줄어들어 말줄임(`truncate`)되는 쪽은 제목 `<h2>`가 되도록 수정한다.
- **인계 방향**: 구현 착수 시 긴 제목으로 배지 접힘을 재현(또는 레이아웃/클래스 단언 확인)한 뒤 최소 변경으로 수정하고 `@csspicker/embed` 테스트·빌드로 검증한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  - `packages/embed/components/AgentPreviewPanel.tsx` 헤더 행의 제목 `<h2>` 및 상태 `<Badge>` 레이아웃 클래스 보강(`h2`에 `min-w-0` 추가, `<Badge>`에 `className="shrink-0 whitespace-nowrap"` 전달).
  - `packages/embed/components/AgentPreviewPanel.test.tsx`에 긴 제목·배지 한 줄 유지 및 제목 말줄임 수축 관련 단위 테스트 추가.
  - `e2e/tests/ui/panel-narrow.spec.ts`에 긴 제목 옆 배지 한 줄 유지를 확인하는 N-6 추가.
  - `@csspicker/embed` 단위 테스트 및 프로덕션 빌드 검증, 긴 제목 재현 확인.
- **Out-of-scope**:
  - 버튼 행 줄바꿈 및 가로 넘침 수정(`INT-20261224-130822` 대상, `D-01`로 별개 유지 확정).
  - 배지 문구('미리보기 중', '확정됨') 및 톤/패딩/폰트 크기 변경.
  - 공통 `packages/embed/components/ui/Badge.tsx`의 `BASE` 클래스 수정(§6·§7 근거에 따라 기각).
  - 공유 계약(`packages/shared`), 데몬(`packages/daemon`), MCP 서버(`packages/mcp-server`) 변경.

## 3. 영향 시스템 · 모듈 · 데이터
- **대상 패키지**: `@csspicker/embed` (단일 패키지, React + Tailwind CSS)
- **직접 수정 대상**:
  - `packages/embed/components/AgentPreviewPanel.tsx`:
    - 헤더 행 `<div className="flex items-center justify-between gap-2.5">`
    - 제목 `<h2 className="truncate text-[15px] font-semibold text-slate-800">{session.title}</h2>` (`min-w-0` 미지정)
    - 상태 배지 `<Badge tone={isApproved ? 'success' : 'sky'} size="sm">{isApproved ? '확정됨' : '미리보기 중'}</Badge>` (`className` 미전달)
  - `packages/embed/components/AgentPreviewPanel.test.tsx`: 기존 패널 단위 테스트에 헤더 제목/배지 레이아웃 클래스 검증 케이스 추가.
- **참조·영향 점검 대상(무수정)**:
  - `packages/embed/components/ui/Badge.tsx`: `const BASE = 'inline-flex items-center';`, `BADGE_SIZES`(`xs: 'rounded px-1.5 text-[11px]'`, `sm: 'rounded px-2 py-1 text-[11px]'`), `Badge` 함수의 `cn(BASE, BADGE_TONES[tone], BADGE_SIZES[size], className)`.
  - `packages/embed/components/ui/cn.ts` `cn()`: `tailwind-merge` 없이 단순 `values.filter((v): v is string => Boolean(v)).join(' ')` 문자열 결합 구현.
  - `packages/embed/components/StatusBadge.tsx` `data-skip-reason` 배지: `<Badge tone="danger-soft" className="whitespace-normal [overflow-wrap:anywhere]" data-skip-reason="true">적용 안 됨: {skipReason}</Badge>` — 의도적 줄바꿈 허용 사용처(`packages/embed/components/StatusBadge.test.tsx`의 `keeps badges on one line but lets the skip reason wrap`에서 `whitespace-normal` 포함 단언).
  - `packages/embed/components/PlainControlsSection.tsx` `data-fallback-key` 배지: `<Badge tone="muted" className="shrink-0" data-fallback-key="">` — 기존 사용처 `shrink-0` 지정 선례.
  - `packages/embed/components/ui/display-layout.test.tsx` `renders Badge with tone and size variants`: `Badge` 기본 렌더링 테스트(`Badge.test.tsx` 미존재).
  - `docs/intent/done/INT-20261224-124920-embed-panel-visual-hierarchy/result.md` "비차단 NOTE"·"잔여 리스크 및 후속" 절: 문제 최초 발견 기록(모의 데이터 측정, 3줄 접힘).
- **데이터·스키마 영향**: 없음(UI 프레젠테이션 클래스 변경만 포함).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (배지 수축 방지 및 한 줄 고정)**: `packages/embed/components/AgentPreviewPanel.tsx`의 상태 `<Badge>`는 `className="shrink-0 whitespace-nowrap"`을 포함해, 부모 flex 헤더 행의 너비가 좁거나 제목이 길어도 수축하거나 줄바꿈되지 않고 항상 1줄로 표시되어야 한다.
- **FR-2 (제목 우선 수축 및 말줄임 보장)**: `packages/embed/components/AgentPreviewPanel.tsx`의 제목 `<h2>`는 기존 `truncate text-[15px] font-semibold text-slate-800`에 `min-w-0`을 함께 지정해 flex 아이템의 최소 너비 제약 없이 안전하게 수축하고 말줄임(`text-overflow: ellipsis`) 처리되어야 한다.
- **FR-3 (배지 상태·문구·스타일 보존)**: 배지의 `tone`(`isApproved ? 'success' : 'sky'`), `size="sm"`, 텍스트(`isApproved ? '확정됨' : '미리보기 중'`)와 헤더 행 간격(`gap-2.5`)은 기존 동작을 그대로 유지해야 한다.
- **FR-4 (타 `Badge` 사용처 무회귀)**: 공통 `Badge` 컴포넌트(`packages/embed/components/ui/Badge.tsx`)를 수정하지 않음으로써 `Badge` 전체 사용처(9파일 16곳), 특히 의도적 줄바꿈을 사용하는 `StatusBadge.tsx` `data-skip-reason` 배지(`whitespace-normal [overflow-wrap:anywhere]`)에 어떠한 클래스 충돌이나 회귀도 발생하지 않아야 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (최소 변경 및 영향 국소화)**: 변경 파일은 3개로 한정한다 — 제품 `packages/embed/components/AgentPreviewPanel.tsx`, 단위 테스트 `packages/embed/components/AgentPreviewPanel.test.tsx`, E2E `e2e/tests/ui/panel-narrow.spec.ts`(N-6, AC-6 브라우저 확인)(`packages/embed/components/ui/Badge.tsx` 무수정).
- **NFR-2 (패키지·문법·인코딩 규약 준수)**: `@csspicker/embed`는 Node 내장 모듈을 import하지 않으며, TypeScript strict(`verbatimModuleSyntax`, `erasableSyntaxOnly`)·UTF-8 No BOM·순수 LF·2-space 들여쓰기를 준수한다.
- **NFR-3 (빌드 및 테스트 무결성)**: pnpm 모노레포 환경(현재 HEAD `0679905`, `intent.md` 기재 기준 `06d96d3`)에서 `pnpm --filter @csspicker/embed test`와 `pnpm --filter @csspicker/embed build`가 오류 없이 종료 코드 0으로 통과해야 한다.

## 6. 인터페이스 · 데이터 스키마
- **확정 — 적용 방식 결정 (사용처 `className` 지정)**:
  - `packages/embed/components/AgentPreviewPanel.tsx` 헤더 행의 마크업 클래스 계약:
    - 컨테이너: `<div className="flex items-center justify-between gap-2.5">` (유지)
    - 제목: `<h2 className="min-w-0 truncate text-[15px] font-semibold text-slate-800">{session.title}</h2>` (`min-w-0` 추가)
    - 배지: `<Badge tone={isApproved ? 'success' : 'sky'} size="sm" className="shrink-0 whitespace-nowrap">{isApproved ? '확정됨' : '미리보기 중'}</Badge>` (`className` 추가)
- **기각된 대안 (공통 `Badge.tsx` `BASE` 수정)**:
  - `packages/embed/components/ui/cn.ts`의 `cn()`이 `tailwind-merge` 없이 단순 문자열 결합(`join(' ')`)만 수행하므로, `Badge.tsx` `BASE`에 `whitespace-nowrap`을 넣으면 `StatusBadge.tsx` `data-skip-reason` 배지의 `className="whitespace-normal [overflow-wrap:anywhere]"`와 `whitespace-nowrap whitespace-normal` 충돌이 발생해 Tailwind CSS 선언 순서에 따라 의도적 줄바꿈이 깨질 위험이 있다.
  - 반면 `PlainControlsSection.tsx` `data-fallback-key` 배지에서 이미 사용처 `className="shrink-0"` 패턴을 채택하고 있어, 사용처 지정이 기존 코드베이스 관례와 일치하고 영향 범위가 가장 좁다.
- **외부 API / 공유 스키마 변경**: 해당 사항 없음(`PreviewSession` 등 `@csspicker/shared` 타입 변경 없음).

## 7. 예외 · 엣지 케이스
- **매우 긴 연속 문자열(공백 없는 영문·URL·식별자 등) 제목**: `<h2>`에 `min-w-0`과 `truncate`(`overflow-hidden text-ellipsis whitespace-nowrap`)가 함께 적용되므로, 공백 없는 긴 문자열에서도 `<h2>`가 flex 최소 콘텐츠 너비로 팽창해 배지를 밀어내거나 가로 넘침을 유발하지 않는다.
- **상태 전환('미리보기 중' ↔ '확정됨')**: `isApproved`가 `false`('미리보기 중', 6자)에서 `true`('확정됨', 3자)로 바뀌거나 그 반대일 때도 `shrink-0 whitespace-nowrap`이 동일하게 적용되어 배지 높이 변동이나 줄바꿈이 발생하지 않는다.
- **짧은 제목**: `justify-between gap-2.5`가 유지되므로 제목은 왼쪽, 배지는 오른쪽 정렬되며 최소 `gap-2.5` 간격이 유지된다.
- **`StatusBadge` 줄바꿈 호환성**: `Badge.tsx`를 변경하지 않으므로 `StatusBadge.tsx`의 긴 `skipReason` 텍스트는 기존대로 `whitespace-normal [overflow-wrap:anywhere]`로 정상 줄바꿈되며 `StatusBadge.test.tsx`가 회귀 없이 통과한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: `packages/embed/components/AgentPreviewPanel.tsx`의 `<h2>`가 `min-w-0`과 `truncate` 클래스를 모두 가진다.
- **AC-2**: `packages/embed/components/AgentPreviewPanel.tsx`의 상태 `<Badge>`가 `isApproved === false`('미리보기 중') 및 `isApproved === true`('확정됨') 양쪽 상태에서 모두 `shrink-0`과 `whitespace-nowrap` 클래스를 가진다.
- **AC-3**: `packages/embed/components/AgentPreviewPanel.test.tsx`에 긴 제목 렌더링 시 제목 `<h2>`의 `min-w-0`·`truncate`와 상태 배지의 `shrink-0`·`whitespace-nowrap`을 검증하는 단위 테스트가 추가되어 통과한다.
- **AC-4**: `packages/embed/components/ui/Badge.tsx`는 수정되지 않았으며, `packages/embed/components/StatusBadge.test.tsx`와 `packages/embed/components/ui/display-layout.test.tsx`를 포함한 전체 `pnpm --filter @csspicker/embed test`가 Exit Code 0으로 통과한다.
- **AC-5**: `pnpm --filter @csspicker/embed build`가 Exit Code 0으로 통과한다.
- **AC-6**: 긴 제목의 미리보기 상태(브라우저/실측 환경 가용 시)에서 '미리보기 중' 배지가 1줄로 유지되고 제목이 말줄임 처리됨을 확인한다(미가용 시 사유 기록).

## 9. 가정과 리스크
- **결정 사항 (D-01 승계)**: `planned/INT-20261224-130822`와 합치지 않고 별개 intent로 유지한다(근거: `130822`는 버튼 행과 가로 넘침이 대상이고 모듈 목록에 `AgentPreviewPanel`과 `Badge`가 없음 / 폐기 대안: `130822`에 병합).
- **가정**:
  - `AgentPreviewPanel`을 감싸는 상위 `<Panel>` 및 사이드 패널 컨테이너가 자체 너비 제약(`overflow` 또는 고정/최대 폭)을 제공하고 있으며, 그 내부 헤더 행의 수축 분배만 정상화하면 배지 접힘이 해소된다.
  - `intent.md` 작성 시점의 HEAD는 `06d96d3`, 현재 HEAD는 `0679905`이나 `AgentPreviewPanel.tsx` 헤더 행 및 `Badge.tsx` `BASE`·`BADGE_SIZES`·`Badge` 코드는 변동 없이 동일하다.
- **리스크 및 완화**:
  - **리스크 1 (브라우저 재현 환경 제약)**: `intent.md` 조사 단계에서는 긴 제목을 실제 브라우저에서 재현하지 않고 코드 클래스와 `INT-20261224-124920` 기록(`result.md` "비차단 NOTE"·"잔여 리스크 및 후속" 절)만 확인했다. → 구현 단계에서 단위 테스트로 클래스 계약을 고정하고, 가능하면 브라우저(또는 Storybook/로컬 데모)에서 긴 제목 미리보기를 띄워 시각적 1줄 유지 여부를 교차 확인한다.
  - **리스크 2 (다른 화면의 유사 `Badge` 접힘)**: `Badge` 전체 사용처 9파일 16곳 중 다른 flex 행에 배치된 배지는 이번 범위 밖이다. → 추후 유사 접힘이 발견되면 별도 intent로 처리하거나 `cn` 유틸에 병합 전략을 도입할 때 일괄 검토한다.

### 인계 충실성 대조표 (11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (`IDEA-20261225-002823`) | §1 | §2 | 반영 완료 |
| ② 문제·영향 | `## 문제` (3줄 접힘, embed 패널 사용자) | §1·§2 | §5 | 반영 완료 |
| ③ 제안 결과 | `## 제안 결과` (배지 1줄, 제목 말줄임) | §4·§8 | §3 | 반영 완료 |
| ④ 영향 시스템·코드 위치 | `## 영향` + `- 참조:` (`AgentPreviewPanel.tsx` 헤더 행, `Badge.tsx`, `result.md` 등) | §3 | §2 | 반영 완료 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (공통 `Badge` 영향 범위 vs 사용처 `className`) | §5·§7 | §5 | 반영 완료 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (`INT-20261224-130822` 미병합) | §9 | §5 | 반영 완료 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (130822 대상, 배지 문구 변경 제외) | §2 | §5 | 반영 완료 |
| ⑧ 용어·표기·선호·기각 접근 | `## 제약` + `- D-01:` (공통 `Badge.tsx` 수정 기각, 사용처 `className` 채택) | §6·§7 | §5 | 반영 완료 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`/현재 `0679905`, `pnpm --filter @csspicker/embed test`·`build`, 미재현 메모) | §5·§9 | §2·§4 | 반영 완료 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`- 없음`) · `## 제약` (방식 spec 확정) | §9·§10 | §5 | 반영 완료 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (긴 제목 재현 후 수정, specplan 선행) | §1·§9 | §3·§6 | 반영 완료 |

- **모의 독해 판정**: 통과 — 새 세션이 `spec.md`·`plan.md`만으로 대상 파일·위치(`AgentPreviewPanel.tsx` 헤더 행의 `h2`·`Badge`), 채택/기각 근거(`cn.ts` `cn()`·`StatusBadge.tsx` `data-skip-reason` 배지), 테스트 추가 위치 및 검증 명령(`pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`)을 모호함 없이 즉시 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
