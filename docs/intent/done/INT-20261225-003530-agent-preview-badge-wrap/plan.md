# Plan: 긴 미리보기 제목 옆 '미리보기 중' 배지 접힘 수정
- Intent: [INT-20261225-003530](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:30+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 2 (Standard)**
- **근거**:
  - `@csspicker/embed` 단일 패키지의 UI 컴포넌트(`packages/embed/components/AgentPreviewPanel.tsx`)·대응 단위 테스트(`packages/embed/components/AgentPreviewPanel.test.tsx`)·E2E(`e2e/tests/ui/panel-narrow.spec.ts` N-6)만 수정하는 국소 UI 레이아웃 버그 수정이다.
  - 공유 계약(`packages/shared`), 백엔드/데몬(`packages/daemon`), MCP 서버(`packages/mcp-server`), 전역 배포·계약 자산에는 변경이 없다.
  - 공통 컴포넌트(`Badge.tsx`) 수정 대신 사용처 `className` 지정이라는 설계 선택과 신규 단위 테스트 추가가 수반되므로 Tier 1(단순 오타·문구)이 아닌 Tier 2로 산정한다.

## 2. 실행 순서 (Steps)
- **전제**: 수정 파일은 `spec.md` NFR-1의 3개(제품 1·단위 테스트 1·E2E 1)다. E2E는 브라우저 확인(AC-6)용 `e2e/tests/ui/panel-narrow.spec.ts` N-6이다(Step 4).

1. **Step 1 — 현상 재현 및 대상 코드 확인**
   - 대상: `packages/embed/components/AgentPreviewPanel.tsx` 헤더 행(제목 `h2`·상태 `Badge`), `packages/embed/components/AgentPreviewPanel.test.tsx`
   - 작업: `intent.md` 인계 지시에 따라 긴 제목(예: 40자 이상 한글·연속 문자열) 조건에서 헤더 행의 `<h2>`와 `<Badge>` 클래스 구성을 확인하고, 브라우저/로컬 데모 환경이 가용하면 3줄 접힘 현상을 사전 확인한다(HEAD `0679905`, 기준 `06d96d3`).
   - 검증: `packages/embed/components/AgentPreviewPanel.tsx`의 `h2`·`Badge`에 `min-w-0`·`shrink-0`·`whitespace-nowrap` 부재 확인.
   - 롤백: 읽기 전용 단계(롤백 불필요).
2. **Step 2 — `AgentPreviewPanel.tsx` 헤더 레이아웃 클래스 수정**
   - 대상: `packages/embed/components/AgentPreviewPanel.tsx` 헤더 행의 `h2`·`Badge`
   - 작업:
     - `<h2>` 클래스를 `min-w-0 truncate text-[15px] font-semibold text-slate-800`으로 보강한다.
     - `<Badge>`에 `className="shrink-0 whitespace-nowrap"`을 추가한다(기존 `tone`, `size="sm"`, 텍스트 유지).
     - `packages/embed/components/ui/Badge.tsx`는 수정하지 않는다.
   - 검증: `git diff -- packages/embed/components/AgentPreviewPanel.tsx`로 최소 변경(2줄 내외) 확인.
   - 롤백: `git checkout -- packages/embed/components/AgentPreviewPanel.tsx`
3. **Step 3 — 단위 테스트 보강**
   - 대상: `packages/embed/components/AgentPreviewPanel.test.tsx`
   - 작업: 긴 `session.title`을 가진 미리보기 세션(`isApproved: false` '미리보기 중' 및 `isApproved: true` '확정됨')을 렌더링해 `<h2>`의 `min-w-0`·`truncate`와 상태 `<Badge>`의 `shrink-0`·`whitespace-nowrap` 클래스 존재를 단언하는 테스트를 추가한다(같은 파일 `닫기` 버튼 `shrink-0` `classList` 단언 패턴 준수).
   - 검증: `pnpm --filter @csspicker/embed test` 실행 후 신규 테스트 및 기존 테스트(`StatusBadge.test.tsx`, `display-layout.test.tsx` 포함) 전원 통과 확인.
   - 롤백: `git checkout -- packages/embed/components/AgentPreviewPanel.test.tsx`
4. **Step 4 — 패키지 빌드 및 시각·정합성 검증**
   - 대상: `@csspicker/embed` 패키지 전체
   - 작업: `pnpm --filter @csspicker/embed test` 및 `pnpm --filter @csspicker/embed build`를 실행하고, 브라우저 검증 도구가 가용하면 긴 제목 미리보기에서 배지 1줄 유지 및 제목 말줄임을 확인한다. 이후 정합성 검증(`zAgent-conformance-reviewer` 1-pass)을 수행한다.
   - 검증: 두 명령 모두 Exit Code 0, 정합성 판정 `PASS` 또는 비차단 근거 포함 `PASS_WITH_NOTES`.
   - 롤백: `git checkout -- packages/embed/components/AgentPreviewPanel.tsx packages/embed/components/AgentPreviewPanel.test.tsx`

## 3. Intent 태스크 매핑
| Intent 태스크 | 상태 | 매핑 Step | 비고 |
| :--- | :--- | :--- | :--- |
| `T-01` | 완료 | Step 1 | 긴 제목 재현 및 대상 코드 확인 |
| `T-02` | 완료 | Step 2 | `AgentPreviewPanel.tsx` 헤더 클래스 수정 |
| `T-03` | 완료 | Step 3 | `AgentPreviewPanel.test.tsx` 단위 테스트 보강 |
| `T-04` | 완료 ([result.md](result.md)) | Step 4 | 테스트·빌드 및 브라우저 확인(`panel-narrow.spec.ts` 추가 포함) |

- `active` 전이 시 `T-01`~`T-04`로 분해 완료(2026-12-25).
- 참고: `spec.md` FR-1~FR-4 및 AC-1~AC-6은 Step 2(FR-1~FR-4, AC-1·AC-2), Step 3(AC-3), Step 4(AC-4~AC-6)로 1:1 매핑된다.

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**: `게이트: 조건부-실행 / 근거: Tier 2 embed UI 레이아웃 수정(공유 계약·배포 자산 미수정) / 방식: 1-pass`
- **필수 자동 검증 명령**:
  1. 단위 테스트: `pnpm --filter @csspicker/embed test` (Exit Code 0, `AgentPreviewPanel.test.tsx` 신규 케이스 + `StatusBadge.test.tsx` + `display-layout.test.tsx` 포함 전체 통과)
  2. 빌드·타입 검증: `pnpm --filter @csspicker/embed build` (Exit Code 0)
- **수동/시각 검증 (가능 시)**:
  - 긴 제목의 미리보기 세션 렌더링 시 '미리보기 중' / '확정됨' 배지가 1줄로 유지되고 제목만 말줄임 처리되는지 확인(브라우저 환경 미가용 시 단위 테스트 통과 근거와 미수행 사유 기록).
- **완료 기준**:
  - `packages/embed/components/ui/Badge.tsx` 무변경 확인.
  - `zAgent-code-tester` Pass 보고 + `zAgent-conformance-reviewer` 1-pass `PASS`(또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`).

## 5. 리스크 · 파급
| 리스크 / 제약 | 파급 범위 | 대응 방안 |
| :--- | :--- | :--- |
| 공통 `Badge.tsx` 수정 시 `cn.ts` `cn()` 단순 결합으로 `StatusBadge.tsx` `data-skip-reason` 배지(`whitespace-normal`)와 클래스 충돌 | `Badge` 전체 사용처 9파일 16곳 | `Badge.tsx`는 수정하지 않고 `AgentPreviewPanel.tsx` 헤더 호출부에서만 `min-w-0`·`shrink-0 whitespace-nowrap` 적용(`PlainControlsSection.tsx` `data-fallback-key` 배지 패턴 준수) |
| `INT-20261224-130822`와의 범위 혼동 | 버튼 행 줄바꿈·가로 넘침 영역 | `D-01` 결정에 따라 별개 intent 유지, 버튼 행·배지 문구 변경은 범위 밖으로 엄격히 차단 |
| 사전 조사 단계에서 브라우저 실측 미재현(`result.md` "비차단 NOTE"·"잔여 리스크 및 후속" 절의 모의 데이터 기록만 존재) | 시각적 엣지 케이스 누락 가능성 | Step 1·4에서 긴 제목 재현 확인을 시도하고, Step 3에서 `classList` 단위 테스트로 핵심 CSS 계약을 고정 |
| `intent.md` 기준 HEAD(`06d96d3`)와 현재 HEAD(`0679905`) 차이 | 코드 위치 이동 가능성 | 현재 HEAD 기준 `AgentPreviewPanel.tsx` 헤더 행 및 `Badge.tsx` `BASE`·`BADGE_SIZES`·`Badge` 일치 확인 완료(줄 번호 대신 심볼로 표기) |

## 6. 실행 흐름
```mermaid
flowchart LR
  S1["Step 1: 긴 제목 현상 및 대상 코드 확인"] --> S2["Step 2: AgentPreviewPanel.tsx 클래스 수정"]
  S2 --> S3["Step 3: AgentPreviewPanel.test.tsx 단위 테스트 추가"]
  S3 --> S4["Step 4: embed test / build 실행"]
  S4 --> R1{"zAgent-code-tester Pass?"}
  R1 -- "Fail" --> S2
  R1 -- "Pass" --> C1["zAgent-conformance-reviewer (1-pass)"]
  C1 --> R2{"PASS / PASS_WITH_NOTES?"}
  R2 -- "FAIL" --> S2
  R2 -- "PASS" --> DONE["완료 보고 및 사용자 확인 대기"]
```
