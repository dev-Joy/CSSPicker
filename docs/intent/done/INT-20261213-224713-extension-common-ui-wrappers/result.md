# Result: 확장 공통 UI 컴포넌트 및 Wrapper 추출
- Intent: [INT-20261213-224713](intent.md) | 완료일: 2026-12-15 (구현 커밋 `981643c` 2026-12-14) | Tier: 2 ([plan.md](plan.md) §1) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `packages/extension/components/ui/`에 의존성 없는 경량 `cn` 유틸과 공통 Wrapper 8종(`Button`·`ToggleButton`·`Textarea`·`Select`·`Input`·`Badge`·`Panel`·`Banner`) 및 `index.ts`를 신설하고, 기존 사이드패널 컴포넌트의 중복 Tailwind 스타일을 공통 컴포넌트로 일괄 전환했다(커밋 `981643c`, v0.1.174).
- `<button>` 22개(`Button` 14 + `ToggleButton` 8), `Textarea` 4·`Select` 3·`Input` 2, `Badge` 14·`Panel` 7·`Banner` 9건으로 전환했고, 비대상 `<input>`(range 1·checkbox 4·radio 1)은 원시 요소로 보존했다.
- 태스크: `T-01`~`T-07` 모두 완료. 구현·인덱스 갱신은 2026-12-14 커밋, done 전이 시점(2026-12-15) HEAD에서 품질 게이트를 재검증했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/ui/cn.ts` | 신규 | 외부 의존성 없는 falsy 필터·공백 결합 클래스 병합 유틸 |
| `packages/extension/components/ui/Button.tsx`·`ToggleButton.tsx` | 신규 | `variant`·`size`·`className` 조합, 기본 `type="button"`, `aria-pressed` 토글(`sky`/`slate` 톤) |
| `packages/extension/components/ui/Textarea.tsx`·`Select.tsx`·`Input.tsx` | 신규 | 폼 입력 Wrapper(`size`·`mono`, `ref`·네이티브 속성 전달) |
| `packages/extension/components/ui/Badge.tsx`·`Panel.tsx`·`Banner.tsx` | 신규 | 표시·레이아웃 Wrapper(`tone`·`size`, 시맨틱 `as` 태그·`padding`/`density`) |
| `packages/extension/components/ui/index.ts` | 신규 | 공통 UI named re-export |
| `packages/extension/components/ui/*.test.ts(x)` (5개) | 신규 | `cn`·`Button`·`ToggleButton`·form-controls·display-layout 단위 테스트 |
| `packages/extension/components/*.tsx` (21개) · `entrypoints/sidepanel/App.tsx` | 수정 | 원시 `<button>`·`<textarea>`·`<select>`·`<input>`·배지·패널·배너 스타일을 공통 Wrapper로 전환, 미세 불일치 3곳 정규화 |
| `docs/code-asset-index/COMPONENTS.md` | 수정 | `components/ui/*` 자산 반영(672건, 2026-12-14 09:45:36) |
| `CHANGELOG.md`·`VERSION`·`VERSION_HISTORY.md`·`package.json` | 수정 | v0.1.174 릴리스 기록 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 수행(spec/plan 산출) | [spec.md](spec.md) §6·§8 AC-1~8, [plan.md](plan.md) Step 1~7 |
| 정적 분석·린트 | Pass | 2026-12-15 HEAD `981643c` 재실행: `pnpm --filter @csspicker/extension typecheck` → exit 0, `pnpm lint` → exit 0 (oxlint 0 errors / 1 warning — 기존 `RangeInput.test.tsx:98` `no-setter-return`, 본 커밋 무관; `verify-invariants` 16/16 Pass; verify-docs `r1=0 r2=0 r3=0 r4=0 r5=0`) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` → 108 files / 749 tests Pass (신규 `components/ui` 테스트 5개 파일 포함, `Breadcrumb`·`RangeInput`·`ScopeSelector` 기존 단언 포함) |
| 빌드·포맷 | Pass | `pnpm --filter @csspicker/extension build` → exit 0 (`[verify-manifest] ok`, 837.05 kB), `pnpm format:check` → exit 0 |
| 범위 경계(AC-7)·의존성(AC-1) | Pass | `git show --stat 981643c`에 `packages/daemon`·`packages/mcp-server`·`packages/shared`·`examples/`·`THIRD_PARTY_NOTICES.md`·`packages/extension/package.json`·`pnpm-lock.yaml` 변경 0건 |
| 브라우저 검증(ego→Aside→Playwright) | 근거 없음 | 커밋 `981643c`·intent 문서에 브라우저 검증 기록 없음(Tier 2 완료 조건 비요구) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 배포·계약 자산 경로 변경 0건) | — |
| 정합성 게이트 | `조건부-실행` / 근거: Tier 2 + plan.md §4·§6 지정 / 방식: `1-pass` (2026-12-15 사후 검증 완료) / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` (2026-12-15 사후 1-pass) | 요구 ID 대조 26/26 PASS(FR-1~6·NFR-1~5·AC-1~8·T-01~07) · 컨벤션 SSOT 13/13 PASS · 회귀 라우팅 없음 · 비차단 노트 2건(NOTE-1: `spec.md §3.1` 7개 파일 실제 배지 `<span>` 합계 14곳으로 명세 13곳 합산 오기 보정·누락/회귀 없음; NOTE-2: `Textarea`·`Select` 테두리 색 `spec.md §6.2` 표 예시 `border-slate-200` 대신 기존 7개 폼 파일 실제 클래스 `border-slate-300` 유지·NFR-4 무회귀 보존) |

## 잔여 리스크 및 후속
- 사후 정합성 리뷰(`zAgent-conformance-reviewer`, 2026-12-15 1-pass) 완료 — `PASS_WITH_NOTES`(요구 26/26 PASS, 컨벤션 SSOT 13/13 PASS, 회귀 라우팅 없음). 비차단 노트 2건: ① NOTE-1(`Badge` 13곳 vs 14곳): `spec.md §3.1` 지정 7개 파일의 실제 배지 `<span>` 합계가 14곳으로 명세 합산 오기 보정(누락 없음·회귀 없음) ② NOTE-2(`Textarea`·`Select` 테두리 색): `spec.md §6.2` 표 예시 `border-slate-200` 대신 기존 7개 폼 파일의 실제 클래스 `border-slate-300` 유지(NFR-4 무회귀 보존).
- 경량 `cn`은 `tailwind-merge`를 쓰지 않으므로 동일 유틸리티 그룹 중복 전달 시 CSS 우선순위 충돌 가능 — spec §6.3 직교 클래스 분리 규약으로 대응. / 롤백: `git revert 981643c`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` — 미기록(사유: `docs/works/` 미존재) · 커밋/PR: `981643c` refactor: 확장 공통 UI Wrapper 컴포넌트 추출 및 기존 컴포넌트 마이그레이션
