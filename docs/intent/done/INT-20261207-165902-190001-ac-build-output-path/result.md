# Result: 빌드 출력 경로 변경 반영 — INT-20261206-190001 AC 개정
- Intent: [INT-20261207-165902](intent.md) | 완료일: 2026-12-07 | Tier: 1 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `INT-20261206-190001`(done) `spec.md` §1 목표·§2 In-scope 3번째 항목을 현행 파이프라인(`outDir: 'output'`, `output/chrome-mv3` 검증, 구버전 `output/` 미존재 가드 부재) 기준으로 정정하고 `## 개정 이력` 1줄(2026-12-07·사유·근거 `1e006da`)을 추가했다(커밋 `eb19c6c`, 7줄 변경).
- 소스·설정·빌드 스크립트 변경 0건, `.bak` 0건, 대상 문서 외 FR/AC·문구 무변경.
- `verify-invariants` Exit 0. `verify-docs`는 저장소 기존 결함(r4=11·draft=18 — 전이 전 r4=12, 기준 커밋 `c7940b1`에서 r4=13·Exit 1로 동일 재현)으로 Exit 1이며 본 변경 유발 0건·비차단.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/spec.md` | 수정(커밋 `eb19c6c`, +5/−2) | §1 목표·§2 In-scope 3번째 항목 현행화 + `## 개정 이력` 1줄 추가 |
| `docs/intent/done/INT-20261207-165902-190001-ac-build-output-path/result.md` | 신규 | 본 완료 보고(5대 필수 섹션) |
| `docs/intent/done/INT-20261207-165902-190001-ac-build-output-path/intent.md` | 수정 | `status: done`·T-01~T-03 `[x]`·`## 결과` 1줄 추가 |
| `docs/intent/INDEX.md` | 수정 | 폴더 스캔 기준 전체 재작성(active 1→0, done 15→16) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | `설계: 생략(Tier1 Fast-path)` | `plan.md` §1 Tier 1 산정(문서 전용·단일 문서·소스·설정·스크립트 변경 0) |
| 정적 분석·린트 | 부분 Pass(비차단) | `node scripts/verify-invariants.mjs` → `verify-invariants: OK (위반 0건)` `exit 0` / `node scripts/verify-docs.mjs` → `r1=0 r2=0 r3=0 r4=11 r5=0 draft=18` `exit 1`(전이 전 `r4=12`, 잔존 11건 전부 `planned/INT-20261207-165904` spec). 기준 커밋 `c7940b1`의 `git archive` 스냅샷에서 `r4=13` `exit 1`로 동일 재현(본 변경 유발 0), `--warn-only` `exit 0` |
| 단위·통합 테스트 | 미수행(사유: 문서 전용, 코드·설정·스크립트 diff 0건) | `git show --stat eb19c6c` — 소스·빌드 스크립트 0건 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비 F-E 문서 전용 변경) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 부분 Pass | 배포·동기화 미수행(문서 전용) / 인코딩: 대상 3문서 UTF-8 No BOM·CR 0·파일 끝 개행 `0a` 확인 |
| 정합성 게이트 | `생략(문서전용)` / 근거: 코드·설정·스크립트·배포 경로 diff 0건 / 방식: 해당 없음 / 미검증: 해당 없음 | §A 매트릭스 1호(문서 전용) |
| zAgent-conformance-reviewer | 미수행(사유: `생략(문서전용)` — 대조할 코드 변경 0건) | §A 1호 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `verify-docs` r4(줄번호 참조)·draft 카운트 기존 결함 정리(`165902`·`165904` 문서 및 planned 다수) — 본 intent 범위 밖.
- 알려진 제약: 대상 `190001` spec의 §3·§4·§8 등 다른 섹션에 `.output`/구버전 `output/` 부재 가드 표현이 남아 있어 문서 전체 표현 일관성 불일치는 잔존한다(본 intent는 §1·§2 3항만 정정). `005538` `result.md:39`의 “§2 In-scope 2·4항” 번호 표기도 미수정. / 롤백: `git revert eb19c6c`(문서 단독 커밋 아님 — 릴리스 부기 포함) 또는 대상 `spec.md` 변경 2개 hunk만 선택 복원.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 순수 intent 문서 관리 — `CHANGELOG.md` `[0.1.47]`·`VERSION_HISTORY.md` v0.1.47로 갈음) · 커밋/PR: `eb19c6c` · (미확정: 본 완료 전이 커밋)
