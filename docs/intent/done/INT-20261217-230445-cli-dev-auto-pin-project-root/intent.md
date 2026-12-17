---
id: INT-20261217-230445
title: CLI dev 실행 시 프로젝트 루트 자동 고정
status: done
priority: P2
created: 2026-12-17
updated: 2026-12-17
updated_at: 2026-12-17T23:54:58+09:00
---

# Intent: CLI dev 실행 시 프로젝트 루트 자동 고정

## 문제 (Problem)
- `pnpm csspicker`(모든 dev 실행)는 대상 프로젝트 경로(targetDir)를 인자/cwd로 받아 데브서버를 띄우지만, 그 경로를 데몬에 프로젝트 루트로 자동 고정하지 않아 UI '고정된 프로젝트 루트'가 비거나 이전 경로로 남는다. 사용자는 직접 경로를 입력하거나 자동 추론/후보 선택에 의존해야 하고, Windows 네이티브에서는 포트→루트 해석이 `unresolved`로 남을 수 있다.
- 영향 사용자: `pnpm csspicker`/`npx csspicker` dev를 쓰는 개발자(특히 Windows 네이티브·WSL↔Windows 크로스 OS), MCP로 변경을 소비하는 에이전트.

## 제안 결과 (Proposed outcome)
- 모든 dev 실행(`csspicker <path>`, `csspicker dev <path>`, Vite/generic/`-- <dev-command>`) 시작 시 CLI가 대상 프로젝트 경로를 데브서버 Origin의 '고정된 프로젝트 루트'로 데몬에 자동 영속 저장한다.
- 기존 고정이 있으면 항상 CLI 경로로 덮어쓰고(UI '고정 해제' 후 재실행 시에도 재고정), 자동 고정 실패 시 경고 1줄만 출력하고 dev 서버·브라우저는 계속 진행한다. 끄기 옵션은 두지 않는다.
- `dry-run`·승인 거부처럼 서버를 실제로 띄우지 않는 경우와 `init`/`uninstall`/`mcp`/`daemon` 명령에는 적용하지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: `pnpm csspicker`/`npx csspicker` dev 사용자, MCP 소비 에이전트.
- 시스템: `packages/cli` dev 실행 흐름(`runDev`·데몬 HTTP 호출·테스트), 데몬 기존 `POST /project-roots/bind` 라우트(`packages/daemon` 루트 바인딩·재검증 경로 재사용, 동작 변경 원칙 0), `packages/shared` `normalizeOriginKey`·bind 스키마(변경 불필요), `packages/embed` '고정된 프로젝트 루트' UI 표시(기존 그대로 검증 대상), 단위·통합 테스트.

## 제약 (Constraints)
- 기존 루트 해석 우선순위(수동 바인딩 > 포트 cwd > workspaceRoot 교차 확인)와 INT-20261217-182318 가드(데몬 `process.cwd()` 사용 금지, 홈 디렉터리·파일시스템 루트·홈 조상 확정 금지, 모호 후보 자동 선택 금지)를 유지한다.
- CLI는 데몬의 기존 HTTP 라우트 `POST /project-roots/bind`를 호출한다(데몬 내부 저장소 직접 조작·스키마 변경 금지). 클라이언트는 Host `127.0.0.1:<port>`와 `X-CSSPicker-Token` 헤더가 필요하다.
- 자동 고정은 `handle.url` 루프백 host 검증 통과 후·ready 출력/브라우저 열기 이전에 수행하고, Origin은 `handle.url` 기준으로 한다. `dryRun`·승인 거부(`!approval.proceed`) 시에는 호출하지 않는다.
- 페어링 토큰(`endpoint.token`)을 로그·stdout·stderr·커밋에 남기지 않는다(AGENTS.md 보안 불변 규칙).
- 실패(400 경로 가드 거부·네트워크/HTTP 오류)는 경고 1줄만 출력하고 dev를 중단하지 않는다.
- 패키지 의존 방향·TS 문법 제약(`enum`/`namespace` 금지, `import type`, Node 대상 상대 import `.js` 확장자)·신규 외부 의존성 금지·UTF-8 No BOM·순수 LF·파일 끝 개행(AGENTS.md §2·§4).
- 검증: 단일 패키지 수정은 `pnpm --filter csspicker test`, `packages/shared` 수정 없음.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `pnpm csspicker 프로젝트 경로 적을때 고정된 프로젝트 루트 http://127.0.0.1:5173 → D:\dev-Joy\teraplan 고정 해제 /path/to/project 경로로 재고정  여기부분이 자동으로 들어가게끔 할 수 없는거야?` (출처: 2026-12-17 사용자 대화·화면 문의)
- D-01: 자동화 대상 — CLI 실행 시 자동 고정으로 확정(UI '경로로 재고정' 입력란 자동 채움은 제외) — 근거: 사용자 답변(2026-12-17) "CLI 실행 시 자동 고정 (권장)" / 폐기 대안: 재고정 입력란 자동 채움, 둘 다.
- D-02: 기존 고정 처리 — 항상 CLI 경로로 덮어쓰기(UI '고정 해제' 후 재실행 시에도 재고정) — 근거: 사용자 답변(2026-12-17) "항상 CLI 경로로 덮어쓰기 (권장)" / 폐기 대안: 고정이 없을 때만 자동 고정.
- D-03: 자동 고정 실패 시 — 경고 1줄만 출력하고 dev 서버·브라우저 계속 진행 — 근거: 사용자 답변(2026-12-17) "경고만 출력하고 계속 (권장)" / 폐기 대안: 실패 시 CLI 중단.
- D-04: 적용 범위 — 모든 dev 실행(`csspicker <path>`, `csspicker dev <path>`, 패치 없는 기존 vite/generic, `-- <dev-command>`), `dry-run`·승인 거부 제외 — 근거: 사용자 답변(2026-12-17) "모든 dev 실행 (권장)" / 폐기 대안: `csspicker <path>`만, 경로 인자 명시 시만.
- D-05: 끄기 옵션 없음(항상 켜짐) — 근거: 사용자 답변(2026-12-17) "옵션 없이 항상 켜짐 (권장)" / 폐기 대안: `--no-pin` 플래그 추가.
- D-06: 데몬의 기존 `POST /project-roots/bind` 라우트를 재사용해 영속(`0600`)·가드·기존 항목 재검증(`change:revalidated`)을 그대로 활용하고 공유 스키마 변경은 하지 않는다 — 근거: 해당 라우트·스키마·테스트가 이미 존재 / 폐기 대안: CLI 전용 라우트·저장소 신설.
- 참조: `packages/cli/src/cli.ts:168-178` targetDir은 `cwd` 또는 `resolveProjectDir`로 절대화·디렉터리 검증
- 참조: `packages/cli/src/cli.ts:140-152` `resolveProjectDir` 정의(비존재·비디렉터리 오류)
- 참조: `packages/cli/src/cli.ts:251-262` 승인·`dryRun` 처리, `!approval.proceed` 시 반환(이후 위치면 자동 고정 미적용)
- 참조: `packages/cli/src/cli.ts:276-284` `ensureDaemon` 호출·`endpoint.port`·`endpoint.token` 확보
- 참조: `packages/cli/src/cli.ts:285-314` dev 3분기(custom generic / Vite / default generic)
- 참조: `packages/cli/src/cli.ts:322-345` `handle.url` 루프백 host 검증, 비루프백이면 `handle.close()` 후 exit 1
- 참조: `packages/cli/src/cli.ts:347-352` ready 출력·`openBrowserFn(handle.url)`·`waitForDevClose`(자동 고정 호출 후보 위치는 `:345` 이후·`:347` 이전)
- 참조: `packages/cli/src/daemon.ts:17-21` `DaemonEndpoint { port, token, reused }`; `:251-369` `ensureDaemon`
- 참조: `packages/cli/src/daemon.ts:199-202` `fetch`+`TOKEN_HEADER` 요청 패턴(CLI에 재사용 가능한 데몬 HTTP 헬퍼 없음; `packages/cli/src/http-utils.ts:3-21`는 서버 응답용만)
- 참조: `packages/shared/src/constants.ts:12` `TOKEN_HEADER = 'x-csspicker-token'`
- 참조: `packages/cli/src/vite-dev.ts:165` Vite URL `http://localhost:<actualPort>/`; `packages/cli/src/generic-dev.ts:465` generic URL `http://localhost:<frontPort>/`
- 참조: `packages/daemon/src/routes/project-roots.ts:155-208` `POST /project-roots/bind` 처리(스키마 검증→origin 정규화→루프백 가드→realpath 실존 디렉터리→`isFallbackEligibleCwd`→`projectRoots.set`→200 `{ binding }`; 실패 시 400)
- 참조: `packages/daemon/src/server.ts:385-402` 인증 가드(`auth !== 'host-only' && auth !== 'public'`이면 `authorizeRequest`); `packages/daemon/src/security.ts:50-59,107-139` Host 허용·Origin 403·토큰 401
- 참조: `packages/daemon/src/root/manual-bindings.ts:57,80-88,114-131` `~/.csspicker/project-roots.json` 원자 기록(`0600`)·`set` 동일 origin 덮어쓰기+`persist`+`notify`; `:89-95` persist 실패는 경고 후 흡수
- 참조: `packages/daemon/src/root/project-root-revalidator.ts:37-90,123-125` `manual.onChange` 구독→기존 pending/claimed 재검증·`change:revalidated` emit(대상 0건이면 no-op)
- 참조: `packages/shared/src/normalize/origin-key.ts:16-32` 루프백(`localhost`·`127.0.0.1`·`[::1]`·`::1`)→`http://127.0.0.1:<port>` 정규화
- 참조: `packages/shared/src/schemas/http.ts:146-150` `BindProjectRootRequestSchema`·`BindProjectRootResponseSchema`
- 참조: `packages/embed/embed/InspectorPanel.tsx:915-999` '고정된 프로젝트 루트' 섹션(목록·'고정 해제'·`/path/to/project` 입력·'경로로 재고정')
- 참조: `packages/embed/lib/edit-store/daemon-adapter.ts:468-474` `bindProjectRoot`가 `POST /project-roots/bind` 호출
- 참조: `packages/cli/src/cli.test.ts:21-31,143-271` `RunCliDeps` deps 주입 dev 테스트 패턴·토큰 미노출 단언
- 참조: `packages/daemon/src/routes/project-roots.test.ts:239-311` bind 성공(realpath·`0600`)·비루프백/위험 경로 400 테스트
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md:660` `POST /project-roots/bind` 계약 행; `:656-659` `/project-roots` API 행
- 참조: `package.json:12` `"csspicker": "node packages/cli/dist/bin.js"`
- 범위 밖·전제: UI '경로로 재고정' 입력란 자동 채움, `init`/`uninstall`/`mcp`/`daemon` 명령, `--no-pin` 등 끄기 옵션, 자동 추론(`page-hint-walkup`) 결과의 영속화, 기존 우선순위·격리 규칙 변경, 비루프백 dev host 바인딩(CLI가 이미 차단). / 전제: 대상 프로젝트는 실존 절대 디렉터리, 데몬은 `ensureDaemon`으로 구동되어 인증 토큰이 확보되며 dev URL은 루프백이다.
- 환경·재현: 2026-12-17 사용자 화면에서 '고정된 프로젝트 루트'가 `http://127.0.0.1:5173 → D:\dev-Joy\teraplan`, `고정 해제`, `/path/to/project`, `경로로 재고정`으로 표시됨(Windows 네이티브·WSL↔Windows 환경). 루트 스크립트는 `pnpm csspicker`(=`node packages/cli/dist/bin.js`).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 작성 → 구현 시 `packages/cli`의 `runDev`에서 루프백 host 검증 통과 후(`packages/cli/src/cli.ts:345` 이후)·ready/브라우저 오픈 전(`:347-351`)에 `handle.url` origin과 `targetDir`로 데몬 `POST /project-roots/bind`를 호출(주입 가능한 함수로 테스트), `X-CSSPicker-Token` 헤더 사용·토큰 비노출, 실패 시 경고 1줄 후 계속. CLI deps 주입 테스트와 데몬 bind·재검증 회귀 테스트 포함.

## 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)
- [x] T-01 [P2] 자동 고정 호출 헬퍼 추가 (Plan Step 1) (2026-12-17)
- [x] T-02 [P2] `RunCliDeps` 주입 훅 연결 (Plan Step 2) (2026-12-17)
- [x] T-03 [P2] `runDev` 자동 고정 호출 삽입 (Plan Step 3) (2026-12-17)
- [x] T-04 [P2] CLI 단위 테스트 추가 (Plan Step 4) (2026-12-17)
- [x] T-05 [P2] 전체 검증 및 회귀 확인 (Plan Step 5) (2026-12-17)

## 결과
- CLI 모든 dev 실행에서 루프백 host 검증 후·ready 출력 전에 데몬 `POST /project-roots/bind`로 대상 프로젝트 경로를 자동 고정하고, 실패 시 토큰 비노출 경고 1줄 후 dev를 계속 진행한다(커밋 `a28d6b1`, 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`).
- 상세: [result.md](result.md)
