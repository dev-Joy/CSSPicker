# Spec: styleRequest 비가시 문자 정제 범위 확대
- Intent: [INT-20261207-165903](intent.md) | Status: planned | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T16:59:03+09:00

## 1. 개요
- `styleRequest`에서 비가시 문자만 남는 입력이 실질적인 빈 요청으로 전송되지 않도록 공통 정제 집합을 확장한다.
- 사용자가 관찰할 결과는 비가시 문자 단독 입력이 미입력(`undefined`)으로 처리되고, visible text와 섞인 입력에서는 visible text가 보존되는 것이다.
- 구현 전 계약 SSOT와 소비 경로를 확인하고, extension·daemon의 기존 이중 방어를 유지한다.
- 최초 행동은 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.6 갱신이다.

## 2. 범위 (In-scope / Out-of-scope)
- In-scope:
  - 현재 정의된 `styleRequest` 정제 문자 집합을 유지하고 요청된 비가시 문자 및 Unicode variation selectors 전체만 추가한다.
  - 정제 결과가 비면 기존 동작대로 `normalizeStyleRequest`가 `undefined`를 반환하는지 검증한다.
  - `packages/shared`의 정제 함수·테스트, extension `draftInputOf`, daemon 저장 전 경로의 정제 일치 및 이중 방어를 검증·정합화한다.
  - 계약 SSOT `014556` spec §6.1.6과 `005538` spec NFR-5/AC-1 문구를 구현 집합과 일치시킨다.
- Out-of-scope:
  - `note`·`rawCss` 정제 정책 변경.
  - 표시 계층 `summaryOf` `slice(0,40)` 서로게이트 분할.
  - NFKC 및 기타 변환 기반 정규화.
- 전제: 원문 문자열에 적용되는 상한 500은 유지한다. 범위는 styleRequest에 한정한다.

## 3. 영향 시스템 · 모듈 · 데이터
- `packages/shared/src/normalize/style-request.ts:3-15`: 현재 제거 집합 및 정제 후 trim 결과가 비면 `undefined` 반환하는 기준 동작.
- `packages/shared/src/schemas/pending-change.ts:31,38-49,65-83`: styleRequest optional string/상한과 `normalizeStyleRequest` 기반 전송 불변식 판정.
- `packages/shared/src/constants.ts:29`: 상한 500.
- `packages/shared/src/schemas/http.ts:24-26`: HTTP input Draft 스키마.
- `packages/shared/src/schemas/pending-change.test.ts:189-234`: 기존 문자 정제·탭/개행 보존·D3 문자 단언; 신규 문자 및 variation selector 테스트 없음.
- Extension `draftInputOf`: `packages/extension/lib/edit-store/types.ts:128-146`; 전달: `packages/extension/lib/edit-store/batch.ts:55-65`, POST adapter `packages/extension/lib/edit-store/daemon-adapter.ts:86-89`.
- daemon 검증/pipeline: `packages/daemon/src/routes/changes.ts:34-49`; 저장 직전 정제 `packages/daemon/src/pipeline/change-pipeline.ts:461-474`; 기존 대응 테스트 `packages/daemon/src/routes/changes.test.ts:128-159`는 NUL·BiDi·길이 초과 확인.
- 문서 정합화: `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/spec.md:83` NFR-5, `:148` AC-1; 계약 SSOT `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md:245-276`, 정제 집합은 `:276`.
- 호출 관계/제약: shared가 스키마/정제 함수 제공, extension·daemon 각각 정제; `packages/shared/src/index.ts:34` export. 함수 순수/외부 런타임 의존성 추가 없음. 상한은 원문 문자열에 적용.

## 4. 기능 요구사항 (FR-n)
- **FR-1 — 정제 문자 집합:** 기존 C0/DEL/C1, `U+00AD`, `U+061C`, `U+180E`, `U+200B–U+200F`, BiDi, `U+2060–U+2064`, `U+206A–U+206F`, `U+FEFF`, Unicode Tag 정제를 유지한다. 여기에 `U+3164`, `U+115F`, `U+FFA0`, `U+2800`, `U+034F`, `U+FE0F`, `U+FFF9`, Unicode variation selectors 전체 `U+FE00–U+FE0F`, `U+E0100–U+E01EF`를 추가한다. `U+FE0F`는 전체 범위에 포함되며 중복 정의로 동작을 달리하지 않는다.
- **FR-2 — 빈 값 정규화:** 추가 문자만 또는 기존·추가 정제 문자만으로 구성된 입력은 정제 후 trim 결과가 비어 `normalizeStyleRequest`에서 `undefined`가 된다.
- **FR-3 — 가시 문자열 보존:** 추가 정제 문자와 visible text가 혼합된 경우 정제 문자만 제거하고 나머지 visible text 및 기존 trim 동작을 보존한다.
- **FR-4 — 소비 경로 일치:** extension의 `draftInputOf` 경로와 daemon 저장 직전 경로가 같은 정제 결과를 적용하고, 양쪽 방어 계층을 모두 유지한다.
- **FR-5 — 계약·문서 정합:** 구현 전에 `014556` spec §6.1.6을 먼저 갱신하고, 이후 shared 구현·테스트 및 `005538` NFR-5/AC-1을 동일 문자 집합과 결과 의미로 맞춘다.
- **FR-6 — 의존성·계약 제한:** 정제 함수의 순수성을 유지하고 zod 외 런타임 의존성을 추가하지 않는다. NFKC를 도입하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 — 호환성:** 기존 정제 문자 동작, 탭/개행 보존 등 기존 테스트가 보장하는 허용 입력 동작을 회귀시키지 않는다.
- **NFR-2 — 명시적 문자 처리:** 구현과 문서가 동일한 추가 문자 집합을 기술하고 범위를 빠뜨리지 않는다.
- **NFR-3 — 보안·견고성:** extension과 daemon의 이중 방어 및 기존 상한 500을 유지한다.
- **NFR-4 — 최소 의존성:** 정제는 순수 함수로 유지하고 zod 외 런타임 의존성을 추가하지 않는다.
- **NFR-5 — 정제 범위:** 삭제 기반 정제만 수행한다. NFKC는 자연어 호환 문자를 다른 문자로 변환해 요구 범위를 넘으므로 도입하지 않는다.
- 환경·재현: `packages/shared` 정제 함수는 순수 함수이므로 Node/vitest 단위 테스트로 재현 가능. 재현 입력 예: `"\u3164"`, `"\u115F\uFFA0"`, `"\u2800"`, `"\u034F"`, `"\uFE0F"`, `"\uFFF9"` 단독/조합 → 현행은 trim 후 비어있지 않아 통과.

## 6. 인터페이스 · 데이터 스키마
- 외부 인터페이스와 필드 형태는 변경하지 않는다. `styleRequest`는 기존 optional string이며 상한 500을 유지한다.
- `normalizeStyleRequest`의 출력 계약은 기존과 동일하다: 정제 후 trim 결과가 비면 `undefined`, 그 외에는 정제된 문자열.
- 삭제 대상 추가분은 정확히 `U+3164`, `U+115F`, `U+FFA0`, `U+2800`, `U+034F`, `U+FE0F`, `U+FFF9`, `U+FE00–U+FE0F`, `U+E0100–U+E01EF`이다. `U+FE0F`는 `U+FE00–U+FE0F`의 구성원이다.
- 현재 정의된 집합은 변경·대체하지 않는다. 삭제 기반 정제이며 NFKC 변환은 적용하지 않는다.

## 7. 예외 · 엣지 케이스
- 추가 집합의 각 주요 문자를 단독 입력했을 때 빈 결과로 정규화되어 `undefined`가 되어야 한다.
- 각 주요 문자와 visible text를 함께 입력하면 해당 문자만 없어지고 visible text는 남아야 한다.
- Variation selector `U+FE00–U+FE0F` 및 `U+E0100–U+E01EF`는 전체 범위를 정제한다. 이는 emoji presentation/variation에 영향을 줄 수 있으므로 의도된 동작으로 문서화하고 리스크를 기록한다.
- `U+FE0F`의 개별 열거와 범위 열거가 겹쳐도 정제 결과는 한 번 제거한 것과 동일해야 한다.
- 기존 정제 집합, trim, 탭/개행 보존, 원문 문자열 기준 상한 500 동작을 유지한다.
- 입력이 정제 문자만 포함하거나 기존 정제 문자와 추가 문자의 조합만 포함하면 전송 불변식의 유효한 styleRequest 값으로 취급하지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1:** `U+3164`, `U+115F`, `U+FFA0`, `U+2800`, `U+034F`, `U+FE0F`, `U+FFF9`를 각각 단독 입력하면 `normalizeStyleRequest` 결과가 `undefined`다.
- **AC-2:** `U+FE00–U+FE0F`와 `U+E0100–U+E01EF`의 범위 경계 및 대표 문자를 단독 입력했을 때 모두 정제되어 `undefined`가 된다.
- **AC-3:** 각 주요 추가 문자와 visible text를 섞어 입력하면 추가 문자만 제거되고 visible text가 정확히 보존된다.
- **AC-4:** 기존 정제 집합과 기존 허용 동작(탭/개행 보존 포함)에 대한 회귀 테스트가 통과한다.
- **AC-5:** extension `draftInputOf`와 daemon 저장 전 경로의 정제 결과가 일치하며, 두 경로 각각에서 정제가 적용되는 이중 방어가 유지된다.
- **AC-6:** `014556` spec §6.1.6이 코드·테스트와 같은 정제 집합을 선행 기술하고, `005538` NFR-5/AC-1이 같은 동작을 설명한다.
- **AC-7:** 전체 검증에서 `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`가 통과하고, extension 경로를 포함하는 `pnpm test:e2e` 또는 적절한 E2E/브라우저 확인이 통과한다. 실행 제약이 있으면 사유와 대체 테스트를 기록한다.

## 9. 가정과 리스크
- 결정: NFKC를 새로 도입하지 않는다. 이 변경은 삭제 기반 정제만 수행하며, NFKC는 자연어의 호환 문자를 다른 문자로 변환해 요구 범위를 넘으므로 배제한다.
- 리스크: variation selector 전체 제거는 일부 emoji presentation/variation을 바꿀 수 있다. 명시된 보안·빈 입력 방지 요구에 따라 제거하고 mixed-input 보존 테스트 및 문서로 영향 범위를 드러낸다.
- 결정: 현재 정의된 문자 집합은 그대로 유지하고 위 추가 집합만 확장한다. extension과 daemon의 이중 방어 및 zod 외 런타임 의존성 없음도 유지한다.
- 참조 토큰 보존: `AGENTS.md §4.2`; `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.6; `packages/shared/src/normalize/style-request.ts:3-15`; `packages/shared/src/schemas/pending-change.test.ts:189-234`; `packages/extension/lib/edit-store/types.ts:128-146`; `packages/daemon/src/pipeline/change-pipeline.ts:461-474`; `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/spec.md` NFR-5/AC-1.
- 새 세션 모의 독해: 이 spec과 plan만 읽고도 선행 계약 수정, 정확한 문자 집합, NFKC 배제, 공유 함수 테스트, extension·daemon 이중 방어, 문서 정합화 및 검증 순서를 실행할 수 있음.

| # | 맥락 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① | 원 요구·출처 | `## 배경 · 결정 · 참조` — 원 요구 | §1 | §2 | 기록 |
| ② | 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1·§2 | §5 | 기록 |
| ③ | 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ | 영향 시스템·`경로:라인` | `## 영향`, `- 참조:` | §3 | §2 | 기록 |
| ⑤ | 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ | 결정 `D-n`·근거·폐기 대안 | `- D-01:` | §9 | §5 | 기록 |
| ⑦ | 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ | 용어·표기·선호·기각 접근 | `- D-01:` 및 원 요구의 정제 용어 | §6·§7 | §5 | 기록 |
| ⑨ | 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 기록 |
| ⑩ | 미확정·가정 | `## 미해결 질문`, `## 제약` | §9·§10 | §5 | 기록 — 질문 없음, 결정은 §9에 명시 |
| ⑪ | 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 기록 |

## 10. 미해결 질문 (Open questions)
- 없음 (미해결 질문 0건)
