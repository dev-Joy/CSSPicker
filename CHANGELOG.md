# Changelog

이 파일은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/) 형식을 따르며, `z_skill_git_commit`·`z_skill_git_to_merge`가 `main`/`master` 반영 시 실제 변경 내역을 기록합니다.

## [0.1.275] - 2026-12-31

### Added

- 띄우기(`floating`) 모드 CSSPicker 인스펙터 패널 마우스 드래그 이동 기능 추가 (헤더 드래그·이동 손잡이 그립 표시·8px 뷰포트 클램핑·창 리사이즈 보정·`localStorage` 위치 저장·헤더 더블클릭 기본 위치 복귀, `INT-20261231-114121`)
- 플로팅 패널 위치 유틸 단위 테스트(`floating-position.test.ts`), `InspectorPanel` 드래그 단위 테스트, Playwright E2E 테스트(`floating-panel-drag.spec.ts`) 추가

## [0.1.274] - 2026-12-31

### Added

- feat: Chrome AI 접속 직후 상단 프롬프트·그라데이션 프리뷰 지원 및 detached 선택 오류 수정

## [0.1.272] - 2026-12-30

### Added

- **낮은 대비 경고 (INT-20261225-011042)**: 선택 요소의 글자·배경색 변경 시 WCAG 2.2 밝기 대비를 실시간 측정해 미달 시 비차단 경고를 표시하는 `contrast` 유틸·`useContrastWarning`·`ContrastWarning` UI 및 `pickedElementOf` 선택 요소 추적 추가
- **글자 내용 변경 요청 (INT-20261225-011038)**: 공유 계약(`CORE spec §6.1.20`, `TextChangeSchema`, `acceptKinds`, `unsupported-change-kind`), 데몬 필터·프롬프트 규칙, MCP 설명·전달, 따옴표 기반 로컬 글자 파서(`parseTextRequest`)·텍스트 노드 `data` 미리보기(`text-preview`)·`useTextRequest` 훅·AI 유출 차단 및 E2E 시나리오 추가

### Changed

- **1,000줄 초과 embed 모듈 분리 (INT-20261225-003526 Phase 2)**: `packages/embed/lib/messages/schemas.ts`(1,246줄 → 57줄 파사드 + 7개 도메인 모듈)와 `packages/embed/embed/InspectorPanel.tsx`(1,430줄 → 808줄 + `panel-helpers`·`use-panel-messages`·`use-panel-actions` 3개 모듈)를 동작 무변경으로 분리(public export 63개 유지, 번들 675,070B < 786,432B)

### Fixed

- React 19 `key` 리마운트 직후 `hostRootsOf`가 `current`/`alternate` HostRoot를 중복 수집해 `instanceCount`가 2배 집계되던 현상을 `canonicalHostRootOf` 정규화로 수정

## [0.1.271] - 2026-12-30

### Added

- Chrome 내장 AI(Prompt API `window.LanguageModel`, 온디바이스 Gemini Nano) 기반 스타일 요청 해석 어댑터 및 5상태 정규화·단일 기본 세션/`clone()` 생명주기·`ko`→`en` 유연 폴백·안전 검증 구현 (`packages/embed/lib/style-request/chrome-ai.ts`, `chrome-ai-prompt.ts`)
- 입력란 하단 소형 상태 칩 기반 Chrome AI 온보딩 UI (`ChromeAiStatusChip.tsx`: `chrome://flags` 원클릭 복사, 1클릭 모델 다운로드 및 진행률, 사양 체크리스트 및 `chrome://on-device-internals` 안내, 브라우저별 숨김 토글)

### Changed

- 스타일 요청 해석을 `CSS 직입력 최소 파서 → Chrome 내장 AI → 데몬 외부 LLM(선택 폴백) → 에이전트 원문 전달` 3단계 폴백 체인으로 전환 (`parse-style-request.ts`, `use-style-request-preview.ts`, `StyleRequestInput.tsx`)
- `LayoutControls` 버튼 컨트롤 및 비-`style-request` 공용 최소 유틸(`dictionary`, `state-phrases`, `condition-phrases`, `token-names`, `structured-requests`, `verify-applied` `rawCss` 변수 색 비교) 보존·정비

### Removed

- 대규모 한국어·자연어 규칙 사전/부가 파서 모듈 14종(`rewrite-phrase`, `normalize-request`, `parse-common`, `parse-scoped-request`, `style-choice`, `follow-up`, `plan-follow-up`, `suggestions`, `parse-layout` 등) 및 폐기 테스트·E2E 제거
- `unparsed-log` 전역 계약·API·스토어·UI 제거 (`INT-20261204-014556/spec.md` §6, `packages/shared`, `packages/daemon`, `packages/embed`, `packages/cli` 테스트, `e2e`)

## [0.1.269] - 2026-12-29

### Added

- `배경 메인 색으로`, `글자 var(--primary)`처럼 프로젝트의 CSS 변수 이름으로 색을 요청하고, 변수 이름과 계산한 색값을 에이전트에 전달 (`INT-20261225-011039`)

## [0.1.268] - 2026-12-29

### Changed

- inspector 번들 크기 상한을 720 KiB에서 768 KiB로 조정

## [0.1.267] - 2026-12-29

### Added

- 조금 더·너무 커·방금 거 취소처럼 앞 요청을 이어받는 문장으로 미리보기 조절 (`INT-20261225-011040`)

## [0.1.266] - 2026-12-29

### Changed

- inspector 번들에서 쓰지 않는 공유 스키마와 JSON Schema 처리 코드를 제거해 크기를 6,351 bytes 줄임

## [0.1.265] - 2026-12-29

### Changed

- 글자 내용 변경 요청 intent의 spec·plan을 확정 설계에 맞게 교정 (`INT-20261225-011038`)

## [0.1.264] - 2026-12-29

### Changed

- 디자인 토큰 이름·글자 내용 변경·대비 경고 intent 착수 (`INT-20261225-011039`, `INT-20261225-011038`, `INT-20261225-011042`)

## [0.1.263] - 2026-12-29

### Added

- 마우스 올림·누름·포커스 상태와 화면 크기 조건, 고정·겹침 순서를 문장으로 요청 (`INT-20261225-011034`)

### Fixed

- 상태 정보가 에이전트 프롬프트에서 빠지던 문제와 미리보기 계산 중 부모 테두리가 사라지던 문제 (`INT-20261225-011034`)

## [0.1.262] - 2026-12-29

### Changed

- 상태·화면 크기 요청과 이어서 요청 intent 문서 갱신, 후속 개선 후보 21건 기록 (`INT-20261225-011034`, `INT-20261225-011040`)

## [0.1.261] - 2026-12-28

### Added

- 줄바꿈·한쪽 밀기·남는 공간 채우기·칸 병합을 컨트롤과 문장으로 변경 (`INT-20261225-011033`)

## [0.1.260] - 2026-12-27

### Added

- 스타일 요청 입력란의 추천 문장 자동완성 (`INT-20261225-011041`)

## [0.1.259] - 2026-12-27

### Added

- 밑줄·그림자·줄간격·그라데이션·한쪽 여백 요청과 정도 선택 버튼 (`INT-20261225-011032`)

## [0.1.258] - 2026-12-27

### Added

- 부모 요소의 배치(방향·정렬·간격·칸 수)를 컨트롤과 문장으로 변경 (`INT-20261225-011031`)

## [0.1.257] - 2026-12-27

### Changed

- 1,096줄이던 daemon `code-anchor-verifier`를 책임별 모듈 5개로 분리 (`INT-20261225-003526`)

## [0.1.256] - 2026-12-27

### Changed

- 1,515줄이던 cli `mcp-config`를 책임별 모듈 6개로 분리 (`INT-20261225-003526`)

## [0.1.255] - 2026-12-27

### Changed

- inspector 번들에서 쓰지 않는 zod 코드를 제외하고 크기 상한을 720KiB로 조정

## [0.1.254] - 2026-12-27

### Changed

- 한국어 스타일 요청의 어미·동의어·단위·여러 요청 해석 범위 확대 (`INT-20261225-011028`)

## [0.1.253] - 2026-12-27

### Added

- 다른 요소의 스타일을 골라 가져오는 기능과 기준 요소 위치 전달 (`INT-20261225-011037`)

## [0.1.252] - 2026-12-27

### Added

- 해석하지 못한 스타일 요청 문장의 로컬 기록과 전체 삭제 (`INT-20261225-011036`)

## [0.1.251] - 2026-12-27

### Added

- 반영 완료 뒤 요청한 값과 화면 값을 비교해 결과를 표시 (`INT-20261225-011035`)

### Changed

- inspector 번들 상한을 640KiB로 조정

## [0.1.250] - 2026-12-26

### Added

- 스타일 요청 입력란의 작성 안내·글자 수와 실패 이유별 예시 (`INT-20261225-011029`)

## [0.1.249] - 2026-12-26

### Changed

- AI 미리보기는 `AI로 미리보기` 버튼을 눌렀을 때만 요청. 누르기 전에 전송 대상과 요금 가능성을 안내 (`INT-20261225-011030`)

## [0.1.248] - 2026-12-26

### Fixed

- `테두리 빨간색`처럼 한 가지만 말해도 두께와 모양까지 바뀌던 문제와 모호한 크기 표현이 일부만 적용되던 문제 수정 (`INT-20261225-011027`)

## [0.1.247] - 2026-12-26

### Changed

- 루프백 주소 판정 단위 테스트와 CLI 프록시 경유 E2E 추가 (`INT-20261225-003528`)

## [0.1.246] - 2026-12-26

### Changed

- Windows 권한 적용과 MCP 서버의 런타임 파일 판독을 비동기로 바꿔 처리 중 데몬이 멈추지 않도록 개선 (`INT-20261225-003527`)

## [0.1.245] - 2026-12-26

### Changed

- 로그 가림·로거·런타임 파일 판독·HTTP JSON 유틸을 `packages/shared`로 통합. 동작 변화 없음 (`INT-20261225-003525`)

## [0.1.244] - 2026-12-25

### Fixed

- 에이전트 미리보기 제목이 길 때 `미리보기 중`·`확정됨` 배지가 여러 줄로 접히던 문제 수정 (`INT-20261225-003530`)

## [0.1.243] - 2026-12-25

### Fixed

- 패널을 스크롤한 상태에서 Tab으로 이동하면 포커스 링이 위아래 경계에서 잘리던 문제 수정 (`INT-20261225-003529`)

## [0.1.242] - 2026-12-25

### Changed

- embed에서 더 이상 쓰이지 않는 이전 확장 프로그램 코드와 전용 테스트 제거. 번들 크기와 동작은 변화 없음 (`INT-20261225-003524`)

## [0.1.241] - 2026-12-25

### Fixed

- Windows에서 `npx serve`처럼 npx 캐시에서 실행한 서버의 캐시 폴더를 프로젝트 폴더로 잘못 잡던 문제 수정 (`INT-20261225-003522`)

## [0.1.240] - 2026-12-25

### Changed

- `csspicker dev` 프록시가 루프백 이름(`localhost`·`127.0.0.1`·`[::1]`)이 아닌 `Host` 요청을 403으로 거부 (`INT-20261225-003523`)
- 프록시 WebSocket에 메시지 16KiB, 대기 64건·64KiB 상한 추가

### Fixed

- `csspicker dev`로 연 페이지에서 미리보기 확정·되돌리기와 강제 해제가 403·409로 실패하던 문제 수정
- 패널이 연결된 상태에서 `csspicker dev` 종료가 멈추던 문제 수정

## [0.1.236] - 2026-12-25

### Fixed

- 좁은 화면(폭 320px까지)에서 패널의 버튼·배지 글자가 세로로 접히거나 상자 밖으로 넘치던 문제 수정 (`INT-20261224-130822`)
- '되돌리기'와 '다시 실행' 버튼이 서로 다른 줄로 갈라지던 문제 수정
- 공백 없는 긴 이름·건너뜀 사유가 패널 밖으로 넘치던 문제 수정
- 페이지 스크롤바가 보일 때 좁은 화면에서 패널 왼쪽이 화면 밖으로 나가던 문제 수정

## [0.1.234] - 2026-12-25

### Added

- 패널에 포커스가 있을 때 Escape로 패널을 닫고, 열고 닫을 때 포커스를 패널과 여는 버튼으로 이동 (`INT-20261224-130821`)
- 요소 선택 중 ↑/↓ 안내와 순서 바꾸기 단축키 안내 표시

### Changed

- 조작 실패 알림은 `role="alert"`, 성공·지속 상태는 `role="status"`로 구분하고, 같은 후보 조회 오류는 한 번만 낭독

### Fixed

- 확장 제거 때 연결이 끊긴 순서 바꾸기 되돌리기·다시 실행 단축키(Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y)를 패널 포커스 안에서 복구
- 한글 등 IME 조합 중 Escape가 요소 선택·순서 바꾸기 모드를 끄던 문제 수정
- 전송·되돌리기 버튼이 비활성으로 바뀌면 포커스가 사라지던 문제 수정

## [0.1.233] - 2026-12-25

### Changed

- 패널의 실패 문구에 다음에 할 일을 함께 안내하고, 새로고침을 권할 때는 보내지 않은 초안이 사라진다는 점을 표시 (`INT-20261224-130820`)
- 100건 초과 전송, 잘못된 프로젝트 폴더, 지원하지 않는 페이지 주소를 원인별 문구로 구분

### Fixed

- 데몬·검증기의 영문 오류 원문이 패널에 그대로 나오던 문제 수정(데몬 원문은 브라우저 콘솔 경고로 이동)
- 고정 폴더 목록 조회에 실패했을 때 '고정된 프로젝트 폴더가 없습니다'가 함께 표시되던 문제 수정

## [0.1.232] - 2026-12-25

### Added

- 빈 패널에 첫 사용 4단계 안내(연결 → 요소 선택 → 수정 → 전송) 표시, 현재 단계를 강조 (`INT-20261224-130819`)

### Changed

- 패널 용어를 쉬운 한국어로 통일: Pick → 요소 선택, DOM 이동 → 순서 바꾸기, Undo/Redo → 되돌리기/다시 실행, Reset → 초기화, hover 고정 → 마우스 올림 상태 고정, 프리뷰 → 미리보기, Raw CSS → 직접 CSS 입력, 프로젝트 루트 → 프로젝트 폴더
- 여러 화면이 함께 쓰는 용어를 `packages/embed/lib/ui-terms.ts` 한 곳에서 관리

### Fixed

- 데몬 실행 안내를 `pnpm daemon`으로 통일하고, 동작하지 않던 `npx csspicker …` 안내와 인증을 복구하지 못하던 `pair` 명령 안내를 제거

## [0.1.231] - 2026-12-25

### Added

- 변경 대기열에서 편집 패널에 열려 있는 항목을 '편집 중' 문구와 왼쪽 막대로 표시 (`INT-20261224-125449`)
- 프로젝트 폴더 후보를 찾는 동안 움직이는 점과 `aria-busy`로 진행 중임을 표시(모션 최소화 설정에서는 정지)

### Changed

- 빈 상태·상태·안내 문구를 12px 이상, 대비 4.5:1 이상으로 상향 (기존 slate-400 2.63:1)
- 적용 범위 선택의 비활성 사유를 흐리지 않게 표시하고, 비활성 숫자 입력·슬라이더를 화면의 사유 문구와 `aria-describedby`로 연결

## [0.1.230] - 2026-12-25

### Changed

- embed 패널의 위치(플로팅·우측·하단)·접기·열기 버튼에 다른 버튼과 같은 hover·active·포커스 표시와 포인터 커서 적용 (`INT-20261224-125448`)
- checkbox·radio를 16x16px로 통일하고 checkbox·radio·range의 강조색(sky-700)·포커스 표시·커서를 일치시킴

### Fixed

- Tailwind를 쓰지 않는 페이지에서 Breadcrumb 현재 노드 강조가 보이지 않던 문제, 위치 정보가 없는 현재 노드가 흐리게 표시되던 문제

## [0.1.228] - 2026-12-25

### Added

- 선택을 확정한 요소에 선택 박스(주황 실선 3px, `선택됨 ·` 라벨)를 계속 표시하고 스크롤·크기 변화를 따라가도록 추적 (`INT-20261224-125447`)

### Changed

- 페이지 하이라이트에 흰 외곽선을 더해 배경색과 관계없이 보이게 하고, hover는 점선·선택은 실선으로 구분
- 하이라이트 라벨을 12px로 키우고 긴 선택자는 줄바꿈으로 전체 표시, 화면 밖으로 나가지 않게 배치
- 층 메뉴 항목에 키보드 focus 외곽선 추가

## [0.1.226] - 2026-12-25

### Fixed

- Pick 중 embed 패널을 클릭하거나 Space·Enter로 누르면 버튼이 실행되지 않고 뒤 페이지 요소가 선택되던 문제 (`INT-20261224-223232`)
- Pick 중 패널 위에서 뒤 요소가 강조되거나, 패널 우클릭에 층 목록이 열리거나, 패널 입력란의 ↑/↓ 키가 막히던 문제

## [0.1.223] - 2026-12-25

### Changed

- embed 패널 제목을 17/15/13px 3단계로 정리하고 최상위 섹션·카드 간격을 20px로 넓혀 위계를 구분 (`INT-20261224-124920`)
- `Input`·`Select`·`Textarea`에 진한 테두리(흰 배경 대비 4.76:1)와 버튼과 같은 focus-visible 외곽선을 적용하고, 중복 스타일을 `FIELD_BASE`로 통합
- `Panel`·패널 외곽 테두리 색과 Pick 안내 문구의 크기·대비(2.63:1 → 7.58:1) 강화

### Fixed

- Tailwind를 쓰지 않는 페이지에서 Shadow DOM의 `@property` 미등록으로 패널·입력 요소의 테두리가 보이지 않던 문제

## [0.1.222] - 2026-12-24

### Changed

- embed 번들에서 쓰지 않는 zod JSON Schema 생성 코드를 빌드 때 스텁으로 교체하고 미사용 Tailwind 유틸리티 4개를 제외 — 583,568B → 565,274B, 상한(570 KiB)까지 여유 112B → 18,406B. 스텁 대상이 매칭되지 않으면 빌드가 실패 (INT-20261224-223231)

## [0.1.220] - 2026-12-24

### Changed

- embed 패널의 'Pick 시작' 버튼을 채움 버튼(sky-700)과 조준선 아이콘으로 강조하고, 켜진 상태에 ring과 '선택 중' 점멸 표시를 추가 (모션 최소화 설정에서는 점멸 정지) (INT-20261224-124453)
- embed 번들에서 사용하지 않는 Tailwind `.container` 규칙 제외

## [0.1.219] - 2026-12-24

### Changed

- embed 공통 `Button`·`ToggleButton`에 hover·active·focus-visible 상태, `secondary` 테두리, 은은한 그림자를 추가해 전 패널 버튼에 반영 (`INT-20261224-124452`)
- 모든 버튼 종류가 1px 테두리 영역을 갖도록 해 토글 전환 시 버튼 크기가 바뀌지 않도록 조정

### Fixed

- Tailwind를 쓰지 않는 페이지에서 Shadow DOM의 `@property` 미등록으로 공통 버튼의 테두리가 보이지 않던 문제

## [0.1.218] - 2026-12-24

### Added

- 복합·레이아웃 자연어 스타일 요청의 AI 미리보기: 로컬 파서가 해석하지 못한 요청을 데몬이 경량 LLM(Anthropic·Google·OpenAI 중 선택)으로 변환해 선택 요소와 직계 부모·자식에 적용하고, 취소 시 원복 (`INT-20261224-123630`)
- 데몬 라우트 `POST /style-previews/generate`·`GET /style-previews/config`, 429 사유 `rate-limit`, 호출 제한(동시 2건·분당 20회)
- 데몬 CLI `llm set|use|status|clear`: 회사별 API 키 등록(전송 정보 고지·동의, 파일 권한 `0600`)·전환·조회·삭제
- `@csspicker/shared` 스타일 미리보기 스키마와 허용 속성 기반 검증기 `validateStylePreviewDeclaration`
- 가짜 LLM 서버를 사용하는 E2E `style-preview-llm.spec.ts`

### Changed

- 스타일 요청 입력을 0.7초 멈추면 미리보기를 자동 적용(한글 조합 중 포함)
- CLI 프록시가 `/style-previews/` 요청을 루프백 페이지에서 온 근거가 있을 때만 확장 클라이언트로 전달
- `mcp-server` stdio 테스트 제한 시간을 5초에서 20초로 조정

### Fixed

- 미리보기 취소 시 원래 인라인 스타일 일부(longhand)가 사라지거나 분리된 요소가 원복되지 않던 문제
- 확정한 `%` 값이 이전 컨트롤 단위 때문에 `px`로 바뀌어 전송되던 문제와, 연속 확정 시 속성 순서가 뒤집히던 문제
- 범위 변경·상위 요소 선택·새 Pick 시 이전 미리보기가 남던 문제

## [0.1.217] - 2026-12-24

### Added

- 한국어 2단계 어미 정규화(`lookupKoreanKeyword`) 및 연결어미(`-고`, `-며`, `-는데`)·요소명(`버튼`, `박스`, `카드`, `영역`) 경계 절 분리 기능 추가
- 정성 표현 6종(`각지게`, `완전 둥글게`/`알약`, `둥글게`, `크게`, `작게`, `굵게`) 명시·단독 암묵 프리셋 및 텍스트 키워드(`글자`/`글씨`/`텍스트`/`폰트`) `color`/`font-size`/`font-weight` 다의성 분기 추가
- `INT-20261224-123629` AC-1~AC-5 회귀 테스트 케이스 추가

### Changed

- `KOREAN_COLOR_KEYWORDS`를 `groupMap` 기반 어간 사전으로 압축하고 `AMBIGUOUS_EXPRESSIONS`에서 정성 프리셋 충돌 항목 3건(`둥글게`, `크게`, `작게`) 정리
- `packages/embed/scripts/build-embed.mjs` 번들 크기 상한을 `550 KiB`에서 `570 KiB`로 조정하고 `embed`·`cli` 번들(`inspector.iife.js`) 재빌드·동기화

## [0.1.215] - 2026-12-19

### Changed

- README 최신 상태 반영: 비React 단일 HTML·Windows/WSL E2E 완료 및 단일 HTML 제약, 미리보기(자연어 다중 속성·에이전트 라이브 시안·CDP 비활성 안내), MCP 클라이언트 자동 등록·프로젝트 루트 자동 고정, `/project-roots/candidates`·`/project-roots/bind` API, 릴리스 버전 표기 정리
- `docs/code-asset-index/COMPONENTS.md` 코드 자산 인덱스 재생성(877건, style-request 자산 반영)

## [0.1.213] - 2026-12-18

### Fixed

- Windows 네이티브 E2E `single-html/document-target`이 node_modules 없는 정적 서버의 프로젝트 루트 해석 불가(`unresolved`)로 실패하던 문제: 실제 플랫폼 Windows(`isWindows()`)에서 사유 명시 skip하고 `e2e/README.md`에 알려진 제약·우회 3종(UI 후보 고정·`POST /project-roots/bind`·`csspicker <path>`) 문서화(Windows 59 passed + 1 skipped + 0 failed, WSL 60/60)

## [0.1.212] - 2026-12-18

### Fixed

- Windows 네이티브 E2E `project-root-candidates`에서 Windows 경로(`D:\...`)의 백슬래시가 CSS 16진 이스케이프로 해석되어 후보·바인딩 선택자가 0건 매칭되던 문제: 속성 선택자 값 이스케이프 헬퍼(`e2e/support/selector.ts` `escapeCssAttrValue`) 추가 및 4곳 적용(Windows ui-shadcn 15/15, WSL 60/60, 잔여 single-html 1건은 INT-20261218-030507)

## [0.1.211] - 2026-12-18

### Added

- EditPanel 자연어 스타일 요청 입력에서 로컬 규칙 파서로 CSS 선언을 해석해 선택 요소 1개의 DOM 인라인 스타일로 즉시 미리보기하는 기능 추가
- 쉼표·줄바꿈 다중 속성 해석, 부분 실패 표시, 취소 시 원래 인라인 스타일 스냅샷 복원, 확정 시 기존 편집 큐(`edits`) 병합 및 `<style id="__csspicker_preview__">` 프리뷰 인계
- `INLINE_STYLE_PREVIEW_SET`/`CLEAR`/`RESULT` embed 내부 메시지 및 라우팅·content 핸들러 추가

### Changed

- `packages/embed` inspector 번들 크기 최적화(사전 테이블 압축)로 빌드 상한 이내 유지

## [0.1.210] - 2026-12-18

### Fixed

- Windows 네이티브 데몬이 부하 상황이나 E2E 환경에서 포트→프로젝트 루트를 해석하지 못하던 문제(`rootResolutionSource=unresolved`): PowerShell 조회를 1회 호출로 병합하고 win32 전용 타임아웃 5s(`WIN32_QUERY_TIMEOUT_MS`) 적용(WSL 브리지·interop은 2s 유지)
- Windows E2E 하네스: fixture 기동 인자를 절대경로로 바꾸고 데몬 env에 PowerShell 모듈 분석 캐시 경로 주입, `domirror-gaps` 경로 대조의 백슬래시 이스케이프 보정(Windows 58/60, 잔여 2건은 후속 intent로 분리)

## [0.1.209] - 2026-12-18

### Fixed

- Windows에서 데몬 기동 시 `~/.csspicker` 디렉터리와 `pairing-token`·`runtime.json`이 상속 ACE로 잠시 노출되던 창 제거: listen 이전 디렉터리 소유자 전용 ACL(`(OI)(CI)F`) 적용, 비밀 파일은 임시 파일에 ACL을 건 뒤 rename(실패 시 경고 후 계속)
- Windows 전역 pnpm 12.x 환경에서 `pnpm e2e:setup` fixture 설치가 실패하던 문제: fixture별 `packageManager: pnpm@10.26.1` 고정 및 esbuild 빌드 승인(`pnpm.allowBuilds`) 추가

## [0.1.207] - 2026-12-18

### Changed

- 인스펙터 패널 내부 UI를 한 단계 확대: 본문 14px→15px, 보조 11px→12px·12px→13px, 10px 모노 10px→11px, floating/right 도킹 패널 폭 380px→420px
- 버튼·입력·셀렉트 전 프리셋에 최소 클릭 높이 32px 적용 및 패딩·간격·아이콘 1.15~1.2배 확대(FAB 런처·요소 선택 툴바·페이지 오버레이는 유지)

## [0.1.206] - 2026-12-18

### Added

- `pnpm csspicker`·`dev` 실행 시 세션 env 지표와 프로젝트 설정 파일로 OpenCode·Claude Code·Codex·Antigravity 클라이언트를 감지해 `csspicker` MCP 서버 항목을 자동 등록·갱신(로컬 체크아웃은 `node .../dist/bin.js mcp`, 게시 패키지는 `npx csspicker mcp`, `--no-mcp` 비활성화)
- `csspicker uninstall` 시 프로젝트 로컬 MCP 설정의 `csspicker` 항목만 제거하고 홈 전역 설정은 수동 정리 안내

### Changed

- JSON/JSONC/TOML 설정은 기존 항목만 멱등 갱신하고 주석·서식·줄바꿈을 보존, 파싱 불가 파일은 무수정·계획 제외 후 수동 안내
- 승인 요약·`--dry-run`·비TTY 거부·원자적 쓰기(홈 전역 수정 전 `.bak_YYYYMMDD_HHMMSS` 백업) 통합, 쓰기 실패 시 경고 후 dev 기동 계속

## [0.1.204] - 2026-12-17

### Added

- CLI dev 실행(`csspicker <path>`, `csspicker dev <path>`, Vite/generic/`-- <dev-command>`) 시 대상 프로젝트 경로를 데브서버 Origin의 '고정된 프로젝트 루트'로 데몬에 자동 고정(기존 `POST /project-roots/bind` 재사용·항상 CLI 경로로 덮어쓰기, 실패 시 경고 1줄 후 dev 계속 진행)

## [0.1.199] - 2026-12-17

### Fixed

- Undo로 숨긴 dom_move 초안이 Redo 불가 상태(`redoCount === 0`)가 되면 해당 탭의 store 메모리에서 정리되도록 보정

## [0.1.198] - 2026-12-17

### Fixed

- 소스 해석 대기(≤300ms) 중 이동 이력이 최대 50건을 넘어 가장 오래된 이동이 밀려나도 해당 이동의 변경이 편집 큐에서 누락되지 않도록 보정

## [0.1.197] - 2026-12-17

### Fixed

- 전송 성공(rekey) 시 전송 대상이 아닌 dom_move 이동(Undo로 숨긴 항목 포함)이 이력에서 삭제되지 않도록 `DOM_MOVE_CLEAR_HISTORY`에 보존 목록(`keepMoveIds`, 최대 50건)을 전달
- 전송 성공 직후 content 이력 카운트(`HISTORY_UPDATED`)가 store의 `ZERO_COUNTS`로 덮어써지지 않도록 `send/success` 리듀서의 탭 이력 카운트 초기화 제거

## [0.1.196] - 2026-12-17

### Changed

- docs: docs 등 8개 파일 변경사항 적용

## [0.1.189] - 2026-12-16

### Added

- feat: Chrome Extension 제거·inspector.js 주입 단일화 및 csspicker 단일 npm 패키지 원스텝 배포

### Changed

- docs: docs 등 5개 파일 변경사항 적용
- test: README.md 등 34개 파일 변경사항 적용

## [0.1.185] - 2026-12-16

### Fixed

- 사이드패널·embed에서 전송 중 Send를 다시 누르면 첫 전송 종료 시 전송 잠금(sending)이 조기 해제되던 문제 수정 (`sendPending` 재진입 가드)
- 전송 중 BatchQueue·EditPanel Send 버튼 비활성화 (INT-20261216-151400)

## [0.1.184] - 2026-12-16

### Added

- INBOX 후속 NOTE 8건을 intent `INT-20261216-151400`~`INT-20261216-151407`로 승격하고 각 `spec.md`·`plan.md` 작성(dom_move 전송 잠금·SPA 이동 원복·Undo/Send 경합·전송 중 이력 보존·숨긴 초안 정리·카운트 재동기화·이력 50건 초과 누락, 실행 취소 409 상태 보정)

### Changed

- README에 DOM 이동·에이전트 라이브 프리뷰·Headless CLI 실행·`@csspicker/vite-plugin`·`npx csspicker` 스크립트 모드·기본 포트 `49152`·MCP 도구 8종 반영
- 코드 자산 인덱스(`COMPONENTS.md`)에 agent-run·agent-preview·dom-move·메시지 스키마 등 신규 자산 갱신
- intent `INDEX.md` 재작성 및 INBOX 아이디어 `DONE.md` 이동

## [0.1.183] - 2026-12-16

### Added

- `<script src>` Shadow DOM 인스펙터 IIFE 번들(`inspector.iife.js`) 및 `npx csspicker` Zero-Config CLI 패키지 추가
- 데몬 `GET /inspector.js` 정적 서빙, 루프백 웹 Origin CORS, `POST /auth/bootstrap` 단기 부트스트랩 토큰 인증 추가

### Changed

- 기본 데몬 포트를 `49152~49161`로 전환하고 공유 계약·스키마·프록시/부트스트랩 경로 상수 갱신
- Extension CDP 미지원 분기(`cdpAvailable`·`debuggerAvailable`) 추가 및 `draft-from-context` 순수 코어 이동
- 루트 패키지명 `csspicker-monorepo` 정비, 순차 빌드 스크립트 및 불변식 스캔 범위 확장

## [0.1.182] - 2026-12-16

### Added

- 로컬 코딩 에이전트 CLI 4종(claude·codex·opencode·gemini) 자동 탐지 및 기본 어댑터 설정(`~/.csspicker/agent-config.json`, 0600) 저장
- 데몬 Headless 실행기: 고정 프롬프트 빌더(인라인 style 금지), `shell: false` 자식 프로세스 실행, 동시 실행 락·타임아웃·취소·로그 배칭·토큰 마스킹 및 HTTP 라우트 5종(`/agents`, `/agents/config`, `/runs`, `/runs/:runId`, `/runs/:runId/cancel`)
- WebSocket `run:*` 실시간 실행 이벤트 5종 및 `@csspicker/shared` runner 스키마·상수 추가
- 사이드패널 원클릭 [적용], 실행 상태 배지·실시간 로그 뷰어·[취소] 버튼 및 CLI 미탐지 시 MCP Pending 전송 폴백

## [0.1.181] - 2026-12-16

### Changed

- INT-20261215-140844 후속 NOTE 7건을 아이디어 INBOX에 기록

## [0.1.180] - 2026-12-16

### Added

- 드래그 기반 DOM 순서 변경(dom_move) 편집: Pointer Events 드래그, Shadow DOM Drop Indicator, Undo/Redo(최대 50건) 및 단축키
- 공유 계약 `DomMoveMutationSchema`(kind: dom_move, action: reorder) 및 PendingChange 유니언 확장
- 데몬 이동 요소·기준 요소 복수 좌표 역매핑 및 워크스페이스 격리, MCP `list_pending_changes` dom_move 노출
- dom_move 상호작용 경계 규칙: Reset 시 LIFO 원복·경고, 전송 중 잠금, 탭별 Undo/Redo 카운트·이동 모드, 커밋 확정 전 Undo 비노출

### Fixed

- 비보안 컨텍스트에서도 clientChangeId를 UUID v4로 생성

## [0.1.179] - 2026-12-15

### Added

- 에이전트 주도 브라우저 라이브 프리뷰 계약(`§6.4.4` HTTP 5종, `§6.4.5` WS 4종, `§6.5` MCP 도구 3종) 및 `@csspicker/shared` 프리뷰 스키마·CSS 안전성 검증기(`validateSafePreviewCss`, `validateSafePreviewDeclaration`) 추가
- `@csspicker/daemon` 인메모리 프리뷰 세션 스토어(`MAX_PREVIEW_SESSIONS=20`, TTL 30분 `sweepTimer` 정리) 및 `/previews*` 라우트·`AuthClient` 권한 경계(`403`) 구현
- `@csspicker/mcp-server` `preview_styles`·`get_preview_status`·`clear_preview` MCP 도구 3종 추가
- `@csspicker/extension` 프리뷰 키 공간 격리(`__agent-preview__:`), 안전 셀렉터 가드(루트 태그 차단·50개 절단), WS/재연결 `origin`/`tabId` 일치 재동기화, SidePanel `AgentPreviewPanel`(다중 시안 전환·확정·되돌리기·수정 피드백) 구현
- 코어 E2E(`e2e/tests/core/agent-preview.spec.ts`) 및 Chrome MV3 SidePanel UI E2E(`e2e/tests/ui/agent-preview-ui.spec.ts`) 추가

## [0.1.178] - 2026-12-15

### Added

- 개발 서버 전용(`apply: 'serve'`, `enforce: 'pre'`) JSX `data-source` 속성 자동 주입 플러그인 `@csspicker/vite-plugin` 신설 및 Vite serve/build 비교·실브라우저 DOM 검증 테스트 추가
- `@csspicker/shared`의 `SourceResolutionSchema`에 `'dataSource'` 열거값 및 루트 내부 상대 경로 검증 헬퍼 `isSafeRelativeSourcePath` 추가
- `@csspicker/daemon` `change-pipeline`의 `dataSource` 1순위 경로 연동 및 path traversal·symlink 탈출 보안 회귀 테스트 추가

### Changed

- `@csspicker/extension` `resolveReactTarget`가 `el.closest('[data-source]')`를 1순위로 해석하고 미존재·부정형 시 기존 React Fiber/Source Map 경로로 폴백하도록 개선
- `THIRD_PARTY_NOTICES.md`, `.oxlintrc.json`, `scripts/verify-invariants.mjs`에 `@csspicker/vite-plugin` 및 신규 의존성 거버넌스 규칙 반영

## [0.1.175] - 2026-12-15

### Added

- 신규 planned intent 4건 등록(드래그 DOM 이동 편집, Vite data-source 플러그인, 데몬 Headless CLI 실행, script 임베드 npx Zero-Config 배포)

### Changed

- 확장 공통 UI Wrapper 추출 intent(INT-20261213-224713) done 전이 — 태스크 T-01~T-07 완료 처리, result.md 작성, INDEX.md 갱신

## [0.1.174] - 2026-12-14

### Added

- 확장 사이드패널 공통 UI Wrapper 컴포넌트 8종(`Button`, `ToggleButton`, `Textarea`, `Select`, `Input`, `Badge`, `Panel`, `Banner`) 및 경량 `cn` 유틸리티·단위 테스트 추가 (`packages/extension/components/ui/`)

### Changed

- 확장 사이드패널 기존 컴포넌트 22개 파일의 중복 Tailwind 스타일을 공통 UI Wrapper로 일괄 전환하고 일부 토글·세그먼트 버튼의 라운드·패딩 스타일 불일치 정규화
- `docs/code-asset-index/COMPONENTS.md` 공통 코드 자산 인덱스 갱신 (672건)

## [0.1.168] - 2026-12-12

### Added

- 포트 cwd 제한적 폴백(`port-cwd-fallback`)과 홈 디렉터리·파일시스템 루트·홈 조상 차단 가드(`cwd-root-guard`)를 추가했다.
- 확장 큐 항목에 '루트 미확정' 배지와 프로젝트 루트 표식 안내문을 추가했다.
- sidepanel에서 루트 미확정 배지·안내가 실제 렌더되는지 검증하는 e2e(ui-shadcn)를 추가했다.

### Changed

- `ProjectRootResolutionSource`에 `port-cwd-fallback` 값을 추가하고 코어 계약 SSOT §6.1.5·§6.6.1·§6.6.5를 동기화했다.
- `z_skill_csspicker` 문서에 루트 표식(git init 등) 필요 안내를 추가했다(저장소 밖 전역 자산).

## [0.1.167] - 2026-12-12

### Added

- `PendingChange.styleProps` 공유 계약 필드와 `StylePropsSchema`(allowlist: variant·size·sx, 직렬화 상한)를 추가했다.
- extension MAIN world에서 Fiber `memoizedProps` 기반으로 스타일 결정 props를 수집해 메시지·Draft·전송 흐름으로 전달한다.
- MUI·shadcn fixture e2e에 `styleProps` 전달 시나리오를 추가했다.

### Changed

- MCP `list_pending_changes` description의 page-derived 데이터 목록에 `styleProps`를 정적 문구로 명시했다.
- `pnpm test:e2e:core` 코어 스위트에 MUI 프로젝트를 포함하고 관련 e2e 문서를 동기화했다.

## [0.1.162] - 2026-12-11

### Added

- 비React 단일 HTML 페이지 지원을 위한 `documentTarget` 문서 좌표 스키마·스타일 수집기와 Pick 경로 연동

### Changed

- 3D 레이어 뷰 삭제 후 README·공유 계약 spec·공유 자산 인덱스(`COMPONENTS.md`)의 잔존 3D 서술을 정리하고 인덱스를 재생성(633자산·깨진 링크 0)
- INT-20261204-014558 완료 전이 및 후속 아이디어를 INT-20261211-214413(단일 HTML projectRoot 보강)·INT-20261211-214414(Windows/WSL E2E 크로스 검증) intent로 분리 등록

## [0.1.161] - 2026-12-11

### Changed

- fixture intent spec 현행화(UI 스펙 10개·고지 15종·버전 표기)
- e2e README에 Vite dev 서버 command-lock 제약·대응 추가

## [0.1.160] - 2026-12-11

### Changed

- INT-20261211-140649 완료 기록(result.md)·INDEX 재작성

## [0.1.159] - 2026-12-11

### Added

- TanStack Start(SSR) E2E fixture(`examples/tanstack-start-react19-vite8`) 추가
- 파일 단위 좌표 역매핑 E2E 스펙(`e2e/tests/core/tanstack-resolution.spec.ts`) 추가

### Changed

- E2E fixture 등록 5종 확장(fixture registry·global-setup·설치 스크립트·Playwright project)
- fixture spec·서드파티 고지·intent 인덱스 문서 동기화

## [0.1.155] - 2026-12-11

### Added

- 사이드패널 미리보기 Light/Dark 배경·Desktop/Mobile 390 뷰포트 토글(`PreviewEmulationToggle`)과 디버거 세션 첨부 관리(`attachment-manager`)·미리보기 에뮬레이션 모듈 추가

### Changed

- 3D 레이어 뷰 기능을 컴포넌트·main-world 수집기·공유 스키마·E2E·CDP 성능 가드까지 전면 삭제하고 관련 계약 문서·`THIRD_PARTY_NOTICES.md`를 정리
- 사이드패널 Playground 탭(모드)을 제거하고 메시지 스키마·plain-controls 카탈로그·Edit 컨텍스트·프롬프트 생성 경로를 그에 맞춰 축소
- lint·format 실패를 해소(intent 문서 줄번호 참조를 `§` 표기로 치환, 테스트 파일 포맷 정리)

## [0.1.140] - 2026-12-10

### Changed

- INT-20261210-003123(3D 레이어 시각·정보 패널)과 INT-20261209-152129(runtime-file 비동기화)를 done 전이하고 result.md를 추가했습니다.

## [0.1.138] - 2026-12-10

### Added

- 3D 레이어 별도 창에 React 컴포넌트 트리 패널(`ComponentTreePanel`)과 props/computed style 패널(`NodePropsPanel`) 추가
- 선택 노드 1건 온디맨드 props·computed style 조회 프로토콜(`NODE_PROPS_REQUEST`/`NODE_PROPS_RESULT`, 3초 타임아웃) 및 MAIN world 수집기
- 3영역 반응형 레이아웃 밴드 판정(`pane-layout`)과 창 폭 관측 훅(`use-window-width`)

### Changed

- 3D 스테이지 배경을 `#0f172a` → `#f8fafc`로, 층 판을 흰색+`1px solid #e2e8f0`+그림자로 변경해 라이트 배경에서도 층 구분 확보
- 기본 시각값 조정: `explodeGap 24 → 40`, 비선택 층 spotlight 불투명도 `0.2 → 0.55`
- 컨트롤을 스테이지 위 오버레이에서 하단 바(Separation·Layer depth·Labels·줌%·조작 힌트)로 이동
- 트리 선택이 스테이지 가시 집합과 동일한 필터를 사용하도록 정합화(숨김 수 안내 포함)

### Fixed

- 480×360 최소 창에서 하단 바가 스테이지에 가려지던 겹침(스테이지 `minHeight` 밴드별 조정)
- props·스타일 값에 제어문자·Bidi·Zero-Width 문자가 유입되던 문제(공유 정제 함수 적용)

## [0.1.137] - 2026-12-10

### Changed

- daemon: `runtime-file.ts` 영속 쓰기·읽기·삭제를 `fs/promises` 기반 비동기로 전환(원자적 쓰기 순서·0600/0700 권한 유지), `SYNC_FS_ALLOWLIST` 7→6건 축소
- daemon: 페어링 토큰 생성(`loadOrCreatePairingToken`) 비동기화
- daemon: `project-roots.json` 저장을 직렬화 큐로 처리(최종 메모리 상태 기준 last-write-wins), DELETE 라우트가 저장 완료를 대기

## [0.1.135] - 2026-12-10

### Changed

- docs: INT-20261209-162739 done 전이 — result.md 작성·INDEX 갱신

## [0.1.134] - 2026-12-10

### Changed

- test: SidePanel 슬라이더·세그먼트 미리보기 브라우저 실측 E2E 추가

## [0.1.133] - 2026-12-10

### Changed

- intent: INT-20261209-165954 done 전이 — spec/plan `경로:라인` 참조 87건 정합화, T-01~T-05 완료

### Fixed

- 3D 레이어 별도 창을 다른 모니터로 옮긴 뒤 재오픈하면 SidePanel 기준 workArea 로 좌표가 클램핑되어 원래 모니터로 복원되지 않던 문제 수정 — 저장 bounds 를 `windows.create` 에 그대로 전달하고 생성 후 `windows.get` 대조로 브라우저가 창을 옮긴 경우에만 보정(신규 권한 0, 4필드 단일 저장 경로 유지) (INT-20261209-165954)

## [0.1.131] - 2026-12-10

### Added

- description 호출 시점·예시 입력 마커 검사 테스트(FR-09)
- intent 문서: INT-20261210-003123(3D 레이어 뷰 시각·정보 패널 재설계) 등록, INT-20261210-003124 취소(003123으로 병합)

### Changed

- MCP 도구 5종(list_pending_changes·mark_changes_applied·get_screenshot·release_changes·renew_changes) description 첫 문장을 호출 시점으로 시작하고 정적 예시 입력(Example input) 추가 — D-06 보안 문구·claimToken·409 안내 원문 유지 (INT-20261208-211543)

## [0.1.129] - 2026-12-10

### Added

- 3D 레이어 뷰 노드별 텍스처 소스(복제 평면 > 스크린샷 크롭 > 외곽선)와 스크린샷 크롭 유틸·훅
- 텍스처 원인 배지: 캡처 오류 5코드 + 복제 fallback 4사유, "일부 레이어" 문구, plane 단위 budget-exceeded 배지
- 별도 창 컨트롤·인스펙터 접기 토글과 접힘 상태 스테이지 드래그 회전·Shift 팬·휠 줌
- 별도 창 포커스 캡처 진단 E2E(layer-3d-capture-focus)와 레이아웃·텍스처 E2E 단언

### Changed

- 3D 스테이지가 창 주 영역을 차지하도록 레이아웃 재설계(최소 높이 340px 고정 제거, 1120×760에서 높이 약 94%)
- 캡처 오류 원문 요약(detail) 전파, 캡처 600ms 직렬화·3초 응답 타임아웃, 텍스처 확보 시 이전 오류 배지 해제

### Fixed

- 복제 iframe이 첫 로드 전 재설정되어 0×0으로 고정되던 문제로 3D 뷰에 외곽선·라벨만 보이던 버그

## [0.1.124] - 2026-12-09

### Changed

- 3D 레이어 뷰를 별도 창 전용으로 전환: SidePanel 3D 영역에는 [3D 뷰 열기]/[창으로 이동] 버튼만 남김, 창 포커스 실패 시 새로 열기 폴백 (INT-20261209-165952)
- ViewerContainerModeSchema를 'sidepanel'·'window' 2값으로 축소(공유 계약 §6.1.7, 'overlay' 제거)
- 별도 창 열림 상태 추적을 STATUS 브로드캐스트와 마운트·탭 전환 조회로 단순화(focus/visibility 재조회 제거)
- e2e 3D 검증(layer-3d-planes·hover-portal·cdp-perf-guard)을 별도 창 대상으로 재작성

### Removed

- 3D Overlay 모드(페이지 위 3D 오버레이 표시와 동기화, 관련 메시지·파서·라우팅)
- SidePanel 내 3D 렌더링(장면·카메라 컨트롤·인스펙터·"별도 창에서 표시 중" 플레이스홀더)

## [0.1.122] - 2026-12-09

### Added

- feat(extension): Playground 후속 — computed 그룹 스코프 매핑·RangeInput 공통화

## [0.1.121] - 2026-12-09

### Added

- 3D 레이어 뷰 별도 데스크탑 창 모드: SidePanel에서 3D 뷰를 별도 popup 창으로 열기, 재클릭 시 기존 창 포커스, 창 위치·크기 저장·복원(화면 경계 보정) (INT-20261206-005147)
- 별도 창 상태 안내 배너(대상 탭 닫힘·이동·비활성·activeTab 권한 만료)와 원본 탭 Pick 시 별도 창 재캡처
- 후속 intent 등록: 3D 뷰 별도 창 전용화, 실제 화면 층 쌓기 재설계, 다중 모니터 위치 복원

### Changed

- ViewerContainerModeSchema에 'window' 추가(공유 계약 §6.1.7)
- Background 메시지 라우팅에 sender.id·popup URL 바인딩 tabId 검증, 캡처 전 대상 탭 활성 확인 추가
- SidePanel 탭 전환 감지를 SidePanel 호스트 창 기준으로 한정
- verify-manifest가 권한 정확히 4개(sidePanel, activeTab, debugger, storage)를 검사

## [0.1.115] - 2026-12-09

### Added

- feat(extension): SidePanel Playground 모드 — 화면 단위 컨트롤로 자연어 구현 프롬프트 생성

## [0.1.111] - 2026-12-09

### Added

- SidePanel 인라인 슬라이더(`ValueSlider`)·키워드 세그먼트(`KeywordSegment`) 컨트롤 — 숫자 선언은 range 슬라이더, 키워드 선언(display·flex-direction·align-items·justify-content·text-align)은 버튼 그룹으로 조작
- `lib/diff/keyword-options.ts`(5속성 키워드 선택지 `as const`)·`lib/diff/slider-range.ts`(단위별 범위·margin 음수 허용·현재값 포함 확장)
- 테스트 헬퍼 `lib/testing/raf.ts`(수동 rAF 큐 스텁)

### Changed

- `DeclarationRow` 행을 `flex-wrap`으로 확장하고 텍스트 입력·UnitSelect와 같은 행에 슬라이더·세그먼트를 인라인 배치(양방향 동기화)
- `EditPanel` 행 key를 `changeId:property` 복합 키로 변경 — 초안 전환 시 대기 rAF 콜백 취소

### Fixed

- 슬라이더 드래그 중 PREVIEW_SET 폭주 — rAF 1프레임 1회 합치기(마지막 값 보존, 언마운트·단위 변경 시 취소)

## [0.1.108] - 2026-12-09

### Changed

- daemon: 요청 경로의 남은 동기 파일 I/O(fs-deps·manual-bindings·os-adapters·project-roots)를 비동기로 전환
- daemon: 경로 판정 강화 — `..` 세그먼트·realpath·NUL 문자 처리 보강(path-candidates·bundler-path-normalizer·isolation filter·change-pipeline)
- extension: 중복 헬퍼 통합(fiber 헬퍼·타입 가드·utf8ByteLength·{tabId} 파서·preview 선택자), fireAndForget 도입, edit reducer 액션당 1회 계산, hover 체인 rect 지연 측정, fiber 루트 탐색 메모, 미사용 export 삭제
- daemon: code-anchor-verifier 후보 파일 스캔 병렬화 및 따옴표 매핑 공통화
- e2e: 중복 헬퍼 제거 및 shared 상수 사용

### Fixed

- daemon: changes 성능 가드 테스트의 표본 수·분위수 판정을 보강해 flaky 실패 완화

## [0.1.98] - 2026-12-08

### Added

- 툴바 아이콘 클릭 시 사이드패널 열기(manifest `action` 선언, `sidePanel.setPanelBehavior` 적용 헬퍼 및 단위 테스트)
- e2e `style-request.spec.ts` 신규, `domirror-gaps` 중복·부분 중복 판정 시나리오 추가

### Changed

- e2e 정책 오라클이 MCP 뷰(`userDesiredVisualResult`) 입력을 지원하고 rawCss 단독 변경을 #6 그룹에서 제외
- INT-20261204-014558 active 전이, intent 인덱스·관측 로그·공통 자산 카탈로그 갱신, `AGENTS.md` §1 검증 명령 섹션 제거

## [0.1.92] - 2026-12-08

### Added

- 보안 Property-based 퍼징 테스트 4종(`isWithinRoot`·`normalizeBundlerPath`·`sanitizeStyleRequest`·복제 DOM allowlist 정제) — `fast-check` 도입, 대상당 1,000건·고정 시드
- 정적 보안 가드 3종(`pnpm lint`): 데몬 요청 경로 동기 fs 호출 금지, 프로덕션 `innerHTML`/`outerHTML` 금지, 토큰·페어링 코드 비상수 시간 비교 금지
- 가드 자체 회귀 테스트 15건을 `lint:invariants` 체인에 자동 포함
- 데몬 이벤트 루프 지연 p99 가드 및 Playwright CDP `Performance.getMetrics` 2단계 성능 계측(경고 모드 → 차단 모드)

### Changed

- `pnpm lint`가 가드 단위 테스트를 선행 실행하도록 파이프라인 변경

### Fixed

- 토큰 비교 가드에서 같은 줄에 `tokensEqual(` 문자열이 있으면 직접 비교가 면제되던 우회 차단

## [0.1.88] - 2026-12-08

### Changed

- 3D 레이어 뷰 휠 확대·축소 시 iframe srcdoc 재생성을 매 이벤트가 아닌 150ms 유휴 후 1회로 디바운스(깜빡임·재파싱 비용 감소)
- CSS 변수 수집 시 `--*` 선언이 없는 규칙은 선택자 매칭을 생략
- extension `isRecord`·`isOwnInjectedSheet`·`sheetsOf`, daemon `escapeRegExp`, e2e `isInsideRoot` 중복 정의를 단일 모듈로 통합
- `ChromeSidePanelApi`에 `setPanelBehavior` 타입 추가, mcp-server `DaemonListPendingResult`를 shared `ClaimResponse`에서 파생

### Removed

- 미사용 코드 제거: `fake-chrome.ts`, `createTabsActivity`, `resolveViewerContainer`, `MCP_SERVER_PACKAGE_NAME`, e2e `artifactsDir`

## [0.1.81] - 2026-12-08

### Added

- 데몬 `POST /changes/renew` 엔드포인트와 MCP `renew_changes` 도구 추가(도구 5종) — 장기 작업 중 claim 연장(heartbeat)
- claim 응답에 32바이트 hex `claimToken` 발급, `list_pending_changes({ claim: true })` 결과에 `claimToken`·`claimedAt` 포함
- shared 계약: `CLAIM_TOKEN_BYTES`, `RenewRequestSchema`·`RenewResponseSchema`·`RenewChangesArgsSchema`·`ClaimTokenMismatchErrorSchema`

### Changed

- `POST /changes/applied`·`/changes/release`·`/changes/renew`: claimed 항목은 `claimToken` 상수 시간 검증, 불일치·누락 시 `409 claim-token-mismatch`로 요청 전체 원자적 거부(Extension 강제 해제·pending 직접 처리는 토큰 불요)
- claimed 상태 이탈 시 `claimToken` 즉시 폐기, 재선점 시 새 토큰 발급
- core-contract spec §6, README MCP/HTTP 표, E2E 하네스를 신규 계약으로 동기화

## [0.1.78] - 2026-12-08

### Added

- E2E `symlink.spec.ts` confidence 단언 실패 시 실제 verification 응답(confidence·reason·candidateFiles 등)을 실패 메시지에 출력하는 테스트 전용 진단 계측을 추가했습니다.

### Changed

- E2E flaky 후속 3건(`isolation` resolvedFile, `symlink` confidence ambiguous, `daemon-429-notices` hover 대기)을 공유 관측 캠페인으로 통합해 monorepo 단독 5회 + 전체 스위트 5회 연속 관측 결과와 사전 기록을 각 intent의 `observation-log.md`에 기록했습니다.
- `INT-20261208-125714` plan Step 1에 사용자 승인 공유 관측 캠페인을 정상/승인된 E2E 실행으로 간주하는 근거를 보강했습니다.
- 제품 코드(`packages/*`)·E2E 설정·retry/timeout 변경은 없습니다. 관측 기간 대상 3종 재발은 0건이며 원인은 미분류로 유지했습니다.

## [0.1.76] - 2026-12-08

### Changed

- E2E 최신성 preflight의 stale 안내 문구를 `(built <시각>)`에서 `— built at <시각> (local)`로 변경해 Playwright 출력에서 스택 프레임으로 오인되던 표기를 제거

## [0.1.72] - 2026-12-08

### Changed

- 완료 intent 문서 표기 정리: INT-20261206-190003 spec §6.2·§6.3·§6.6 초안 라벨 확정화, plan §3·§5 완료 상태 반영, INT-20261208-014828 `Intent updated_at` 정렬.

## [0.1.71] - 2026-12-08

### Changed

- INT-20261206-190003(definitionLocation 경로 표기 통일) 완료 전이: `result.md` 추가, 태스크 T-01~T-06 완료 처리, `INDEX.md` 상태 갱신.

## [0.1.70] - 2026-12-08

### Changed

- `POST /changes` 파이프라인의 `componentChain[].definitionLocation.file`을 `projectRoot` 기준 `/`-구분자 상대경로로 저장하도록 통일(`reactTarget.location.file`과 동일 기준, `rawFile` 미부착).
- MCP 조회(`GET /changes/pending`·`POST /changes/claim`) 응답 사본에서 `reactTarget.location.file`·`componentChain[].location.file`·`definitionLocation.file`·`verification.resolvedRelativeFile`을 `workspaceRoot` 기준 상대경로로 재계산(스토어 원본 불변).

### Fixed

- `rawFile`·`verification.candidateFiles`·`definitionLocation` 등 보조 경로 필드의 `..` 탈출·symlink realpath 탈출 경계를 지정/생략/교차확정 3모드에서 일관되게 strip하도록 보강.
- 공유 계약 문서(`INT-20261204-014556` spec §6.1.1·§6.1.2·§6.6.5·§6.6.6)에 저장/노출 기준을 명문화.

## [0.1.68] - 2026-12-08

### Changed

- flaky E2E 원인 조사 intent 명세와 실행 계획 보강

## [0.1.67] - 2026-12-08

### Fixed

- overlay Pick 시 hover 반영 전 클릭하면 이전 위치 요소가 선택되던 레이스 수정

## [0.1.66] - 2026-12-08

### Changed

- INT-20261207-213140 token-batch E2E flaky 관측 종료(전체 스위트 5회 연속 통과, 미재현) 및 done 전이(result.md)
- E2E 간헐 실패 후속 intent 3건 등록(INT-20261208-125714 isolation·125715 symlink·125716 daemon-429-notices hover) 및 INDEX 갱신

## [0.1.65] - 2026-12-08

### Fixed

- E2E `driver.resolution.spec.ts`의 next-webpack stale 기대 실패 표식(`test.fail`·`x14` annotation) 제거 — ① F-1 구현 이후 일반 단언으로 통과 확인(core 21 passed, 전체 36 passed), `e2e/README.md`·`e2e/cross-os-matrix.md` X-14 서술을 해소 상태로 정정 (INT-20261208-014828)

## [0.1.63] - 2026-12-08

### Changed

- INT-20261208-014827(overlay pick stale hover 좌표 레이스) 미해결 질문 확정 및 spec·plan 작성

## [0.1.62] - 2026-12-08

### Changed

- INT-20261207-213138 완료 기록(result.md) 및 후속 intent 2건 등록(INT-20261208-014827 overlay pick stale hover 좌표 레이스, INT-20261208-014828 driver.resolution stale test.fail 제거)

## [0.1.61] - 2026-12-08

### Fixed

- E2E 하네스 `pickFromSidePanel`이 클릭 전 대상 hover·overlay 하이라이트 정렬을 대기하도록 수정해 hover-portal pick flake(stale 커서 좌표 pick) 해소 (INT-20261207-213138)

## [0.1.60] - 2026-12-08

### Changed

- INT-20261207-213139 완료 기록(result.md): baseline 전용 E2E 3건 재측정으로 "혼합 빌드 산출물" 가설 검증, 후속 아이디어 2건 INBOX 등록

## [0.1.59] - 2026-12-08

### Added

- E2E globalSetup에 빌드 산출물 최신성 preflight 추가: shared·daemon·mcp-server·extension 산출물이 빌드 입력보다 오래되면 그룹별 빌드 명령을 안내하며 실패(자동 빌드 없음, `CSSPICKER_E2E_EXTENSION_PATH` 지정 시 extension 검사 생략)
- `e2e/README.md`에 최신성 preflight 동작과 baseline 재측정 절차(분리 worktree·신규 빌드·mtime 기록) 추가

## [0.1.57] - 2026-12-08

### Changed

- INT-20261206-190005 완료 기록(result.md) 및 intent 인덱스 갱신

## [0.1.56] - 2026-12-07

### Added

- Next.js Webpack 개발 빌드의 인라인 eval 소스맵을 로컬 `.next/dev`·`.next` 청크에서 찾아 원본 파일·라인으로 자동 역매핑(루프백 요청 한정)
- RSC 서버 프레임(`about://React/Server/…`, Webpack `(rsc)`·Turbopack `.next` 서버 청크) 원본 좌표 역매핑
- 확장: 클라이언트 사용자 프레임이 없을 때 RSC 서버 사용자 프레임으로 폴백

### Changed

- 로컬 `.next` 탐색에 projectRoot 경로 탈출·symlink 차단, 요청 단위 스캔 예산·순환 방지·실패 캐시 적용
- RSC `debugInfo` 프레임 역매핑 실패 시 `sourcemap-unresolved` 경고 유지

## [0.1.55] - 2026-12-07

### Changed

- INT-20261207-165904 결과 문서(`result.md`) 작성 및 `done` 전이, spec 줄번호 참조(r4)·계약 서술 정정

### Fixed

- E2E `domirror-gaps` E-9: 루트 밖 항목이 `workspaceRoot` 유무와 무관하게 응답·선점에서 제외되는 계약(§6.6.5-1/-3·AC-4)에 맞춰 단언을 반전하고 모순 주석 정정
- E2E `hover-portal`: SidePanel↔content 직접 통신(D-11) 전환으로 SW 중계가 생략되는 경로에 맞춰 3D 스테이지 DOM 대기 + SW 경유 `CAPTURE_3D_SNAPSHOT` 명시 요청 추가

## [0.1.54] - 2026-12-07

### Changed

- INT-20261206-130548 완료 기록(result.md)과 INDEX 갱신

## [0.1.53] - 2026-12-07

### Added

- 데몬 요청 경로 부하 방어: 파일 내용·앵커 결과 LRU 캐시와 Single-flight, 전역 in-flight 제한, `429`(queue-full/concurrency-limit) 응답과 `Retry-After` 헤더
- `@csspicker/shared` 입력 상한 상수·Zod 스키마(`items 100`, `changes 100`, `note/rawCss 64KB`, pending 큐 1000)와 `TooManyRequestsErrorSchema`
- `ws-hub` 연결 상한(32)·송신 버퍼 백프레셔·`ping/pong` 하트비트, `pair-code` 타이밍 안전 비교·연속 5회 실패 폐기
- 사이드패널 429 안내 E2E 회귀 테스트와 부하 재현 테스트(개선 전후 수치 기록)

### Changed

- 요청 경로 fs 연산을 `fs/promises` 기반 비동기로 전환(경로·루트·앵커·파이프라인·격리 필터)
- `path-candidates` 워크스페이스 스캔 엔트리(256)·깊이(1) 상한, `QueueItemRow` 10분 TTL 안내 문구 정합
- extension·mcp-server가 `429`를 전용 과부하/큐 초과 상태로 분리 처리(자동 재시도 없이 로컬 draft 유지)

### Fixed

- 대량 전송·잦은 폴링 시 이벤트 루프 차단과 동일 파일 동시 요청 캐시 스탬피드 방지

## [0.1.52] - 2026-12-07

### Changed

- docs: INT-20261206-185955 완료(result.md) 및 INDEX 갱신

## [0.1.51] - 2026-12-07

### Changed

- 사이드패널 적용 범위 선택·영향 인스턴스 안내·건너뜀 사유 라벨을 CSS 비전문가용 쉬운 말로 개편 (`ScopeSelector`·`InstanceImpactBadge`·`StatusBadge`·`QueueItemRow`·`edit-store/selectors`)하고 `SCOPE_LABELS` 공유 상수 추가
- 범위·함께 바뀌는 요소·전송 차단 사유·skip 사유 표시 문구에 맞춰 extension 단위 테스트 단언 갱신 및 AC-1 문구 단언 보강

## [0.1.49] - 2026-12-07

### Changed

- `INT-20261207-165903` 완료 처리: `result.md` 생성·구현/검증 결과 기록, intent `active` → `done` 전이 및 `INDEX.md` 재작성

## [0.1.48] - 2026-12-07

### Added

- shared/daemon/extension 회귀 테스트: 비가시 문자 단독·범위 경계·visible text 혼합 입력과 daemon 400 거부/정제 저장 검증 추가

### Changed

- `styleRequest` 정제 집합 확장: 비가시 채움·블랭크(`U+034F`·`U+115F`·`U+2800`·`U+3164`·`U+FFA0`), Interlinear anchor(`U+FFF9`), Unicode variation selector(`U+FE00–U+FE0F`·`U+E0100–U+E01EF`) 제거 — 비가시 문자만으로 된 요청은 미입력(`undefined`)으로 정규화
- 공유 계약 문서(`014556` §6.1.6)·`005538` NFR-5/AC-1·§6 D-S2 스니펫을 확장 집합과 동기화

## [0.1.47] - 2026-12-07

### Changed

- `INT-20261206-190001` 완료 spec의 빌드 출력 경로·검증 서술을 현행 파이프라인(`outDir: 'output'`, `output/chrome-mv3` 검증, 구버전 `output/` 가드 부재) 기준으로 정정하고 `## 개정 이력` 1줄 추가
- `INT-20261207-165902` intent를 `planned` → `active`로 전이하고 `docs/intent/INDEX.md` 재작성

## [0.1.46] - 2026-12-07

### Added

- 후속 intent 3건 spec/plan 작성 (빌드 출력 경로 AC 개정·styleRequest 비가시 문자 정제·E2E flaky 추적)

## [0.1.45] - 2026-12-07

### Changed

- docs: 후속 intent 3건 등록 및 INDEX 재작성

## [0.1.44] - 2026-12-07

### Changed

- docs: INT-20261206-185956 완료 전이 및 INDEX 재작성

## [0.1.43] - 2026-12-07

### Changed

- 편집 패널을 자연어 스타일 요청 중심으로 재배치하고 CSS 속성 편집을 기본 접힘 고급 옵션(AdvancedOptions)으로 분리
- 메모 입력을 참고 메모(지시 비해석 안내) 보조 입력으로 정리
- 저장소 포맷·문서 줄번호 참조 일괄 정리, core-contract §6.5 반환 타입 문구 정정

## [0.1.42] - 2026-12-07

### Added

- 편집 패널에 자연어 스타일 변경 요청 입력란(`StyleRequestInput`) 추가 — 속성 변경·Raw CSS 없이 스타일 요청만으로 pending 전송 가능 (INT-20261206-005538)
- `PendingChange.styleRequest` 필드, `STYLE_REQUEST_MAX_LENGTH`(500), `sanitizeStyleRequest`/`normalizeStyleRequest` 정제 함수
- MCP `list_pending_changes` 결과에 `userDesiredVisualResult{label,text}` 라벨 필드 노출 및 해석 경계 description

### Changed

- 변경 최소 1건 불변식에 styleRequest 포함(메모 단독은 계속 차단), 데몬 저장 전 정제 적용
- 큐 항목 요약에 스타일 요청 표시
- 확장 빌드 출력 경로 `.output` → `output`

## [0.1.41] - 2026-12-07

### Added

- 3D 레이어 뷰에 react-anatomy 스타일의 실제 컴포넌트 복제 DOM 평면 렌더를 도입했습니다(`dom-clone-snapshot.ts`, `dom-sanitizer.ts`, `stage-srcdoc.ts`).
- 단일 `sandbox=""` iframe Stage + 동적 단일 origin `<meta CSP>`(`img-src <targetOrigin> data:`, `font-src 'none'`), allowlist 정제(`srcset`/`<picture><source>`/`<link>`/SVG `<image href>`/`xlink:href`/CSS `image-set`·`cross-fade`·주석 차단), 민감정보 마스킹 및 `referrerpolicy`/`crossorigin` 격리를 구현했습니다.
- SidePanel·Overlay 양쪽에 드래그 중 LOD, 카메라 단축키(`F`/더블클릭 Subtree Focus, `0` 뷰 리셋, `Front` 정면 전환, 입력 필드 포커스 가드), Overlay CSP `frame-src` 차단 폴백을 추가했습니다.
- 확장↔콘텐츠 스크립트 직접 통신(`DIRECT_CAPTURE_3D_CLONE` + 1MB 초과 시 256KB Port 청킹)과 복제 성공 시 `captureVisibleTab` 미호출 quota 정책을 추가했습니다.
- `LayerSelection` `'snapshot-node'` 비좌표 바인딩과 `SNAPSHOT_NODE_EVICTED`/`SNAPSHOT_NODE_UNMOUNTED` 재수집 폴백을 통합해 3D 층 편집 시 중심 좌표 재 hit-test 오적중을 제거했습니다.
- `THIRD_PARTY_NOTICES.md`에 `charpeni/react-anatomy`(MIT) 고지를 추가하고 `e2e/tests/ui/layer-3d-planes.spec.ts` E2E 테스트를 신설했습니다.

### Fixed

- SidePanel(`Scene3DStage.tsx`)과 Overlay(`overlay-stage.ts`)에서 배경 스크린샷 층을 `scene-root` 내부 `z=0`으로 이동해 카메라 회전·줌·팬과 동기화했습니다.

## [0.1.40] - 2026-12-07

### Added

- Pick 모드 중 `Alt+휠` 및 `↑`/`↓` 키로 겹친 DOM 층을 순환 선택하는 기능과 DOM 라벨(`tag#id.cls W×H`)·캐시된 컴포넌트명 병기 표시 추가 (`INT-20261206-011009`)
- Pick 중 우클릭(contextmenu)으로 오버레이 Shadow DOM 내부에 "이 지점의 층 목록" 팝업을 열고 hover 미리보기 및 클릭 확정(`source: 'stack'`)하는 기능 추가
- 확정 전달 층 식별자(`LayerSelection`: `'chain'`/`'stack'`, 향후 `'snapshot-node'` 확장 가능)·`pickId` 바인딩 및 MAIN·ISOLATED 양측 LRU 20 상한 도입
- Breadcrumb 층 클릭 시 MAIN이 반환한 `EditContextResult.rect`로 2D 하이라이트를 이동하는 기능 추가(뷰포트 밖·0크기 시 생략)
- 6단 중첩 fixture 섹션 및 Playwright E2E(`e2e/tests/ui/layer-cycling.spec.ts`) 추가

### Changed

- 오버레이 hover `pointermove` 처리를 단일 `requestAnimationFrame` 코얼레싱 루프로 통합하고 4px 이동 임계·`scroll`/`resize` 캐시 무효화 및 `wheel {passive:false}` Pick 모드 한정 부착 적용 (`INT-20261206-185958`, `INT-20261206-011009`)

### Fixed

- `event.isTrusted` 일괄 검증, MAIN 층 목록 파서 크기 상한(64항목·128자)·`textContent` 전용 삽입, 만료/미보유 `pickId` `PICK_EXPIRED` 거부로 보안 및 층 보존 정확성 강화

## [0.1.39] - 2026-12-07

### Changed

- Extension 페어링 토큰 저장소를 `chrome.storage.local`에서 `chrome.storage.session`으로 전환하고, Service Worker 기동 시 `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`를 명시 호출해 content script 접근을 차단 (`INT-20261206-185957`)
- 업그레이드 사용자의 기존 `chrome.storage.local` 잔류 평문 페어링 키를 Service Worker 기동 시 best-effort로 1회 정리하는 `hardenPairingStorage` 헬퍼 및 단위 테스트 추가
- 코어 E2E 하네스(`e2e/fixtures/stack.ts`, `e2e/tests/ui/pairing.spec.ts`, `e2e/support/chrome-globals.d.ts`)를 `chrome.storage.session` 기준으로 동기화

## [0.1.38] - 2026-12-07

### Fixed

- `packages/extension/lib/edit-store/effects.ts`: `change:applied`·`change:skipped` WebSocket 이벤트 수신 시 `reducer.ts`와 동일한 `tabId` 필터 대조(`matches` + `findMatching` 전체 순회)를 적용해 다중 탭 환경에서 타 탭 이벤트로 프리뷰가 오제거되거나 동일 ID 다중 탭 프리뷰가 누락되는 불일치 해소 (`INT-20261206-190004`)
- `packages/extension/lib/edit-store/effects.test.ts`: `change:applied`·`change:skipped` 다중 탭 격리, 동일 ID 공존, `tabId: undefined` 전 탭 제거, `changeId` 폴백 및 빈/미존재 페이로드 단위 테스트 5건 추가

## [0.1.37] - 2026-12-07

### Added

- `scripts/verify-docs.mjs` 규칙 5 순수 헬퍼(`normalizePath`, `normalizeEndpoint`, `extractRegisteredEndpoints`, `findEndpointViolations`) named export 및 CLI 직접 실행 진입 가드 적용
- `scripts/verify-docs.test.mjs` Node 내장 `node:test` 기반 메서드 불일치 회귀 테스트 5건 추가

### Fixed

- `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`)가 `/path`가 아닌 `METHOD /path` 단위로 비교하도록 보강해 동일 경로의 HTTP 메서드 불일치를 검출

## [0.1.36] - 2026-12-06

### Changed

- `packages/extension/scripts/verify-manifest.mjs`에 구버전 `output/` 미존재 검증 및 빌드된 `sidepanel-*.css` 필수 Tailwind v4 유틸리티(`.min-w-0`, `overflow-wrap:anywhere`) 회귀 가드와 단위 테스트(`verify-manifest.test.mjs`) 추가

### Fixed

- 커밋된 구버전 `packages/extension/output/chrome-mv3/` 빌드 산출물 8개 파일 제거로 `oxlint` 2,494건 경고 해소

## [0.1.34] - 2026-12-06

### Changed

- `docs/intent/` 계획 문서 정합성 일괄 갱신: `INT-20261206-130548` G1 확정(현행 유지 + TTL, D-04), 스테일 `spec.md`·`plan.md` 7건 동기화, 문서 내 줄번호 참조(`파일.md:NN`) 21건 섹션·결정 번호로 정리, 신규 intent 11건(`INT-20261206-185955`~`190005`) 승격 및 `INDEX.md` 재작성 (`verify-docs.mjs` 전 규칙 통과)

## [0.1.33] - 2026-12-06

### Changed

- INT-20261206-011544 intent를 done으로 전이(result.md 생성)하고 docs/intent/INDEX.md를 갱신했습니다.

## [0.1.32] - 2026-12-06

### Added

- Extension 사이드패널 `QueueItemRow`에 `verification.reason === 'path-outside-project-root'` 차단 항목 안내(`"루트 밖 경로 — MCP 전달 차단됨(Undo로 정리)"`) 표시 및 `edit-store` `verification` 전달 배선을 추가했습니다.

### Fixed

- 페이지 유래 절대경로 힌트로 데몬 `projectRoot`를 상위 루트로 조작할 수 있는 경로 위조 취약점을 방어하고, 포트 리스닝 프로세스 `cwd` 기준 루트 내부 힌트만 이중 검증 후 채택하도록 우선순위를 재정렬했습니다.
- 격리 필터의 상위 루트 포함 규칙을 제거하고 루트 밖 경로 항목의 MCP 응답·선점 노출을 차단했으며, 정상 항목의 보조 필드(`rawFile`·`componentChain[].location`·`definitionLocation`·`candidateFiles`)에 섞인 루트 밖 절대경로는 원본 스토어를 유지한 채 사본에서 제거(strip/redact)하도록 보강했습니다.
- Windows/macOS 대소문자 비구분 파일시스템, SMB/WSL UNC, `/mnt/<drive>`, 빈 문자열·공백·퇴화 UNC 경계에서 `isWithinRoot` 오판을 방지하도록 정규화를 강화했습니다.

## [0.1.31] - 2026-12-06

### Changed

- `INT-20261206-005537` 완료 전이(`done`) 및 `docs/intent/` 계획·아이디어 문서 정리

### Fixed

- 사이드패널 `QueueItemRow`·`EditPanel`·`ScopeSelector`의 긴 소스 경로/셀렉터에 `[overflow-wrap:anywhere]` 및 `min-w-0`을 적용해 가로 넘침 방지 및 회귀 테스트 추가

## [0.1.29] - 2026-12-05

### Added

- feat: Fixture 4종·Playwright E2E 하네스·z_skill_csspicker 인계 기반 구축

## [0.1.28] - 2026-12-05

### Added

- Extension UI·편집 계층: SidePanel 2D Pick·Breadcrumb(`componentChain`)·`scope` 선택·Shadow DOM Overlay 하이라이트
- 프리뷰 엔진: 단일 Unlayered `<style id="__csspicker_preview__">` + `Map<changeId,{cssRule,enabled}>` 재직렬화, 선언 단위 `!important`, A1 유령 프리뷰 해제(`change:applied`/`change:skipped`/`sync:resolved`)
- A2 컨텍스트(`viewportWidth`·`colorScheme`·`pseudoState`) + `:hover` 고정(`stylesheet-clone` 기본, `chrome-debugger` 옵션·폴백)
- A3 Portal Fiber 경계(`portalGroupId`)·Breadcrumb Portal 배지, A4 `:root` CSS 변수·`matchedToken` 토큰 힌트
- A6 배치 편집(On/Off·개별 Undo·`claimed` 강제 해제 확인·전체 Reset·묶음 전송·`clientChangeId` 재키잉·`tabId` 격리)
- 편집 Diff(변경 속성만)·`px/rem/%/auto` 단위·Raw CSS(E-08 경계)·메모·`instanceCount` 영향 배지·전송 전 확인 체크
- 3D 레이어 뷰: Subtree Focus 스냅샷·WrapperCluster·CSS 3D Scene·카메라 프리셋·Billboard·`captureVisibleTab` 베이스·Overlay 확대·3D 선택→동일 편집 큐
- SPA 네비게이션 프리뷰 초기화(`PREVIEW_CLEAR`·`TAB_NAVIGATED`)·Pick 상태 동기화 등 ② 메시지 타입

### Changed

- `packages/extension` 엔트리(content/main-world/background)에 ② 기능 모듈을 최소 마운트하고 ① 코어 계약은 재정의하지 않음
- 공유 계약은 `@csspicker/shared`에서만 소비(zod 스키마 재사용 + 수기 타입가드)

### Fixed

- 늦은 `PICK_RESULT`/`EDIT_CONTEXT_RESULT`로 이전 라우트 draft가 생성되는 문제(활성 탭·Pick 차단)
- `PREVIEW_REKEY` 시 규칙 셀렉터 미갱신·다중 초안 mount 토큰 소실
- invalid rawCss/`changes[].after`의 프리뷰 규칙 탈출 차단
- hover 해제 후 UI가 다시 ON으로 표시되는 문제·네비게이션 탭 격리·비-React Pick 편집 불가 안내

## [0.1.10] - 2026-12-05

### Changed

- `INT-20261204-120552`(통합 Spec 동기화·보안/계약 보완·역매핑 스파이크)를 `done`으로 전이 — `result.md`(5개 필수 섹션)·T-01~T-08 8/8·`INDEX.md` 재작성(planned 2 / done 2 / cancel 1)
- 120552 이동에 따른 스테일 경로를 `done/`으로 치환(014556·cancel 문서 포함), `verify-docs --include-done` Exit 0

## [0.1.9] - 2026-12-05

### Added

- `scripts/verify-invariants.mjs`(process.cwd 금지·shared 스키마 재선언 검출)와 `scripts/verify-docs.mjs`(문서 `updated_at`·금지 패턴·xref·줄번호 참조·엔드포인트·초안 수 검사) 추가, `pnpm lint` 체인 편입
- T-07 6매트릭스 역매핑 스파이크 리포트(`spike-report.md`)와 실측 fixture 테스트

### Changed

- `.oxlintrc.json`에 `no-restricted-imports` overrides 4종(shared zod-only·역방향 의존·extension Node 내장 모듈) 추가, `format`/`format:check`가 `scripts` 포함
- `sourcemap-resolver`가 Turbopack index map(`sections` → `FlattenMap`)과 webpack eval 인라인 base64 맵을 처리
- `bundler-path-normalizer`가 `about://React/Server/`·방어적 `rsc://` 래퍼를 2단까지 제거하고 `.next/` 번들 산출물을 차단
- `debug-stack-parser`가 RSC 서버 프레임(`about://`·`rsc://`)을 사용자 프레임에서 제외
- 014556·014557·014558·120552 문서 `updated_at` 동기 및 §3.1 현황·§6.6.2 실측 확정

### Fixed

- Next Webpack `webpack-internal://`·RSC `about://` 프레임이 경고 없이 통과하던 문제를 `sourcemap-unresolved` 경고·경로 정규화로 수정
- 문서 검사 allowlist를 ID 단위로 통일해 intent 폴더 상태 이동 후에도 검사가 유지되도록 수정

## [0.1.8] - 2026-12-04

### Added

- `docs/code-asset-index/COMPONENTS.md` 생성 — `z_skill_code_asset_indexer` 스캔 기준 공통 자산 202건(유틸 77·타입 125) 색인, 링크 검증 통과

## [0.1.7] - 2026-12-04

### Changed

- `INT-20261204-014556` 코어 intent를 `done`으로 전이 — `result.md`(5개 필수 섹션)·T-01~T-09 9/9 완료·`INDEX.md` 전체 재작성(planned 4→3, done 0→1)

## [0.1.6] - 2026-12-04

### Added

- 영속 페어링 토큰(`~/.csspicker/pairing-token`, `0600`)·`--rotate-token`·60초 1회용 코드(`GET /pair?code=`)·`csspicker-daemon pair` CLI
- `POST /changes/claim` 선점 엔드포인트와 Extension 포트 프로브(`GET /health` `service` 확인)·`/pair` 토큰 자동 수령·SW `/health` 검증 저장
- `ComponentNode.definitionLocation` 산출·앵커 검증과 `definition-location-unresolved` 경고
- Extension 출처 `POST /changes/release`(강제 해제) 계약과 테스트

### Changed

- `runtime.json`에서 토큰 제거(`{ pid, port, version }`), `GET /changes/pending` 읽기 전용화(선점은 `POST /changes/claim`으로 분리)
- MCP 프록시 토큰 출처를 `~/.csspicker/pairing-token`으로 전환하고 `claim: true`를 `POST /changes/claim`에 매핑
- claim 타임아웃 기본값을 `7200000`ms로 변경, 인증 헤더를 `X-CSSPicker-Token` 단일로 유지

### Fixed

- `POST /pair/code`의 Extension Origin 요청을 `403`으로 거부(Origin 없는 Node 클라이언트 전용)
- 프로브 `401`은 본문 `repairRequired: true`일 때만 재페어링으로 판정(그 외 포트는 다음 후보로 진행)
- 중복 기동 확인이 토큰 파일을 생성·회전하지 않도록 읽기 전용 로드로 변경, rotate 후 이전 토큰 HTTP·WS `401` 단언 추가

## [0.1.3] - 2026-12-04

### Added

- README.md 추가: 요구사항·빠른 시작(5단계)·패키지 구성·데몬/확장/MCP 사용법·HTTP API 요약·현재 구현 범위·검증 명령·문제 해결 7종·보안 안내

## [0.1.2] - 2026-12-04

### Added

- WIP 체크포인트: CSSPicker 코어 모노레포(shared·daemon·mcp-server·extension) 구현 베이스라인

### Fixed

- 코드 앵커 E-12 결함 수정(약한 지문 확정 차단·owner 선언 컨텍스트 대조)

## [0.1.1] - 2026-12-04

### Added

- AGENTS.md §4 코드 컨벤션(패키지 의존 방향·공유 계약 변경 순서·TS 문법 제약·export·명명·보안·검증 범위)

### Changed

- AGENTS.md: 검증 명령표에 포맷(oxfmt) 추가·설정 파일 표기 정리, 인코딩 규칙 통합

## [0.1.0] - 2026-12-04

### Added

- CSSPicker 초기 아키텍처(`INT-20261204-000207`), 3단 경로 확정·코드 앵커 검증(`INT-20261204-001332`), 3D 컴포넌트 레이어 뷰(`INT-20261204-002044`) 의도·명세·실행 계획 문서 및 `docs/intent/INDEX.md` 추가
- CSSPicker 모노레포 기본 설정 추가(`.editorconfig`, `.gitattributes`, `.gitignore`, `.oxlintrc.json`, `tsconfig.base.json`, `AGENTS.md`)
- intent 3종 및 spec/plan 추가: 코어(공유 계약·Local Bridge 데몬·MCP), Extension UI·편집, Fixture E2E·`z_skill_csspicker` 연동

### Changed

- 기존 7개 분산 intent를 3개로 통합하고 공유 계약 SSOT를 코어 spec §6 단일 스키마 버전으로 일원화
- 코어 계약 보완: `clientChangeId` 짝짓기, MCP `release_changes` 도구, `mark_changes_applied` 빈 `ids` 허용
