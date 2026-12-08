# Result: overlay Pick 시 stale hover 좌표(cachedPoint) 우선 사용 레이스 수정
- Intent: [INT-20261208-014827](intent.md) | 완료일: 2026-12-08 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `onClick`이 `cachedPoint`와 클릭 좌표의 거리를 `POINTER_MOVE_THRESHOLD_PX`(4) strict `<`로 비교해, 임계 이내는 `cachedPoint`·`currentChainIndex`를 유지하고 초과 시 클릭 좌표로 체인을 재해석·index 0으로 리셋하도록 수정 — hover 반영 전 같은 프레임 click 시에도 클릭한 요소가 Pick 된다.
- 체인 계산을 `buildChain(x,y): CachedCandidate[] | null` 내부 헬퍼로 추출(`controller.ts:166`)하고 `updateHover`(`:240-247`)·`onClick`(`:417-437`)을 재구성 — pending rAF flush는 수행하지 않아 단일 rAF 코얼레싱 성능 특성 유지.
- 회귀 테스트 6건 신규(`controller.test.ts:979`~)로 AC-1~AC-5를 검증, 기존 케이스 무수정. 전체 682 tests·E2E 36 passed·lint/typecheck/format/build Exit 0.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/overlay/controller.ts` | 수정 (최종 diff +37/−15, 구현 중 +52/−15) | `buildChain` 헬퍼 추출(`:166`)·`updateHover` 재구성(`:240-247`)·`onClick` 거리 분기(`:417-437`, strict `<` + `POINTER_MOVE_THRESHOLD_PX`(4) + `cachedPoint` 앵커, 초과 시 클릭 좌표 재해석·index 0·`{source:'chain',index:0}`, 재해석 null 시 pick 생략·컨트롤러 활성 유지, pending rAF flush 미수행) |
| `packages/extension/lib/overlay/controller.test.ts` | 수정 (+263/−0) | 신규 6건(AC-1, AC-2, AC-3, AC-4, AC-5 경계 4px, AC-5 base null) `:979`~, 기존 케이스 무수정 |

- 계약·`packages/shared`·`e2e/`·`scripts/` 변경 0건, 신규 export 0건.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 (Tier 2) | Spec/Plan Gate 착수 시 개방 — spec 10/10·plan 6/6·`updated_at 2026-12-08T12:12:58+09:00` 일치·미해결 질문 0건 |
| 정적 분석·린트 | Pass | `pnpm typecheck` Exit 0 · `pnpm format:check` Exit 0(396 files) · `pnpm lint` Exit 0(oxlint 0·verify-invariants 0·verify-docs r1~r5=0, 기존 draft 25건 경고성) |
| 단위·통합 테스트 | Pass | 실패 테스트 선행 red 실측 `Tests 4 failed \| 678 passed (682)` → 구현 후 `pnpm --filter @csspicker/extension test` Exit 0(98 files / 682 passed) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `build` + `pnpm test:e2e` Exit 0 → E2E 36 passed·0 failed(기준선 stash 측정도 36/0, 회귀 0건), `git diff -- e2e/ packages/shared/` 0줄 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 zAgentSet 배포 대상 아님 — 저장소 코드 변경만) | 저장소 내 변경 전용 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 ③ 미충족(FR 6 + AC 8 = 14 > 3) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS (요구 19/19, 증거 3요소 충족 19/19) | 1-pass 판정 리포트 요약 |

## 잔여 리스크 및 후속
- 후속 intent 후보: 없음(범위 외 항목은 spec §2 Out-of-scope 그대로).
- 알려진 제약: ① 실사용 재현율 미측정(효과 입증은 단위 테스트 AC-1 한정, E2E 스위트는 하네스 대기로 본 레이스를 재현하지 않음) ② 층 순환 후 손떨림 ≥4px 이동 시 층 인덱스 0 리셋(사용자 결정 ②로 수용) ③ spec §3 라인 인용이 수정 전 HEAD `8cf5145` 스냅샷 기준이라 `buildChain` 삽입(+18행)만큼 이동(문서 참조 한정, 코드 영향 0) ④ AC-7·AC-8의 "기존 결함 제외" 전제는 현재 기준선 green으로 해소되어 예외 없이 전체 통과 기준 적용.
- 롤백: `git checkout -- packages/extension/lib/overlay/` 또는 해당 커밋 revert.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 미운영) · 커밋/PR: - (미확정)
