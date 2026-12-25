# Spec: 사용자 노출 용어·첫 사용 안내 문구 정리
- Intent: [INT-20261224-130819](intent.md) | Status: active | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T13:10:43+09:00

> 코드 위치는 INT-20261224-125449 구현이 적용된 코드 기준이다. 약칭: `C/` = `packages/embed/components/`, `L/` = `packages/embed/lib/`, `IP` = `packages/embed/embed/InspectorPanel.tsx`. "번들"은 `packages/embed/dist/inspector.iife.js`, "초안"은 아직 보내지 않은 변경, "대기열"은 화면의 변경 목록이다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 결정(§9)이다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "5개 영역 조사해서 intent 등록해줘"(용어·첫 사용 안내·오류 메시지·접근성·패널 크기 대응) (출처: 대화 요청)
- **문제**: 라벨에 영문·개발 용어가 섞여(약 25개) CSS 비전문가가 뜻을 알기 어렵다. 데몬 실행 안내 명령도 화면마다 달라 첫 사용자가 혼란을 겪는다. embed 패널 사용자 전체가 영향을 받는다.
- **해결**: 화면 문구를 쉬운 한국어로 바꾸고 공용 용어를 `packages/embed/lib/ui-terms.ts` 한 곳에 모은다. 실행 명령은 `pnpm daemon`으로 통일하고, 빈 패널에는 4단계 안내를 넣는다.
- **틀린 안내 2건도 고친다**: `C/ConnectionStatus.tsx:23`의 `pair` 명령은 embed 인증을 복구하지 못한다. `C/StyleRequestInput.tsx:67`의 `npx csspicker …`는 npm에 게시되지 않아 동작하지 않는다.
- **다음 단계**: `plan.md` Step 1부터 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- §6.2~§6.4의 화면 문구, `aria-label`, `title`과 용어집 모듈.
- 빈 패널의 첫 사용 안내(§6.5).
- 위 변경에 맞춘 단위 테스트, e2e 선택자, `README.md`, `docs/code-asset-index/COMPONENTS.md`.
### Out-of-scope
- 문구 색·크기(INT-20261224-125449), Pick 버튼 시각 강조(INT-20261224-124453).
- 오류 메시지 내용(INT-20261224-130820). 이번에는 오류 문구 안의 옛 용어만 바꾼다. 경계는 아래 표와 같다.
- 알림 role·키 안내(INT-20261224-130821), 좁은 폭 줄바꿈(INT-20261224-130822).
- embed에 마운트되지 않는 PairingBanner·AgentRunStatus, 디자인 토큰 전면 개편, 레이아웃 구조 변경(D-01).
- §6.6의 유지 항목.

| 구분 | 대상 |
| :--- | :--- |
| 이번: 용어만 치환 | `IP:89`·`:385`·`:396`·`:492`·`:554`·`:634`·`:654`·`:708`·`:750`, `L/edit-store/provider.tsx:77`·`:325`, `L/diff/draft.ts`, `L/diff/raw-css.ts`, `L/hover-pin/mode.ts`, `L/overlay/dom-move-history.ts` |
| 이번: 예외적으로 내용까지 변경 | `C/ConnectionStatus.tsx:23`. 틀린 명령을 없애는 제안 결과 ④에 해당한다 |
| INT-20261224-130820 | 다음 행동 문장 추가, `IP:835` 인증 배너, 원문 오류 노출(`IP:86` `전송 형식 오류`, `L/edit-store/daemon-adapter.ts:88`의 `path: message`, `L/diff/draft.ts:64`의 `changes[i]:` 접두, `packages/shared/src/schemas/pending-change.ts:58`의 영문 메시지) |

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (56개 파일)
| 구분 | 수 | 파일 |
| :--- | :---: | :--- |
| 용어집(신규) | 1 | `L/ui-terms.ts` |
| 컴포넌트 | 13 | `C/` 아래 `PickToolbar`·`ConnectionStatus`·`PreviewEmulationToggle`·`AgentPreviewPanel`·`Breadcrumb`·`EditPanel`·`BatchQueue`·`RawCssInput`·`HoverPinToggle`·`QueueItemRow`·`StatusBadge`·`PlainControlsSection`·`StyleRequestInput`(`.tsx`) |
| 패널 | 1 | `IP` |
| lib | 6 | `L/diff/draft.ts`, `L/diff/raw-css.ts`, `L/edit-store/selectors.ts`, `L/edit-store/provider.tsx`, `L/hover-pin/mode.ts`, `L/overlay/dom-move-history.ts` |
| 단위 테스트 | 17 | `plan.md` §4 목록 |
| e2e | 16 | `plan.md` §4 목록 |
| 문서 | 2 | `README.md`, `docs/code-asset-index/COMPONENTS.md` |

### intent 인용과 현재 위치
| intent 인용 | 현재 위치 |
| :--- | :--- |
| `packages/embed/components/PickToolbar.tsx:48`·`:59` | `:51`·`:62` |
| `packages/embed/components/PickToolbar.tsx:35` | 동일 |
| `packages/embed/components/PickToolbar.tsx:70`·`:81` `Undo`/`Redo` | `:73`·`:84`. 뒤에 ` (N)` 횟수가 붙는다 |
| `packages/embed/components/PickToolbar.tsx:67`·`:78` aria-label | `:70`·`:81` |
| `packages/embed/components/QueueItemRow.tsx:312`·`:41` | `:324`·`:43` |
| `packages/embed/components/BatchQueue.tsx:116` | `:119` |
| `packages/embed/components/EditPanel.tsx:194` | `:199`. 같은 문구의 aria-label은 `:201` |
| `packages/embed/components/EditPanel.tsx:259`·`:263` | `:264`·`:268` |
| `packages/embed/components/RawCssInput.tsx:7` | 동일. 같은 문구가 `L/diff/raw-css.ts:22`에도 있다 |
| `packages/embed/components/HoverPinToggle.tsx:59`·`:72`·`:99` | 동일 |
| `packages/embed/components/PreviewEmulationToggle.tsx:58`·`:20` | 동일. `:58`은 이미 "미리보기"라 바꾸지 않는다 |
| `packages/embed/embed/InspectorPanel.tsx:859`·`:851`·`:816` | `:883-884`·`:875`·`:840-841` |
| `packages/embed/components/ConnectionStatus.tsx:49`·`:23`·`:41` | 동일 |
| `packages/embed/embed/styles.css:4`·`:6` | 동일 |

### 변경하지 않지만 관련된 코드
- 데몬 명령: 루트 `package.json:11` `"daemon": "node scripts/daemon.mjs"`, `packages/daemon/src/startup-banner.ts:11` `DAEMON_START_COMMAND = 'pnpm daemon'`, 콘솔 안내 `packages/embed/embed/constants.ts:7`.
- 연결 상태 우선순위: `C/ConnectionStatus.tsx:19`가 `ws`보다 `pairing === 'required'`를 먼저 본다.
- 이동 순번: `packages/shared/src/schemas/dom-move.ts:30-31`, `L/overlay/dom-move-controller.ts:279-280`(§7-1).
- e2e 버튼 찾기: `e2e/support/inspector.ts:227`이 버튼 글자를 완전 일치로 비교한다.
- 데이터·API: (해당 사항 없음)

## 4. 기능 요구사항 (FR-n)
- **FR-1**: 확정 용어 5종을 쓴다. Pick→"요소 선택", DOM 이동→"순서 바꾸기", Undo/Redo→"되돌리기/다시 실행", Reset→"초기화", hover 고정→"마우스 올림 상태 고정".
- **FR-2**: 여러 파일이 함께 쓰는 용어는 `L/ui-terms.ts` 한 곳에서 가져온다.
- **FR-3**: 화면·`aria-label`·`title`에서 "프리뷰"를 없애고 "미리보기"로 통일한다.
- **FR-4**: 코드 식별자와 내부 용어를 노출하지 않거나 쉬운 말을 병기한다(§6.2~§6.4).
- **FR-5**: 실행 명령은 `pnpm daemon`과 `pnpm daemon llm set`만 안내한다. 인증이 필요한 상태에는 명령을 보이지 않는다.
- **FR-6**: 빈 패널에 연결 → 요소 선택 → 수정 → 전송 4단계 안내를 표시하고 현재 단계를 강조한다.
- **FR-7**: 오류 문구는 용어만 바꾼다(§2 경계 표).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (불변)**: 프로토콜 값, option `value`, `data-*`, 메시지 타입, 에이전트용 프롬프트 본문은 그대로다.
- **NFR-2 (번들)**: 583,680B(`570 * 1024`, `packages/embed/scripts/build-embed.mjs:18`) 미만이어야 한다. 조사 시점 번들은 566,170B, 여유는 17,510B다. 증가량은 약 1~2KB로 추정한다.
- **NFR-3 (폭)**: 420px 패널에서 가로 넘침이 새로 생기지 않는다.
- **NFR-4 (의존성)**: 신규 라이브러리와 Node 내장 모듈 import가 없다.

## 6. 인터페이스 · 데이터 스키마
props와 데이터 스키마는 바뀌지 않는다. 아래 문구는 확정안이다. 표의 "현재"는 코드의 문자열이고, `/`로 나눈 값은 순서대로 대응한다.

### 6.1 용어집 `packages/embed/lib/ui-terms.ts` (신규)
```ts
/** 화면 문구에 쓰는 공용 용어. 프로토콜 값·프롬프트 본문에는 쓰지 않는다. */
export const UI_TERMS = {
  pick: '요소 선택',
  move: '순서 바꾸기',
  undo: '되돌리기',
  redo: '다시 실행',
  reset: '초기화',
  hoverPin: '마우스 올림 상태 고정',
  preview: '미리보기',
  rawCss: '직접 CSS 입력',
  sendAll: '초안 모두 전송',
  projectFolder: '프로젝트 폴더',
  daemonCommand: 'pnpm daemon',
} as const;
```
- 긴 문장은 각 파일에 두고 용어만 끼워 넣는다. 번역 틀이나 함수는 만들지 않는다.
- `PSEUDO_STATE_LABELS`는 `EditPanel.tsx`에서만 쓰므로 그 파일에 둔다. 타입은 `Readonly<Record<PseudoState, string>>`, 값은 `default: '기본'`, `hover: '마우스 올림'`, `focus: '포커스(입력 중)'`, `active: '누르는 중'`이다.
- 기존 `C/scope-labels.ts`는 그대로 둔다.

### 6.2 문구 전수표: 컴포넌트
| 위치 | 현재 | 새 문구 |
| :--- | :--- | :--- |
| `C/PickToolbar.tsx:32` | 페이지에서 요소를 클릭하세요 (Escape 취소) | 유지(키 안내는 INT-20261224-130821) |
| `C/PickToolbar.tsx:34` | 같은 부모 안의 요소를 드래그해 순서를 변경하세요 (Escape 종료) | 같은 묶음 안에서 요소를 끌어 순서를 바꾸세요 (Escape 종료) |
| `C/PickToolbar.tsx:35` | DOM에서 요소를 선택합니다 | 페이지에서 바꿀 요소를 고릅니다 |
| `C/PickToolbar.tsx:51` | Pick 시작 / Pick 끄기 | 요소 선택 시작 / 요소 선택 끄기 |
| `C/PickToolbar.tsx:62` | DOM 이동 / 이동 끄기 | 순서 바꾸기 / 순서 바꾸기 끄기 |
| `C/PickToolbar.tsx:70` aria | DOM 이동 실행 취소 | 순서 바꾸기 되돌리기 |
| `C/PickToolbar.tsx:73` | Undo | 되돌리기. 뒤의 ` (N)`은 유지 |
| `C/PickToolbar.tsx:81` aria | DOM 이동 다시 실행 | 순서 바꾸기 다시 실행 |
| `C/PickToolbar.tsx:84` | Redo | 다시 실행. 뒤의 ` (N)`은 유지 |
| `C/ConnectionStatus.tsx:22` | 재페어링 필요 | 인증 필요 |
| `C/ConnectionStatus.tsx:23` | pnpm --filter @csspicker/daemon pair 로 다시 연결하세요 | 페이지를 새로고침하세요. 그래도 같으면 CSSPicker를 다시 실행하세요 |
| `C/ConnectionStatus.tsx:32` | 데몬과 동기화되었습니다 | 로컬 서버(데몬)와 동기화되었습니다 |
| `C/ConnectionStatus.tsx:41` | 포트 프로브·재연결을 진행 중입니다 | 로컬 서버(데몬)에 연결하고 있습니다 |
| `C/ConnectionStatus.tsx:48` | 데몬 미발견 | 연결 안 됨 |
| `C/ConnectionStatus.tsx:49` | csspicker-daemon을 실행하세요 | 자동으로 다시 연결합니다 |
| `C/PreviewEmulationToggle.tsx:20` title | 스크립트 삽입 모드에서는 브라우저 확장 CDP 기능을 사용할 수 없습니다 | 지금 실행 방식에서는 화면 밝기·크기 미리보기를 사용할 수 없습니다 |
| `C/PreviewEmulationToggle.tsx:23` | Light | 밝게 |
| `C/PreviewEmulationToggle.tsx:24` | Dark | 어둡게 |
| `C/PreviewEmulationToggle.tsx:28` | Desktop | PC 화면 |
| `C/PreviewEmulationToggle.tsx:29` | Mobile 390 | 모바일 390 |
| `C/PreviewEmulationToggle.tsx:82` aria | 미리보기 뷰포트 | 미리보기 화면 크기 |
| `C/PreviewEmulationToggle.tsx:109` | Light/Dark·Mobile 390은 Chrome 확장에서만 지원됩니다 | `:20`과 같은 문구. 같은 상수를 재사용 |
| `C/AgentPreviewPanel.tsx:62` aria | 에이전트 라이브 프리뷰 | 에이전트 미리보기 |
| `C/Breadcrumb.tsx:22` | 컴포넌트 체인을 찾지 못했습니다. | 컴포넌트 경로를 찾지 못했습니다. |
| `C/Breadcrumb.tsx:27` aria | 컴포넌트 체인 | 컴포넌트 경로. e2e가 `nav[aria-label*="컴포넌트"]`를 쓰므로 "컴포넌트"는 반드시 유지 |
| `C/Breadcrumb.tsx:56` | Portal | 팝업 영역 |
| `C/EditPanel.tsx:65` | Pending 일괄 전송 | 초안 모두 전송 |
| `C/BatchQueue.tsx:63` | Pending 일괄 전송 | 초안 모두 전송 |
| `C/EditPanel.tsx:93` | DOM 이동 편집 | 순서 바꾸기 편집 |
| `C/EditPanel.tsx:95-96` | `A → B 뒤 (0→1)` 형식 | `A → B 뒤 (1번째 → 2번째)` 형식. 표시할 때만 +1(§7-1) |
| `C/EditPanel.tsx:99` | 부모: | 감싸는 요소: |
| `C/EditPanel.tsx:103` | 목록 키 힌트: | 목록 항목 구분값: |
| `C/EditPanel.tsx:142` 배지 | Raw CSS | 직접 CSS 입력 |
| `C/EditPanel.tsx:143` 배지 | `상태: ${pseudoState}` | `상태: ${PSEUDO_STATE_LABELS[pseudoState]}`. 예: 상태: 마우스 올림 |
| `C/EditPanel.tsx:171` | 타깃 분리됨 | 화면에서 찾을 수 없음 |
| `C/EditPanel.tsx:199` | 상태(pseudoState) | 요소 상태 |
| `C/EditPanel.tsx:201` aria | 상태(pseudoState) | 요소 상태 |
| `C/EditPanel.tsx:212` option 글자 | `{state}`(default·hover·focus·active) | 기본 · 마우스 올림 · 포커스(입력 중) · 누르는 중. `value`는 불변 |
| `C/EditPanel.tsx:264` aria | 프리뷰 | 미리보기 |
| `C/EditPanel.tsx:268` | 프리뷰 | 미리보기 |
| `C/RawCssInput.tsx:7` 힌트 | 조건부 스타일은 pseudoState·viewportWidth·colorScheme 컨텍스트로 지정하세요 | 특정 상태에만 적용하려면 위의 '요소 상태'에서 고르세요 |
| `C/RawCssInput.tsx:20` | Raw CSS | 직접 CSS 입력 |
| `C/RawCssInput.tsx:24` aria | Raw CSS | 직접 CSS 입력 |
| `C/HoverPinToggle.tsx:59` aria | hover 고정 | 마우스 올림 상태 고정 |
| `C/HoverPinToggle.tsx:68` aria | hover 고정 토글 | 마우스 올림 상태 고정 토글 |
| `C/HoverPinToggle.tsx:72` | hover 고정 해제 / hover 고정 | 마우스 올림 상태 고정 해제 / 마우스 올림 상태 고정 |
| `C/HoverPinToggle.tsx:76` aria | hover 고정 모드 | 마우스 올림 상태 고정 방식 |
| `C/HoverPinToggle.tsx:86` | stylesheet-clone (기본) | 기본 방식. `value` 불변 |
| `C/HoverPinToggle.tsx:88` | chrome-debugger (고급) | 고급 방식. `value` 불변 |
| `C/HoverPinToggle.tsx:99` | JS hover 미재현 시 debugger 옵션 사용 | 마우스 올림 효과가 보이지 않으면 고급 방식을 선택하세요 |
| `C/HoverPinToggle.tsx:103` | 스크립트 모드에서는 stylesheet-clone만 사용합니다 | 지금 실행 방식에서는 기본 방식만 사용할 수 있습니다 |
| `C/HoverPinToggle.tsx:122` | 일부 스타일시트(:hover)를 복제할 수 없습니다 | 일부 마우스 올림 스타일을 적용할 수 없습니다. 뒤의 ` (N개)`는 유지 |
| `C/HoverPinToggle.tsx:128` | debugger 모드는 설치 시 부여된 권한을 사용합니다. | 고급 방식은 설치 시 부여된 권한을 사용합니다. |
| `C/BatchQueue.tsx:88` aria | 배치 큐 | 변경 대기열 |
| `C/BatchQueue.tsx:119` | 전체 Reset | 전체 초기화 |
| `C/QueueItemRow.tsx:43` | `[이동] A → B 뒤 (0→1)` 형식 | `[순서 바꾸기] A → B 뒤 (1번째 → 2번째)` 형식. 표시할 때만 +1 |
| `C/QueueItemRow.tsx:47` | Raw CSS | 직접 CSS 입력 |
| `C/QueueItemRow.tsx:140` | 루트 밖 경로 — MCP 전달 차단됨(Undo로 즉시 정리하거나 10분 후 자동 정리됩니다) | 프로젝트 폴더 밖 파일 — 에이전트에 전달되지 않습니다(되돌리기로 바로 정리하거나 10분 후 자동 정리됩니다) |
| `C/QueueItemRow.tsx:146-147` | 이 항목의 프로젝트 루트를 확정하지 못했습니다. 폴더에 git init 또는 package.json(또는 pnpm-workspace.yaml)을 두면 워크스페이스 조회에 포함됩니다. | 이 항목의 프로젝트 폴더를 확정하지 못했습니다. 폴더에 git init 또는 package.json(또는 pnpm-workspace.yaml)을 두면 프로젝트로 찾을 수 있습니다. 테스트가 `git init`을 단언하므로 유지 |
| `C/QueueItemRow.tsx:244` aria | 프로젝트 루트 직접 입력 | 프로젝트 폴더 직접 입력 |
| `C/QueueItemRow.tsx:269` aria | `${item.changeId} 프리뷰`(UUID 노출) | `미리보기: ${summaryOf(item)}` |
| `C/QueueItemRow.tsx:274` | 프리뷰 | 미리보기 |
| `C/QueueItemRow.tsx:324` | Undo | 되돌리기 |
| `C/StatusBadge.tsx:68` | 타깃 분리됨 | 화면에서 찾을 수 없음 |
| `C/StatusBadge.tsx:73` | 루트 미확정 | 프로젝트 폴더 미확정 |
| `C/PlainControlsSection.tsx:156-157` | 스타일 변경 요청 또는 원시 CSS를 사용하세요. | 스타일 변경 요청 또는 직접 CSS 입력을 사용하세요. 앞부분은 유지 |
| `C/StyleRequestInput.tsx:67` | AI 미리보기를 쓰려면 터미널에서 `npx csspicker daemon llm set`을 실행해 API 키를 등록하세요 | AI 미리보기를 쓰려면 CSSPicker 폴더에서 `pnpm daemon llm set`을 실행해 API 키를 등록하세요 |

### 6.3 문구 전수표: InspectorPanel
| 위치 | 현재 | 새 문구 |
| :--- | :--- | :--- |
| `IP:70` | 플로팅 | 띄우기 |
| `IP:89` | 대기 큐가 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요. | 대기열이 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요. |
| `IP:385` | 편집 컨텍스트를 요청하지 못했습니다. | 요소 정보를 요청하지 못했습니다. |
| `IP:708` | 편집 컨텍스트를 요청하지 못했습니다. | 요소 정보를 요청하지 못했습니다. |
| `IP:396` | 선택한 요소 정보가 만료되었습니다. 다시 Pick하세요. | 선택한 요소 정보가 만료되었습니다. 요소를 다시 선택하세요. |
| `IP:434` 이름이 없을 때 라벨 | layer | 선택한 요소 |
| `IP:492` | 페이지를 다시 로드한 뒤 DOM 이동을 다시 시도하세요. | 페이지를 다시 로드한 뒤 순서 바꾸기를 다시 시도하세요. |
| `IP:554` | 페이지를 다시 로드한 뒤 Pick을 다시 시도하세요. | 페이지를 다시 로드한 뒤 요소 선택을 다시 시도하세요. |
| `IP:634` | Pick 모드를 전환하지 못했습니다. | 요소 선택 모드를 전환하지 못했습니다. |
| `IP:654` | DOM 이동 모드를 전환하지 못했습니다. | 순서 바꾸기 모드를 전환하지 못했습니다. |
| `IP:750` | hover 고정을 전환하지 못했습니다. | 마우스 올림 상태 고정을 전환하지 못했습니다. |
| `IP:788` aria | CSSPicker 인스펙터 | CSSPicker 패널 |
| `IP:840-841` | 데몬에 연결되지 않았습니다. CSSPicker 폴더에서 `pnpm daemon`을 실행하면 자동으로 다시 연결됩니다. | 로컬 서버(데몬)에 연결되지 않았습니다. CSSPicker 폴더에서 `pnpm daemon`을 실행하면 자동으로 다시 연결됩니다. |
| `IP:874-876` | Pick을 시작해 페이지에서 수정할 요소를 선택하세요. | §6.5의 단계 목록 |
| `IP:883-884` | React Fiber를 찾지 못했습니다 — 컴포넌트 편집을 사용할 수 없습니다. Raw CSS만 사용할 수 있습니다. | 이 화면에서는 컴포넌트 정보를 찾지 못해 컴포넌트 단위로 편집할 수 없습니다. 직접 CSS 입력만 사용할 수 있습니다. |
| `IP:975` aria | 프로젝트 루트 바인딩 | 고정된 프로젝트 폴더 |
| `IP:978` | 고정된 프로젝트 루트 | 고정된 프로젝트 폴더 |
| `IP:985` | 고정된 프로젝트 루트가 없습니다. | 고정된 프로젝트 폴더가 없습니다. |
| `IP:1020` aria | 프로젝트 루트 재고정 경로 | 다시 고정할 프로젝트 폴더 경로 |
| `IP:1070` aria | CSSPicker 인스펙터 열기 | CSSPicker 패널 열기 |

### 6.4 문구 전수표: lib
| 위치 | 현재 | 새 문구 |
| :--- | :--- | :--- |
| `L/diff/draft.ts:16` | 전송 가능한 CSS 선언이 없습니다 — at-rule 단독 입력은 프리뷰/전송할 수 없습니다 | 전송할 수 있는 CSS가 없습니다 — @로 시작하는 규칙만으로는 미리보기·전송을 할 수 없습니다 |
| `L/diff/draft.ts:18` | 속성 변경, Raw CSS 또는 스타일 요청이 1개 이상 필요 | 속성 변경, 직접 CSS 입력 또는 스타일 요청이 1개 이상 필요 |
| `L/diff/raw-css.ts:22` 오류 | 조건부 스타일은 pseudoState·viewportWidth·colorScheme 컨텍스트로 지정하세요 | 중괄호({ })는 사용할 수 없습니다 — 특정 상태에만 적용하려면 '요소 상태'에서 고르세요 |
| `L/edit-store/selectors.ts:33` | 실행 취소된 항목입니다 | 되돌린 항목입니다 |
| `L/edit-store/provider.tsx:77` | 데몬 인증이 필요합니다(페어링 확인). | 데몬 인증이 필요합니다. |
| `L/edit-store/provider.tsx:325` | 해제할 바인딩이 없습니다. | 고정 해제할 폴더가 없습니다. |
| `L/hover-pin/mode.ts:22` | 다른 디버거(DevTools·Playwright)와 충돌해 스타일 복제 모드로 전환했습니다. | 개발자 도구와 충돌해 기본 방식으로 바꿨습니다. |
| `L/hover-pin/mode.ts:24` | 대상 요소를 debugger 로 찾지 못해 스타일 복제 모드로 전환했습니다. | 대상 요소를 찾지 못해 기본 방식으로 바꿨습니다. |
| `L/hover-pin/mode.ts:26` | debugger 연결이 해제되어 스타일 복제 모드로 전환했습니다. | 고급 방식 연결이 끊겨 기본 방식으로 바꿨습니다. |
| `L/hover-pin/mode.ts:28` | 이 환경에서는 debugger 모드를 사용할 수 없어 스타일 복제 모드를 사용합니다. | 이 환경에서는 고급 방식을 쓸 수 없어 기본 방식을 사용합니다. |
| `L/hover-pin/mode.ts:31` | debugger 연결에 실패해 스타일 복제 모드로 전환했습니다. | 고급 방식 연결에 실패해 기본 방식으로 바꿨습니다. |
| `L/overlay/dom-move-history.ts:8` | 페이지가 다시 렌더링되어 DOM 원복을 건너뛰었습니다 | 페이지가 다시 그려져 화면 순서를 바꾸지 못했습니다. 되돌리기와 다시 실행 양쪽(`:200`·`:221`·`:271`)에서 쓰인다 |
| `L/overlay/dom-move-history.ts:11` | 이후 이동이 있어 화면을 자동으로 되돌릴 수 없습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다. | 이후에 순서를 더 바꿔 화면을 자동으로 되돌릴 수 없습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다. |
| `L/overlay/dom-move-history.ts:14` | 이동 기록이 없어 화면을 자동으로 되돌릴 수 없습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다. | 순서를 바꾼 기록이 없어 화면을 자동으로 되돌릴 수 없습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다. |
| `L/overlay/dom-move-history.ts:17` | 일부 이동을 화면에서 되돌리지 못했습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다. | 일부 순서 변경을 화면에서 되돌리지 못했습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다. |

### 6.5 첫 사용 안내
`IP:874-876`의 `<p>`를 아래로 바꾼다. 표시 조건 `selectedDraft === null && selection === null`(`IP:873`)은 그대로이고 새 상태나 저장은 없다.
```tsx
const connected = daemon.ws === 'open' && daemon.pairing !== 'required';
```
```tsx
<ol className="list-decimal space-y-1 pl-5 text-[13px] text-slate-600" data-first-steps="">
  <li aria-current={connected ? undefined : 'step'} className={connected ? undefined : 'font-semibold'}>
    연결 — {connected ? '연결되었습니다.' : "위 상태가 '연결됨'이 될 때까지 기다리세요."}
  </li>
  <li aria-current={connected ? 'step' : undefined} className={connected ? 'font-semibold' : undefined}>
    요소 선택 — '요소 선택 시작'을 누르고 페이지에서 바꿀 요소를 클릭하세요.
  </li>
  <li>수정 — 값을 조정하거나 원하는 모양을 문장으로 적으세요.</li>
  <li>전송 — '초안 모두 전송'을 누르면 에이전트가 소스에 반영할 수 있습니다.</li>
</ol>
```
- 용어 부분은 `UI_TERMS`로 끼워 넣는다. 따옴표가 린트에 걸리면 표시 결과가 같은 표현으로 바꾼다.
- 전송만으로 소스가 바뀌지는 않으므로 "반영할 수 있습니다"로 적는다.

### 6.6 바꾸지 않는 것
| 대상 | 사유 |
| :--- | :--- |
| "데몬"이라는 낱말 | 명령 `pnpm daemon`·README와 짝이 되는 이름이다. 연결 상태와 배너에는 "로컬 서버(데몬)"로 병기한다(S-1) |
| `패딩` 등 `L/plain-controls/catalog.ts` 라벨, `GROUP_FALLBACK_LABEL` | `L/plain-controls/generate-edit-prompt.ts:87`·`:152`에서 프롬프트 본문에 들어간다(S-3) |
| `L/plain-controls/generate-edit-prompt.ts` 전체 | 프롬프트 본문 |
| 생성된 프롬프트·프롬프트 복사 | 에이전트에 붙여 넣는 대상의 통용어 |
| 기존 토큰 유지 권장(`C/EditPanel.tsx:220`·`:226`) | 디자인 토큰 용어는 INT-20261225-011039 범위 |
| 스타일 변경 요청(자연어), `FAILURE_REASON_LABELS`, placeholder, 하단 안내 | INT-20261225-011029 범위 |
| `C/AgentPreviewPanel.tsx:171` '확정한 시안 반영해줘' | 에이전트에 말할 문장 |
| 초안·대기·반영 중·건너뜀·정의 위치·동기화 불확실·보호 영역·강제 해제, 활성 탭·전체 탭 보기 | 이미 한국어이고 코드 식별자가 아니다 |
| ScopeSelector 전체, InstanceImpactBadge, NoteInput, 고급 옵션 (CSS 속성 편집) | 이미 쉬운 말 |
| 사용자 코드의 컴포넌트명·선택자·파일 경로, `letter-spacing: 0.02em;`, `/path/to/project` | 데이터 또는 입력 예시 |
| `EMBED_DAEMON_UNREACHABLE_LOG`(`packages/embed/embed/constants.ts:7`) | 개발자 콘솔용이고 명령이 이미 `pnpm daemon`이다 |
| `L/style-request/dictionary.ts` 어휘 사전, `L/playground/catalog.ts` `CONTROL_LABELS` | 파서 입력 / 화면 미사용 |
| `L/agent-run/**`, `L/background/**`, 미마운트 컴포넌트 5종(`packages/embed/embed/styles.css:4-8`) | 범위 밖 |
| `data-*`, option `value`, `hoverPinMode`·`pseudoState` 값, 메시지 타입 | 프로토콜·테스트 훅 |

### 6.7 연결 상태별 안내
| 상태 | 조건 | 표시 |
| :--- | :--- | :--- |
| 연결됨 | `ws: 'open'` | 명령 없음 |
| 연결 중 | 최초·재시도 중 | 명령 없음 |
| 연결 안 됨 | 끊긴 직후. 곧 자동으로 재시도 | "자동으로 다시 연결합니다" |
| 연결 실패 배너 | `unreachable` | `pnpm daemon`을 여기 한 곳에만 표시 |
| 인증 필요 | `pairing: 'required'` | 새로고침 → CSSPicker 재실행. 명령 없음 |
| AI 키 미등록 | llm `not-configured` | `pnpm daemon llm set` |

embed는 `/auth/bootstrap` 토큰이나 CLI 프록시 토큰을 쓰고 1회용 페어링 코드는 쓰지 않는다. 그래서 `pair`로는 인증이 복구되지 않는다.

### 6.8 문서
| 문서 위치 | 변경 |
| :--- | :--- |
| `README.md` 첫 문단, §3 구성 표의 인스펙터 행, §5.5, §6의 미리보기 관련 두 행 | 프리뷰 → 미리보기, DOM 이동 → 순서 바꾸기. 패널 영역 이름 "에이전트 라이브 프리뷰" → "에이전트 미리보기" |
| `README.md` §5.5 배경·뷰포트 항목, §6 편집 큐 행 | `Light`/`Dark`·`Desktop`/`Mobile 390` → 새 라벨 |
| `README.md` §5.6 키 등록 | "패널이 안내하는 `npx csspicker daemon llm set`은 지금 동작하지 않습니다" 문장을 새 안내에 맞게 수정 |
| `README.md` §8 Windows 정적 HTML 항목 | "패널 UI의 프로젝트 루트 후보 고정" → "패널의 프로젝트 폴더 후보 고정". 데몬 개념으로 쓴 "프로젝트 루트"는 유지 |
| `docs/code-asset-index/COMPONENTS.md` | `UI_TERMS` 등록 |

`e2e/README.md`의 "프리뷰 CSS"는 내부 설명이라 유지한다.

## 7. 예외 · 엣지 케이스
1. **이동 순번은 0부터 시작한다(확정)**: 스키마가 `nonnegative()`라 0을 허용하고(`packages/shared/src/schemas/dom-move.ts:30-31`), 값은 `siblings.indexOf(hit)`에서 나온다(`L/overlay/dom-move-controller.ts:280`). `toIndex`도 같은 배열의 위치다(`:169-170`). 화면에서만 +1 하고 저장·전송 값은 바꾸지 않는다.
2. **힌트와 오류가 갈라진다**: `C/RawCssInput.tsx:7` 힌트와 `L/diff/raw-css.ts:22` 오류는 지금 같은 문장이지만 서로 다른 문구가 된다. `C/EditPanel.test.tsx:395`는 `[role="alert"]`를 보므로 **오류** 단언이다(확정).
3. **인증이 필요한데 `ws`가 열려 있는 경우**: 연결 상태는 "인증 필요"를 먼저 표시한다. 단계 안내도 "연결되었습니다"라고 하지 않도록 `connected`에 `pairing` 조건을 넣는다(S-6).
4. **연결 직전**: 첫 단계에 명령을 넣지 않는다. 배너와 중복되고, 정상 연결 직전에 잠깐 잘못 보인다.
5. **`--daemon-port`로 다른 포트를 쓴 세션**: `pnpm daemon`은 기본 포트 49152로 뜨므로 그것만으로는 다시 연결되지 않는다. 알려진 한계로 둔다.
6. **CLI 프록시**: 시작할 때 받은 토큰과 포트를 고정해 쓴다. 토큰이 재발급됐다면 CSSPicker를 다시 실행해야 하므로 "인증 필요" 힌트에 재실행을 적는다.
7. **버튼 이름 겹침**: `getByRole({ name })`은 부분 일치다. `요소 선택 시작`과 `요소 선택 끄기`는 서로를 포함하지 않는다. 라벨을 `요소 선택`으로 줄이면 겹치므로 줄이지 않는다.
8. **`aria-current="step"`**: 기존 CSS의 `[aria-current]` 규칙은 `.cp-btn`·`[data-change-id]`에만 걸려 `li`에는 영향이 없다.
9. **길어지는 배지**: `프로젝트 폴더 미확정`·`화면에서 찾을 수 없음`은 큐 행에서 요약과 겹치는지 실측한다.

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1·FR-3·FR-4): 빌드한 번들에 옛 용어가 0건이다(`plan.md` §4 검사 명령의 출력이 없고 exit 1).
- **AC-2** (FR-2·FR-5): `packages/embed/{components,embed,lib}`의 테스트 외 코드에서 `pnpm daemon` 문자열은 용어집, 콘솔 로그(`packages/embed/embed/constants.ts:7`), 주석에만 있다.
- **AC-3** (FR-5): 연결 상태 4종의 라벨·힌트가 §6.2와 같고, "인증 필요"에 명령이 없다.
- **AC-4** (FR-6): 빈 패널에 4항목이 보인다. 연결 여부에 따라 `aria-current="step"`이 첫째·둘째 항목으로 바뀌고, 요소를 선택하면 목록이 사라진다.
- **AC-5** (NFR-1): `generate-edit-prompt.test.ts`가 수정 없이 통과한다.
- **AC-6** (FR-4·NFR-1): 요소 상태의 option `value`가 `default`·`hover`·`focus`·`active` 그대로이고, "마우스 올림"을 고르고 전송한 `pseudoState`가 `hover`다.
- **AC-7** (FR-7·NFR-2·NFR-3·NFR-4): 단위·e2e 전체 통과, 번들 583,680B 미만, 420px 패널에서 새 가로 넘침 0건, 새 의존성 0건이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 5개 영역 조사 결과 문제가 확인된 부분을 4개 intent로 등록한다(용어와 첫 사용 안내는 통합). embed에 마운트되지 않는 PairingBanner·AgentRunStatus, 디자인 토큰 전면 개편, 레이아웃 구조 변경은 제외한다. 근거: 사용자 지시 2026-12-24와 조사 결과. 폐기 대안: 5개 영역 각 1 intent(두 영역이 같은 라벨·용어집을 공유해 결합).
- **D-02**: intent 등록만 하고 구현은 추후(spec/plan 선행). 폐기 대안: 즉시 구현. 이후 사용자가 전체 구현을 지시했으므로 이 문서로 게이트를 충족한 뒤 진행한다.
- **D-03**: 그룹 1/4, 용어·첫 사용 안내 문구만 단독 분리한다. 근거: 독립 결과, 영향 경계, 의존 0, 독립 검증. 폐기 대안: 단일 intent로 묶음.
- **확정된 질문**: 쉬운 한국어로 통일한다(FR-1의 5종, 2026-12-24). 폐기 대안: 영문 유지+한국어 병기.

### 명세 단계 설계 결정
- **S-1**: "데몬"은 없애지 않고 "로컬 서버(데몬)"로 병기한다. 근거: 명령·README의 이름과 이어져야 한다. 폐기 대안: 낱말 삭제.
- **S-2**: 실행 명령은 `pnpm daemon`으로 통일한다. 근거: `csspicker`가 npm에 게시되지 않아 `npx csspicker`는 동작하지 않는다. npm에 게시하면 `UI_TERMS.daemonCommand`와 "CSSPicker 폴더에서" 문구를 다시 검토한다. 폐기 대안: `npx csspicker daemon`.
- **S-3**: "패딩"은 유지한다. 근거: 같은 라벨이 에이전트용 프롬프트 본문에 들어간다. 폐기 대안: 화면용 라벨 분리(요청 범위 초과).
- **S-4**: "프로젝트 루트"는 "프로젝트 폴더"로 바꾼다. 근거: 기존 버튼 "이 폴더로 고정"과 맞는다. 폐기 대안: 유지.
- **S-5**: 용어집은 `components/`가 아닌 `lib/`에 둔다. 근거: `L/diff/draft.ts`도 쓰며 lib은 components를 import하지 않는다. 폐기 대안: `C/scope-labels.ts`에 합치기.
- **S-6**: 단계 안내의 `connected`는 `ws`가 열려 있고 인증이 필요하지 않을 때만 참이다. 근거: 연결 상태 표시와 같은 기준이어야 한다. 폐기 대안: `ws`만 확인.
- **S-7**: 테스트는 용어 상수를 import하지 않고 문자열을 직접 단언한다. 근거: 용어가 바뀌면 테스트가 드러낸다.

### 버튼 폭 (글자 수 기반 추정, 실측 필요)
패널 420px, 내용 폭 약 375px 기준이다.

| 행 | 전 → 후 | 예상 |
| :--- | :--- | :--- |
| PickToolbar(`flex-wrap` 있음) | 약 305 → 370px | 횟수 ` (N)`이 붙으면 2줄. 넘침 없음 |
| BatchQueue 헤더(`flex-wrap` 있음) | 오른쪽 묶음 약 190 → 166px | 줄어듦 |
| PreviewEmulationToggle(줄바꿈 없음) | 약 262 → 266px | 거의 동일 |
| HoverPinToggle(줄바꿈 없음) | 약 290 → 294px / 가용 약 328px | 들어감 |

320px 폭 대응은 INT-20261224-130822 소관이고, 이번에는 줄바꿈 클래스를 넣지 않는다.

### 환경·재현
- 조사 대상은 `packages/embed/{embed,components,lib}/**/*.tsx`(`*.test.tsx` 제외)다. 미마운트 근거는 `packages/embed/embed/styles.css:4` `@source not '../components/AgentRunStatus.tsx';`와 `:6` `@source not '../components/PairingBanner.tsx';`다(조사 2026-12-24).
- 제약: 요청 범위만 최소 수정, `pnpm --filter @csspicker/embed test`로 검증, Node 내장 모듈 import 금지.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | e2e는 빌드된 번들을 읽어, 빌드하지 않으면 옛 라벨로 실패한다 | 중간 | e2e 전에 반드시 빌드 |
| R-2 | 없음을 단언하거나 제외하는 선택자는 옛 문구를 남겨도 통과한다 | 중간 | `plan.md` §4의 표시 항목을 반드시 새 문구로 교체 |
| R-3 | 프롬프트 본문이 바뀐다 | 높음 | 카탈로그 라벨 미수정, AC-5 |
| R-4 | PickToolbar가 2줄이 되어 패널이 길어진다 | 낮음 | 실측 후 수용 |
| R-5 | 후속 intent의 `경로:라인`이 어긋난다 | 중간 | INT-20261224-130820·INT-20261224-130821·INT-20261224-130822·INT-20261225-011029·INT-20261225-003524는 이 작업 뒤 다시 대조 |
| R-6 | 요약이 같은 큐 항목은 미리보기 체크박스 이름도 같다 | 낮음 | UUID보다 알아듣기 쉬우므로 수용 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3(현재 위치 대조)·§6 | §2·§4 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5·§9 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2·§6.6 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `## 미해결 질문`의 답변, `D-n`의 폐기 대안 | 머리말·§4·§6.1·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정, `## 미해결 질문`(답변 완료) | §6.1·§7·§9(S-1~S-7)·§10 | §4·§5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 | §2(Step 1)·§3 | 기록 |

- **새 세션 모의 독해**: 통과. 문구 전수표, 넣을 코드, 고칠 테스트 위치, 검사 명령이 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
