# Result: 로컬 한국어 스타일 파서 어간·어미 정규화 및 정성 프리셋 고도화
- Intent: [INT-20261224-123629](intent.md) | 완료일: 2026-12-24 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 한국어 어간·어미 2단계 정규화(`lookupKoreanKeyword`), `groupMap` 기반 `KOREAN_COLOR_KEYWORDS` 축소, 연결어미(`-고` 등)·요소명(`버튼`/`박스`/`카드`/`영역`) 절 분리 및 `background-color` 매핑, 텍스트 키워드(`글자`/`글씨`/`텍스트`/`폰트`) `color`/`font-size`/`font-weight` 다의성 분기, 정성 프리셋 6종(명시·단독 암묵·복합) 및 `AMBIGUOUS_EXPRESSIONS` 충돌 정리, `embed`/`cli` 번들 재빌드·동기화를 완료했다(T-01~T-05).
- 승인된 제약 조정: 직전 커밋 `f2c13b8` 미재빌드 초과분으로 인해 사용자 명시 승인을 받아 `packages/embed/scripts/build-embed.mjs`의 `SIZE_LIMIT_BYTES`를 `550 KiB → 570 KiB` (`570 * 1024`)로 상향 조정(`cli` `600 KiB` 이내 유지)했다.
- `@csspicker/embed` 126 files / 1,103 tests(`parse-style-request.test.ts` 130 passed), `csspicker` 15 files / 180 tests, 양 패키지 `typecheck` Exit 0, 양 번들 `568,041 bytes` (`554.73 KiB`) `cmp` 바이트 동일, 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`로 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/dictionary.ts` | 수정 | `groupMap` 기반 `KOREAN_COLOR_KEYWORDS` 어간 축소, 요소명(`버튼`/`박스`/`카드`/`영역`)·텍스트 키워드 정리, 정성 프리셋 6종 추가 및 `AMBIGUOUS_EXPRESSIONS` 충돌 정리 |
| `packages/embed/lib/style-request/parse-style-request.ts` | 수정 | 한국어 어간·어미 2단계 정규화(`lookupKoreanKeyword`), 연결어미(`-고` 등)·요소명 절 분리 및 `background-color` 매핑, 텍스트 키워드 `color`/`font-size`/`font-weight` 다의성 분기, 정성 프리셋 6종(명시·단독 암묵·복합) 평가 |
| `packages/embed/lib/style-request/parse-style-request.test.ts` | 수정 | 어간·어미 정규화, 연결어미·요소명 절 분리, 텍스트 다의성 분기, 정성 프리셋 6종 및 회귀 테스트 추가(`130 passed`) |
| `packages/embed/scripts/build-embed.mjs` | 수정 | 사용자 명시 승인으로 `SIZE_LIMIT_BYTES`를 `550 * 1024` → `570 * 1024` (`570 KiB`)로 상향 조정 |
| `packages/embed/dist/inspector.iife.js` | 수정 | `embed` 번들 재빌드(`568,041 bytes`, `554.73 KiB`) |
| `packages/cli/dist/inspector.iife.js` | 수정 | `cli` 번들 동기화(`568,041 bytes`, `554.73 KiB`, `embed` 번들과 `cmp` 바이트 동일) |
| `docs/intent/done/INT-20261224-123629-local-korean-style-parser-normalization/**` | 이동/신규 | `intent.md`·`spec.md`·`plan.md` 완료 전이(`active/` → `done/`) 및 `result.md` 생성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계 명세(`spec.md`·`plan.md` Step 1~5) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed typecheck` Exit 0, `pnpm --filter csspicker typecheck` Exit 0 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed test` 126 files / 1,103 tests passed(`parse-style-request.test.ts` 130 passed); `pnpm --filter csspicker test` 15 files / 180 tests passed |
| 번들 빌드·동기화 | Pass | `zAgent-code-tester`: `packages/embed/dist/inspector.iife.js`·`packages/cli/dist/inspector.iife.js` 모두 `568,041 bytes` (`554.73 KiB`), `cmp` 바이트 동일(`embed` `570 KiB`·`cli` `600 KiB` 상한 이내) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 순수 파서 로직·번들 동기화) | 단위 테스트 130건 및 `embed`/`cli` 전체 테스트로 대체 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음(`[배포·계약 자산 경로]` 변경 0) / 인코딩 Pass | UTF-8 No BOM · 순수 LF(CR 0건) · 파일 끝 개행 확인 |
| 정합성 게이트 | `조건부-실행` / 근거: 다중 파서 규칙·정성 프리셋·번들 용량 상한 검증 필요 / 방식: `1-pass` (`PASS_WITH_NOTES`) / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | `조건부-실행` 1-pass 판정 통과 |

## 잔여 리스크 및 후속
- 후속 intent 후보: 관련 Intent `INT-20261224-123630` (2단계 경량 LLM 비동기 CSS 미리보기)
- 알려진 제약: 직전 커밋 `f2c13b8` 미재빌드 초과분으로 인해 사용자 명시 승인을 받아 `packages/embed/scripts/build-embed.mjs`의 `SIZE_LIMIT_BYTES`를 `550 KiB → 570 KiB` (`570 * 1024`)로 상향 조정(`cli` `600 KiB` 이내 유지) / 롤백: `git checkout -- packages/embed/lib/style-request packages/embed/scripts/build-embed.mjs packages/embed/dist/inspector.iife.js packages/cli/dist/inspector.iife.js` 및 `docs/intent/` `done/` → `active/` 복원

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(별도 커밋 단계 연계) · 커밋/PR: `- (미확정)`
