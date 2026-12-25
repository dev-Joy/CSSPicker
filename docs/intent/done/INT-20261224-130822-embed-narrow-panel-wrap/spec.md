# Spec: 좁은 패널 폭 대응(버튼 줄바꿈·넘침 방지)
- Intent: [INT-20261224-130822](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T13:08:22+09:00

> 코드 위치는 2026-12-25 작업 트리 기준이다. `24a54ff`에 INT-20261224-130821의 미커밋 변경이 더해진 상태이며, 그 변경의 커밋이 이 작업의 선행 조건이다(`0679905`로 충족). 인용 라인은 이 작업의 구현 전 위치다. 약칭: `E/` = `packages/embed/`, `C/` = `packages/embed/components/`, `IP` = `packages/embed/embed/InspectorPanel.tsx`, `vp` = 뷰포트 폭(px). `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 결정(§9), `(P-n)`은 구현 첫 단계에서 확인한 전제(§9)다. `[실측]`은 앞선 작업의 측정 기록, `[계산]`은 맑은 고딕 버튼 폭을 더해 얻은 값으로 아직 브라우저에서 확인하지 않았다.

## 1. 개요
- **원 요구**: "UI 개선방향좀 pick선택 하는게 버튼인지도 잘 모르겠어? 경계선도 안보이고 이런것처럼 전반적으로 UI가 불친절한거같아." / 후속 지시(2026-12-24): "5개 영역 조사해서 intent 등록해줘"(용어·첫 사용 안내·오류 메시지·접근성·패널 크기 대응) (출처: 대화 요청)
- **문제**: 패널 폭은 `min(420px, calc(100vw - 24px))`로 좁아지는데 여러 버튼 행에 `flex-wrap`이 없다. 좁은 뷰포트나 창에서 embed 패널을 쓰는 사용자가 영향을 받는다. 결함은 두 종류다.
  - **글자 접힘(주된 문제)**: 한글은 글자 사이에서 줄이 바뀐다. 그래서 행이 넘치는 대신 버튼과 배지가 눌려 '초/안'처럼 접힌다.
  - **실제 넘침**: `HoverPinToggle`은 vp 320에서 테두리 밖으로 나간다 `[실측]`.
- **해결**: 접히거나 넘치는 행에 `flex-wrap`을 주고, 줄어들면 안 되는 배지·라벨은 폭을 지킨다. 되돌리기·다시 실행은 한 묶음으로 옮기고, 끊기지 않는 긴 문자열은 패널 안에서 줄을 바꾼다.
- **측정 원칙**: 패널 바깥쪽 `scrollWidth`만 재면 두 결함을 모두 놓친다. 글자 접힘과 안쪽 상자의 넘침을 따로 잰다(§6.4).
- **다음 단계**: `plan.md` Step 1부터 진행한다.

### intent 문구와 다른 점
완료 보고에서 사용자에게 알린다.

| 항목 | intent | 이 명세 |
| :--- | :--- | :--- |
| 수정 파일 | 모듈 6개 | 목록 밖 소스 7개를 더한다: `HoverPinToggle`, `ConnectionStatus`, `StatusBadge`, `PickToolbar`, `PlainControlsSection`, `Breadcrumb`, `AgentPreviewPanel`. 제안 결과 ②(320px 넘침 0건)와 제목의 '버튼 줄바꿈'을 채우려면 필요하다. 파일별 이유는 §3에 적었다 |
| `EditPanel.tsx` | 모듈 목록에 포함 | 고칠 것이 없어 바꾸지 않는다(S-7) |
| `min-w-0` | 제안 결과 ①의 수단 중 하나 | 새로 넣지 않는다. 버튼 행에는 `flex-wrap`이 맞고, 말줄임이 필요한 큐 행 왼쪽에는 이미 있다(`C/QueueItemRow.tsx:107`) |
| 헤더 버튼 묶음(`IP:892`) | `flex-wrap`이 없는 행으로 인용 | 바깥 `header`(`:890`)와 묶음 양쪽에 준다. 묶음은 vp 320에 들어가지만 맑은 고딕 vp 240·250에서 접혔다(P-3) |

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- §6.1의 클래스·CSS 변경과 `PickToolbar`의 묶음 1개.
- 단위 테스트 U-1~U-5, 신규 e2e `e2e/tests/ui/panel-narrow.spec.ts`(N-1~N-5).
- 보장 기준은 vp 320 이상, 패널 위치 3종(띄우기·우측·하단)이다(S-6).

### Out-of-scope
- 레이아웃 구조 변경, 디자인 토큰 전면 개편(D-01), 패널 크기 조절 기능(D-04).

### 비목표
- 패널 크기 조절과 위치 3종의 구조 변경.
- 토큰·문구 변경.
- FAB(패널을 여닫는 떠 있는 버튼)가 우측·하단 패널을 덮는 문제.
- embed에 마운트되지 않는 컴포넌트(PairingBanner·AgentRunStatus 등).
- 공백 없는 긴 시안 라벨.

### 다른 intent와의 경계
| intent | 경계 |
| :--- | :--- |
| INT-20261224-130821 | 같은 `IP`·`PickToolbar`·`QueueItemRow`·`BatchQueue`를 바꾸는 중이다. 커밋된 뒤 착수한다. 새 단축키 안내의 320px 확인은 이 작업이 맡는다(P-4) |
| INT-20261225-003530 | '미리보기 중' 배지(`C/AgentPreviewPanel.tsx:115`)와 공통 `Badge`는 그 작업에 남긴다. 그 intent는 이 작업이 `AgentPreviewPanel`을 건드리지 않는다고 보고 분리했으나, 여기서는 배지와 무관한 닫기 버튼 한 줄(`:81`)만 고친다 |
| INT-20261225-003529 | `styles.css`의 `.cp-embed-panel`과 `HoverPinToggle`이 겹치지만 고치는 줄이 다르다. 포커스 링 잘림은 다루지 않는다 |
| INT-20261225-003526 | `IP` 분리는 이 작업 뒤에 한다. 먼저 하면 라인이 모두 어긋난다 |

## 3. 영향 시스템 · 모듈 · 데이터
합계 18개 파일이다. 데이터·API·스키마 변경: (해당 사항 없음).

| 구분 | 파일 |
| :--- | :--- |
| 소스, intent 목록 안(5) | `E/embed/styles.css`, `IP`, `C/BatchQueue.tsx`, `C/QueueItemRow.tsx`, `C/PreviewEmulationToggle.tsx` |
| 소스, intent 목록 밖(7) | 아래 표 |
| 단위 테스트(5) | `C/StatusBadge.test.tsx`, `C/PickToolbar.test.tsx`, `C/ConnectionStatus.test.tsx`, `C/PlainControlsSection.test.tsx`, `C/AgentPreviewPanel.test.tsx` |
| e2e(신규 1) | `e2e/tests/ui/panel-narrow.spec.ts` |

| 목록 밖 파일 | 포함 이유 |
| :--- | :--- |
| `C/HoverPinToggle.tsx` | vp 320에서 실제로 넘친 행이다 `[실측]` |
| `C/ConnectionStatus.tsx` | 안내가 길면 상태 점과 라벨이 눌린다 |
| `C/StatusBadge.tsx` | 큐 행의 상태 배지가 '초/안'으로 접힌다 |
| `C/PickToolbar.tsx` | '다시 실행'만 다음 줄로 떨어진다 |
| `C/PlainControlsSection.tsx` | '기본값' 배지가 선택지 옆에서 눌린다 |
| `C/Breadcrumb.tsx` | 끊기지 않는 긴 컴포넌트 이름이 넘친다 |
| `C/AgentPreviewPanel.tsx` | 수정 안내의 '닫기' 버튼이 긴 문장 옆에서 눌린다 |

- **바꾸지 않는 파일**: `C/EditPanel.tsx`(S-7), `C/ui/Badge.tsx`(S-2). `docs/code-asset-index/COMPONENTS.md`는 export가 그대로라 바꾸지 않는다.

### 패널 폭
| 위치 | 코드 | 폭 | 내용 폭(테두리 2 + `p-3.5` 28 제외) |
| :--- | :--- | :--- | :--- |
| 띄우기 | `E/embed/styles.css:144-150` | `min(420px, 100vw - 24px)`, `right: 16px` | vp 320→266, 360→306, 420→366, 444 이상→390 |
| 우측 | `E/embed/styles.css:152-157` | 같은 식, `right: 0` | 같음 |
| 하단 | `E/embed/styles.css:159-165` | `left: 0; right: 0`(뷰포트 전체) | vp 320→290, 360→330, 420→390 |

- `min-width`가 없어 코드상 하한은 없다. 데스크톱에서는 창 축소보다 확대(150~200%)나 개발자 도구 때문에 좁아질 가능성이 크다(일반 지식, 미확인).
- 패널에 세로 스크롤바가 보이면 내용 폭이 15~17px 더 준다. "vp 320 + 스크롤바 17px"은 vp 303과 같다. 헤드리스 기록은 스크롤바 0이다 `[실측]`.
- 안쪽 상자의 내용 폭(vp 320): 큐 헤더·`EditPanel` 244, 큐 행 222, `HoverPinToggle` 200.

### intent 인용과 현재 위치
| intent 인용 | 현재 위치 |
| :--- | :--- |
| `packages/embed/embed/styles.css:49`·`:58` 폭 | `:147`·`:156` |
| `packages/embed/embed/styles.css:65` `max-height: 60vh;` | `:163` |
| `packages/embed/embed/styles.css:41` `overflow: auto;` | `:139` |
| `packages/embed/embed/InspectorPanel.tsx:768` | `:892` |
| `packages/embed/components/BatchQueue.tsx:87`·`:114` | `:92`·`:119` |
| `packages/embed/components/QueueItemRow.tsx:294` | `:311` |
| `packages/embed/components/PreviewEmulationToggle.tsx:57` | `:56` |
| `packages/embed/components/EditPanel.tsx:108` | `:119` |
| 양호 `packages/embed/components/QueueItemRow.tsx:96-99` `truncate` | `:109-112` |
| 양호 `packages/embed/embed/InspectorPanel.tsx:972` | `:1117` |
| 양호 `packages/embed/components/Breadcrumb.tsx:27` | 동일 |
| `packages/embed/embed/styles.css:4`·`:6` | 동일 |

## 4. 기능 요구사항 (FR-n)
- **FR-1** (행 줄바꿈): 헤더, 미리보기 토글, 마우스 올림 상태 고정, 큐 헤더의 두 묶음, 큐 행의 동작 줄은 폭이 모자라면 버튼 단위로 줄을 바꾼다. 버튼 글자는 접히지 않는다(S-1·S-8).
- **FR-2** (배지·라벨 보존): 큐 행의 상태 배지는 한 줄을 지키고 여러 개면 배지 단위로 줄을 바꾼다. 연결 상태의 점과 라벨, '기본값' 배지, 수정 안내의 '닫기' 버튼은 줄어들지 않는다(S-2).
- **FR-3** (한 묶음): 되돌리기와 다시 실행은 항상 같은 줄에 있다(S-4).
- **FR-4** (긴 문자열): 끊기지 않는 긴 이름·경로·skip 사유는 상자 안에서 줄을 바꾼다(S-3·S-5).
- **FR-5** (조건부, 패널 위치): P-1이 재현되면 페이지 스크롤바가 있어도 띄우기·우측 패널이 화면 안에 들어오게 한다. 재현되지 않으면 바꾸지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (불변)**: 공용 계약·스키마·export 시그니처·컴포넌트 prop·문구·접근성 이름은 그대로다.
- **NFR-2 (번들)**: 583,680B(`570 * 1024`, `packages/embed/scripts/build-embed.mjs:18`) 미만이어야 한다. 작업 트리의 현재 빌드 산출물은 573,744B로 여유는 9,936B다. 증가는 수백 B로 예상한다.
- **NFR-3 (페이지 무관)**: 페이지의 Tailwind 유무와 관계없이 결과가 같다. 새 유틸리티는 `E/embed/styles.css:2`·`:9`의 `@source` 스캔으로 번들에 들어가 Shadow root에만 적용되고, 전역 변수나 `@property`에 의존하지 않는다. `gap-*`는 rem 기반이라 페이지의 `html` 글꼴 크기를 따르지만 기존 간격도 같다.
- **NFR-4 (콘솔)**: 콘솔 error 0건.
- **NFR-5 (의존성)**: 신규 라이브러리와 Node 내장 모듈 import가 없다.

## 6. 인터페이스 · 데이터 스키마
API·데이터 스키마 변경은 없다. §6.1은 P-1~P-4의 실측을 반영한 확정안이다. 재현되지 않아 뺀 행은 없다.

### 6.1 파일별 변경
| 파일:라인 | 현재 | 변경 | 근거 |
| :--- | :--- | :--- | :--- |
| `E/embed/styles.css:136-142` `.cp-embed-panel` | 선언 없음 | `overflow-wrap: break-word;` 추가(상속되므로 한 번만) | FR-4 |
| `IP:890` header | `flex items-center justify-between gap-2.5` | `flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5` | FR-1 |
| `IP:892` 헤더 버튼 묶음 | `flex items-center gap-1.5` | `flex flex-wrap items-center gap-1.5` | FR-1(P-3 재현) |
| `C/ConnectionStatus.tsx:59` 점 | `h-2.5 w-2.5 rounded-full` | 앞에 `shrink-0` | FR-2 |
| `C/ConnectionStatus.tsx:60` 라벨 | `font-medium` | `shrink-0 font-medium` | FR-2 |
| `C/PreviewEmulationToggle.tsx:56` | `flex items-center gap-2.5` | `flex flex-wrap items-center gap-x-2.5 gap-y-1.5` | FR-1 |
| `C/PickToolbar.tsx:66-89` | 되돌리기·다시 실행이 행의 직계 자식 | 두 조건식을 `<div className="flex gap-2">…</div>`로 감싼다. `:90` '선택 중'은 그 뒤에 둔다 | FR-3 |
| `C/HoverPinToggle.tsx:63` | `flex items-center justify-between gap-2.5` | `flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5` | FR-1 |
| `C/HoverPinToggle.tsx:64` | `flex items-center gap-2` | `flex flex-wrap items-center gap-2` | FR-1 |
| `C/PlainControlsSection.tsx:38` 기본값 배지 | `<Badge tone="muted" …>` | `className="shrink-0"` 추가 | FR-2 |
| `C/BatchQueue.tsx:92`·`:119` | `flex items-center gap-1.5` | `flex flex-wrap items-center gap-1.5` | FR-1 |
| `C/StatusBadge.tsx:43` | `inline-flex flex-wrap items-center gap-1.5 text-[11px]` | 끝에 `whitespace-nowrap` | FR-2 |
| `C/StatusBadge.tsx:48` skip 사유 배지 | `<Badge tone="danger-soft" …>` | `className="whitespace-normal [overflow-wrap:anywhere]"` 추가 | FR-4 |
| `C/QueueItemRow.tsx:311` | `flex items-center gap-2.5 border-t border-slate-100 pt-1.5` | `flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-1.5` | FR-1 |
| `C/Breadcrumb.tsx:37` | `flex items-center gap-1.5` | 끝에 `[overflow-wrap:anywhere]` | FR-4 |
| `C/AgentPreviewPanel.tsx:81` 닫기 | `<Button variant="ghost" size="xs" …>` | `className="shrink-0"` 추가 | FR-2 |

### 6.2 조건부 변경 (적용 확정)
P-1이 재현되어 `E/embed/styles.css:147`·`:156`의 `100vw`를 `100%`로 바꾼다. 이 파일은 이미 변경 대상이라 파일 수는 그대로다.

### 6.3 폭별 기대 배치
**전부 `[계산]`값이며** 맑은 고딕, 스크롤바 없음 기준이다. plan Step 1과 Step 6에서 실측과 대조한다. 줄 수는 글꼴에 따라 달라지므로 합격 기준이 아니다. 괄호 안은 한 줄에 필요한 폭이고, 칸 안의 괄호는 그 vp에서 쓸 수 있는 폭이다.

| 행 | vp 320 | vp 360 | vp 420 | 하단 vp 320 |
| :--- | :--- | :--- | :--- | :--- |
| 헤더(75+10+198=283) | 2줄: 제목 / 버튼 4개 | 1줄 | 1줄 | 1줄(290, 여유 7). 스크롤바가 있으면 2줄 |
| 연결 상태 '연결됨'(262) | 1줄. 스크롤바가 있으면 안내만 2줄 | 1줄 | 1줄 | 1줄 |
| 연결 상태 '인증 필요'(약 390) | 점·라벨 유지, 안내만 여러 줄 | 같음 | 같음 | 같음 |
| 미리보기 토글(269) | 2줄: 배경 / 화면 크기 | 1줄 | 1줄 | 1줄 |
| PickToolbar 기본(393) | 2줄: 선택·순서 / 되돌리기·다시 실행 | 2줄, 같은 구성 | 2줄, 같은 구성 | 2줄, 같은 구성 |
| PickToolbar '순서 바꾸기 끄기'(첫 줄 271) | 3줄 | 2줄 | 2줄 | 2줄 |
| 큐 헤더(176+10+184=370) | 2줄: 필터 / 초기화·전송 | 2줄 | 2줄(344) | 2줄 |
| 큐 행 '초안' 배지 | 1줄, 왼쪽 글이 말줄임 | 같음 | 같음 | 같음 |
| 큐 행 선점 + 해제 확인(284) | 2줄 | 2줄(262) | 1줄(322) | 2줄(246) |
| HoverPin 꺼짐(268) | 2줄: 버튼·선택은 다시 나뉨 | 2줄(240) | 1줄(300) | 2줄 |
| HoverPin 켜짐(310) | 3줄: 버튼 / 선택 / 고정 중 | 3줄 | 2줄 | 3줄 |

- **실측과 다른 칸**: 하단 vp 420의 큐 헤더는 계산상 2줄이지만 실측은 1줄이다.
- 폭이 420px로 고정되는 vp 444 이상에서도 PickToolbar는 2줄이다(393 > 390). 높이 72px `[실측]`는 그대로이고 '다시 실행'만 혼자 떨어지지 않는다.
- 미리보기 토글은 vp 320에서 줄이 늘어 84px보다 높아질 수 있다. 버튼 글자가 접히지 않는 쪽을 택한 결과다.

### 6.4 측정 함수 `layoutIssues`
e2e와 실측 스크립트가 같은 함수를 쓴다.
```ts
const layoutIssues = (page: Page) =>
  page.locator('[data-cp-embed-panel]').evaluate((panel) => {
    const lineTops = (el: Element): number => {
      const tops: number[] = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        for (const rect of range.getClientRects()) {
          if (!tops.some((top) => Math.abs(top - rect.top) < 6)) tops.push(rect.top);
        }
      }
      return tops.length;
    };
    const contentWidth = (el: Element): number => {
      const style = getComputedStyle(el);
      return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    };
    const name = (el: Element) => (el.textContent ?? '').trim().slice(0, 30);
    const all = [panel, ...panel.querySelectorAll('*')];
    return {
      overflow: all
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
        .filter((el) => !el.matches('.truncate, input, textarea, select, option'))
        .map(name),
      // 버튼이 줄 전체를 차지하고도 모자랄 때만 글자 접힘을 허용한다.
      folded: [...panel.querySelectorAll('button')]
        .filter((el) => el.clientWidth > 0 && lineTops(el) > 1)
        .filter((el) => el.getBoundingClientRect().width < contentWidth(el.parentElement!) - 1)
        .map(name),
    };
  });
```

## 7. 예외 · 엣지 케이스
1. **버튼 하나가 줄 전체보다 긺**: 글자 접힘을 허용한다. 시안 라벨은 80자까지 가능하다(`packages/shared/src/schemas/preview.ts:49`).
2. **배지 3개 이상**: 배지 단위로 줄이 바뀌고 왼쪽 경로는 말줄임한다. 가장 긴 배지일 때 왼쪽은 vp 320에서 약 99px `[계산]`이다(R-4).
3. **skip 사유**: 길이 제한이 없다(`packages/shared/src/schemas/pending-change.ts:39`). 공백이 없어도 배지 안에서 줄을 바꾼다.
4. **세로 스크롤바**: vp 320에 스크롤바가 더해진 vp 303 상당에서도 접힘·넘침이 없어야 한다.
5. **vp 320 미만**: 보장 대상이 아니다. e2e는 vp 240부터(N-2의 띄우기·우측은 260부터) 훑는다. `EditPanel`의 '요소 상태' 행과 아래쪽 전송 버튼은 vp 240에서만 걸려 고치지 않는다.
6. **한글 글꼴이 없는 환경**: 글자 폭이 좁아(12px에서 약 7px `[실측]`, 맑은 고딕은 약 11~12px) 같은 vp에서도 결함이 드러나지 않을 수 있다. 그래서 폭을 훑는다. 그래도 남는 한계는 §9 '회귀 탐지 한계'에 적었다.
7. **말줄임 글과 입력칸**: `scrollWidth`가 큰 것이 정상이라 넘침 검사에서 뺀다.
8. **적용 범위 설명 글**: 맑은 고딕 vp 303 이하에서 두 줄이 된다. 버튼이나 배지가 아니므로 고치지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1·FR-4·FR-5): vp 320·360·420과 위치 3종에서 안쪽 상자를 포함해 가로 넘침 0건이다. P-1이 재현됐다면 페이지 스크롤바가 있어도 패널 왼쪽이 화면 안에 있다(재현됨. 자동 테스트가 없어 실측으로 확인한다).
- **AC-2** (FR-1·FR-2): 같은 조건에서 버튼과 상태 배지의 글자 접힘 0건이다. 버튼이 줄 전체를 차지하는 경우는 제외한다.
- **AC-3** (FR-3): 되돌리기와 다시 실행이 항상 같은 줄에 있다.
- **AC-4** (NFR-3): Tailwind가 있는 페이지와 없는 페이지에서 결과가 같다.
- **AC-5** (NFR-1·NFR-2·NFR-4·NFR-5): 단위·e2e 통과, 번들 583,680B 미만, 새 의존성 0건, 콘솔 error 0건이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 5개 영역 조사(zAgent-researcher) 결과 문제가 확인된 부분을 4개 intent로 등록한다(용어와 첫 사용 안내는 통합). embed에 마운트되지 않는 PairingBanner·AgentRunStatus, 디자인 토큰 전면 개편, 레이아웃 구조 변경은 제외한다. 근거: 사용자 지시 2026-12-24와 조사 결과. 폐기 대안: 5개 영역 각 1 intent.
- **D-02**: intent 등록만 하고 구현은 추후(spec/plan 선행). 폐기 대안: 즉시 구현.
- **D-03**: 그룹 4/4, 좁은 패널 폭 대응만 단독 분리한다. 근거: 독립 결과, 영향 경계, 의존 0, 독립 검증. 폐기 대안: 단일 intent로 묶음.
- **D-04**: 패널 크기 조절(resize) 기능은 제외한다. 근거: 기능 추가이며 레이아웃 구조 변경 제외 원칙. 폐기 대안: 사용자 resize 핸들 추가.

### 명세 단계 설계 결정
- **S-1**: 접히거나 넘치는 행에 `flex-wrap`을 준다. 원래 폭으로 줄을 먼저 나누므로 버튼 글자가 접히지 않는다. 폐기 대안: `.cp-btn`에 `white-space: nowrap`(80자까지 허용되는 시안 라벨이 넘친다).
- **S-2**: 배지는 `StatusBadge` 묶음에만 `whitespace-nowrap`을 준다. 여러 배지는 지금처럼 배지 단위로 줄이 바뀐다. 폐기 대안: 묶음에 `shrink-0`(배지 3개가 왼쪽 경로를 밀어냄), 공통 `Badge` 수정(INT-20261225-003530이 정할 몫).
- **S-3**: skip 사유는 길이 제한이 없으므로 예외로 줄바꿈을 허용한다.
- **S-4**: 되돌리기·다시 실행을 한 묶음으로 옮긴다. 폐기 대안: 한 줄에 맞추기(라벨·글자 크기 변경 필요), 현 상태 유지.
- **S-5**: 끊기지 않는 긴 이름·경로는 패널의 `overflow-wrap: break-word` 한 줄로 처리하고 `Breadcrumb`만 `anywhere`를 쓴다. 폐기 대안: 패널 전체 `anywhere`(최소 폭이 줄어 '0/500' 같은 짧은 글자가 접힐 수 있음), 문단마다 클래스 추가.
- **S-6**: 보장 기준은 vp 320이다. 그보다 좁은 폭은 e2e로 훑되 하한 CSS는 넣지 않는다. 폐기 대안: `min-width`(뷰포트보다 넓어짐), 컨테이너 쿼리(과함).
- **S-7**: `C/EditPanel.tsx`는 바꾸지 않는다. intent가 인용한 행(현재 `:119`)은 버튼 1개짜리이고 `:269` 행도 244px 안에 들어간다. `C/QueueItemRow.tsx:296`(재전송·삭제)도 약 105px라 제외한다.
- **S-8**: `BatchQueue`의 두 묶음은 vp 320에서 이미 들어간다(176·184 ≤ 244). 그래도 intent가 직접 인용한 행이고 200% 확대 수준(vp 250 안팎)에서 접히므로 포함한다.
- **S-9**: '미리보기 중' 배지는 INT-20261225-003530에 남긴다. 여기서는 닫기 버튼 한 줄만 고친다.

### 구현 중 확인한 전제
모두 plan Step 1에서 변경 전 번들로 확인했다.

| # | 전제 | 결과별 처리 | 결과 |
| :--- | :--- | :--- | :--- |
| P-1 | 페이지에 일반 스크롤바가 있으면 띄우기 패널의 왼쪽이 화면 밖으로 나간다(vp 320, 스크롤바 17px에서 -9px `[계산]`). 확인하려면 `ignoreDefaultArgs: ['--hide-scrollbars']`가 필요하다 | 재현: §6.2를 적용한다. 미재현: 그대로 둔다 | **재현**. 스크롤바 15px에서 왼쪽이 -7px였고 §6.2 적용 후 8px다. 자동 테스트는 없다 |
| P-2 | §6.1의 각 행이 실제로 접히거나 넘친다 | vp 303~420에서 재현되지 않은 변경은 뺀다(해당 테스트도 함께). 단 `BatchQueue`는 S-8대로 유지한다 | **재현**. `BatchQueue` 외 모든 행이 vp 303~420에서 재현됐다. `BatchQueue`는 맑은 고딕 vp 250 이하에서만 접혀 S-8대로 유지한다 |
| P-3 | §6.1에 없는 행이 잡힐 수 있다. 특히 `C/PlaygroundNumberField.tsx:52`('링크 상단 여백', 약 219/244 `[계산]`), `C/StyleRequestInput.tsx:245`, 루트 경로 입력칸 `C/QueueItemRow.tsx:248`·`IP:1138`, 헤더 버튼 묶음 `IP:892` | 접힘·넘침: 같은 방식의 클래스 1개만 추가하고 이 명세에 기록한다. 여백만 부족: 그대로 둔다. vp 320 미만에서만 잡히고 클래스 1개로 풀리지 않음: 보장 밖이므로 고치지 않고, 그 시나리오의 훑기 시작 폭만 올려 사유를 기록한다 | **일부 재현**. `IP:892`는 맑은 고딕 vp 240·250에서 접혀 `flex-wrap`을 더했다. `EditPanel`의 '요소 상태' 행과 아래쪽 전송 버튼은 vp 240에서만 걸려 고치지 않고 N-2의 시작 폭을 260으로 올렸다 |
| P-4 | INT-20261224-130820의 긴 오류 문구와 INT-20261224-130821의 `[data-move-shortcuts]`가 vp 320에서 세로로만 늘어난다 | 예상대로면 변경 없음. 넘치면 `break-word`를 적용한 뒤 다시 확인한다 | **예상대로**. vp 303·320에서 넘치지 않아 변경 없음 |

### 회귀 탐지 한계
- `BatchQueue`와 헤더 버튼 묶음(`IP:892`)의 접힘은 한글 글꼴이 있는 환경에서만 e2e가 잡는다.
- 연결 상태의 점·라벨, '기본값' 배지, 수정 안내의 '닫기'는 단위 테스트(클래스 단언)로만 지킨다.
- P-1의 패널 위치는 자동 테스트가 없다.

### 환경·재현
- 조사 대상은 `packages/embed/{embed,components,lib}/**/*.tsx`(`*.test.tsx` 제외)다. 미마운트 근거는 `packages/embed/embed/styles.css:4` `@source not '../components/AgentRunStatus.tsx';`와 `:6` `@source not '../components/PairingBanner.tsx';`다(조사 2026-12-24).
- 제약: 요청 범위만 최소 수정, `pnpm --filter @csspicker/embed test`로 검증, Node 내장 모듈 import 금지.
- intent의 가정 2건: 라벨 문자열 단언은 고칠 것이 없을 것으로 예상한다(`plan.md` §4). 넘침 여부는 Step 1에서 실측했다(위 전제 결과).

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | 줄이 늘어 패널이 길어진다 | 낮음 | 실측 후 수용한다 |
| R-2 | 글꼴에 따라 줄 수가 다르다 | 중간 | 테스트는 줄 수가 아니라 접힘·넘침만 본다 |
| R-3 | INT-20261224-130821이 같은 파일 4개를 바꾸는 중이다 | 중간 | 커밋 뒤 착수하고 라인을 다시 대조한다 |
| R-4 | 배지가 줄지 않아 vp 320에서 큐 행의 경로가 더 짧게 잘린다 | 낮음 | 수용한다. 배지 상태를 읽을 수 있는 쪽이 낫다 |

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §1(다른 점)·§4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3(현재 위치 대조)·§6.1 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§9 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-04:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §2(Step 1)·§4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정 2건 | §9 | §2(Step 1)·§4 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 | §2(Step 1)·§3 | 기록 |

- **새 세션 모의 독해**: 통과. 변경할 줄과 클래스, 측정 함수, 전제별 처리가 있어 두 문서만으로 착수할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
