# Plan: Edit 모드 생성 프롬프트에 자연어 스타일 요청 반영 + 변경된 컨트롤만 출력
- Intent: [INT-20261211-002003](intent.md) | Tier: 2 | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T00:20:03+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 변경 파일 4~5개(`generate-edit-prompt.ts`·`generate-edit-prompt.test.ts`·`EditPanel.tsx`·`EditPanel.test.tsx`·선택 `e2e/tests/ui/edit-plain-controls.spec.ts`), 내부 export 시그니처 변경(`editPromptGroupsOf`·`editPromptOf`, 사용처는 `EditPanel.tsx`와 테스트뿐).
- `packages/shared` 계약 무변경, `[배포·계약 자산 경로]`(`src/prompts/`·`src/roles/`·`src/skills/`·`src/mcp/`·`config/`·`scripts/`·루트 래퍼) 해당 없음, 보안·마이그레이션 없음 → Tier 3·`필수(하드)` 비해당.
- 원 요구 출처: 대화 요청 2026-12-11 "내가 스타일 변경 요청하면 프롬프트가 바뀌어야 하잖아.. 저렇게 고정되면 안되잖아".

## 2. 실행 순서 (Steps)
경로 기준: 별도 표기 없으면 `packages/extension/`.

| Step | 작업 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- |
| 1 | `lib/plain-controls/generate-edit-prompt.ts` — `EditPromptInput`(`:37-39`)에 `readonly styleRequest?: string \| null`; `editPromptGroupsOf`(`:110-134`) 3번째 인자 `changedProperties: ReadonlySet<string>` + `:119` 조건에 `!changedProperties.has(plain.property)`; `generateEditPrompt`(`:136-154`)에 `normalizeStyleRequest`(`@csspicker/shared`) 적용, `:137-138`을 "groups 0건 && request 없음"으로, 요청 블록(spec §6.2)을 intro 다음에 삽입, `constraintsBlockOf`(`:96-104`)에 요청 유무 인자로 마지막 줄 추가; `editPromptOf`(`:157-161`) 4번째 인자 `extra`. 파일 머리 주석의 INT 표기 갱신 | `pnpm --filter @csspicker/extension typecheck`(테스트·호출부 미갱신 오류는 Step 2·3에서 해소) | `git checkout -- <파일>` |
| 2 | `lib/plain-controls/generate-edit-prompt.test.ts` — 기존 케이스는 전체 속성 `changedProperties`로 기대값 유지(`:50` EXPECTED `:33-47`, `:61`, `:66`, `:80`, `:107`, `:114` dedupe 호출에 3번째 인자), 단 `:93`은 `{padding}`만 changed로 두고 `border-radius` 0건 단언으로 변경. 신규 6건: 미변경 제외 / 요청만(spec §6.2 예시 정확 일치) / 혼합 순서 / 공백·null 요청 / 원복(빈 `changedProperties`) / 결정성·200자+ 요청 비절단 | `pnpm --filter @csspicker/extension test` | 동일 |
| 3 | `components/EditPanel.tsx:84-92` — `editPromptOf(target, item.baseline, item.edits, { changedProperties: new Set(item.changes.map((c) => c.property)), styleRequest: item.styleRequest ?? null })`. `EditPromptPreview`(`:213`)·`StyleRequestInput`(`:119-122`) 무변경 | `pnpm --filter @csspicker/extension typecheck` | 동일 |
| 4 | `components/EditPanel.test.tsx` — `:178-198` 렌더 단언을 변경 1건 이상(`changes` 포함 item) 또는 요청 입력 기준으로 갱신(`:195-197`), styleRequest 반영 단언·note 미포함 단언 신규, `:200-211` 숨김 케이스 유지 + "변경 0건·요청 없음 → textarea 없음" 확인. `:91`·`:113-117` 등 프롬프트 무관 단언 영향 확인 | `pnpm --filter @csspicker/extension test` | 동일 |
| 5 | `e2e/tests/ui/edit-plain-controls.spec.ts`(루트) — `:84-85` 편집 전 `toBeVisible()`을 hidden 단언으로 변경, `:94-96` 조작 후 단언 유지, 요청 입력 후 `/■ 스타일 변경 요청\(자연어\)/` 단언 추가(선택) | `pnpm test:e2e`(환경 가용 시, 불가 시 사유 보고) | 동일 |
| 6 | 전체 검증 — 단위·타입·린트·포맷 | `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check` 모두 Exit 0 | — |
| 7 | 수동 재현(선택) — localhost:5173 Vite 앱, ZBCButton(`src/components/ZBCButton.tsx:161:25`) 선택 → 편집 탭 요청 "배경색 토마토로" 입력 → 생성된 프롬프트에 요청 블록 표시, 미변경 margin 0px 라인 미출력 | 브라우저 확인(ego-browser → Aside MCP → Playwright) | — |

- 주의: extension 패키지에는 lint 스크립트가 없으므로 린트는 루트 `pnpm lint`(oxlint+invariants+verify-docs)로 실행한다.
- 컨벤션: `import type`(verbatimModuleSyntax), named export, 계약 타입은 `@csspicker/shared`에서 import(`AGENTS.md §4`).

## 3. Intent 태스크 매핑
| intent 태스크 | Step | 산출 / 충족 AC |
| :--- | :--- | :--- |
| T-01 [P1] (착수 시 분해 예정) | 1~7 | 요청 블록 반영(AC-1·2·4·6), 변경분 한정(AC-3·5), 호출부 연결·note 미포함(AC-7), e2e 갱신(AC-8), 검증(AC-9) |

- 제안 결과 대응: 요청 즉시 반영·순서 → Step 1·3 / 제약 1줄 → Step 1 / 변경된 컨트롤만 → Step 1·3 / 변경 0건·요청 유무 렌더 → Step 1 / note 미포함 → Step 3.
- 인계: 본 intent 완료 후 `INT-20261211-002004`(Playground 제거) 진행.

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 ① 미충족(변경 파일 5개·packages/·e2e/ 2모듈) / 방식: 1-pass
- Tier 2 DoD: 영향 모듈 단위 테스트(`pnpm --filter @csspicker/extension test`) + 타겟 타입(`pnpm --filter @csspicker/extension typecheck`) + 루트 `pnpm lint`·`pnpm format:check` Exit 0.
- E2E: `pnpm test:e2e`(`e2e/tests/ui/edit-plain-controls.spec.ts`) — 환경 미가용 시 미수행 사유 보고.
- 환경·재현: localhost:5173 Vite 앱 + ZBCButton 선택 후 요청 "배경색 토마토로" 입력 시 프롬프트 변화 확인(Step 7).
- 정합성 검증: `zAgent-conformance-reviewer` 1-pass로 spec FR-1~6·AC-1~9 대조.

## 5. 리스크 · 파급
- **문제·영향**: 요청 누락·미변경 현재값이 섞인 프롬프트를 받는 편집 탭 사용자 — 본 변경으로 해소.
- **제약 준수**: `normalizeStyleRequest` 재사용(`STYLE_REQUEST_MAX_LENGTH` 500, 120자 절단 미적용), `packages/shared` 계약 변경 없음, 순수·결정적·후행 개행 없음, 변경 판정 SSOT는 `item.changes`(`reducer.ts:23-35` collectChanges), done intent `INT-20261210-222226` 문서 무수정.
- **결정·기각 대안**: D-02(SD-4 폐기, "■ 현재 값(참고)" 분리·SD-4 유지 기각), D-03(요청 Pending 전용 유지 기각), D-04(note 블록 기각), D-05(현행 유지 기각).
- **범위 밖·전제**: rem/숫자 해석 불가 안내(`derive.ts:59-72`), Vite dev URL·`?t=` 정규화는 다루지 않는다.
- **리스크**: R-1 복사 1회 전체 재현 성질 상실(사용자 수용) / R-2 편집 전 프롬프트 소멸로 기존 단언 깨짐 → Step 2·4·5에서 갱신 / R-3 컨트롤 기록 속성명 ≠ `plain.property` 시 라인 누락 → Step 2에서 확인, 불일치 시 설계 회귀 / R-4 자연어 요청 수록 → 제약 줄로 CSS 스타일 해석 한정.
- **파급**: `editPromptOf`·`editPromptGroupsOf`·`generateEditPrompt` 사용처는 `EditPanel.tsx`·`generate-edit-prompt.test.ts`뿐. 데몬·mcp-server·전송 계약 영향 0건.
- **미확정**: 없음(intent·spec 미해결 질문 0건).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Spec/Plan Gate 통과] --> B[Step 1 generate-edit-prompt.ts 시그니처·요청 블록·변경분 한정]
  B --> C[Step 2 generate-edit-prompt.test.ts 기존 유지 + 신규 6건]
  C --> D[Step 3 EditPanel.tsx 호출부 changedProperties·styleRequest 전달]
  D --> E[Step 4 EditPanel.test.tsx 기대 갱신·note 미포함 단언]
  E --> F[Step 5 e2e 편집 전 hidden 갱신]
  F --> G[Step 6 test·typecheck·lint·format:check]
  G -->|실패| B
  G -->|통과| H[조건부-실행 1-pass 정합성 검증]
  H --> I[완료 보고 → INT-20261211-002004 진행]
```
