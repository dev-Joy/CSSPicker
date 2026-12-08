# Result: token-batch E2E flaky 재분류(재발 관측 기반)
- Intent: [INT-20261207-213140](intent.md) | 완료일: 2026-12-08 | Tier: 1 (자동 판정 — plan §1 T-01 기준, T-02 미진입으로 재산정 없음) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- flaky 미재현 종료(5회 연속 통과, 회차 1~5): 전체 스위트 `pnpm test:e2e` 5회 연속 token-batch ✓(2026-12-08 12:45~12:50, HEAD `5cb3abc`, fresh 빌드·globalSetup preflight 통과, 1.9~2.0s, 카운트 1/5~5/5) — spec FR-5·AC-4 종료 조건 N=5 충족. 증거: [observation-log.md](observation-log.md) 회차 1~5, 원시 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-{124522,124645,124758,124917,125045}.log`.
- T-01(관측 절차·수집 항목 고정)은 커밋 `9327ab2`에서 완료(`e2e/README.md` 관측 섹션, `observation-log.md` 신규). T-02(재발 시 원인 분류·처리)는 재발 미발생으로 트리거 없이 종료(FR-6·FR-7 미진입).
- quarantine·테스트·제품 코드 수정 0건, retry 도입·timeout 상향 0건. 기존 2026-12-07 실패 2건(회차 0)은 원인 `미분류`로 유지.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/README.md` | 수정(`9327ab2`) | `## token-batch flaky 재발 관측 (INT-20261207-213140)` 섹션 추가(:117) — 원칙·수집 항목 ①~⑦·재발 즉시 보존·기록 형식·종료 조건 N=5 |
| `docs/intent/done/INT-20261207-213140-token-batch-flaky-reclassify/observation-log.md` | 신규(`9327ab2`)·수정 | 회차 0-1·0-2(사전 기록, 미분류) 등재 후 회차 1~5(카운트 1/5~5/5) 추가 |
| `docs/intent/done/INT-20261207-213140-token-batch-flaky-reclassify/result.md` | 신규 | 본 완료 보고 |
| `docs/intent/done/INT-20261207-213140-token-batch-flaky-reclassify/intent.md` | 수정·이동 | `status: done`, T-01 `[x]`, T-02 `[-]`(재발 미발생), `## 결과` 추가 |
| `docs/intent/INDEX.md` | 재작성 | 213140 active → done 반영 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | `설계: 생략(Tier1 Fast-path)` | plan §1 Tier 1(T-01 비배포 문서 2건, 코드·설정·스크립트 diff 0건); T-02 미진입으로 재산정 대상 없음 |
| 정적 분석·린트 | 미수행(사유: T-01 회차 `zAgent-code-tester` 원시 출력이 본 완료 인계에 포함되지 않음; 커밋 `9327ab2` 메시지에 spec.md `verify-docs` no-line-ref 교정 기재, 이번 회차는 문서 전용) | 커밋 `9327ab2` 메시지 |
| 단위·통합 테스트 | 미수행(Tier1 최소 확인·문서 전용) | — |
| 관측 회차(E2E 전체 스위트) | Pass — token-batch 5/5 연속 ✓ | `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124522.log`(36 passed, 1.9s) · `-124645.log`(36 passed, 2.0s) · `-124758.log`(35 passed/1 failed, token-batch 1.9s) · `-124917.log`(34 passed/2 failed, token-batch 1.9s) · `-125045.log`(36 passed, 1.9s); `observation-log.md` 회차 1~5 |
| 제약 확인(AC-6·AC-7) | Pass | `rg -n "retries" e2e/` 2건 모두 `e2e/README.md`(:77·:119) 금지 문구뿐(설정 키 0건); `e2e/playwright.config.ts`·`e2e/tests/ui/token-batch.spec.ts` 최종 변경 커밋 `d46f39f`(본 intent 이전); 본 intent 커밋 `9327ab2` 변경분 `packages/*` 0건 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(Tier1·문서 전용; 관측 회차의 Playwright E2E는 위 행으로 갈음) | — |
| 전역 배포(sync/Status)·인코딩 | 배포 미해당(`[배포·계약 자산 경로]` 변경 0건) / 인코딩: UTF-8 No BOM·LF·파일 끝 개행 확인 | `zAgent-intent-manager` 작성 후 재독 확인 |
| 정합성 게이트 | 이번 회차: `생략(문서전용)` / 근거: 코드·설정·스크립트·배포 경로 diff 0건(observation-log.md·result.md·intent.md·INDEX.md만 변경) / 방식: 해당 없음 / 미검증: 해당 없음. T-01 회차: `생략(Tier1)`(plan §4) | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | 미수행(사유: `생략(문서전용)`·T-01 `생략(Tier1)`) | — |

## 잔여 리스크 및 후속
- 후속 intent 후보: 관측 회차에서 범위 밖 spec 동반 실패 3건 관측(원인 판단 안 함) — ① 회차 3 `isolation.spec.ts:82:12` `AssertionError`(`claimedBItem.verification?.resolvedFile !== undefined` falsy), 사본 `${TMPDIR}csspicker-flaky/obs/isolation-r3/` ② 회차 4 `[monorepo] symlink.spec.ts:72:33` `toContain` 실패(Expected `"ambiguous"`, Received `["exact", "anchored"]`) ③ 회차 4 `[ui-shadcn] daemon-429-notices.spec.ts:40` `hoverPickTarget`(`e2e/support/ui.ts:278:6`) `Timeout 10000ms`, 사본 `${TMPDIR}csspicker-flaky/obs/r4/`.
- 알려진 제약: 원시 로그·아티팩트 사본은 `${TMPDIR}`(`/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/`) 보관으로 재부팅 시 정리될 수 있어 영속 미보장(spec E-8) — 소실 시 `observation-log.md` 발췌가 유일 증거. 회차 0(2026-12-07) 실패 2건은 `미분류`로 남으며 5회 미재현이 원인 부재를 증명하지 않는다(재발 시 `e2e/README.md` 절차로 신규 intent 재개). intent 기록("전체 2회 중 1회 실패")과 보존 로그(2건 모두 실패) 불일치(spec E-7·R-3)는 사실 병기만 유지.
- 롤백: 문서 전용 — `git checkout -- docs/intent` 또는 해당 커밋 revert.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md) · 관측 기록: [observation-log.md](observation-log.md)
- 워크로그: 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `9327ab2`(T-01) · 관측 기준 HEAD `5cb3abc` · 완료 전이 커밋 - (미확정)
