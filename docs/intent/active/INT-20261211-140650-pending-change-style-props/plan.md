# Plan: 변경 내역에 스타일 결정 props 전달
- Intent: [INT-20261211-140650](intent.md) | Tier: 3 | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:38:29+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)**. 근거:
  - 공개 공유 계약(`PendingChange` 스키마, `@csspicker/shared`) 변경 — 4개 패키지(shared·extension·daemon·mcp-server)와 계약 SSOT 문서(core-contract spec §6.1.6)에 파급.
  - `AGENTS.md:23` — `packages/shared` 수정 시 전체 `pnpm test`·`pnpm typecheck` 필수.
  - extension MAIN world(Fiber 수집)·SidePanel 흐름 변경 → F-E 브라우저 검증(`pnpm test:e2e:core`, MUI fixture) 대상.
- 하드 게이트 후보(신규 경로): `packages/shared/src/schemas/style-props.ts` 신규 파일 — 공개 계약 자산이므로 §A 3호 ② 대상.

## 2. 실행 순서 (Steps)
각 Step은 원자적이며 실패 시 해당 Step 변경만 `git restore`로 롤백한다.

1. **계약 SSOT 갱신(선행, AGENTS.md:18)** — `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.6 코드블록에 `styleProps: StylePropsSchema.optional()` + `[초안: INT-20261211-140650]` 주석, `StylePropsSchema` 정의(본 spec §6), 입력/저장 구분 문장(Draft 입력 포함·데몬 무해석 통과), D-05 데이터 목록에 `styleProps` 추가. 검증: `rg -n "styleProps" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` 3건 이상. 근거: 원 요구(IDEA-20261210-235826)·spec §1.
2. **shared 스키마** — `packages/shared/src/schemas/style-props.ts` 신규(`STYLE_PROPS_ALLOWED_KEYS`·`STYLE_PROPS_LIMITS`·`StylePropsSchema`·`StyleProps`), `packages/shared/src/schemas/pending-change.ts:23-43` Base에 `styleProps` optional 추가(omit 대상 아님, refine 계수 미포함), `packages/shared/src/index.ts` export 추가(`:78` `document-target` 블록 선례). 테스트: `style-props.test.ts` 신규, `pending-change.test.ts`·`mcp.test.ts`·`http.test.ts` 보강(AC-2·AC-3·AC-8). 검증: `pnpm --filter @csspicker/shared test`·`pnpm --filter @csspicker/shared typecheck`.
3. **MAIN world 수집기** — `packages/extension/lib/main-world/`에 `style-props.ts`(kebab-case) 신규: §6 「수집 대상 Fiber」(Q1 확정안)·「값 규칙」(Q2 확정안)으로 `collectStyleProps(fiber): StyleProps | undefined` 구현(`FiberLike.memoizedProps` 사용, `packages/extension/lib/fiber/find-fiber.ts:26` 잔존 주석 갱신). 테스트: `style-props.test.ts`(AC-3·AC-4·AC-5).
4. **EditContext 연결** — `packages/extension/lib/messages/types.ts:65-82` `EditContextResult`에 `readonly styleProps?: StyleProps`(`import type` from `@csspicker/shared`), `packages/extension/lib/main-world/install.ts:226-241`에서 `fiber` 기준 수집 결과를 조건부 spread(또는 `collectEditContext` 내부 `:213-229` 반환에 포함). 테스트: `install.test.ts`/`edit-context.test.ts`(AC-4, 층 재선택 E-6).
5. **메시지 파싱** — `packages/extension/lib/messages/schemas.ts:211-225` 재구성에 `StylePropsSchema.safeParse` 성공 시에만 `styleProps` 조건부 spread. 테스트: `schemas.test.ts`(AC-6).
6. **SidePanel·Edit store** — `packages/extension/lib/edit-store/types.ts:25-60` `EditItem.styleProps?`, `:138-151` `draftInputOf` 조건부 spread; `packages/extension/entrypoints/sidepanel/App.tsx:215-240` `draftFromContext`에 `context.styleProps` 조건부 복사; `packages/extension/lib/edit-store/provider.tsx:28-40` `resendOf` 명시 복사. 테스트: `App.test.tsx`·`provider.test.tsx`·`draft.test.ts`·`batch.test.ts`(AC-7). 검증: `pnpm --filter @csspicker/extension test`.
7. **daemon 통과 고정(코드 무변경 기대)** — `packages/daemon/src/routes/changes.test.ts` 또는 `packages/daemon/src/pipeline/change-pipeline.test.ts`에 `POST /changes`→`GET /changes/pending` 왕복 deep-equal 테스트 추가(AC-9). 통과하지 않으면 `packages/daemon/src/pipeline/change-pipeline.ts:569-578` 확인 후 최소 수정.
8. **mcp-server** — `packages/mcp-server/src/pending-view.test.ts`에 `styleProps` 보존 테스트(AC-10). Q3이 (a)면 `packages/mcp-server/src/tools.ts:49` description 정적 문구의 page-derived 데이터 목록에 `styleProps` 추가 + `tools.test.ts` 갱신(값 보간 금지).
9. **전체 검증** — §4 DoD 명령 일괄 실행(환경: pnpm 모노레포 `pnpm@10.26.1`).

## 3. Intent 태스크 매핑
- `T-01 [P2] Spec/Plan Gate를 통과하고 스타일 결정 props의 payload·허용 범위·전달 흐름을 명세한다.` → 본 spec.md·plan.md 작성으로 충족(게이트 개방 후 `[x]` 처리는 intent-manager 소관).
- 구현 태스크는 intent.md에 미분해 — 착수 시(`planned`→`active`) 아래로 분해 권장:
  - (제안) T-02 [P2] 계약 SSOT §6.1.6 갱신 + shared 스키마 — Step 1~2
  - (제안) T-03 [P2] extension 수집·메시지·Draft 전달 — Step 3~6 (depends: T-02)
  - (제안) T-04 [P2] daemon·mcp-server 통과 테스트·description — Step 7~8 (depends: T-02)
  - (제안) T-05 [P2] 전체 검증·e2e — Step 9 (depends: T-03, T-04)
- 인계 지시(intent): §10 Q1~Q3 확정(`z_skill_grill_me -s INT-20261211-140650`) 후 착수.

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ② 공개 계약 변경(PendingChange 공유 스키마) / 방식: 2-pass
- 명령(루트 `package.json` 원문):
  - `pnpm test` (= `pnpm -r test`)
  - `pnpm typecheck` (= `pnpm -r typecheck`)
  - `pnpm lint` (= `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)
  - `pnpm format:check` (= `oxfmt --check packages scripts`)
  - `pnpm test:e2e:core` (= `playwright test --config=e2e/playwright.core.config.ts`) — MUI fixture에서 `Button variant="outlined"`(`examples/vite-react18-mui-v5/src/components/CheckoutDialog.tsx:14`) 선택 시 큐 항목 `styleProps.variant === 'outlined'` 확인 시나리오 추가 권장(`e2e/tests/core/mui-portal.spec.ts:6` 인근 또는 신규 spec).
  - `pnpm typecheck:e2e` (= `tsc -p e2e/tsconfig.json --noEmit`)
- 판정: 위 전 명령 Exit 0 + AC-1~AC-11 충족 + 브라우저 콘솔 에러 0건.
- 사전 존재 이슈: `node scripts/verify-docs.mjs` 구현 착수 시점 baseline은 `r1=0 r2=0 r3=1 r4=6 r5=0`이며 위반은 모두 `INT-20261211-214413`·`INT-20261211-214414` 문서다(본 intent 문서 위반 0건, spec §9 R-4). `pnpm lint` 판정은 이 baseline 대비 증가 0으로 한다.

## 5. 리스크 · 파급
- 공유 계약 파급: shared 변경이 daemon·mcp-server·extension 타입에 연쇄 — Step 2 직후 `pnpm typecheck`로 조기 확인.
- 명시 재구성 지점 누락(`schemas.ts:211-225`·`provider.tsx:28-40`·`types.ts:138-151`) → 조용한 유실(spec R-3) — 각 지점별 AC 테스트 필수.
- 수집 Fiber 선택(Q1)·직렬화 범위(Q2) 미확정 상태로 착수 시 재작업 위험 — 착수 전 HITL 확정.
- 제약 준수: `styleRequest`를 props로 대체하지 않음, 임의 props 전송 금지, 3D 기능 무관(D-01), 범위 밖(비React 추출·UI 표시·편집) 미착수.
- 결정 근거: 확정 allowlist(2026-12-11) 및 spec §9 결정 기록. 용어: `styleProps`(데이터) vs `styleRequest`(자연어).
- 환경 미제공: 실행 OS·브라우저 버전·실측값 없음 — e2e는 저장소 Playwright 설정 기본값을 따른다.
- 사전 존재 문서 린트 위반(spec R-4)으로 `pnpm lint`가 본 변경과 무관하게 실패할 수 있음.

## 6. 실행 흐름
```mermaid
flowchart TD
  Q[§10 Q1~Q3 HITL 확정] --> S1[Step 1 계약 SSOT §6.1.6 갱신]
  S1 --> S2[Step 2 shared StylePropsSchema + PendingChange.styleProps]
  S2 --> S3[Step 3 MAIN 수집기 collectStyleProps]
  S3 --> S4[Step 4 EditContextResult 연결]
  S4 --> S5[Step 5 parseEditContextResult]
  S5 --> S6[Step 6 draftFromContext / draftInputOf / resendOf]
  S2 --> S7[Step 7 daemon 왕복 테스트]
  S2 --> S8[Step 8 mcp-server view·description]
  S6 --> S9[Step 9 전체 검증 pnpm test·typecheck·lint·e2e]
  S7 --> S9
  S8 --> S9
  S9 --> G[§A 필수(하드) 2-pass 정합성 검증]
```
