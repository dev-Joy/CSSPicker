# Plan: EditPanel 자연어 다중 속성 스타일 요청 미리보기 파싱 지원
- Intent: [INT-20261218-171327](intent.md) | Tier: 2 | 작성일: 2026-12-19
- Intent updated_at: 2026-12-19T11:22:11+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: 단일 패키지(`packages/embed`) 내 3파일(`lib/style-request/dictionary.ts`·`parse-style-request.ts`·`parse-style-request.test.ts`) 국소 수정, 공개 계약(`parseStyleRequest` 시그니처·`STYLE_REQUEST_FAILURE_REASONS`·`packages/shared`) 변경 없음, `[배포·계약 자산 경로]` 해당 없음.
- Tier 3 미해당: 전역 영향·아키텍처 변경·브레이킹 체인지 없음, UI 문구 변경 없음. FR-12(fail-closed)·FR-13(수식어 정규화·어휘)도 `splitPropertyPhrases`·`matchStateModifierAt`·`STATE_MODIFIER_KEYWORDS` 국소 확장으로 Tier 불변.
- 현재 진행 사실(오케스트레이터 전달 보고 기준): FR-1~FR-11 구현 + 수정 루프 1회차(선행 `:`·`(` 제거, ASCII 경계, `눌렀을때`/`누르면`) 반영 → embed 126 files/1032 tests pass, typecheck 0, oxlint 신규 0. 정합성 2-pass 재판정 FAIL(목록 밖/변형 상태 표현에서 뒤 속성 상시 적용·last-wins 의미 역전, HEAD 대비 회귀·R-A 재발) → 사용자 결정("1번, 2번 2개다")으로 **수정 루프 2회차(합산 상한 3회 중 2회째)** 진행.
- 실행 방식: 미커밋 구현분을 기준선으로 유지하고 **잔여 = FR-12(확정 13) + FR-13(확정 14) + AC-15~AC-17 테스트**만 추가(재구현 아님).

## 2. 실행 순서 (Steps)
| Step | 작업 | 대상 (`경로:라인`) | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| S1 | 기준선 확인: 변경 범위가 3파일 + 무관 미커밋(`README.md`, `docs/intent/INDEX.md`, `docs/intent/active/`)뿐인지 확인, 기준선 재실측 | `git status --short`, `git diff --stat`, `pnpm --filter @csspicker/embed test` | 3파일 외 `packages/` 변경 0건, 126 files/1032 tests pass | 해당 없음(읽기 전용) |
| S2 | 어휘 추가(FR-13): mouseover, mouse over, on-hover, onhover, pressed, visited, disabled, checked, 누를 때, 누를때, 터치, 탭하면, 오버 시, 비활성, 선택되면, 선택 시, 활성화, 커서 | `packages/embed/lib/style-request/dictionary.ts:120-133` `STATE_MODIFIER_KEYWORDS`(`as const` 유지) | S6 AC-16·AC-17 | 추가 항목만 되돌림 |
| S3 | 수식어 정규화(FR-13): 비교 전용 NFKC+소문자화, 토큰 앞뒤 비문자·비숫자 문장부호 제거(`: ( ) [ ] * / & 「 」 ‘ ’` 등), 토큰 내부 `:`·`(` 붙임 수식어 인식(분할 방식 (a)/(b)는 spec FR-13 재량). 원문 오프셋·source 슬라이스는 원문 기준 유지. 위험 구문 선검사는 정규화 전 원문(`1016-1021`) 그대로 | `packages/embed/lib/style-request/parse-style-request.ts:473` `stripStateModifierLeadingPunctuation`, `475-485` `matchesStateModifierPrefix`, `487-517` `matchStateModifierAt`, `548` 호출부, `296-300` `SpaceToken` | AC-16 | 보완 hunk만 되돌림 |
| S4 | 미지 토큰 fail-closed(FR-12): 공백 다중 분할 중 비마지막 속성 구절이 선언으로 해석되지 않고(값 뒤/값 자리 미지 토큰) 다음 속성 경계가 오면, 해당 구절 시작~현재 구간 끝을 단일 구절로 묶어 `deferredToAgent: true` failure로 위임(신규 reason 금지). 판정 순서: 상태 수식어(S3) 우선 → 사전 후보(FR-6) 분리 → 미지 토큰 fail-closed. 마지막 구절 단독 실패는 AC-8 동작 유지 | `packages/embed/lib/style-request/parse-style-request.ts:519-522` `SplitPropertyPhrasesResult`, `524-601` `splitPropertyPhrases`(573-582 property 경계에서 직전 구절 성공 여부 판정), `1042-1062` failure push, `420-428` `BOUNDARY_CANDIDATE_KEYWORDS` | AC-15·AC-17, AC-8·FR-6 회귀 | 보완 hunk만 되돌림(`git restore` 전체 복원 금지) |
| S5 | 테스트 추가(describe 종료 758 이전): AC-15(4입력 + 회귀 5종), AC-16(7입력, blue 부재·red 외 선언 없음·`파랑` 포함 deferred failure), AC-17(`it.each` 배경 변형 26종 + `뿅뿅`·`무지개`로 `배경색 빨강 <X> 배경색 파랑` blue 부재·background-color ≤1). 기존 테스트 삭제·완화 금지(712-718 `글자색 흰색 hovered` 유지) | `packages/embed/lib/style-request/parse-style-request.test.ts:646-757` 이후 | 대상 vitest Exit 0 | 추가 테스트만 되돌림 |
| S6 | 검증 실행 | `pnpm --filter @csspicker/embed exec vitest run lib/style-request/parse-style-request.test.ts` → `pnpm --filter @csspicker/embed typecheck` → `pnpm --filter @csspicker/embed test` → `pnpm exec oxlint packages/embed/lib/style-request` | 4명령 Exit 0·oxlint 신규 0 (AC-11) | 실패 시 S2~S5 회귀(합산 3회 상한, 현재 2회째) |
| S7 | 동작 유지·범위 확인 | `packages/embed/lib/style-request/use-style-request-preview.ts:100-156`·`163-189`, `packages/embed/lib/preview/inline-style.ts:112-183`, `packages/embed/embed/InspectorPanel.tsx:181-202`, `packages/embed/components/StyleRequestInput.tsx:92`, `packages/shared/src/css-safety.ts:122-130`, `README.md` | S1 기준선 대비 diff 0건 (AC-12) | 해당 없음(읽기 전용) |
| S8 | 정합성 게이트 재실행(§4 등급) | spec §4 FR-1~13·§8 AC-1~17 대 diff | `PASS` 또는 근거 있는 `PASS_WITH_NOTES` | FAIL 시 수정 루프(잔여 1회) |

## 3. Intent 태스크 매핑
| Intent 태스크 | Step | FR / AC |
| :--- | :--- | :--- |
| T-01 [P2] `dictionary.ts`·`parse-style-request.ts` 사전 키워드·색상 활용형·공백 다중 분리·조사/연결어/문장부호 제거·전체 입력 위험 구문 선검사 규칙 확장·상태 수식어 이후 구간 흡수·미지 토큰 fail-closed·수식어 정규화/어휘 보강 | S1·S2·S3·S4 | FR-1~FR-13 / AC-1~AC-10·AC-13~AC-17 (FR-1~11 반영 완료, 잔여 FR-12·13) |
| T-02 [P2] `parse-style-request.test.ts`에 다중 속성·자연문·부분 실패·last-wins·안전 차단·상태 수식어 흡수·미지 토큰 fail-closed·수식어 정규화/어휘 보강 테스트 추가(기존 테스트 회귀 유지) (depends: T-01) | S5 | AC-1~AC-10·AC-13~AC-17 (AC-1~14 반영 완료, 잔여 AC-15~17) |
| T-03 [P2] `packages/embed` 대상 테스트·`typecheck` 및 기존 미리보기 연결 동작 유지 검증 (depends: T-02) | S6·S7·S8 | FR-9·FR-10 / AC-11·AC-12 |
- 진행 사실: FR-1~11 + 수정 루프 1회차 반영(126 files/1032 tests pass, typecheck 0, oxlint 신규 0) → 정합성 2-pass 재판정 FAIL → 수정 루프 2회차(본 갱신). T-01~T-03 체크는 S6~S8 통과 후 일괄.
- 인계 지시 매핑: ① → S2·S3·S4, ② → S5, ③ → S6, ④ → 본 spec/plan 산출(완료).

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ④ 보안(D-09 위험 CSS 구문 차단 범위를 구절 단위→전체 입력으로 변경하는 CSS 주입 방어 규칙 변경, 모호 시 상위 등급; 참고 Tier 2·저위험 ③ 미충족 FR 13건·AC 17건) / 방식: 2-pass
- 단위 테스트: `pnpm --filter @csspicker/embed exec vitest run lib/style-request/parse-style-request.test.ts` Exit 0(기존 + AC-15~17 신규).
- 타입: `pnpm --filter @csspicker/embed typecheck` Exit 0.
- 패키지 전체 회귀(AGENTS.md §4.7 단일 패키지): `pnpm --filter @csspicker/embed test` Exit 0(기준선 126 files/1032 tests 이상, 실패 0).
- 린트: `pnpm exec oxlint packages/embed/lib/style-request` 신규 경고 0.
- 범위: 변경 파일 3파일 한정, `packages/shared`·미리보기 연결 4파일·`README.md` diff 0건(AC-12).
- 인코딩: 변경 3파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행.
- 브라우저 검증: Tier 2로 필수 아님(파서 단위 테스트로 대체). 선택 시 EditPanel에서 `배경색 빨강 ｈｏｖｅｒ 배경색 파랑`·`글자색 흰색 배경색 빨강 뿅뿅 배경색 파랑` 입력 시 blue 미적용 확인.
- 정합성: `zAgent-conformance-reviewer` 2-pass(1차 순방향 → 2차 반증 전용 — AC-17 불변식 반례 탐색 포함), `PASS`/근거 있는 `PASS_WITH_NOTES`만 완료 인정.

## 5. 리스크 · 파급
- 문제·영향: 공백 나열 다중 속성 요청 미적용 + 상태 수식어/목록 밖·변형 상태 표현 뒤 속성 상시 적용(의미 역전) → EditPanel 자연어 미리보기 사용자(개발자·디자이너). 파급 범위는 `packages/embed` 파서 결과에 한정.
- 제약: Node 내장 모듈 import·신규 외부 의존성 금지(`String.prototype.normalize`는 표준 내장), `enum`/`namespace` 금지·`import type`·named export, `packages/shared` 계약 변경·`validateSafePreviewDeclaration` 우회 금지, 3파일 외 수정 금지, 신규 failure reason 금지.
- 범위 밖·전제: 실시간(디바운스) 미리보기, 다중 요소·자식 요소별 적용, 실패 항목 자동 에이전트 전송, shorthand 병합, README/UI 문구 변경, `packages/shared` 계약 변경, 의사클래스 로컬 미리보기, 상태 표현 어휘 완결 열거. 전제: `selectedDraft` 존재.
- 결정 준수: D-01~D-16(spec §9) — 특히 D-09 전체 차단(정규화 전 원문 선검사), D-10 prefix 성공 조건, D-08 last-wins, D-14 수식어~구간 끝 흡수, D-15 미지 토큰 fail-closed, D-16 수식어 우선(앞 구절 부분 적용 유지), D-06 보완.
- 기각 접근: 쉼표·줄바꿈만 유지, `버튼색`→`color`, `각지게` 에이전트 위임, 하나라도 실패 시 전체 미적용, 위험 구절만 차단·부분 적용, 속성 키워드 경계만 분리, 요소별 DOM 탐색, 수식어 직후 속성 구절 1개만 흡수, 상태 수식어 범위 밖 노트 처리, 목록 보강만 수행(D-15), fail-closed 단독(D-16).
- R-A 목록 밖 상태 표현 뒤 속성 상시 적용 → S4 fail-closed + S3 보강 + AC-17.
- R-1 오분할 → prefix 성공 조건·회귀 테스트. R-2 조사·연결어 과잉 제거 → 경계 테스트. R-3 전체 위험 검사 오차단 → 안전 테스트 회귀.
- R-4 미커밋 구현분 소실 → hunk 단위 롤백만. R-5 무관 미커밋 혼입 → 3파일 한정.
- R-8 fail-closed 과잉(다중 토큰 값 `1px solid red`·`8px 4px`·`rgb(...)` 오판) → "구절이 선언으로 해석되지 않을 때"만 적용, AC-1·기존 다중 값 테스트 회귀.
- R-9 NFKC로 오프셋 불일치 → 비교 전용 정규화, source 단언.
- R-10 문장부호 일반화가 값 토큰(`#fff`, `50%`, `-4px`, `0.5`) 오인 → 수식어 비교에서만 strip.
- R-11 짧은 비ASCII 어휘(`터치`·`커서`·`비활성`·`활성화`) prefix 과잉 → 테스트로 확인.
- R-12 확정 13 예시(`터치하면`)와 확정 14 어휘(`터치`) 기대값 차이 → spec FR-12 판정 순서(수식어 우선, D-16)로 고정, 두 해석 모두 blue 미적용.
- 수정 루프 예산: 합산 3회 중 2회째 — S8 FAIL 시 잔여 1회, 소진 시 중단·누적 진단 보고.
- 가정: 미커밋 3파일 = 본 intent 구현 기준선, FR-9는 기존 코드로 충족, 기준선 수치는 S1 재실측. 미해결 질문 0건.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["S1 기준선: git status/diff 3파일, embed test 126 files/1032 재실측"] --> B["S2 STATE_MODIFIER_KEYWORDS 어휘 18종 추가 FR-13"]
  B --> C["S3 matchStateModifierAt NFKC·문장부호·내부 붙임 인식 FR-13"]
  C --> D["S4 splitPropertyPhrases 미지 토큰 fail-closed FR-12"]
  D --> E["S5 AC-15·AC-16·AC-17 테스트 추가"]
  E --> F[S6 vitest 대상 → typecheck → embed test → oxlint]
  F -->|Fail| G{"수정 루프 합산 3회 이내? (현재 2회째)"}
  G -->|Yes| B
  G -->|No| X[중단·누적 진단 보고]
  F -->|Pass| H[S7 보호 파일 diff 0 확인 AC-12]
  H --> I["S8 정합성 필수(하드) 2-pass"]
  I -->|FAIL| G
  I -->|PASS| J[완료 보고 → T-01~T-03 체크]
```
