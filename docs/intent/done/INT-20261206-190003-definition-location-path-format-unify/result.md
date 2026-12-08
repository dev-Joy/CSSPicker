# Result: definitionLocation.file(절대)·reactTarget.location.file(상대) 경로 표기 통일 검토
- Intent: [INT-20261206-190003](intent.md) | 완료일: 2026-12-08 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `definitionLocation.file`을 `projectRoot` 기준 `/`-구분자 상대경로로 저장하도록 통일하고, MCP 응답(`GET /changes/pending`·`POST /changes/claim`)에서 `workspaceRoot` 기준 상대경로로 재계산해 노출한다(스토어 원본 불변).
- 보조 필드(`rawFile`·`verification.candidateFiles`·`definitionLocation`)의 절대경로·`..` 탈출·symlink realpath 탈출을 지정/생략/교차확정 3모드에서 strip하고, 공유 계약 SSOT(core-contract spec §6.1.1·§6.1.2·§6.6.5·§6.6.6)를 선 갱신했다.
- 커밋 `68a44ad`(main, `feat: definitionLocation 경로를 projectRoot 기준 상대경로로 통일`, VERSION 0.1.68→0.1.70), T-01~T-06 전건 완료.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/path/path-relative.ts` | 신규 (+18) | `toPosixRelative`(WSL UNC·구분자·드라이브 문자 정규화 후 상대경로)·`hasParentSegment`(`..` 탈출 판정) 유틸 신설 |
| `packages/daemon/src/path/path-relative.test.ts` | 신규 (+42) | `toPosixRelative`·`hasParentSegment` 단위 테스트 |
| `packages/daemon/src/pipeline/change-pipeline.ts` | 수정 (+13/-7) | `attachDefinitionLocation`에서 `isWithinRoot` 2차 방어 후 `definitionLocation.file`을 `projectRoot` 기준 상대경로로 저장 |
| `packages/daemon/src/pipeline/change-pipeline.test.ts` | 수정 (+42/-6) | 상대경로 저장·루트 밖 `definitionLocation` 미부착 회귀 테스트 |
| `packages/daemon/src/isolation/workspace-isolation-filter.ts` | 수정 (+173/-31) | `rebaseForWorkspaceRoot`(응답 사본 `workspaceRoot` 기준 재계산)·`isAuxiliaryFileOutside`·`shouldExclude` 강화(보조 필드 strip/redact, 3모드 경계) |
| `packages/daemon/src/isolation/workspace-isolation-filter.test.ts` | 수정 (+623/-3) | 재계산·스토어 불변성·루트 밖 제외/strip·symlink realpath·UNC 정규화 회귀 테스트 |
| `packages/daemon/src/routes/changes.test.ts` | 수정 (+48) | `GET /changes/pending`·`POST /changes/claim` 응답 재계산 라우트 테스트 |
| `packages/shared/src/schemas/source-location.ts` | 수정 (+1/-1) | `file` 주석에 `projectRoot` 저장 / `workspaceRoot` 재계산 규약 반영 |
| `packages/shared/src/schemas/react-target.ts` | 수정 (+1/-1) | `SourceLocation` 사용 필드의 경로 기준 주석 정합 |
| `packages/shared/src/schemas/verification.ts` | 수정 (+2/-2) | `resolvedRelativeFile`·`candidateFiles` 재계산/strip 기준 주석 정합 |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 (+7/-5) | §6.1.1·§6.1.2·§6.6.5·§6.6.6에 저장·노출·재계산·루트 밖 처리 규약 명문화(AGENTS.md §4.2 선 갱신) |
| `VERSION`·`package.json`·`CHANGELOG.md`·`VERSION_HISTORY.md` | 수정 | 버전 0.1.68→0.1.70 및 릴리스 이력 반영 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 3 산정·§2 Step 1~6 |
| 정적 분석·린트 | Pass | `zAgent-code-tester` 원시 출력: `pnpm lint` Exit 0(`verify-invariants: OK`, r1~r5=0) · `pnpm format:check` Exit 0(398 files) · `pnpm typecheck` Exit 0(4 패키지) |
| 단위·통합 테스트 | Pass | `pnpm test` Exit 0 — 168파일/1,348테스트(shared 147·daemon 479·extension 682·mcp-server 40) · isolation 테스트 34/34 × 5회 반복 안정 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm typecheck:e2e` Exit 0 · `pnpm test:e2e:core` Exit 0(21 passed) |
| 전역 배포(sync/Status)·인코딩 | Pass | `pnpm build` Exit 0(`verify-manifest ok`) · 변경 파일 UTF-8 No BOM·순수 LF 확인 |
| 정합성 게이트 | `필수(하드)` / 근거: ② 공개 계약 변경(core-contract §6·`packages/shared`·데몬 MCP 응답 경로 규약) + ④ 보안 경계(루트 밖·realpath 탈출 차단) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 `§A` 판정 기록(1차 순방향 `PASS_WITH_NOTES` → 2차 반증 전용 `PASS_WITH_NOTES`, 신규 결함 0) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 2-pass 판정 요약 — 비차단 NOTE: Windows/WSL 실제 런타임 미실행(문자열 단위 테스트 대체)·상대경로 유틸 중복 2건 미통합(동작 영향 0)·`spec.md §6.2·§6.3` `[초안]` 라벨 및 `plan.md §3` 스냅샷 서술 미정정 |

### AC 판정
- AC-01~AC-07 충족(`zAgent-code-tester` 원시 출력·`zAgent-conformance-reviewer` 2-pass 판정 기준).

## 잔여 리스크 및 후속
- 후속 intent 후보: `code-anchor-verifier.ts`(`toRelativeFile`)·`change-pipeline.ts`(로컬 `hasParentSegment`)의 상대경로 유틸 중복 2건을 `path/path-relative.ts`로 통합(동작 영향 0).
- 알려진 제약: Windows/WSL 실제 런타임 미실행(비차단 — UNC·드라이브 문자 정규화는 문자열 단위 테스트로 대체 검증), `spec.md §6.2·§6.3` `[초안]` 라벨 및 `plan.md §3` 스냅샷 서술 미정정(선택 정리 대상) / 롤백: 커밋 `68a44ad` `git revert` 후 재빌드·재배포(데몬·shared 코드와 계약 문서 동반 원복).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 디렉터리 없음) · 커밋/PR: `68a44ad`
- 관련 intent: INT-20261204-014556(공유 계약 SSOT), INT-20261206-011544(루트 밖 strip/redact), INT-20261204-014558(모노레포 realpath)
