# Plan: definitionLocation.file(절대)·reactTarget.location.file(상대) 경로 표기 통일 검토
- Intent: [INT-20261206-190003](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **산정 등급**: **Tier 3 (Strict)**
- **근거**:
  1. **공개 계약 변경**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선 갱신 및 `packages/shared`·`packages/daemon`의 MCP 응답 경로 규약(`definitionLocation.file`, `reactTarget.location.file`, `workspaceRoot` 재계산) 변경을 포함한다.
  2. **다중 패키지 파급**: `packages/shared` 변경 시 `AGENTS.md §4.7`에 따라 전체 `pnpm test`·`pnpm typecheck`가 필수이며, `packages/daemon`(파이프라인·격리 필터·라우트), `packages/extension`(UI 표시 테스트), `e2e/`(정책·통합 테스트)에 걸친 회귀 검증이 필요하다.
  3. **보안 경계 정합성**: `workspaceRoot`/`projectRoot` 루트 밖 경로 차단 및 보조 필드 strip/redact(D-05 · D-04/E-10 realpath) 경계를 다루므로 `§A` 매트릭스 `필수(하드)` / `2-pass` 정합성 검증이 필수다.

## 2. 실행 순서 (Steps)
> 전제: `spec.md §10` 미해결 질문 2건 확정 및 사용자 구현 착수 명시 지시 후 진행.

| Step | 작업 내용 | 대상 파일 | 검증 방법 | 롤백 방법 |
| :--- | :--- | :--- | :--- | :--- |
| **Step 1** | **공유 계약 SSOT 선 갱신 (`AGENTS.md §4.2`)**: `§6.1.1`(`SourceLocation.file` 저장/노출 기준), `§6.1.2`(`definitionLocation`), `§6.6.5`(`workspaceRoot` 기준 재계산 · D-05 · D-04/E-10), `§6.6.6`(`definitionLocation` `projectRoot` 상대경로 저장) 갱신 | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 문서 대조(§6.1.1·§6.1.2·§6.6.5·§6.6.6 정합, LF/UTF-8 No BOM 확인) | `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` |
| **Step 2** | **`packages/shared` 스키마·주석 반영**: §10 확정 결과에 따라 `SourceLocationSchema` 주석 및 `PendingChange`/`SourceAnchorVerification` 계약 반영, 스키마 단위 테스트 갱신 | `packages/shared/src/schemas/source-location.ts`, `packages/shared/src/schemas/react-target.ts`, (필요 시) `packages/shared/src/schemas/pending-change.ts`, `packages/shared/src/schemas/verification.ts`, `packages/shared/src/schemas/*.test.ts` | `pnpm --filter @csspicker/shared test` 및 `pnpm typecheck` | `git checkout -- packages/shared/` |
| **Step 3** | **데몬 파이프라인 `definitionLocation.file` 상대경로 저장**: `attachDefinitionLocation`에서 `isWithinRoot(resolved.file, projectRoot)` 재검증 후 `toRelative(projectRoot, resolved.file)`로 변환 저장(`rawFile` 미부착). 관련 단위 테스트 추가·갱신 | `packages/daemon/src/pipeline/change-pipeline.ts`, `packages/daemon/src/pipeline/change-pipeline.test.ts` | `pnpm --filter @csspicker/daemon test` | `git checkout -- packages/daemon/src/pipeline/` |
| **Step 4** | **데몬 격리 필터 `workspaceRoot` 기준 상대경로 재계산 및 D-05/realpath 경계 강화**: `workspace-isolation-filter.ts`에 `rebaseForWorkspaceRoot` 구현(`reactTarget.location.file`, `componentChain[].location.file`, `componentChain[].definitionLocation.file`, §10 확정 시 `verification.resolvedRelativeFile`), 스토어 원본 불변 보장, 루트 밖 제외/strip 및 Windows/WSL UNC 처리. 단위·라우트 테스트 추가 | `packages/daemon/src/isolation/workspace-isolation-filter.ts`, `packages/daemon/src/isolation/workspace-isolation-filter.test.ts`, `packages/daemon/src/routes/changes.test.ts` | `pnpm --filter @csspicker/daemon test` | `git checkout -- packages/daemon/src/isolation/ packages/daemon/src/routes/changes.test.ts` |
| **Step 5** | **Extension UI · E2E 정책·테스트 정합 확인**: `definitionLocation` 상대경로 변경에 따른 Extension 단위 테스트(`batch.test.ts`, `QueueItemRow.test.tsx`) 및 E2E(`e2e/support/csspicker-policy.ts`, `e2e/tests/core/{driver.resolution,domirror-gaps,isolation}.spec.ts`) 회귀 점검·갱신 | `packages/extension/lib/edit-store/batch.test.ts`, `packages/extension/components/QueueItemRow.test.tsx`, `e2e/support/csspicker-policy.ts`, `e2e/tests/core/*.spec.ts` | `pnpm --filter @csspicker/extension test` 및 E2E 실행(가능 환경) | `git checkout -- packages/extension/ e2e/` |
| **Step 6** | **전역 검증 및 2-pass 정합성 리뷰**: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build` 전수 통과 후 `zAgent-conformance-reviewer` 2-pass 검증 수행 | 저장소 전체 | DoD §4 전 항목 Pass + `zAgent-conformance-reviewer` `PASS` | 결함 발견 시 해당 Step으로 회귀(합산 상한 3회) |

## 3. Intent 태스크 매핑
- `intent.md`의 `T-01`~`T-06`은 아래 Plan Step 단위로 분해되어 완료(`done`, 2026-12-08)되었으며, 각 태스크는 대응 Step·FR/AC와 함께 아래 표에 매핑되어 있다.

| 예정 Intent 태스크 | 대응 Plan Step | 대응 Spec FR / AC |
| :--- | :--- | :--- |
| `T-01` (현 `(착수 시 분해 예정)` → 계약 선 갱신으로 구체화) | Step 1 | FR-07 / AC-01 |
| `T-02` (`packages/shared` 스키마·테스트 반영) | Step 2 | FR-02 / AC-01, AC-07 |
| `T-03` (`change-pipeline.ts` `definitionLocation` 상대경로 저장) | Step 3 | FR-01, FR-02 / AC-02, AC-05 |
| `T-04` (`workspace-isolation-filter.ts` `workspaceRoot` 재계산 · D-05/realpath) | Step 4 | FR-03, FR-04, FR-05, FR-06 / AC-03, AC-04, AC-05, AC-06 |
| `T-05` (`packages/extension` · `e2e/` 회귀 정합) | Step 5 | FR-01, FR-03 / AC-07 |
| `T-06` (전체 빌드·테스트 및 2-pass 정합성 리뷰) | Step 6 | 전체 FR / AC-01~AC-07 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT 4필드)**:
  `게이트: 필수(하드) / 근거: ② 공개 계약 변경(core-contract spec §6·packages/shared·데몬 MCP 응답 경로 규약) 및 ④ 보안 경계 정합성(workspaceRoot/projectRoot 루트 밖 경로 차단·strip) / 방식: 2-pass / 미검증: 해당 없음`
- **필수 검증 명령 (저장소 루트 기준, Exit Code 0 필수)**:
  1. 린트: `pnpm lint` (`oxlint`)
  2. 포맷: `pnpm format:check` (`oxfmt`)
  3. 타입 체크: `pnpm typecheck` (`pnpm -r typecheck`, `AGENTS.md §4.7` 필수)
  4. 단위·통합 테스트: `pnpm test` (`pnpm -r test`, `vitest` — 신규 테스트 포함: `definitionLocation` 상대경로 저장, 모노레포 `workspaceRoot` 재계산, 연속 다른 `workspaceRoot` 조회 스토어 불변성, D-05 주 제외/보조 strip, symlink realpath 탈출, Windows/WSL UNC 정규화, `workspaceRoot` 생략 경고 유지)
  5. 빌드: `pnpm build` (`pnpm -r build`)
  6. E2E(가능 환경): `e2e/tests/core/{driver.resolution,domirror-gaps,isolation}.spec.ts` 회귀 확인(인프라 제약 시 사유 기록)
  7. 인코딩·줄바꿈: 변경 파일 전체 UTF-8 No BOM · 순수 LF(CR 0건) · 파일 끝 개행(`AGENTS.md §2`)
  8. 정합성 리뷰: `zAgent-conformance-reviewer` **2-pass** `PASS` 또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`

## 5. 리스크 · 파급
- **공유 계약 변경 순서 위반 리스크**: `packages/shared`나 `packages/daemon`을 먼저 고치고 `core-contract spec §6`을 누락하면 `AGENTS.md §4.2` 위반으로 정합성 리뷰 `FAIL`이 발생한다 → Step 1을 선행 게이트로 강제.
- **스토어 변이 파급**: `GET /changes/pending`과 `POST /changes/claim`이 반환한 객체가 스토어 내부 참조를 공유하면 후속 `GET /changes?ids=...`(Extension)나 다른 `workspaceRoot` 요청이 오염된다 → `workspace-isolation-filter.ts`의 불변 업데이트와 `change-store.ts:85`(`structuredClone`) 경계를 테스트로 고정.
- **기존 테스트 및 소비자 파급**: `change-pipeline.test.ts`, `workspace-isolation-filter.test.ts`, `batch.test.ts`, `QueueItemRow.test.tsx`, `e2e/support/csspicker-policy.ts`가 `definitionLocation.file` 절대경로나 `resolvedRelativeFile` 기준을 전제할 수 있다 → Step 5에서 전수 확인.
- **폐기 대안 재도입 방지**: 저장 시점 `workspaceRoot` 고정(호출 시점 파라미터라 `POST /changes`에서 알 수 없음) 및 루트 밖 파일 일괄 제외(D-05 보조 필드 strip과 충돌)는 D-02로 폐기되었으므로 구현 시 재도입하지 않는다.
- **미해결 질문 확정**: `spec.md §10` 2건(`projectRoot` 보존 위치, `verification.resolvedRelativeFile` 재계산 여부)은 2026-12-06 확정(각 권장안 채택 — `verification.projectRoot` SSOT 재사용, `resolvedRelativeFile` 동반 재계산)되어 Step 2·Step 4의 세부 스키마가 고정된 상태로 착수했다.

## 6. 실행 흐름
```mermaid
flowchart TD
    G0["Spec/Plan Gate 및 §10 질문 확정 (HITL)"] --> S1["Step 1: core-contract spec §6 선 갱신"]
    S1 --> S2["Step 2: packages/shared 스키마·주석·테스트 반영"]
    S2 --> S3["Step 3: daemon change-pipeline.ts definitionLocation 상대경로 저장"]
    S3 --> S4["Step 4: daemon workspace-isolation-filter.ts workspaceRoot 재계산 · D-05/realpath"]
    S4 --> S5["Step 5: extension · e2e 테스트 및 정책 정합 확인"]
    S5 --> S6["Step 6: pnpm lint · format:check · typecheck · test · build"]
    S6 --> R1["zAgent-conformance-reviewer 2-pass 검증 (필수/하드)"]
    R1 -->|PASS| Done["완료 보고 및 intent done 전이 준비"]
    R1 -->|FAIL| Fix["결함 Step 회귀 (합산 상한 3회)"]
    Fix --> S6
```
