# Result: 인스펙터 패널 컴포넌트·글자 크기 전반 확대
- Intent: [INT-20261217-230925](intent.md) | 완료일: 2026-12-18 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 인스펙터 패널 내부를 한 단계 확대했다 — `.cp-embed-root` 본문 14px→15px, 보조 11px→12px·12px→13px, 10px 모노 10px→11px, floating/right 도킹 폭 380px→420px, 버튼·입력·셀렉트 최소 높이 32px 보장.
- `packages/embed` 31파일 수정(CSS 1파일 `embed/styles.css`, ui 프리미티브 7 + 테스트 3, `InspectorPanel.tsx`, 패널 내부 컴포넌트 18파일; `ToggleButton.tsx`는 Button 래퍼로 무변경)으로 FR-1~FR-8·AC-1~AC-10·NFR-1~NFR-5·T-01~T-08을 모두 충족했다.
- 범위 밖(`PickToolbar`, `lib/overlay/*`, `@source not` 5컴포넌트, `packages/shared`) diff 0건, `zAgent-code-tester` 전 검증 Pass·`zAgent-conformance-reviewer` 1-pass `PASS`(컨벤션 13/13·미확인 0건).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/embed/styles.css` | 수정 | `.cp-embed-root` 15px·`[data-dock='floating']`/`[data-dock='right']` 폭 420px |
| `packages/embed/components/ui/{Button,Input,Select,Textarea,Badge,Banner,Panel}.tsx` | 수정 | 텍스트·패딩 한 단계 확대 및 Button/Input/Select 최소 높이 32px |
| `packages/embed/components/ui/{Button,form-controls,display-layout}.test.tsx` | 수정 | 확대된 크기 유틸리티 클래스 문자열 단언 갱신 |
| `packages/embed/embed/InspectorPanel.tsx` | 수정 | 패널 컨테이너·헤더 버튼 텍스트/패딩/간격 확대(범위 밖 `PickToolbar` 렌더부 무변경) |
| `packages/embed/components/**`(패널 내부 컴포넌트 18파일) | 수정 | 본문·보조 텍스트 크기·패딩·간격 1.15~1.2배 확대 |
| `docs/intent/done/INT-20261217-230925-inspector-panel-ui-scale-up/**` | 이동/신규 | `intent.md`·`spec.md`·`plan.md`·`result.md` 완료 전이(`active/` → `done/`) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계 명세(FR-1~FR-8, AC-1~AC-10, 배경·결정·참조의 `경로:라인` 기반) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed typecheck` Exit 0, `pnpm lint` Exit 0(oxlint + invariants 18 pass + verify-docs OK), `pnpm format:check` Exit 0(555 files) — 1차 실패 2파일(`QueueItemRow.tsx`·`StyleRequestInput.tsx`) 포맷 수정(수정 1/3회차) 후 재판정 Pass |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed test` Exit 0 — 123 files / 928 tests passed |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `zAgent-code-tester`: Playwright E2E `ui-shadcn` `layer-cycling.spec.ts`·`dom-move-ui.spec.ts` Exit 0 — 3 passed, 콘솔 에러 0건(420px 확장 겹침 회귀 없음) |
| 전역 배포(sync/Status)·인코딩 | Pass / 빌드 Pass | `pnpm --filter @csspicker/embed build` Exit 0 — `inspector.iife.js` 536,330 bytes(상한 563,200 bytes, 여유 26,870) / `pnpm build` Exit 0 / 인코딩 UTF-8 No BOM·순수 LF·끝 개행 / 환경 참고: Linux에서 `CI=true pnpm install --frozen-lockfile --prefer-offline`로 node_modules Linux 바이너리 정리(추적 파일 변경 0) |
| 정합성 게이트 | `조건부-실행` / 근거: Tier 2(저위험 3조건 중 변경 파일 31개 > 3개·FR+AC 18건 > 3건 미충족) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) — `zAgent-conformance-reviewer` 1-pass `PASS` |
| zAgent-conformance-reviewer | `PASS` | FR-1~8·AC-1~10·NFR-1~5·T-01~08·Plan Step 1~8·DoD 전건 PASS, 컨벤션 13/13 적합, 미확인 0건, 2-pass 없음 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `- (해당 사항 없음)`
- 알려진 제약: 번들 크기 상한 여유 26,870 bytes(추가 UI 확대 시 빌드 가드 재확인 필요) / 롤백: `git checkout -- packages/embed` 및 `docs/intent/` `done/` → `active/` 복원

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미사용(활성 조건 미충족) · 커밋/PR: `- (미확정)` — 후속 `z_skill_git_commit`으로 해당 범위만 커밋 예정
