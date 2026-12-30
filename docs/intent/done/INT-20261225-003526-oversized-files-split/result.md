# Result: 1,000줄 초과 파일 5개 책임별 모듈 분리
- Intent: [INT-20261225-003526](intent.md) | 완료일: 2026-12-30 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- Phase 1(`packages/cli/src/mcp-config.ts` → 13줄 + 6파일, 커밋 `cac8582`; `packages/daemon/src/anchor/code-anchor-verifier.ts` → 8줄 + 5파일, 커밋 `f9c633b`)에 이어 Phase 2(`packages/embed/lib/messages/schemas.ts` 1,246줄 → 57줄 파사드 + 7파일, 번들 증감 `+0B`; `packages/embed/embed/InspectorPanel.tsx` 1,430줄 → 808줄 + 3파일, 번들 증감 `+1,952B`) 분리를 완료했다(`parse-style-request.ts` 264줄은 D-02 제외).
- 기존 진입점 4곳의 public export 63개(`11 + 7 + 43 + 2`)를 100% 보존했고 외부 import 경로 변경 0건·기존 테스트 기대값 수정 0건·대상 26파일 전수 ≤ 1,000줄 및 신규 순환 의존성 0건을 달성했다.
- `pnpm lint`·`oxfmt --check` 12/12·`typecheck` 6/6·`build` 6/6(`inspector.iife.js` `675,070 bytes < 786,432`, 여유 `111,362 bytes`), 대상 단위 테스트·Playwright `ui-shadcn` 36/36 + 재빌드 `text-change.spec.ts` 3/3 및 `zAgent-conformance-reviewer` 2-pass `PASS_WITH_NOTES` + `PASS_WITH_NOTES`(코드 결함 0건)로 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/cli/src/mcp-config.ts` (13줄) + `packages/cli/src/mcp-config/*.ts` (6파일) | 수정·신규 | Phase 1: JSON(C)·TOML 파서/편집기 6모듈 분리 및 public export 11개 파사드 유지(커밋 `cac8582`) |
| `packages/daemon/src/anchor/code-anchor-verifier.ts` (8줄) + `packages/daemon/src/anchor/verifier/*.ts` (5파일) | 수정·신규 | Phase 1: 마스킹·JSX 태그/내용·지문 매칭·검증 5모듈 분리 및 public export 7개 파사드 유지(커밋 `f9c633b`) |
| `packages/embed/lib/messages/schemas.ts` (1,246줄 → 57줄) + `packages/embed/lib/messages/schemas/*.ts` (7파일) | 수정·신규 | Phase 2: 메시지 수기 파서 7모듈 분리 및 public export 43개 파사드 유지(번들 증감 `+0B`) |
| `packages/embed/embed/InspectorPanel.tsx` (1,430줄 → 808줄) + `packages/embed/embed/inspector-panel/{panel-helpers,use-panel-messages,use-panel-actions}.ts` (3파일) | 수정·신규 | Phase 2: 보조 함수·메시지·액션 훅 3모듈 분리 및 public export 2개 유지(번들 증감 `+1,952B`) |
| `packages/embed/lib/style-request/parse-style-request.ts` (264줄) | 제외(D-02) | `INT-20261229-215442`로 1,000줄 이하로 축소되어 분리 대상 제외(`T-03` `[-]` 유지) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | 26파일 책임 경계·파사드 public export 63개(`11 + 7 + 43 + 2`) 보존·순환 0건·Phase 1/2 단계적 실행 계획 수립([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 분석·린트 | Pass | `pnpm lint` (Exit 0, 베이스라인 7경고·0오류, `verify-invariants` 19/19, `verify-docs` 0), `oxlint --import-plugin -D import/no-cycle` (신규 순환 0건), `oxfmt --check` (12/12, Exit 0), `pnpm typecheck` (6/6, Exit 0), `pnpm typecheck:e2e` (Exit 0), `pnpm build` (6/6, `inspector.iife.js` `675,070 bytes < 786,432`, 여유 `111,362 bytes`) |
| 단위·통합 테스트 | Pass (환경 제약 예외 포함) | `csspicker` 290/290 · `daemon` anchor 47/47 · `embed` 146/146 (`2,125/2,125`, `optionsRef` 수정 후 핵심 6파일 `307/307`) (환경 제약 예외: Windows NTFS/POSIX 기존 daemon 3파일, 사용자 합의 비차단 예외) |
| 브라우저 검증(Playwright) | Pass | Playwright `ui-shadcn` 36/36 (`contrast-warning` 6 · `layout-controls` 26 · `style-request` 1 · `text-change` 3) + 재빌드 `text-change.spec.ts` 3/3 (콘솔·페이지 에러 0건, 잔류 프로세스 0건) |
| 전역 배포(sync/Status)·인코딩 | Pass | UTF-8 No BOM · 순수 LF · 파일 끝 개행 (전역 배포 대상 저장소 아님) |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 대형 핵심 모듈 구조 분리 / 방식: 2-pass (1차 PASS_WITH_NOTES + 2차 PASS_WITH_NOTES, 코드 결함 0건) / 미검증: Windows NTFS/POSIX 기존 daemon 3파일 환경 제약(사용자 합의 비차단 예외; anchor 47/47 통과), optionsRef 3줄 보정 후 layout-confirm.test.tsx 단독 재실행(보정 전 181/181 및 보정 후 영향 6파일 307/307·E2E 재통과) | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 `PASS_WITH_NOTES` (`6166e51e`) + 2차 `PASS_WITH_NOTES` (`3507d376`), 코드 결함 0건 (비차단 근거: Windows NTFS/POSIX 기존 daemon 3파일 환경 제약 사용자 합의 + `optionsRef` 3줄 보정 전 `layout-confirm` 181/181 및 보정 후 영향 6파일 307/307·E2E 재통과) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 범위 밖 대형 파일(`packages/embed/lib/preview/inline-style.ts`, `packages/embed/lib/style-request/use-style-request-preview.ts`) 분리는 필요 시 별도 아이디어로 관리
- 알려진 제약: Windows 호스트 NTFS/POSIX 기존 daemon 3파일 환경 제약(사용자 합의 비차단 예외; anchor 47/47 통과) 및 `optionsRef` 3줄 보정 후 `layout-confirm.test.tsx` 단독 미재실행(영향 6파일 307/307·E2E 통과) / 롤백: Phase 1 커밋(`cac8582`, `f9c633b`) 및 Phase 2 커밋 `git revert`로 복원 가능

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 저장소) · 커밋/PR: Phase 1 `cac8582`·`f9c633b` / Phase 2 `- (미확정)`
