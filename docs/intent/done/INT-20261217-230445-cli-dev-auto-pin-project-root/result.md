# Result: CLI dev 실행 시 프로젝트 루트 자동 고정
- Intent: [INT-20261217-230445](intent.md) | 완료일: 2026-12-17 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- CLI 모든 dev 실행(Vite/generic/`-- <dev-command>` 3분기)에서 루프백 host 검증 후·ready 출력 전에 데몬 `POST /project-roots/bind`로 대상 프로젝트 경로를 자동 고정한다.
- `RunCliDeps.bindProjectRootFn` 주입 훅을 추가하고, 실패 시 토큰 비노출 경고 1줄만 출력한 뒤 dev를 계속 진행한다(dry-run·승인 거부·비루프백·비dev 명령은 미호출).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/cli/src/project-root-bind.ts` | 신규 | 데몬 `POST /project-roots/bind` 호출 헬퍼 |
| `packages/cli/src/cli.ts` | 수정 | `RunCliDeps.bindProjectRootFn` 주입 훅·`runDev` 자동 고정 호출 삽입 |
| `packages/cli/src/cli.test.ts` | 수정 | 자동 고정 호출·실패 계속·미호출 분기 테스트 추가 |
| `package.json`·`VERSION`·`CHANGELOG.md`·`VERSION_HISTORY.md` | 수정 | 릴리스 메타 커밋 포함 |
| `docs/intent/done/INT-20261217-230445-cli-dev-auto-pin-project-root/**` | 이동/신규 | `intent.md`·`spec.md`·`plan.md`·`result.md` 완료 전이(`active/` → `done/`) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계 명세 |
| 정적 분석·린트 | Pass | `pnpm --filter csspicker typecheck` Exit 0 |
| 단위·통합 테스트 | 미수행(인프라 제약) | `pnpm --filter csspicker test`는 현재 환경의 rolldown wasi binding(`./rolldown-binding.wasi.cjs`) 누락으로 실행 불가(코드 실패 아님) — 비차단 |
| 브라우저 검증(ego→Aside→Playwright) | 해당 없음(CLI 변경) | - |
| 전역 배포(sync/Status)·인코딩 | 인코딩 Pass | UTF-8 No BOM·CR 0·EOF LF, 신규 외부 의존성 0건, `packages/shared`·`packages/daemon`·`packages/embed` diff 0건 |
| 정합성 게이트 | `조건부-실행` / 근거: 미충족 저위험 조건 ③ (요구 문서 연계 — FR 4건 + AC 4건 = 8건 > 3건; 변경 파일 3개·단일 모듈 `packages/cli`, 조건 ①·② 충족) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | FR-1~4·NFR-1~4·AC-1~3 PASS, AC-4 중 `pnpm --filter csspicker test`만 환경 제약으로 UNVERIFIED(비차단), 컨벤션 13종 PASS, 결함 0건 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `- (해당 사항 없음)`
- 알려진 제약: 테스트 러너 실행 환경 바인딩 누락으로 런타임 테스트 미실행(정적 대조·typecheck로 비차단 처리) / 롤백: `git revert a28d6b1`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미사용(활성 조건 미충족) · 커밋/PR: `a28d6b1` (11 files changed, 740 insertions(+), 14 deletions(-))
