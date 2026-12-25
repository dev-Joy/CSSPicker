# Plan: 빈·로딩·비활성·선택 상태 피드백 명확화
- Intent: [INT-20261224-125449](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-24T12:54:49+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: `@csspicker/embed` 한 패키지의 표시 변경이다. 새 prop은 모두 선택값이라 호환되고, 공유 스키마·메시지·저장 데이터·의존성은 바뀌지 않는다. 파일이 20개이고 상태 연결이 있어 Tier 1은 아니다.
- **추가 확인**: 색·크기·애니메이션은 단위 테스트로 확인할 수 없어 e2e와 브라우저 실측을 더한다.
- 배포·계약 자산 경로 변경과 규칙 4 사전 승인 사유는 없다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: 지금 무엇을 편집하는지, 무엇을 기다리는지, 왜 못 쓰는지를 화면만 보고 알 수 있어야 한다.
- **공통**: 파일 경로는 `packages/embed/` 기준이다. 라인이 다르면 spec에 적은 문자열로 찾는다.
- **의존**: Step 1·2·3은 Step 0 뒤에 하며 서로 독립이다. Step 4는 모두에 의존한다.

### Step 0. 선행 확인
- **변경 파일**: 없음
- **작업**: INT-20261224-125447과 INT-20261224-125448의 변경이 커밋되어 있는지 확인한다. 커밋 전이면 아래 `git checkout --` 롤백이 그 변경까지 지우므로 착수하지 않는다. spec §3의 위치를 다시 확인하고, `pnpm build` 후 번들 크기, `pnpm lint`의 기존 위반, 420px·320px 화면을 기준으로 기록한다.
- **검증**: `git status --short`에 `packages/embed` 변경이 없다.
- **롤백**: 해당 없음

### Step 1. 편집 중 행과 로딩 표시
- **변경 파일**: `components/QueueItemRow.tsx`, `components/BatchQueue.tsx`, `embed/InspectorPanel.tsx`, `embed/styles.css`, `components/QueueItemRow.test.tsx`, `components/BatchQueue.test.tsx`, `embed/InspectorPanel.test.tsx`
- **작업**: spec §6 (a)·(b)를 `QueueItemRow` → `BatchQueue` → `InspectorPanel` → `styles.css` 순으로 적용한다.
- **검증**: U-1·U-2·U-5 통과
- **롤백**: 7개 파일 `git checkout --`
- **충족**: FR-1·FR-2·FR-3

### Step 2. 비활성 사유
- **변경 파일**: `components/RangeInput.tsx`, `components/PlaygroundNumberField.tsx`, `components/PlainControlsSection.tsx`, `components/ScopeSelector.tsx`, `components/PlainControlsSection.test.tsx`, `components/ScopeSelector.test.tsx`
- **작업**: spec §6 (c)를 적용한다. `PlaygroundNumberField.tsx:63`의 단위 색도 여기서 바꾼다.
- **검증**: U-3·U-4 통과
- **롤백**: 6개 파일 `git checkout --`
- **충족**: FR-4·FR-5

### Step 3. 문구 색·크기
- **변경 파일**: `embed/InspectorPanel.tsx`, `components/BatchQueue.tsx`, `components/HoverPinToggle.tsx`, `components/PreviewEmulationToggle.tsx`, `components/ConnectionStatus.tsx`, `components/Breadcrumb.tsx`, `components/EditPanel.tsx`, `components/NoteInput.tsx`, `components/AgentPreviewPanel.tsx`
- **작업**: spec §6 (d)의 나머지 클래스를 바꾼다. 문구와 속성은 바꾸지 않는다.
- **검증**: Step 2까지 끝난 상태에서 `grep -rn "text-slate-400" packages/embed/embed packages/embed/components --include=*.tsx`의 결과가 `Breadcrumb.tsx`의 `›` 1곳뿐이다.
- **롤백**: 이 단계의 클래스만 되돌린다. `InspectorPanel`·`BatchQueue`는 Step 1 변경을 남긴다.
- **충족**: FR-6

### Step 4. 전체 검증과 브라우저 실측
- **변경 파일**: 없음
- **작업**: §4의 명령과 실측을 수행하고, 코드 변경이 spec §3의 20개 파일뿐인지 `git status --short`로 확인한다.
- **검증**: §4 합격 기준 충족
- **롤백**: §5 전체 롤백
- **충족**: AC-1~AC-9

## 3. Intent 태스크 매핑
`active` 전이 때 intent의 `T-01 (착수 시 분해 예정)`을 아래로 바꾼다.
| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P2] 선행 확인과 기준 기록 | 전체 | Step 0 |
| T-02 [P2] 편집 중 행과 로딩 표시 | ①·② | Step 1 |
| T-03 [P2] 비활성 사유 | ③ | Step 2 |
| T-04 [P2] 문구 색·크기 | ④ | Step 3 |
| T-05 [P2] 전체 검증과 브라우저 실측 | 전체 | Step 4 |

- 인계 지시의 구현 순서(INT-20261224-124452 → INT-20261224-124453 → INT-20261224-124920 → INT-20261224-125447·INT-20261224-125448·INT-20261224-125449)에서 이 작업이 마지막이다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 20개, 기준 ≤3개)·③(FR 7건 + AC 9건 = 16건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0, 기존 단언 수정 없음 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` | exit 0 |
| 린트 | `pnpm lint` | Step 0에서 기록한 기존 위반 외 새 위반 0건 |
| 포맷 | `pnpm exec oxfmt --check <변경 파일 20개>` | exit 0 |
| 빌드 | `pnpm build` | exit 0, 번들 583,680B 미만. e2e 전에 반드시 실행 |
| e2e | `pnpm test:e2e --project=ui-shadcn` | exit 0. 환경 문제로 못 돌리면 사유를 보고한다 |

### 단위 테스트
| ID | 파일 | 내용 |
| :--- | :--- | :--- |
| U-1 | `QueueItemRow.test.tsx` | `editing`이면 `li`에 `aria-current="true"`와 `편집 중`이 있고 기본값이면 둘 다 없다. `:349` 로딩 사례에서 `[data-root-controls]`의 `aria-busy="true"`와 `.cp-live`를 확인하고, 로딩이 끝나면 `aria-busy`가 없다 |
| U-2 | `BatchQueue.test.tsx` | `editingChangeId`를 주면 `[aria-current="true"]`가 1개이고 `data-change-id`가 같다. 주지 않으면 0개다 |
| U-3 | `ScopeSelector.test.tsx` | 비활성 행의 label에 `opacity-50`이 없고 설명에 `text-amber-700`이 있다. 활성 행에는 `text-amber-700`이 없다 |
| U-4 | `PlainControlsSection.test.tsx` | `:112` 사례(`padding: 5%`)에서 숫자 입력과 range의 `aria-describedby`가 사유 문단 `id`와 같다. 정상 값이면 속성이 없다 |
| U-5 | `InspectorPanel.test.tsx` | `:97` 사례의 Pick·컨텍스트 흐름을 재사용한다. 초안 생성 후 1개, 새 `PICK_RESULT` 직후 0개, 선택 없이 `DOM_MOVE_COMMITTED`만 오면 0개다 |

U-2·U-5의 단언은 `section[aria-label="배치 큐"]` 안으로 한정한다.

### 관련 e2e (수정하지 않음)
`edit-plain-controls`(비활성과 사유 문구), `project-root-candidates`(후보 목록), `pick-panel-passthrough`(빈 상태 문구), `[data-change-id]`를 쓰는 `token-batch`·`style-request`·`force-release`·`preview-release`·`daemon-429-notices`·`project-root-unresolved`.

### 브라우저 실측 (Tailwind가 없는 페이지와 있는 페이지)
| ID | 확인 | AC |
| :--- | :--- | :--- |
| M-1 | Pick 후 해당 행만 `편집 중`, 왼쪽 막대 3px, 테두리 sky-700. 전송 후 사라짐 | AC-1·AC-2 |
| M-2 | 선택 없이 DOM 이동만 하면 표시 없음 | AC-2 |
| M-3 | 후보 조회 응답을 지연시켜 점 깜빡임과 `aria-busy` 확인. 모션 감소 설정에서는 `animation-name: none`, 점과 문구는 유지 | AC-3 |
| M-4 | `ScopeSelector` 비활성 행의 `opacity` 1, 사유 amber-700. 활성 행과 구분되는지 스크린샷 | AC-4 |
| M-5 | 비활성 숫자 입력·range의 접근성 설명이 사유 문구와 같음 | AC-5 |
| M-6 | spec §6 (d) 변경 지점의 글자 크기와 실제 배경 기준 대비. `ScopeSelector` hover 배경 포함 | AC-6 |
| M-7 | 420px·320px에서 `ConnectionStatus`·`HoverPinToggle`·`PreviewEmulationToggle`의 줄바꿈을 Step 0과 비교 | 참고 |
| M-8 | 새 콘솔 오류 0건 | AC-9 |

## 5. 리스크 · 파급
- **파급**: embed 패널 사용자 전체에게 보인다. 동작은 바뀌지 않고 표시만 바뀐다.
- **제약**: 요청 범위만 최소 수정한다. embed에서 Node 내장 모듈을 import하지 않는다. 신규 라이브러리가 없어 `THIRD_PARTY_NOTICES.md`는 바꾸지 않는다.
- **결정 준수**: D-01·D-03에 따라 `components/ui`, 디자인 토큰, 레이아웃 구조, raw 컨트롤 스타일은 바꾸지 않는다. `border-sky-700` 유틸리티와 sky-50 배경은 쓰지 않는다(spec S-2).
- **제외 파일**: `AgentRunStatus`와 `ValueSlider`는 intent에 있지만 수정하지 않는다(spec §2). INT-20261225-003524가 `ValueSlider`를 지워도 이 작업에 영향이 없다.
- **주요 리스크**: 비활성 행이 활성처럼 보일 수 있다(spec R-1). M-4에서 구분되지 않으면 완료하지 않고 수정한다.
- **후속 작업**: INT-20261224-130819~INT-20261224-130822는 같은 파일을 고치므로 착수 때 라인을 다시 확인한다. 후속 후보 3건은 spec §2에 있다.
- **전체 롤백**: 커밋 전이면 20개 파일을 `git checkout --`으로 되돌리고, 커밋 후면 `git revert`한다. 이후 `pnpm build`로 dist를 다시 만든다. 데이터·설정 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0 선행 확인"] --> S1["Step 1 편집 중 행·로딩"]
  S0 --> S2["Step 2 비활성 사유"]
  S0 --> S3["Step 3 문구 색·크기"]
  S1 --> S4["Step 4 전체 검증·실측"]
  S2 --> S4
  S3 --> S4
  S4 -- "불합격" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S4
  S4 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F
  C -- "PASS" --> D["완료 처리"]
```
