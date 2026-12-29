# Idea Inbox

> 상태가 결정되지 않은 미처리 아이디어 수집 풀입니다.
> 형식: `- [IDEA-YYYYMMDD-HHMMSS] 아이디어 한 줄 — 맥락/출처` (레거시 `IDEA-YYYYMMDD-NN`·`YYYY-MM-DD-NN` 병행 허용)
> 승격 시 DONE.md, 보류 시 HOLD.md, 취소 시 CANCEL.md로 이동합니다.
- [IDEA-20261229-074744] [P2] 컴포넌트 최상위가 아닌 요소를 `이 요소만` 범위로 고르고 직접 CSS를 적으면 미리보기가 고른 요소가 아니라 컴포넌트 최상위 요소에 걸림(`<section>` 선택 → `<main>`에 적용) — INT-20261225-011034 검증 중 Chromium에서 확인, INT-20261225-011031 result.md의 기존 동작과 같은 원인으로 보임
- [IDEA-20261229-074745] [P2] 부모 인라인이 `var()` 단축 속성(`gap: var(--g)`, `padding` 등)이고 스크립트가 한쪽만 바꾼 페이지에서 간격 문장을 미리본 뒤 취소하면 다른 쪽 값이 사라짐 — packages/embed/lib/preview/inline-style.ts `restoreProperties`, INT-20261225-011034 검증(gap은 Chromium 확인, 그 밖은 코드로 추론)
- [IDEA-20261229-074746] [P2] 조건 없는 배치 문장은 미리보기를 꺼 둔 다른 항목의 배치나 `이 요소 안쪽`에 저장한 배치를 반영하지 않고 지금 화면 기준으로 계산함 — `savedLayoutStepsOf` 재사용 가능, INT-20261225-011034 fix6 설계 2절(코드로 추론)
- [IDEA-20261229-074747] [P2] 확정한 화면 크기·위치 요청이 항목 상태를 바꾸면 안내 없이 지워짐, 안내 추가 여부 결정 필요 — INT-20261225-011034 한계
- [IDEA-20261229-074748] [P3] 상태 항목에서 단축 속성에 가려진 값(`왼쪽 안쪽 여백 5px, 마우스 올리면 안쪽 여백 10px`)을 안내하지 않음 — INT-20261225-011034 반증 관찰
- [IDEA-20261229-074749] [P3] 화면 크기 요청 스키마가 minWidth>maxWidth, 공백뿐인 값, 주석이 든 값, `!important`를 받아들임(직접 API 호출 때만 해당) — packages/shared/src/schemas/structured-request.ts, INT-20261225-011034 반증 관찰
- [IDEA-20261229-074750] [P3] 에이전트가 처리하는 동안 소스 줄이 밀리면 앞서 전송한 화면 크기 배치를 같은 요소로 찾지 못해 정렬 축이 틀릴 수 있음 — INT-20261225-011034 반증 관찰
- [IDEA-20261229-074751] [P3] 조건부 문장을 미리보는 중 직접 CSS를 고치면 다시 계산하지 않음(`pageRevision`에 rawCss 없음) — packages/embed/embed/InspectorPanel.tsx, INT-20261225-011034(코드로 추론)
- [IDEA-20261229-074752] [P2] 문장을 미리본 뒤 컨트롤로 값을 바꾸고 이어받는 말 없이 바로 확정하면 컨트롤 값이 아니라 문장 값이 저장됨 — INT-20261225-011040 한계, 이전부터의 동작
- [IDEA-20261229-074753] [P3] 미리보기를 취소해도 `요소 사이 간격` 입력란에 취소한 숫자가 남음 — packages/embed/components/LayoutControls.tsx, INT-20261225-011040 검증 중 발견
- [IDEA-20261229-074754] [P2] 이어 쓰거나 대상을 말한 문장 해석 확대(`세로로 쌓고 간격 8px`, `그림자 넣고 배경 빨강`, `카드에 그림자 넣어줘`, `이것만 왼쪽으로 보내주고 배경 빨간색`) — INT-20261225-011031·INT-20261225-011032·INT-20261225-011033 result.md
- [IDEA-20261229-074755] [P3] 수치 뒤에 `키워줘`·`줄여줘`·`낮춰줘`가 붙은 문장 해석(`글자 크기 24픽셀로 키워줘`) — INT-20261225-011028 result.md
- [IDEA-20261229-074756] [P3] 한 번 고른 배치 대상(부모/안쪽)과 축(가로/세로 가운데)을 요소를 다시 선택하지 않고 바꾸는 방법 — INT-20261225-011031 result.md
- [IDEA-20261229-074757] [P1] generic-dev 프록시가 HMR WebSocket 업그레이드를 중계하지 못함(`copyHeaders`가 Connection·Upgrade 제거) — packages/cli/src/generic-dev.ts, INT-20261225-003523 result.md(심각도 중~상)
- [IDEA-20261229-074758] [P3] generic-dev 프록시 안정성: 개발 서버의 비정상 상태 코드에 프로세스 종료, SSE 중단 때 업스트림 미정리, chunked GET·DELETE가 400 — packages/cli/src/generic-dev.ts, INT-20261225-003523 result.md
- [IDEA-20261229-074759] [P3] Windows 전역 설치 서버(`Roaming\npm\node_modules`)도 프로젝트 루트가 잘못 도출될 가능성(코드 판독, 미실측) — INT-20261225-003522 result.md
- [IDEA-20261229-074800] [P3] 동기 FS 가드가 별칭 import, `cpSync`·`opendirSync`, `execFileSync`를 못 잡음 — scripts/verify-invariants.mjs, INT-20261225-003527 result.md
- [IDEA-20261229-074801] [P3] INT-20261225-003524 삭제 뒤 프로덕션 사용처가 없어진 export 6개 정리(`MAIN_READY_EVENT`, `TabsSend`, `fallbackReasonFromDetach`, `TabNavigatedPayload`, `PreviewEmulationResult`, `parseSetPreviewEmulation`) — INT-20261225-003524 result.md, 2026-12-29 검색에서도 사용처 없음(`fallbackReasonFromDetach`·`parseSetPreviewEmulation`은 테스트만 사용)
- [IDEA-20261229-074802] [P3] 부하 때 시간 초과가 나는 느린 테스트 분할(`packages/embed/embed/layout-confirm.test.tsx`, `packages/embed/scripts/zod-stubs.test.mjs`) — INT-20261225-011034·INT-20261225-011040 검증 중 반복 발생, hold의 E2E flaky 3건(INT-20261208-125714~125716)과는 대상이 다름
- [IDEA-20261229-074803] [P3] `pnpm format:check` 기존 위반 3개 파일 정리(packages/embed의 `embed/session.test.ts`, `lib/preview/inline-style.test.ts`, `lib/style-request/dictionary.ts`) — INT-20261225-011040 이식 중 확인, 이전 일괄 정리는 INT-20261216-231234
- [IDEA-20261229-074804] [P3] `pnpm test:scripts`의 verify-docs 엔드포인트 기대값(28)이 실제와 다름(2026-12-29 추출 결과 36개, 003523 당시 32개) — scripts/verify-docs.test.mjs:67, INT-20261225-003523 result.md
- [IDEA-20261229-115904] [P2] 층(Breadcrumb)을 바꾼 뒤 다시 층을 고르면 새 체인의 번호를 처음 fiber 기준으로 찾아 다른 층이 잡힐 수 있음 — packages/embed/lib/main-world/install.ts `pickBindings`, INT-20261225-011038 설계 중 발견(코드로 추론, 재현 안 함)
- [IDEA-20261229-133003] [P2] 확정 뒤 `방금 거 말고 글자 빨간색`처럼 되돌릴 수 없다는 안내가 나온 문장을 그대로 전송하면 거절된 이어받기 말이 에이전트 전달 문장에 섞임 — INT-20261225-011040 최종 검증에서 Chromium 확인
- [IDEA-20261229-133004] [P3] AI 결과를 확정한 뒤 다른 변경을 `방금 거 취소`로 되돌리면 AI 문장이 `미리보기 실패`로 보이는 안내 개선(확정한 값은 그대로임) — INT-20261225-011040 한계
- [IDEA-20261229-133005] [P3] 부하 때 시간 초과가 나는 느린 테스트 분할 추가 대상(packages/embed의 `lib/layout/placement-model.test.ts`, `embed/state-request.test.tsx`) — INT-20261225-011040 최종 검증, IDEA-20261229-074802와 같은 종류
- [IDEA-20261229-171909] [P3] `마우스 올리면 …`을 확정·전송하면 원문 문장이 값 없는 기본 항목에 붙고 실제 값은 hover 항목으로 따로 전달됨 — INT-20261225-011034부터의 구조, INT-20261225-011039 검증 중 확인
- [IDEA-20261229-171910] [P3] 조상 요소에만 정의된 CSS 변수를 수집하지 못해 이름으로 찾을 수 없음 — packages/embed/lib/main-world/css-variables.ts, INT-20261225-011039 한계
- [IDEA-20261229-190834] [P2] 글자 변경 말투 넓히기: `버튼 글자를 "시작하기"로 바꿔줘`, `"시작하기"라고 바꿔줘`, `"구독하기" 글자를 "시작하기"로 바꿔줘`, `"구독하기" 대신 "시작하기"로 해줘`가 미리보기 없이 스타일 문장으로 전송됨 — INT-20261225-011038 점검에서 확인
- [IDEA-20261229-190956] [P3] 변수 고르기가 열린 상태에서 `방금 거 취소`를 하면 직전 미리보기로 돌아가지 않고 모두 비워짐 — INT-20261225-011040 spec FR-1·FR-7 문구대로의 동작이라 바꾸려면 spec 변경 필요
- [IDEA-20261229-194102] [P3] 변수 고르기 마무리: 사라진 요소의 AI 안내 숨기기(use-style-request-preview.ts:1181), 직접 편집으로 같은 변수에 돌아올 때 붙는 옛 색값(reducer.ts:208), 고르기만 열린 상태에서 `조금 더`를 쓰면 버튼이 사라짐 — INT-20261225-011039 최종 검증의 비차단 항목
