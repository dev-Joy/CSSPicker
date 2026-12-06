# Plan: 자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용
- Intent: [INT-20261206-005538](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T14:55:00+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- Tier 3 (Strict) — 근거: ① `packages/shared` 공개 계약(`PendingChange` 필드·refine 불변식) 변경, ② 소비 3패키지(daemon·mcp-server·extension) 파급 + 계약 문서(core-contract spec §6.1.6) 선갱신, ③ 보안 경계 정의(프롬프트 인젝션 — 지시 해석 필드 신설, 페이지 유래 문자열 순수 데이터 D-05, styleRequest 구조적 가드 D-06).
- 교차 검증: 오케스트레이터 사전 등급 Tier 3과 일치. 브레이킹 아님(선택 필드 추가·불변식 완화)이나 보안·계약 신호가 Tier 산정보다 우선(§A).
- 하드 게이트 후보 신규 경로: 없음(`[배포·계약 자산 경로]` 변경 0건 — 신규 파일은 `packages/extension/components/` 하위).

## 2. 실행 순서 (Steps)
- **Step 0 (기준 확인, 읽기 전용)**: 원 요구("메모에서 자연어로 배경색 토마토로 … pending 버튼활성화 되어야 하는데") 재현 조건 확인 — 환경 teraplan(http://localhost:5173), 선택 요소 `http://localhost:5173/src/components/ZBCButton.tsx:125:25`. 미커밋 작업 트리(`EditPanel.tsx`·`EditPanel.test.tsx` 등) 상태 확인 후 보존. 검증: `git status`. 롤백: 해당 없음.
- **Step 1 (계약 문서 선갱신, AGENTS.md §4.2)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.6 — 필드 블록에 `styleRequest` 1줄, refine 불변식을 `changes.length + (rawCss ? 1 : 0) + (styleRequest?.trim() ? 1 : 0) ≥ 1`로 교체, 해석 경계(styleRequest만 스타일 한정, 페이지 유래 문자열·note·rawCss 순수 데이터 — D-05, §6.8 정합) 1줄, 구조적 가드 D-06 ①~⑥ 요약, 갱신 근거 INT-20261206-005538 표기. 부기: 014557 spec §7 E-09 문구에 styleRequest 포함 확장 1줄(의미 유지). 검증: `node scripts/verify-docs.mjs` Exit 0. 롤백: `git checkout -- <문서>`.
- **Step 2 (shared)**: `packages/shared/src/schemas/pending-change.ts` — `:28` 다음 `styleRequest` 추가(spec §6 D-S2), `:35` `EMPTY_CHANGE_MESSAGE`·`:37-38` `hasAtLeastOneChange` 확장, `STYLE_REQUEST_MAX_LENGTH`(초안 500, `INT-20261206-130548`과 `@csspicker/shared` 상수 위치·`400`/`429` 에러 코드 체계 정합)·`sanitizeStyleRequest`(C0/DEL·C1·Zero-Width `U+200B–U+200F`/`U+FEFF`·BiDi·Unicode Tag 제거) named export(index 재수출 확인). 테스트 `pending-change.test.ts`(AC-1 — 길이·정제 포함). 검증: `pnpm --filter @csspicker/shared test` → 이후 `pnpm typecheck`. 롤백: 파일 단위 `git checkout`.
- **Step 3 (daemon)**: `change-pipeline.ts:464` `...input` 전파 지점에서 styleRequest에 `sanitizeStyleRequest` 적용(A-1). `packages/daemon/src/routes/changes.test.ts` styleRequest 단독 200·응답 보존, 제어문자 제거, note만 400 케이스 추가, `:102`·`:122` 유지(AC-2). 검증: `pnpm --filter @csspicker/daemon test`. 롤백: 테스트 파일 원복.
- **Step 4 (mcp-server)**: `packages/mcp-server/src/tools.ts:44` 정적 description 말미에 spec §6 D-S5 문구 추가(값 연결 금지), `:49` 결과에 D-S6 라벨 필드(`userDesiredVisualResult`) 단일 노출 매핑(원본 `styleRequest` 중복 노출 제거), 별도 필드 전달·description 미연결·토큰 단언 테스트(AC-5). 검증: `pnpm --filter @csspicker/mcp-server test`. 롤백: 파일 원복.
- **Step 5 (extension 상태·로직)**: `types.ts:39`·`:86`에 `styleRequest?: string`, `types.ts:123-139` `draftInputOf`에 `sanitizeStyleRequest` 후 trim 조건부 포함(`:136` 패턴), `reducer.ts:67-68` 패턴으로 `patch.styleRequest`, `provider.tsx:42` 직렬화, `draft.ts:19-21` 조건·문구(D-S3)·`:5` 주석, `selectors.ts:17`·`:22` 주석, `effects.ts:57` 주석. 테스트 `draft.test.ts`(`:38`·`:48-52`)·`selectors.test.ts:48-61`·`provider.test.tsx:138`(AC-3). 검증: `pnpm --filter @csspicker/extension test`. 롤백: 파일 원복.
- **Step 6 (extension UI)**: 신규 `components/StyleRequestInput.tsx`(+`StyleRequestInput.test.tsx`), `EditPanel.tsx:170` `<NoteInput>` 위에 배치·`:15` 주석 정정, `NoteInput.tsx:2` 주석 보강, `QueueItemRow.tsx` `summaryOf(item)` 갱신(`changes.length === 0`·`rawCss` 없음·`styleRequest` 존재 시 `"변경 없음"` 대신 스타일 요청 요약 표시 — FR-11). `BatchQueue.tsx:39`·`:81-86` 무변경(A-2). 테스트 `EditPanel.test.tsx:62` 유지 + styleRequest 활성 케이스, `QueueItemRow.test.tsx` 스타일 요청 요약 표시 케이스(AC-4). 검증: `pnpm --filter @csspicker/extension test`. 롤백: 신규 파일 삭제·수정 원복.
- **Step 7 (전체 검증)**: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`(AC-8). F-E 브라우저 검증(ego-browser → Aside MCP → Playwright): 재현 환경에서 AC-9 시나리오.
- **Step 8 (인계 기록)**: 014558 spec/plan에 styleRequest 해석 규칙(스타일 한정·거부 시 skip), `changes: []`(styleRequest 단독) 항목의 중복 판정 규칙(동일 위치 최신 우선), NFR-09 확장(D-05 — 페이지 유래 문자열 전체), D-06 가드 집행(`scope`별 수정 파일 범위 검사: `instance`=JSX 호출부 `reactTarget.location`, `component`/`slot`=`definitionLocation` + 사용 스타일 파일·workspaceRoot 내부, 명령 실행·타 파일 열람·외부 전송·비스타일 로직 금지 skip, 위임 프롬프트에 styleRequest 데이터 블록 인용, 보고 diff 포함·자동 커밋 금지, `url(…)`/`@import`/`image-set()` 기본 금지 검사) 추가 필요를 별도 갱신 요청으로 인계(AC-7, R-3 — 이 intent 범위 밖 — 사용자 지시로 014558 `z_skill_intent_to_specplan` 재실행 또는 해당 intent 요구 갱신).

## 3. Intent 태스크 매핑
- intent `T-01 [P2] (착수 시 분해 예정)` → Step 1~8 전체. 착수(`planned`→`active`) 시 아래로 분해 권장:
  - T-01 계약 문서 선갱신(Step 1) / T-02 shared(Step 2) / T-03 daemon 테스트(Step 3) / T-04 mcp description(Step 4) / T-05 extension 로직(Step 5) / T-06 extension UI(Step 6) / T-07 전체·브라우저 검증(Step 7) / T-08 014558 인계(Step 8).
- intent `- 인계 지시:` 순서(계약 문서 → shared → 소비자 → 014558 인계) = Step 1 → 2 → 3~6 → 8.

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3 · ② 공개 계약 변경 · ④ 보안(프롬프트 인젝션 경계 — D-05·D-06) / 방식: 2-pass
- Tier 3 DoD: 보안 단언(AC-1 길이·정제, AC-2 데몬 정제, AC-5 별도 필드·description 미연결) 포함, `pnpm build`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 전부 Exit 0 + F-E 브라우저 검증(콘솔 에러 0건, EditPanel 스타일 요청 입력란 정상 렌더링, styleRequest 단독 전송 버튼 활성).
- 단계별: Step 2 shared 단위 → Step 3·4·5·6 패키지별 `pnpm --filter <pkg> test` → Step 7 전체.
- 재현 확인: NFR-13 환경(teraplan http://localhost:5173, 영향 인스턴스 2개)에서 AC-9 — 인스턴스 확인 체크 후 styleRequest 단독 전송 → pending → MCP list pending 라벨 필드 노출 → 반영(diff 보고·커밋 0) 또는 skipped+사유 표시, 스타일 외 요청은 skipped+사유.
- 문서: `node scripts/verify-docs.mjs` Exit 0(Step 1 후).

## 5. 리스크 · 파급
- R-1 보안(인젝션 경계): styleRequest 범용 지시화 위험 → D-06 구조적 가드(길이 500 초안·제어문자 제거·별도 JSON 라벨 필드·수정 파일 범위·금지 행위 skip·diff 보고·자동 커밋 금지·`url(…)`/`@import`/`image-set()` 금지), 2-pass 반증 검증(§A ④). 페이지 유래 문자열 순수 데이터(D-05 — 014558 NFR-09·X-15·R-11 확장, core-contract §6.8) 보존 확인.
- R-6 별도 검증 중: workspaceRoot 밖 경로 처리·데몬 인증(token·Origin·Host)은 별도 researcher 검증 — 이 plan의 Step·DoD에 포함하지 않음.
- R-2 계약 파급: shared 변경 → daemon·mcp-server·extension 동시 영향. 순서 위반(코드 선반영) 금지.
- R-3 소비자 인계: 014558 spec/plan·`z_skill_csspicker`에 styleRequest 규칙·D-05 확장·D-06 가드 집행 미반영 시 에이전트가 styleRequest 단독 항목을 처리 불가(E-10) → Step 8 인계 필수.
- R-4 작업 트리 충돌: `EditPanel.tsx`·`EditPanel.test.tsx` 등 미커밋 변경(INT-20261206-005537 추정) 보존.
- R-5 UX 혼동: 메모·스타일 요청 입력란 공존 → 라벨·보조 문구 구분.
- 결정 반영: D-01(분해), D-02(프리뷰 부재 수용), D-03(명시적 CSS 우선), D-04(styleRequest 신설·질문 2 번복·질문 1 재정의), D-05(페이지 유래 문자열 데이터), D-06(구조적 가드), D-S1~D-S6(spec §6).
- 범위 밖: claimed 잠금 동작, applied 이후 롤백, 긴 경로 줄바꿈(INT-20261206-005537), skip 라벨 문구(IDEA-20261206-010025), 014558 문서 직접 수정.
- 미확정: spec §6 [초안] D-S2~D-S6(길이 상한 500자·정제·문구·컴포넌트·description·라벨 필드) — 구현 설계(`zAgent-code-planner`)에서 확정, spec §10 미해결 질문 0건.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0[Step 0 기준 확인·작업 트리 보존] --> S1[Step 1 core-contract §6.1.6 선갱신]
  S1 --> S2[Step 2 shared 스키마·테스트]
  S2 --> S3[Step 3 daemon 정제·테스트]
  S2 --> S4[Step 4 mcp-server 라벨 필드·description]
  S2 --> S5[Step 5 extension 상태·로직]
  S5 --> S6[Step 6 extension UI StyleRequestInput]
  S3 --> S7[Step 7 전체 검증·브라우저]
  S4 --> S7
  S6 --> S7
  S7 --> G{"정합성 게이트 필수(하드) 2-pass"}
  G -->|PASS| S8[Step 8 014558 styleRequest 규칙·D-05·D-06 가드 인계]
  G -->|FAIL| S5
```
