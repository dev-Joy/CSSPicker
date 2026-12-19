# Result: EditPanel 자연어 다중 속성 스타일 요청 미리보기 파싱 지원
- Intent: [INT-20261218-171327](intent.md) | 완료일: 2026-12-19 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 쉼표 없이 공백으로 이어 말한 다중 속성 자연어 요청(`글자색 흰색 버튼색 파랗게 모서리 각지게` 등)을 로컬 규칙 파서가 분리·해석해 선택 요소 1개에 인라인 미리보기로 적용하도록 `packages/embed/lib/style-request/` 3파일을 수정했다(T-01·T-02·T-03 완료).
- 입력 전체 위험 구문 선차단(D-09), 상태 수식어 이후 구간 흡수(D-14)·정규화/어휘 보강(FR-11, D-16), 미지 토큰 fail-closed(FR-12, D-15)로 부분 적용 시 의미 역전을 막았다.
- embed 전체 `Tests 1098 passed (1098)`·typecheck exit 0, §A `필수(하드)` 2-pass 최종 1차 `PASS`·2차 `PASS_WITH_NOTES`(신규 결함 0)로 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/dictionary.ts` | 수정 | `버튼색`·`각지게`·색상 활용형·상태 수식어 어휘 확장, 숫자 값형 단위 `LENGTH_UNITS_BY_PROPERTY` 합집합 제한 |
| `packages/embed/lib/style-request/parse-style-request.ts` | 수정 | 공백 다중 속성 분리(첫 토큰 비키워드 단일 구절, prefix 성공 조건), 조사/연결어/동사/문장부호 제거, 입력 전체 위험 구문 선차단, 상태 수식어 흡수(NFKC·문장부호·붙임 분할), 미지 토큰 fail-closed, 사전 조회 `lookupOwn`(`Object.hasOwn`) 19곳 |
| `packages/embed/lib/style-request/parse-style-request.test.ts` | 수정 | 다중 속성·자연문·부분 실패·last-wins·안전 차단·상태 수식어 흡수·fail-closed·정규화/어휘 보강 테스트 추가(기존 회귀 유지) |
| `docs/intent/done/INT-20261218-171327-style-request-multi-attribute-preview/**` | 이동/신규 | `intent.md`·`spec.md`·`plan.md` 완료 전이(`active/` → `done/`) 및 `result.md` 생성 |

- diff 0: `packages/shared`·`use-style-request-preview.ts`·`inline-style.ts`·`StyleRequestInput.tsx`·`InspectorPanel.tsx`. `README.md` 미커밋 변경은 작업 이전 기존분(본 작업 무관).
- 동작 변화(의도): 값 누락 구절이 중간에 있으면 뒤 속성까지 위임(`글자색 배경색 파랑` → 선언 0); `배경색 constructor` safety-rejected(false) → unresolved-value(true).

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계 명세(spec FR-1~13·AC-1~17, plan S1~S8) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: typecheck exit 0; oxlint 신규 경고 0(`no-control-regex`는 HEAD 기존); 포맷 전용 7줄 줄바꿈 후 oxfmt 위반 HEAD 19 → 10, 대상 125 pass·typecheck 0 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `parse-style-request.test.ts` `Tests 125 passed (125)`; embed 전체 `Test Files 126 passed (126)` / `Tests 1098 passed (1098)` (시작 기준선 1011) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 파서 로직, UI 연결 diff 0) | plan §4 — 파서 단위 테스트로 대체 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음(`[배포·계약 자산 경로]` 변경 0) / 인코딩 Pass | `zAgent-code-tester`: BOM0·CR0·끝 LF |
| 정합성 게이트 | `필수(하드)` / 근거: ④ 보안(D-09 위험 CSS 구문 전체 입력 차단 규칙 변경) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 최종 회차 1차 `PASS`(조건부 AC-11 → tester 원시 출력으로 충족), 2차 `PASS_WITH_NOTES`(반증 약 150건, 신규 결함 0, 비차단 근거: NOTE는 spec 허용 범위 또는 HEAD 기존 상태). 수정 루프 합산 3회 사용 — 1회: `:hover` 등 변형 미인식, 2회: 목록 밖 어휘·붙임/전각 변형 의미 역전 → 사용자 결정으로 fail-closed+정규화 채택, 3회: clean 후보 값형 판정 우회(프로토타입 키·임의 단위) + `누를때` 테스트 누락 |

## 잔여 리스크 및 후속
- 후속 intent 후보(비차단): 사전 짧은 색 키 충돌(`예쁘게 회로`→`회`=gray로 값형 인정 시 뒤 속성 적용); 영문 `cursor`·`transition` 등 OUT_OF_SCOPE 등록 후보 뒤 속성 적용(FR-6 허용); 쉼표·줄바꿈 이후 구간 독립 파싱(`배경색 빨강 호버 시, 배경색 파랑` → blue, spec §7 허용); `expandAttachedStateModifiers` O(L²)(입력 500자 제한으로 최악 72ms); 남은 oxfmt 위반 10줄은 HEAD 기존 계열.
- 알려진 제약: 사용자 결정 — R-A 이번에 포함(확정 12, D-14), 목록 밖 표현 처리 1번+2번 병행(확정 13·14, D-15·D-16), done 전이, 커밋(3파일+intent, README 제외), 포맷 정리 / 롤백: `git checkout -- packages/embed/lib/style-request` 및 `docs/intent/` `done/` → `active/` 복원

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미사용(활성 조건 미충족) · 커밋/PR: `- (미확정)` (사용자 승인 후 오케스트레이터 별도 수행 예정)
