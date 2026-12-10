# Plan: 3D 레이어 별도 창 다중 모니터 위치 복원
- Intent: [INT-20261209-165954](intent.md) | Tier: 2 | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T17:38:08+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **판정: Tier 2 (Standard)** — 오케스트레이터 1차 판정, 착수 시 `zAgent-code-planner` 교차 검증 대상.
- 근거:
  - 변경 파일 5개(프로덕션 3 + 테스트 2)로 단일 패키지(`packages/extension`) 내 국소 수정이나, 3개 모듈에 걸쳐 계약(deps 선택 메서드)과 복원 경로가 함께 바뀌므로 Tier 1 Fast-path 불가.
  - 구조 전면 개편·전역 영향 없음 → Tier 3 아님. `packages/shared` 계약 변경 0건, DB/스키마·마이그레이션 0건, 브레이킹 체인지 0건.
  - `[배포·계약 자산 경로]`(`src/prompts/`·`src/roles/`·`src/skills/`·`src/mcp/`·`config/`·`scripts/`·루트 래퍼) 변경 0건 → `§A 3호(②)` 미해당. 권한·인증 변경 없음.
  - 회귀 표면이 행동 계약 2건(복원 좌표·단일 저장 경로)에 집중되어 단위 테스트로 결정적 검증 가능(spec NFR-06).
- 사전 승인(규칙 4) 해당 없음: 아키텍처 개편·파괴적 변경·범위 밖 공용 계약/DB 변경 모두 0건 → 자율 완결.

## 2. 실행 순서 (Steps)
각 Step 은 독립 커밋 가능한 원자 단위이며, 실패 시 해당 Step 만 되돌린다(롤백 = `git revert <해당 커밋>`, 데이터 마이그레이션 없음).

**S1 — 순수 헬퍼 + 단위 테스트**
- 파일: `packages/extension/lib/layer-3d/window-bounds.ts`, `packages/extension/lib/layer-3d/window-bounds.test.ts`
- 내용: `restoreWindowBounds(saved, workArea)` 추가(spec §6 시그니처). 판정은 `parseWindowBounds(saved)` 성공 + `width ≥ MIN_WINDOW_SIZE.width` + `height ≥ MIN_WINDOW_SIZE.height` 일 때 saved 그대로, 아니면 `clampWindowBounds(saved, workArea)` 위임. `clampWindowBounds`(`:62-91`)·`MAX_ABS_COORDINATE`(`:13`)·`MIN_WINDOW_SIZE`(`:10`)는 무수정.
- 테스트: 유효 원거리 좌표 유지(5000 유지 — 기존 클램프 기대 1020 과 대조), 최소 크기 미만 폴백, 무효 좌표 폴백, `null` 폴백, 반환 4필드 완전성. 기존 `:16-180` 테스트 전부 통과 유지.
- 검증: `pnpm --filter @csspicker/extension test -- window-bounds`
- 롤백: 헬퍼·테스트 추가분 삭제(소비자 없음 → 안전).

**S2 — deps `get` 배선**
- 파일: `packages/extension/entrypoints/background.ts`
- 내용: `DetachedWindowDeps.windows.get?` 를 `get: (windowId) => browser.windows.get(windowId)` 로 주입(`:106-137` deps 블록, `getLastFocused` `:111` 인근). 타입 확장은 S3 에서 같은 커밋에 포함(순서상 S2·S3 를 한 커밋으로 묶어도 무방 — 타입 미정의 상태의 컴파일 실패 방지).
- 검증: `pnpm --filter @csspicker/extension typecheck`
- 롤백: 1줄 제거.

**S3 — `createWindow` 복원 경로 교체 + 생성 후 대조**
- 파일: `packages/extension/lib/background/detached-window.ts`
- 내용:
  1. `DetachedWindowDeps.windows`(`:41-57`)에 `get?: (windowId: number) => Promise<WindowBoundsLike | undefined>` 추가(`getLastFocused?` `:54` 와 동일한 선택 패턴, 기존 `WindowBoundsLike` `:33-39` 재사용).
  2. `createWindow`(`:199-254`) `:212-213` 을 `resolveWorkArea` + `restoreWindowBounds(saved, area)` 로 교체. `saved` 가 헬퍼에서 그대로 채택되었는지 여부(`usedSaved`)를 함께 계산.
  3. `windows.create` 성공·`popupWindowId` 확보(`:230-233`) 후, `usedSaved === true` 이고 `deps.windows.get` 존재 시 `await deps.windows.get(popupWindowId)` 를 `try/catch` 로 감싸 호출. 반환값을 `parseWindowBounds` 로 검증해 유효하고 요청 4필드와 다르면 `await saveWindowBounds(deps.storage, actual)`(실패 무시).
  4. registry(`:235-241`)·broadcast(`:242`)·반환(`:253`)·에러코드(`:227-233`)는 위치·내용 그대로 유지. `windows.update` 로 좌표를 되돌리는 코드는 추가하지 않는다(spec FR-06).
- 검증: `pnpm --filter @csspicker/extension test -- detached-window`
- 롤백: S3 커밋 revert(복원 계산이 `clampWindowBounds` 로 복귀).

**S4 — 테스트 갱신·신규 케이스**
- 파일: `packages/extension/lib/background/detached-window.test.ts`
- 내용:
  1. `createDeps`(`:31-66`) windows mock(`:35-46`)에 `get: vi.fn(async (id) => ...)` 추가, 기본값은 `create` 가 반환한 좌표와 동일한 요청값(불필요 저장 방지 확인용).
  2. `:364` "restores saved bounds clamped to the work area on the next open"(`:366-373`)을 새 계약으로 갱신: 저장 `{left:5000, top:10, width:800, height:600}` 이 `create` 인자에 **그대로** 전달됨을 단언.
  3. 신규 케이스: `get` 이 다른 유효 bounds 반환 → `storage` 값 갱신(spec AC-04) / `get` throw → 저장 0회·`kind:'ok'` / `get` 미주입 → 저장 0회 / `get` 이 무효값 반환 → 저장 0회 / `get` 이 요청과 동일 → 저장 0회.
  4. 회귀 유지: `:338` 저장 디바운스·`:346` 4필드 단일 키 단언, 단일 창·포커스 재사용 케이스.
- 검증: `pnpm --filter @csspicker/extension test`
- 롤백: 테스트 변경분 revert(S3 와 함께 되돌린다).

**S5 — 전체 검증**
- 실행: `pnpm --filter @csspicker/extension test` → `pnpm --filter @csspicker/extension typecheck` → `pnpm --filter @csspicker/extension build`(`wxt build && node scripts/verify-manifest.mjs` — 권한 4개 검사 포함).
- 선택: 루트 `pnpm typecheck`·`pnpm lint`(다른 패키지 영향 0건 확인 목적).
- 판정: 세 명령 전부 종료 코드 0, `verify-manifest` 통과(권한 4개), 경고 0건 신규 유입 없음.

**S6 — 회귀 확인·마무리**
- `packages/extension/entrypoints/sidepanel/App.test.tsx:838-863`(3D 버튼 전용) 무변경 통과 확인.
- 3D E2E(`e2e/tests/ui/layer-3d-planes.spec.ts`, `e2e/tests/ui/layer-3d-capture-focus.spec.ts`)는 이번 변경과 무관한 경로이므로 실행은 선택(다중 모니터 시나리오는 E2E 로 재현 불가 — Playwright 단일 화면).
- 워크로그(`docs/works/WORKS_HISTORY.md`)는 완료 시 오케스트레이터 절차에 따라 기록.

## 3. Intent 태스크 매핑
| Intent 태스크 | 상태 | 매핑 Step | 비고 |
| :--- | :--- | :--- | :--- |
| `T-01 [P2] (착수 시 분해 예정)` (`intent.md:53`) | 미착수 | S1~S6 전체 | 착수(`planned` → `active`) 시 `T-01`~`T-05`로 분해 권장: T-01=S1, T-02=S2+S3, T-03=S4, T-04=S5, T-05=S6 |

- `intent.md` 는 본 문서 작성에서 수정하지 않는다(태스크 분해는 착수 전이 시 `zAgent-intent-manager` 소관).

## 4. 검증 계획 (DoD)
- **게이트**: `게이트: 조건부-실행 / 근거: 저위험 3조건 ①·③ 미충족(변경 파일 5개 — 단일 모듈 packages/extension 이나 3개 초과, FR 8 + AC 9 = 17 > 3) / 방식: 1-pass`
  - `§A 1호·2호` 미해당(코드 diff 존재). `3호` 미해당(Tier 3 아님·배포 자산 경로 0건·브레이킹 0건·보안/인증 0건·사용자 명시 요청 없음). `4호` 확정 — 저위험 3조건 중 ②(`zAgent-code-tester` Pass)는 충족 전제, ①·③ 미충족이므로 `조건부-실행`.
- **완료 조건(Tier 2)**:
  1. `pnpm --filter @csspicker/extension test` 종료 코드 0 — 신규 케이스 포함, 기존 `window-bounds.test.ts:16-180`·`detached-window.test.ts` 전부 통과.
  2. `pnpm --filter @csspicker/extension typecheck` 종료 코드 0.
  3. `pnpm --filter @csspicker/extension build` 종료 코드 0 + `scripts/verify-manifest.mjs` 권한 4개 통과(spec AC-08).
  4. FR-01~FR-08 / AC-01~AC-09 항목별 테스트 또는 명령 증거 존재.
  5. `zAgent-code-tester` Pass 보고 수신 → `zAgent-conformance-reviewer` 1-pass 판정 `PASS` 또는 근거 1줄 있는 `PASS_WITH_NOTES`(미달 시 완료 보고·`done` 전이 보류).
- **수동 확인(선택)**: 다중 모니터 환경에서 창을 보조 모니터로 이동 → 닫기 → SidePanel 3D 버튼으로 재오픈 → 원래 모니터 좌표 복원 확인. 환경 부재 시 미수행 사유 보고(인프라 제약 예외).

## 5. 리스크 · 파급
| # | 리스크 | 대응 |
| :--- | :--- | :--- |
| 1 | `clampWindowBounds` 기존 소비자(테스트 5건) 의미 변경 | export·동작·시그니처 무수정, 신규 헬퍼만 추가(spec §9 R-02) |
| 2 | `:364` 테스트가 "클램핑" 을 고정 | S4 에서 동작 변경을 명시적으로 반영, 미갱신 시 실패로 즉시 감지 |
| 3 | `get` 이 열기 응답을 지연·실패시킴 | 선택 메서드 + `try/catch` 흡수, 실패 시 요청 bounds 유지(spec FR-05·NFR-04) |
| 4 | 브라우저가 `get` 시점에 최종 배치 미확정 | 값이 같으면 저장 생략(무해), 폴링 없음(spec §9 R-01) |
| 5 | 선행 브랜치(`d19919d`·INT-20261206-005147) main 미머지로 라인 드리프트 | 착수 직후 `경로:라인` 재실존(±0) 확인 후 S1 진행, 드리프트 시 `spec.md` §3 영향 표·본 문서 §5 리스크 표 갱신 |
| 6 | 정책 재개방(A: 열린 창 합집합 교차 / C: 기타) 유혹 | D-01(정책 B)은 2026-12-09 사용자 확정 — 재논의 없이 구현, `windows.update` 되끌기 금지(spec FR-06) |
| 7 | 형제 intent 와 동일 파일 충돌 | INT-20261209-165952(SidePanel 정리)·165953(3D 재설계)는 `detached-window.ts`·`App.tsx` 를 건드릴 수 있음 → 머지 순서 조정, 충돌 시 본 변경(복원 경로) 우선 유지 |

## 6. 실행 흐름
```mermaid
flowchart TD
  A["planned intent 착수<br/>Spec/Plan Gate 통과"] --> B["S1 restoreWindowBounds<br/>+ 단위 테스트"]
  B --> C["S2 background.ts<br/>deps.get 배선"]
  C --> D["S3 createWindow<br/>복원 경로 교체"]
  D --> E["S3 후처리<br/>get 결과 대조"]
  E --> F{"반환 bounds<br/>유효 & 요청과 상이?"}
  F -- 예 --> G["saveWindowBounds 1회<br/>(4필드 단일 경로)"]
  F -- 아니오 / get 실패 --> H["요청 bounds 유지<br/>저장 생략"]
  G --> I["S4 테스트 갱신<br/>+ get 케이스 5종"]
  H --> I
  I --> J["S5 test / typecheck / build<br/>verify-manifest 권한 4개"]
  J --> K{"전부 exit 0?"}
  K -- 아니오 --> L["zAgent-code-tester 결함 리포트<br/>→ 해당 Step 회귀 (최대 3회)"]
  L --> B
  K -- 예 --> M["S6 회귀 확인<br/>conformance 1-pass"]
  M --> N["완료 보고<br/>(result.md는 done 전이 시)"]
```
