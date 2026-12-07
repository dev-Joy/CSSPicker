# Result: styleRequest 비가시 문자 정제 범위 확대
- Intent: [INT-20261207-165903](intent.md) | 완료일: 2026-12-07 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `packages/shared/src/normalize/style-request.ts`의 `STYLE_REQUEST_DISALLOWED_CHARS_RE`에 D4 비가시 문자(`U+034F`·`U+115F`·`U+2800`·`U+3164`·`U+FFA0`·`U+FFF9`)·variation selector(`U+FE00–U+FE0F`·`U+E0100–U+E01EF`)를 추가하고, 함수 계약·상한 500·NFKC 미도입은 그대로 유지했다.
- 공유 계약 SSOT(`014556` spec §6.1.6 D-06④)와 `005538` spec NFR-5·AC-1·§6 D-S2 스니펫을 D4 집합·삭제 기반·NFKC 미적용으로 동기화하고, shared·daemon·extension 테스트로 단독/혼합/스키마 거부/탭·개행 회귀를 고정했다.
- `typecheck`·`test`·`build`·`format:check` Exit 0, `lint` exit 1은 `verify-docs` 기존 결함(r4=13·draft=18)이며 E2E 신규 회귀 0건, 정합성 게이트 `필수(하드)` 2-pass 재판정 `PASS_WITH_NOTES`로 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/shared/src/normalize/style-request.ts` | 수정 | `STYLE_REQUEST_DISALLOWED_CHARS_RE`에 D4 비가시 문자·variation selector 추가, `no-control-regex`·`no-misleading-character-class` disable 주석 확장, 함수 계약·상한 500·NFKC 미도입 유지 |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.6 D-06④에 D4 집합·삭제 기반·NFKC 미적용 명시 |
| `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/spec.md` | 수정 | NFR-5·AC-1·§6 D-S2 스니펫을 D4 집합으로 동기화 |
| `packages/shared/src/schemas/pending-change.test.ts` | 수정 | +16건 — 단독 7종·경계 4점+보존 경계·반복 VS·혼합 3종·스키마 거부·탭/개행 회귀 |
| `packages/daemon/src/routes/changes.test.ts` | 수정 | +2건 — D4 8문자 단독 400 거부·혼합 입력 정제 저장 |
| `packages/extension/lib/edit-store/provider.test.tsx` | 수정 | D4 단독 항목 미전송·draft 유지 검증 |
| `packages/extension/lib/diff/draft.test.ts` | 수정 | 빈 입력 3종(비가시 문자 단독) 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 3 산정·§2 Step 1~6 |
| 정적 분석·린트 | 부분 Pass(비차단) | `pnpm typecheck` exit 0, `pnpm format:check` exit 0(383 files), `pnpm lint` **exit 1** — `oxlint` 경고 0이며 `verify-docs` r4=13·draft=18은 `git archive HEAD` 스냅샷에서 동일 재현되는 기존 결함(본 변경 유발 0, `165902`·`165903`·`165904` 문서) |
| 단위·통합 테스트 | Pass | `pnpm test` exit 0 — shared 141·daemon 378·extension 668·mcp-server 39, 실패 0 / `pnpm build` exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(비차단 — 기존 실패만) | `pnpm test:e2e` 33 pass / 2 fail: `domirror-gaps` E-9·`hover-portal` `SNAPSHOT_3D_RESULT` 타임아웃으로 기준선(31 pass / 4 fail)과 동일 테스트·동일 시그니처 — 신규 회귀 0 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: zAgentSet 전역 배포 자산 변경 0건 — 저장소 로컬 커밋으로 배포) | 해당 없음 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 · ② 공개 공유 계약 변경 · ④ 비가시/제어문자 정제 보안 신호 / 방식: 2-pass(순방향 FAIL 1건 → 문서 2줄 동기화 후 재판정 `PASS_WITH_NOTES`, 반증 pass 신규 결함 0) / 미검증: 해당 없음 | `plan.md` §4 게이트 기록·오케스트레이터 판정 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 2-pass 재판정 — 순방향 FAIL 1건(문서 2줄 미동기화) 수정 후 PASS_WITH_NOTES, 반증 pass 신규 결함 0 |

## 잔여 리스크 및 후속
- 잔여 리스크: ① 문서 선갱신 **순서**는 단일 커밋으로 이력 증명 불가(내용 정합성은 검증 완료) ② `pnpm lint` exit 1은 기존 `verify-docs` r4=13·draft=18(후속 정리 대상) ③ variation selector 전량 제거로 styleRequest 표시 문자열의 emoji presentation 변형 가능(의도된 동작, mixed 보존 테스트로 고정) ④ 비가시 문자 정제 자체를 구동하는 E2E 시나리오는 없음(단위·daemon 통합 검증으로 대체) ⑤ 요구 밖 `U+FFFA`·`U+FFFB` 미정제(후속 후보) ⑥ `active/...spec.md` §3의 줄번호 참조는 개정 전 스냅샷 표기.
- 후속 intent 후보: `U+FFFA`·`U+FFFB` 정제 확장 및 `verify-docs` r4·draft 기존 결함 정리(`165902`·`165903`·`165904` 문서).
- 롤백: `git revert c7940b1`(계약 문서·공유 정제 집합·테스트를 함께 되돌려 불일치를 남기지 않음).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `c7940b1` (`fix(shared): styleRequest 비가시 문자 정제 범위 확대`, version 0.1.48)
