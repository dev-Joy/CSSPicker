---
id: INT-20261212-172621
title: 실사용 QA 결함 수정 — 페어링 복구 경로·Pick 실패 표면화 및 문서 정합성
status: done
priority: P2
created: 2026-12-12
updated: 2026-12-12
updated_at: 2026-12-12T22:27:10+09:00
---

# Intent: 실사용 QA 결함 수정 — 페어링 복구 경로·Pick 실패 표면화 및 문서 정합성

## 문제 (Problem)
- 실사용 QA에서 페어링이 끊긴 상태를 사용자가 복구할 수 없었다. 화면에는 `재페어링 필요` / `csspicker-daemon pair 로 다시 연결하세요`만 표시되지만, `csspicker-daemon`이 PATH에 없고(전역 링크 미설치) `packages/daemon/package.json`에 `pair` 스크립트가 없어 안내된 복구 명령을 그대로 실행할 수 없었다.
- 사용자 보고: "페어링이 지금 안 된대" / "teraplan으로 테스트중이거든"(대상 앱 `http://localhost:5173`).
- 확장 (재)로드 후 기존 탭에서 Pick이 동작하지 않는데도 SidePanel은 "Pick 켜짐"으로 표시됐다. 사용자 보고: "익스텐션 새로 로드하고나서 새로고침 좀 여러번해야 pick되던데" — 실패가 은닉되어 원인과 조치(탭 새로고침)를 알 수 없었다.
- 진단 중 문서 도구(`scripts/verify-docs.mjs`)의 태스크 정의 인식·줄번호 참조·엔드포인트 기대값 드리프트도 함께 드러나 검증 신뢰도가 낮았다.

## 제안 결과 (Proposed outcome)
- 페어링 복구 명령이 저장소 실행형으로 문서·배너와 일치한다: README §2-4·§8 3개 절이 `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 통일되고 60초 만료·`401 invalid-pair-code` 재발급 안내가 함께 제공된다.
- Pick 실패가 사용자에게 표면화된다: 대상 탭에 content script가 없어 `OVERLAY_PICK_MODE` 포워딩이 실패하면 토글이 복원되고 `"대상 탭에 CSSPicker가 연결되지 않았습니다. 탭을 새로고침한 뒤 다시 시도하세요."`가 표시된다.
- 재페어링 복구 안내(ConnectionStatus·PairingBanner·전송 결과 notice)도 `pnpm --filter @csspicker/daemon pair` 저장소 실행형 명령으로 일치한다.
- `pnpm lint`(verify-docs `r1=0 r2=0 r3=0 r4=0 r5=0`)·`pnpm test:scripts`가 통과해 문서 검증이 실제 규약(`[-]` 마커·16개 엔드포인트)과 일치한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 확장·데몬을 로컬에서 사용하는 개발자(특히 `http://localhost:5173` 등 로컬 앱 QA 수행자), 경량 복구가 필요한 재페어링 상황.
- 시스템: `packages/extension`(`lib/messages/types.ts`·`schemas.ts`·`background-router.ts`·`entrypoints/sidepanel/App.tsx`), `packages/daemon/package.json`, `README.md`, `scripts/verify-docs.mjs`·`scripts/verify-docs.test.mjs`, 루트 `package.json`, 문서(`INT-20261211-214414` intent·`INT-20261204-014557` spec §6.4).
- 계약 영향: `PICK_STATE` 메시지에 optional `reason` 필드가 추가된다(기존 소비자 하위 호환).

## 제약 (Constraints)
- 페어링 토큰·1회용 코드는 로그·stdout·문서·커밋에 기록하지 않는다.
- `packages/shared` 계약·매니페스트 권한 무변경, 데몬은 `127.0.0.1` 바인딩·pair code 60초 TTL 유지.
- 자동 주입(`chrome.scripting.executeScript`)은 권한·중복 주입 위험으로 범위 밖.
- 기존 미커밋 코드/문서 diff는 불변이며, 이번 기록 작업은 `intent.md`·`result.md`·`INDEX.md` 외 파일을 수정하지 않는다.
- 회고 기록: 구현·검증은 이미 완료된 상태이며 본 intent는 이력 추적 목적의 사후 문서다(사용자 지시 "저 고친걸 intent로 남겨줘야 history 추적도 쉬울거같은데" / "다 정리해줘").

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "페어링이 지금 안 된대" — 증상 화면 `재페어링 필요` / `csspicker-daemon pair 로 다시 연결하세요` / "teraplan으로 테스트중이거든"(`http://localhost:5173`) / "익스텐션 새로 로드하고나서 새로고침 좀 여러번해야 pick되던데" (출처: 사용자 실사용 QA 대화, 2026-12-12)
- D-01: 두 이슈를 1 intent로 묶음 — 근거: 동일 세션 실사용 QA 피드백·동일 복구 흐름(사용자 지시 "다 정리해줘") / 폐기 대안: 2 intent 분리
- D-02: 재페어링 1차 명령은 저장소 실행형 `pnpm --filter @csspicker/daemon pair`, 전역 bin은 조건부 표기 — 근거: `csspicker-daemon` PATH 미설치 실측 / 폐기 대안: 전역 링크 설치 안내만 제공
- D-03: Pick 실패 보고는 기존 `PICK_STATE`에 optional `reason` 추가 — 근거: `pickActive` 단일 진실 채널 재사용·최소 diff / 폐기 대안: 신규 `OVERLAY_PICK_MODE_RESULT`, 사전 ping
- D-04: 자동 주입은 범위 밖 — 근거: `chrome.scripting.executeScript` 권한 추가·중복 주입 위험 / 폐기 대안: (없음)
- D-05: 문서 정합성 정리 동봉(`[-]` 마커 인정·줄번호 참조 교정·계약 행 갱신·기대값 16개) — 근거: 진단 중 드러난 `pnpm lint`/`verify-docs` 드리프트
- D-06: UI 문구도 README와 동일 명령으로 통일 — 근거: 재페어링 시 배너가 실행 불가 명령을 안내해 혼선 반복 / 폐기 대안: 배너에 전역 bin만 유지
- 참조: `packages/extension/lib/messages/background-router.ts:292` — `swallow(deps.tabs.sendMessage(...))`가 content script 부재 실패를 은닉한다.
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:736` — 낙관적 `setPickActive(true)` 유지로 "Pick 켜짐" 표시 + 페이지 무반응.
- 참조: 데몬 정상 실측 — pid 23420 `node dist/bin.js`, `127.0.0.1:19520` LISTEN, `GET /health` 401(토큰 필요), `packages/daemon/dist/bin.js pair` 정상(비TTY에서만 URL 출력 거부).
- 참조: Chrome 방문 기록 — `/pair` 마지막 방문 2026-12-09 00:07:52, 2026-12-12 방문 0건, 데몬 재기동 16:41 → `chrome.storage.session` 페어링 소실(설계상 정상).
- 범위 밖·전제: 자동 주입(`chrome.scripting.executeScript`) 도입은 범위 밖(권한·중복 주입 위험) → 후속 후보. `packages/shared` 계약·매니페스트 권한 무변경, 페어링 토큰·1회용 코드 비기록.
- 환경·재현: macOS, Chrome MV3(빌드 `output/chrome-mv3`), 데몬 `127.0.0.1:19520`, 대상 앱 `http://localhost:5173`(teraplan). 재현: 확장 재로드 → 기존 탭에서 Pick 토글 → SidePanel "Pick 켜짐" + 페이지 무반응, 리로드 후에도 토글 1회 반대 소모.
- 인계 지시: 회고 기록이므로 재구현이 아니라 이력 추적이 목적이다. 후속 작업은 result.md `## 잔여 리스크 및 후속`의 3건(실 Chrome SidePanel 수동 재현 1회·`pickActive` 탭 스코프·`tabs.sendMessage` resolve-but-not-applied 감지)에서 시작한다.
- 관련 intent: `INT-20261211-214414`(planned, 줄번호 참조 3건 교정 대상), `INT-20261204-014557`(done, spec §6.4 `PICK_STATE` 행 갱신 대상)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 페어링 복구 경로 확보 — `packages/daemon/package.json`에 `"pair": "node dist/bin.js pair"` 추가, `README.md` §2-4·§8 3개 절을 `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 통일 + 60초 만료·`401 invalid-pair-code` 재발급 안내 (2026-12-12) — 검증: Playwright headed Chromium + 빌드 확장 + 실제 데몬에서 `/pair` → `chrome.storage.session` 저장 → SidePanel `연결됨` 확인, `pnpm --filter @csspicker/extension build` exit 0(`output/chrome-mv3` 재빌드)
- [x] T-02 [P2] Pick 실패 표면화 — `lib/messages/types.ts` `PICK_STATE_REASONS=['content-unavailable']`·`reason?`, `schemas.ts` `parsePickState` reason 검증, `background-router.ts` enable 포워딩 reject 시에만 `PICK_STATE{tabId, enabled:false, reason:'content-unavailable'}` broadcast + content 발신 reason strip, `App.tsx` 수신 시 토글 복원 + `"대상 탭에 CSSPicker가 연결되지 않았습니다. 탭을 새로고침한 뒤 다시 시도하세요."` (2026-12-12) — 검증: `pnpm --filter @csspicker/extension test` 103 files / 733 tests Pass(신규 6건: schemas 1, background-router 3, App 2), `pnpm --filter @csspicker/extension typecheck` exit 0
- [x] T-03 [P2] 문서 정합성 정리 — `scripts/verify-docs.mjs` `T_DEF_RE`가 `[-]` 마커 인정 + `isTaskDefinitionLine` export, `scripts/verify-docs.test.mjs` 테스트 추가·`EXPECTED_ENDPOINTS` 16개(`POST /changes/renew`), 루트 `package.json` `test:scripts`에 docs 테스트 배선, `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md` 줄번호 참조 3건 교정, `docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/spec.md` §6.4 `PICK_STATE` 행에 `reason?: 'content-unavailable'` 반영 (2026-12-12) — 검증: `pnpm lint` exit 0(verify-docs `r1=0 r2=0 r3=0 r4=0 r5=0`), `pnpm test:scripts` exit 0(16 + 6 tests), `pnpm format:check` exit 0
- [x] T-04 [P2] 페어링 UI 안내 명령 통일 — `packages/extension/components/ConnectionStatus.tsx:23`, `components/PairingBanner.tsx:34`·`:49-50`, `entrypoints/sidepanel/App.tsx:197`·`:892` 문구를 `pnpm --filter @csspicker/daemon pair`로 통일 (2026-12-12) — 검증: `pnpm --filter @csspicker/extension test` 103 files / 733 tests Pass, `typecheck` exit 0, `format:check` exit 0, `build` exit 0(테스트 파일 변경 0건 — 대상 문자열 단언 없음)

## 결과
- 페어링 복구 명령이 저장소 실행형으로 문서와 일치하고, Pick 실패가 토글 복원 + 한국어 안내로 표면화됐다(T-01·T-02). 문서 검증 드리프트도 정리해 `pnpm lint`가 baseline 0으로 통과한다(T-03).
- 검증: extension test 103 files / 733 tests·typecheck·build·`pnpm lint`·`pnpm test:scripts`·`pnpm format:check` 모두 exit 0, 정합성 리뷰 1-pass `PASS_WITH_NOTES`(NOTE는 이번 문서 정리에서 반영 완료).
- 상세: [result.md](result.md)
