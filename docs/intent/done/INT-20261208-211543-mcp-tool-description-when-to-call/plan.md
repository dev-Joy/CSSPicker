# Plan: MCP 도구 description에 호출 시점·예시 입력 추가(라우팅 개선)
- Intent: [INT-20261208-211543](intent.md) | Tier: 2 | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T21:15:43+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: 코드 변경 파일 2개(`packages/mcp-server/src/tools.ts` description 5건 + `packages/mcp-server/src/tools.test.ts` it 1건)·단일 패키지(`@csspicker/mcp-server`). 문자열 변경이지만 MCP 클라이언트에 노출되는 공개 도구 문구(에이전트 라우팅 계약 성격)이고 D-06 보안 지시를 포함한 문자열을 다루며 테스트를 갱신하므로 Tier 1(로직 영향 0 정적 문구) 불가. 스키마·동작·다중 패키지 영향 없음 → Tier 3 아님.
- **하드 게이트 후보**: CSSPicker에는 `[배포·계약 자산 경로]`(`src/prompts/` 등)가 없음. 다만 MCP tools/list `description`은 외부 MCP 클라이언트가 소비하는 공개 인터페이스 문구이며 D-06 보안 지시를 담으므로 §A 3호 ② "공개 계약 변경"으로 판정(모호 시 상위 등급).
- **설계 단계**: Tier 2이므로 `zAgent-code-planner` 필수(spec §6 초안 → 최종 문구 확정, §10 Q1 답 반영).

## 2. 실행 순서 (Steps)
| Step | 내용 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- |
| S0 | 선행 확인: spec §10 Q1(description 언어) 확정, `git status --short -- packages/mcp-server packages/shared` 미커밋 변경 0줄, INT-20261206-185959가 `docs/intent/done/`에 존재 | 출력 0줄·폴더 존재 | - |
| S1 | `zAgent-code-planner`: 원 요구("각 description 첫 문장을 호출 시점으로 시작하고 예시 입력 추가, D-06 보안 문구 유지")와 spec §6 초안으로 5개 description 최종 문구·FR-09 마커 확정, 예시 5건 스키마 대조표(spec §3 `mcp.ts:13-17`·`:19-23`·`:25`·`:27-30`·`:33-36`, `http.ts:73`) 작성 | 5도구 × (호출 시점 / 기존 문구 보존 / 예시 / 스키마 준수) 표 완비 | - |
| S2 | implementer: `tools.ts:47`(list, `:48` 주석·`:49` 문자열 불변), `:64`(mark), `:77`(get_screenshot), `:106`(release), `:119`(renew) 문자열만 수정 (FR-01~08) | AC-02~AC-06 `rg`/`grep`/`git diff` | `git checkout -- packages/mcp-server/src/tools.ts` |
| S3 | implementer: `tools.test.ts`에 tools/list 5도구 description 마커 검사 it 1건 추가, 기존 `:95-135`·`:234-237`·`:241-260` 무수정 (FR-09) | AC-07 | `git checkout -- packages/mcp-server/src/tools.test.ts` |
| S4 | tester(Tier 2): `pnpm --filter @csspicker/mcp-server test`, `pnpm --filter @csspicker/mcp-server typecheck`, `pnpm lint`, `pnpm format:check`, 인코딩(BOM 0·CR 0·EOF 개행) | AC-07·AC-08·AC-10 exit 0 | 실패 시 implementer 루프(합산 3회) |
| S5 | tester: `pnpm --filter @csspicker/shared build` → `pnpm --filter @csspicker/mcp-server build` → `npx @modelcontextprotocol/inspector node packages/mcp-server/dist/index.js`로 tools/list 확인(데몬 불요 가정 A-1 실측) | AC-01·AC-09 결과 1줄 | 불가 시 미수행 사유 + vitest tools/list 결과로 대체 보고 |
| S6 | conformance-reviewer 2-pass(1차 순방향 → 2차 반증 전용, 1차 리포트 입력 배제) | `PASS` 또는 근거 있는 `PASS_WITH_NOTES` | FAIL 시 수정 루프 |
| S7 | intent 진행 기록·`done` 전이(result.md)는 사용자 확인 후, 커밋은 사용자 지시 시 | - | `git revert` |

## 3. Intent 태스크 매핑
| T-NN | 내용 | Step | FR / AC |
| :--- | :--- | :--- | :--- |
| T-01 | (착수 시 분해 완료 — intent.md T-01~T-07 참조) → ① description 5건 문구 확정(S1) ② tools.ts 수정(S2) ③ 테스트 보강(S3) ④ vitest·inspector 검증(S4·S5) | S0~S6 | FR-01~FR-09 / AC-01~AC-10 |
- 인계 지시 순서(intent): Q1 확정(S0) → spec/plan 산출(완료) → tools.ts description 5건 수정(S2) → `pnpm --filter @csspicker/mcp-server test`(S4) 및 inspector 확인(S5).

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ② 공개 계약 변경(MCP tools/list description = 외부 클라이언트 노출 문구·D-06 보안 지시 포함, 모호 시 상위 등급) / 방식: 2-pass
- Tier 2 DoD: S4 명령 전부 exit 0 + S5 inspector 확인(또는 미수행 사유) + S6 `PASS`/근거 있는 `PASS_WITH_NOTES`.
- 명령(저장소 루트):
  - `pnpm --filter @csspicker/mcp-server test`
  - `pnpm --filter @csspicker/mcp-server typecheck`
  - `pnpm lint`
  - `pnpm format:check`
  - `rg -c "Example input:" packages/mcp-server/src/tools.ts` (영문 유지안 기대 5)
  - `grep -o "claim-token-mismatch" packages/mcp-server/src/tools.ts | wc -l` (≥3), `grep -o "claimToken" packages/mcp-server/src/tools.ts | wc -l` (≥8), `grep -c '\${' packages/mcp-server/src/tools.ts` (=1)
  - `git diff -U0 packages/mcp-server/src/tools.ts` (`:48`·`:49` 원문 행 변경 0건), `git diff --stat`, `git diff -- packages/shared` (0줄)
  - `npx @modelcontextprotocol/inspector node packages/mcp-server/dist/index.js` (선행 `pnpm --filter @csspicker/shared build`·`pnpm --filter @csspicker/mcp-server build`)
- 환경: macOS(darwin)·zsh, pnpm 모노레포. `packages/shared` 무변경이므로 전체 `pnpm test`는 불요(AGENTS.md §4-7 단일 패키지 규칙).

## 5. 리스크 · 파급
- 문제 영향: CSSPicker MCP를 쓰는 에이전트(z_skill_csspicker 포함)와 그 사용자 — 라우팅 개선 외 동작 변화 없음.
- 제약(불변): D-06 보안 문구·claimToken 전달·`409 claim-token-mismatch` 안내 삭제·약화 금지, zod 스키마·도구 이름·동작 변경 금지, 계약 타입 `@csspicker/shared` import 유지(AGENTS.md §4-2), UTF-8 No BOM·LF·EOF 개행·2-space.
- 결정 근거: D-01(호출 시점 첫 문장 — 폐기 대안: 기능 설명만 유지), D-02(inspector 확인 — 폐기 대안: 단위 테스트 문자열 비교만; 본 plan은 inspector + 최소 토큰 테스트 병행).
- 범위 밖·전제: zAgentSet `src/skills/z_skill_csspicker/SKILL.md` 개편(zAgentSet INT-20261208-211542), 스키마·동작·데몬 API 변경. 선행 INT-20261206-185959 완료 전제.
- 확정: spec §10 Q1(언어) = 영문 유지(2026-12-08). 가정 A-1(tools/list 데몬 불요)·A-2(inspector 명령 미검증)는 S5에서 실측.
- 리스크: spec §9 R-1~R-5 참조(D-06 손상·장문화·스키마 불일치 예시·zAgentSet 문구 불일치·언어 재작업).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[S0 Q1 언어 확정·선행 확인] -->|미확정| Z[중단 - grill_me]
  A --> B[S1 planner 문구·마커 확정]
  B --> C[S2 tools.ts description 5건]
  C --> D[S3 tools.test.ts 마커 테스트]
  D --> E[S4 test·typecheck·lint·format]
  E -->|실패| C
  E --> F[S5 build + inspector tools/list]
  F --> G[S6 conformance 2-pass]
  G -->|FAIL| C
  G --> H[S7 사용자 확인 후 done·커밋]
```
