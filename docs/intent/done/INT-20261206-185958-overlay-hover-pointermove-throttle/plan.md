# Plan: 오버레이 hover pointermove 핸들러 requestAnimationFrame 단위 throttle
- Intent: [INT-20261206-185958](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: ① `packages/extension` 단일 패키지 내 2개 파일(`controller.ts`, `controller.test.ts`) 수정이나, rAF 비동기 생명주기(코얼레싱·취소·폴백·`disable`/`destroy` 레이스 방지) 및 후속 `INT-20261206-011009` T-02 통합 확장 포인트 설계가 필요, ② `packages/shared` 변경 0건, ③ 구조 개편·브레이킹 아님(기존 `PickController`·`PickControllerDeps` 100% 하위 호환).
- 최종 Tier 교차 검증은 `zAgent-code-planner`·`zAgent-code-tester`가 수행한다.
- 착수 전제: `spec.md §10` Q1(`event.isTrusted` 도입 시점) HITL 확정 및 사용자 구현 명시 지시 후 착수한다(D-02에 따라 `INT-20261206-011009`보다 선행 구현).

## 2. 실행 순서 (Steps)
| Step | 태스크 | 내용 | 대상 파일 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | T-01 | `createPickController`에 단일 rAF 루프 코얼레싱 구현: `onPointerMove`(`:66-80`)에서 보류 좌표(`pendingPoint`) 저장 후 미예약 시 1건만 `requestAnimationFrame` 예약(`deps.doc.defaultView` 체크 + `setTimeout(..., 0)` 폴백, 선택적 `requestFrame?`/`cancelFrame?` 주입 지원), `flushHover()`로 계산·하이라이트 갱신 분리(D-02 `011009` T-02 통합 대비), `disable()`(`:130-137`)에서 예약 취소·상태 초기화 및 콜백 `active` 가드, §10 Q1 확정안에 따른 `isTrusted` 처리 | `packages/extension/lib/overlay/controller.ts` (`:14-25`, `:66-80`, `:110-143`) | `pnpm --filter @csspicker/extension typecheck` | 파일 단위 `git checkout` |
| 2 | T-01 | `controller.test.ts` 단위 테스트 보강 및 정합: 동일 프레임 다중 `pointermove` 코얼레싱(AC-1), 연속 프레임 갱신(AC-2), `disable()`/`destroy()`/`click`/`Escape` 시 예약 취소 및 지연 콜백 무시(AC-3), `targetAt === null` 및 rAF 미지원 폴백(AC-4), Q1=(b) 시 `isTrusted === false` 무시(AC-6), 기존 `controller.test.ts` 테스트(`:35-37,40-46,76-78,100-106,128-129`) 비동기 rAF flush 정합 | `packages/extension/lib/overlay/controller.test.ts` | `pnpm --filter @csspicker/extension test` (`vitest run`, `happy-dom`) | 파일 단위 `git checkout` |
| 3 | T-01 | 정적·포맷·빌드·회귀 전체 검증 (`@csspicker/extension` 단위 테스트·타입체크·빌드, 루트 린트·포맷 체크) | `packages/extension` (읽기·실행 검증) | `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check` | 해당 없음(검증 단계) |

- 순서 근거: `intent.md` 인계 지시(`controller.ts:111`·`:70-79` 재확인 → 일반 hover `pointermove` rAF 단위 처리 구현) 및 원 요구(`[IDEA-20261206-130618]`, 점검 P9)에 따라 컨트롤러 구현(Step 1) → 단위 테스트 보강·정합(Step 2) → 정적·빌드 검증(Step 3) 순으로 진행한다.

## 3. Intent 태스크 매핑
| 태스크 | Step | FR / NFR | AC |
| :--- | :--- | :--- | :--- |
| `T-01 [P2] (착수 시 분해 예정)` | 1·2·3 | FR-1·FR-2·FR-3·FR-4·FR-5 / NFR-1·NFR-2·NFR-3·NFR-4·NFR-5 | AC-1·AC-2·AC-3·AC-4·AC-5·AC-6 |

- 참고: `intent.md`에 세부 태스크가 미분해(`T-01` 1건) 상태이며, `active` 착수 시 위 Step 1~3 기준으로 태스크를 분해한다(본 단계에서는 `intent.md` 무변경).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 미충족 저위험 조건 ③(FR+AC 합계 > 3건) / 방식: 1-pass
- 단위: `pnpm --filter @csspicker/extension test` (`packages/extension/package.json` `"test": "vitest run"`, `packages/extension/vitest.config.ts:14` `environment: 'happy-dom'`) — `packages/extension/lib/overlay/controller.test.ts` 포함 `@csspicker/extension` 전체 단위 테스트 통과(AC-1~AC-6).
- 정적: `pnpm --filter @csspicker/extension typecheck` (`wxt prepare && tsc --noEmit`), `pnpm lint` (`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`), `pnpm format:check` (`oxfmt packages scripts`).
- 빌드: `pnpm --filter @csspicker/extension build` (`wxt build && node scripts/verify-manifest.mjs`).
- 브라우저 E2E: 현재 `e2e/`에 `pointermove` hover 하이라이트/throttle E2E 미존재(0건). Tier 2 단위·정적·빌드 검증으로 DoD를 충족하며, 실브라우저 hover 성능·순환 E2E는 후속 `INT-20261206-011009` Step 7과 연계한다.
- 환경·재현: 출처 점검 P9(2026-12-06) 실측 수치 없음 — 프레임당 최대 1회 호출 불변식은 결정적 단위 테스트(AC-1)로 검증한다.
- 완료 조건: 위 검증 명령 모두 Exit 0 + `zAgent-conformance-reviewer` 1-pass `PASS` 또는 비차단 근거 1줄이 기재된 `PASS_WITH_NOTES`.

## 5. 리스크 · 파급
- **기존 테스트 동기 가정(R-1)**: `controller.test.ts`의 기존 hover 테스트가 `pointermove` 직후 동기적 `highlight.show` 호출을 기대할 경우 rAF 도입 시 깨질 수 있음 → Step 2에서 결정적 프레임 flush로 정합.
- **`event.isTrusted` 문서-코드 갭(R-2)**: `intent.md` 제약·D-02 문구와 실제 `controller.ts`(0건)·`controller.test.ts`(`happy-dom` 합성 이벤트 `isTrusted === false`) 간 갭 → `spec.md §10` Q1 HITL 확정 후 Step 1~2에 일관 적용.
- **종료 후 지연 콜백 레이스(R-3)**: `disable()`/`destroy()`/`click`/`Escape` 이후 잔여 rAF 콜백이 실행되면 하이라이트가 잔존할 위험 → `cancelPendingFrame()` + `if (!active) return;` 이중 가드 및 AC-3 검증.
- **선행 착수 · 파급(D-02 · R-4)**: 본 intent 완료 후 `INT-20261206-011009` T-02가 `controller.ts`의 동일 단일 rAF 루프(`flushHover`) 위에 후보·`rect` 계산을 통합한다(기각 대안: `011009` 선행 또는 각자 rAF 루프 운영 금지).
- **범위 밖·제약**: 레이어 순환 후보 계산 rAF·후보 캐시는 `INT-20261206-011009` 소관. `AGENTS.md §3` Surgical Changes, `§4.1` `extension` 내 Node 내장 모듈 import 금지, `§4.3~4.5` TS 컨벤션(`as const`·`import type`·named export·`kebab-case.ts`), UTF-8 No BOM·순수 LF 준수.
- **공통 자산·패턴 참조**: `docs/code-asset-index/COMPONENTS.md`(`2026-12-04 23:34:41`, 202건)에 `packages/extension/lib/overlay` 미등록. `packages/extension/lib/messages/install-content.ts:172,237-244`의 rAF 가드·폴백 패턴을 참고해 패키지 내 일관성을 유지한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  Q1["Spec §10 Q1 확정 및 사용자 구현 지시"] --> S1["Step 1: controller.ts 단일 rAF 코얼레싱·취소·폴백 구현"]
  S1 --> S2["Step 2: controller.test.ts rAF 단위 테스트 보강 및 정합"]
  S2 --> S3["Step 3: extension test·typecheck·build 및 루트 lint·format:check"]
  S3 --> D{"DoD 통과?"}
  D -- 예 --> R["conformance 1-pass 조건부-실행"]
  D -- 아니오 --> F["결함 수정 루프 최대 3회"]
  F --> S3
  R --> DONE["완료 보고 및 INT-20261206-011009 T-02 선행 조건 충족 D-02"]
```
