# Plan: project-root-candidates E2E 선택자 Windows 경로 무이스케이프로 Windows 네이티브 실패
- Intent: [INT-20261218-030506](intent.md) | Tier: 2 | 작성일: 2026-12-18
- Intent updated_at: 2026-12-18T16:05:32+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- Tier 2 (Standard).
- 근거: 테스트·하네스 한정 변경(제품 `packages/*` 무변경, 공유 계약·공개 API 무변경)이라 Tier 3 아님. 그러나 신규 공통 헬퍼 파일 추가 + 스펙 4곳 수정 + 문서 갱신(3파일)이고, 수정 효과가 Windows 네이티브 실측(크로스 OS E2E)으로만 입증되므로 Tier 1(자명·최소 확인) 대신 Tier 2.
- `[배포·계약 자산 경로]` 해당 없음(`e2e/`는 `src/prompts/`·`src/roles/`·`src/skills/`·`src/mcp/`·`config/`·`scripts/`·루트 래퍼 밖) — 하드 게이트 후보 아님.
- 헬퍼 위치 확정: 신규 파일 `e2e/support/selector.ts`. 근거: `e2e/support/ui.ts`는 Playwright 페이지 조작 래퍼(`:45-46` `domClickSelector`)이고 헬퍼는 Page 비의존 순수 문자열 함수라 책임 분리, 기존 `e2e/support/` kebab-case 단일 관심사 파일 관례(AGENTS.md §4-5)와 일치. 변경 파일 수 3개(≤3)로 유지된다.

## 2. 실행 순서 (Steps)
1. Step 1 — Windows 재현(T-01): `D:\e2e\csp-win`(=/mnt/d/e2e/csp-win) clone을 HEAD 35da9be로 ff(e875c38 이후 미갱신 가능) 후 PowerShell에서 `$env:CSSPICKER_E2E_OS='windows'; pnpm test:e2e --project=ui-shadcn tests/ui/project-root-candidates.spec.ts` 실행 → `project-root-candidates.spec.ts:24` Fail, 첫 실패 지점(`:131` `toHaveCount(1)` 수신 0 추정, spec A-02) 기록. 실패 지점이 다르거나 제품 속성 값이 경로 원문과 다르면(spec R-01) 중단·보고. 검증: 실패 메시지·라인 기록. 롤백: 해당 없음(읽기 전용 실행).
2. Step 2 — 헬퍼 추가(T-02): `e2e/support/selector.ts` 신규, `export const escapeCssAttrValue = (value: string): string => value.replace(/["\\]/g, (char) => \`\\${char}\`);` 수준의 순수 TS(전역 `CSS` 비참조, 참고 `packages/embed/lib/selector/slot-selector.ts:11` — import 금지). 검증: AC-01. 롤백: 파일 삭제.
3. Step 3 — 스펙 적용(T-02): `e2e/tests/ui/project-root-candidates.spec.ts` import 추가 후 `:129`, `:138`, `:164`, `:172`의 `${stack.workspaceRoot}`를 `${escapeCssAttrValue(stack.workspaceRoot)}`로 교체(`:164`/`:172`는 지역 상수 공유 허용). `:162` `toContainText(stack.workspaceRoot)`는 무변경. 검증: AC-02. 롤백: `git checkout -- e2e/tests/ui/project-root-candidates.spec.ts`.
4. Step 4 — 전수 점검(FR-04): `rg -n '\[[a-z-]+="\$\{' e2e -g '*.ts' -g '!.artifacts/**'` 결과가 비경로 5곳(`agent-preview-ui.spec.ts:88`, `force-release.spec.ts:46`, `preview-release.spec.ts:68`, `edit-plain-controls.spec.ts:64`, `:71`)뿐인지 확인. 검증: AC-04. 롤백: 해당 없음.
5. Step 5 — 정적 검사: `pnpm typecheck:e2e`, `pnpm lint`(`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`) exit 0, `git diff --stat -- packages` 0건. 검증: AC-06·AC-07.
6. Step 6 — WSL 회귀(T-03): WSL Ubuntu-24.04 `/home/e2e/e2e/csp-wsl`(user e2e)에 패치 반영 후 `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` → 60 passed / Exit 0. 검증: AC-05. 롤백: clone 원복.
7. Step 7 — Windows 실측(T-03): Step 1 clone에 패치 적용 → `$env:CSSPICKER_E2E_OS='windows'; pnpm test:e2e --project=ui-shadcn` → 15/15 Pass(`:164` 통과 후 `:172` 통과 확인). 가능하면 전체 `pnpm test:e2e`도 실행해 기대값 59 passed + 1 failed(single-html, → INT-20261218-030507) 기록. 실측 후 clone 원복. 검증: AC-03. 롤백: clone `git checkout -- .`·신규 파일 삭제.
8. Step 8 — 문서 갱신(FR-05): `e2e/cross-os-matrix.md:26` windows ui-shadcn 행을 Pass로, `:49`~`:51` windows 실행 기록에 날짜·HEAD·실측 수치 추가, 잔여 Fail 목록에서 본 intent 항목 제거. `:57` AC-07 비주장 문구는 single-html(→ INT-20261218-030507) 사유로 유지. 검증: AC-08 + `pnpm lint` 재실행 exit 0. 롤백: `git checkout -- e2e/cross-os-matrix.md`.

## 3. Intent 태스크 매핑
| Intent 태스크 | Step | FR/AC |
| :--- | :--- | :--- |
| T-01 [P2] Windows 네이티브 실패 재현·원인 확인 | Step 1 | spec A-02·R-01 |
| T-02 [P2] 선택자 수정(테스트 코드만) (depends: T-01) | Step 2·3·4·5 | FR-01~FR-04 / AC-01·AC-02·AC-04·AC-06·AC-07 |
| T-03 [P2] Windows 네이티브 해당 스펙 Pass·WSL 60/60 회귀 없음 확인 (depends: T-02) | Step 6·7·8 | FR-03·FR-05 / AC-03·AC-05·AC-08 |
- 제안 결과(Windows Pass·WSL/macOS 유지·OS 무관 안전 방식) → AC-03·AC-05·FR-01.

## 4. 검증 계획 (DoD)
- 정적: `pnpm typecheck:e2e`·`pnpm lint` exit 0(AC-06), rg 근거(AC-01·AC-02·AC-04), `git diff --stat -- packages` 0건(AC-07).
- E2E: Windows 네이티브 ui-shadcn 15/15(AC-03), WSL 전체 60/60 Exit 0(AC-05). 단위 테스트: e2e 내 `*.test.ts` 인프라 없음 → 헬퍼 동작은 Windows E2E 통과로 입증.
- 브라우저 검증: E2E(Playwright) 자체가 브라우저 검증 — 별도 ego-browser 불요(제품 UI 무변경).
- 환경·재현 기준선: windows 58 passed + 2 failed Exit 1(`e2e/cross-os-matrix.md:49`), ui-shadcn 14/15 → 목표 ui-shadcn 15/15.
- 게이트: 조건부-실행 / 근거: 저위험 ③ 미충족(FR 5건 + AC 8건 = 13 > 3, docs/intent 연계) — ① 파일 3개·단일 모듈 `e2e/` 충족 예정, ② tester Pass 조건 / 방식: 1-pass

## 5. 리스크 · 파급
- R-01(spec §9): 제품 속성 값이 Windows에서 경로 원문과 다르게 정규화되면 이스케이프만으로 불충분 → 제품 코드 변경 금지(intent 제약) — 중단·보고 후 범위 재판정.
- R-02: Windows clone HEAD 미갱신 → Step 1에서 ff.
- R-03: `verify-docs.mjs`의 문서 검사 → Step 8 후 `pnpm lint` 재실행.
- 파급: `e2e/` 한정. 헬퍼는 POSIX 경로에 항등이라 WSL·macOS 결과 불변(NFR-01). 비경로 5곳 무변경.
- 결정·제약 재확인: D-01(③④ 분리 — 단일 intent로 묶지 않음), 범위 밖 원인 ①②(INT-20261217-193005)·③(INT-20261218-030507), INT-20261217-182318(done) 문서 수정 금지, 기각 접근(속성 값 필터 locator·`CSS.escape` 직접 호출, spec §6).
- 미확정·가정: spec A-01·A-02(Step 1·7에서 확인).

## 6. 실행 흐름
```mermaid
flowchart TD
  S1[Step 1 Windows 재현 T-01] -->|실패 지점 :131 확인| S2[Step 2 selector.ts 헬퍼]
  S1 -->|속성 값 정규화 불일치 R-01| STOP[중단 보고 범위 재판정]
  S2 --> S3[Step 3 스펙 4곳 적용]
  S3 --> S4[Step 4 rg 전수 점검]
  S4 --> S5[Step 5 typecheck:e2e lint]
  S5 --> S6[Step 6 WSL 60/60]
  S6 --> S7[Step 7 Windows ui-shadcn 15/15]
  S7 --> S8[Step 8 cross-os-matrix 갱신]
  S8 --> G[정합성 게이트 조건부-실행 1-pass]
```
