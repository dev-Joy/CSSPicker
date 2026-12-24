# Plan: PickToolbar 'Pick 시작' 버튼 주 동작 강조
- Intent: [INT-20261224-124453](intent.md) | Tier: 2 | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T12:49:47+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: 변경은 `packages/embed` 한 패키지의 3개 파일이고 props·공유 계약은 그대로다. 다만 UI 표현과 CSS 우선순위, 생성 CSS 범위가 바뀌고 번들 여유가 작아 Tier 1로 볼 수 없다.
- **사전 승인(실행 규칙 4)**: 해당 없음. 아키텍처 개편, 파괴적 변경, 공용 모듈 계약 변경, DB 스키마 변경이 없다.
- **추가 확인**: 단위 테스트(happy-dom)는 CSS 계산 결과를 검증하지 못하므로 브라우저 확인을 더한다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: "pick선택 하는게 버튼인지도 잘 모르겠어"가 Tailwind를 쓰지 않는 페이지에서 해소되어야 한다.
- **공통**: 착수 직전 `git log`와 spec §3의 라인을 다시 확인한다. 아래 코드는 실측을 통과한 형태이므로 그대로 적용한다. 번들 여유가 112B라 클래스나 선언을 추가하면 빌드가 실패할 수 있다.

### Step 1. CSS 추가
- **변경 파일**: `packages/embed/embed/styles.css`
- **작업**:
  1. `:10` `@source not './**/*.test.{ts,tsx}';` 바로 뒤에 추가한다.

```css
@source not inline('container');
```

  2. `:27-40` `.cp-btn` 규칙 뒤, `:42` `.cp-embed-root` 앞에 추가한다. `@layer`로 감싸지 않는다.

```css
.cp-pick {
  background-color: var(--color-sky-700);
  &[aria-pressed='true'] {
    box-shadow: 0 0 0 3px #7dd3fc;
  }
  &[aria-pressed='true']:focus-visible {
    outline-offset: 4px;
  }
}

.cp-live::before {
  content: '●';
  margin-right: 4px;
  @media (prefers-reduced-motion: no-preference) {
    animation: cp-live 1.6s infinite;
  }
}

@keyframes cp-live {
  50% {
    opacity: 0.2;
  }
}
```

- **검증**: `pnpm --filter @csspicker/embed build` exit 0
- **롤백**: `git checkout -- packages/embed/embed/styles.css`
- **충족**: FR-1·FR-3·FR-5의 스타일, NFR-2

### Step 2. Pick 버튼 마크업 교체
- **변경 파일**: `packages/embed/components/PickToolbar.tsx`
- **작업**:
  1. `:40-49` Pick `ToggleButton`을 아래로 바꾼다. `ToggleButton` import는 DOM 이동이 계속 쓰므로 남긴다.

```tsx
        <Button
          variant="sky"
          size="md"
          aria-pressed={active}
          disabled={disabled}
          onClick={onToggle}
          className="cp-pick gap-1.5 font-medium"
        >
          <svg aria-hidden="true" width={14} height={14} fill="none" stroke="currentColor">
            <path d="M7 0v4m0 6v4M0 7h4m6 0h4M2 7a5 5 0 0 1 10 0A5 5 0 0 1 2 7" />
          </svg>
          {active ? 'Pick 끄기' : 'Pick 시작'}
        </Button>
```

  2. Redo 버튼 블록(`:73-83`) 뒤, 버튼 행을 닫는 `</div>`(`:84`) 앞에 추가한다.

```tsx
        {active ? <span className="cp-live text-xs text-sky-700">선택 중</span> : null}
```

- **검증**: `pnpm --filter @csspicker/embed typecheck`, `pnpm --filter @csspicker/embed build`(583,680B 미만, 실측 기준 583,568B)
- **롤백**: `git checkout -- packages/embed/components/PickToolbar.tsx`
- **충족**: FR-1~FR-6, AC-8

### Step 3. 단위 테스트 추가
- **변경 파일**: `packages/embed/components/PickToolbar.test.tsx`
- **작업**: 기존 단언은 그대로 두고 `:22` 뒤에 테스트 1건을 추가한다.

```tsx
  it('emphasizes the Pick toggle with a filled button and a decorative icon', () => {
    const { container, rerender } = render(
      <PickToolbar active={false} onToggle={() => undefined} onToggleMove={() => undefined} />,
    );
    const [pick, move] = Array.from(container.querySelectorAll('button'));
    expect(pick?.className).toContain('cp-pick');
    expect(pick?.className).toContain('text-white');
    expect(pick?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(move?.className).not.toContain('cp-pick');
    expect(move?.className).toContain('bg-white');
    expect(container.querySelector('.cp-live')).toBeNull();

    rerender(<PickToolbar active onToggle={() => undefined} onToggleMove={() => undefined} />);
    const live = container.querySelector('.cp-live');
    expect(live?.textContent).toBe('선택 중');
    expect(live?.closest('button')).toBeNull();
  });
```

- **검증**: `pnpm --filter @csspicker/embed test`
- **롤백**: `git checkout -- packages/embed/components/PickToolbar.test.tsx`
- **충족**: AC-6

### Step 4. 브라우저 확인
- **변경 파일**: 없음(측정 스크립트는 저장소 밖 임시 폴더에 둔다)
- **작업**:
  1. 루트의 `@playwright/test` Chromium을 쓴다. 로컬 HTTP 서버(`127.0.0.1`)가 빈 HTML과 `packages/embed/dist/inspector.iife.js`(`/__csspicker/inspector.js` 경로)를 제공한다. 데몬 없이도 Pick 전환이 동작한다.
  2. 미등록 호스트는 빈 페이지, 등록 호스트는 번들 CSS의 `@property` 규칙을 문서 `<style>`에 넣은 페이지로 준비한다.
  3. 열린 shadow root의 `.cp-pick`과 `.cp-live::before` 계산 스타일을 비활성·활성·Tab 포커스에서 읽는다. `transition-colors`가 outline 색도 전환하므로 포커스 후 400ms 기다린다.
  4. `reducedMotion: 'reduce'`와 뷰포트 폭 320px에서 반복한다.
  5. `pnpm test:e2e --project=ui-shadcn`을 실행한다.
- **검증**: AC-1~AC-5, AC-7, AC-9. 한글 글꼴이 있는 환경에서 420px 패널의 줄바꿈과 disabled 모양을 화면으로 확인한다.
- **롤백**: 임시 파일 삭제
- **충족**: AC-1~AC-5, AC-7, AC-9

### Step 5. 최종 검증
- **변경 파일**: 없음
- **작업**: §4의 명령을 모두 실행하고 `git diff --stat`에서 코드 변경이 3개 파일뿐인지 확인한다.
- **검증**: §4 합격 기준
- **롤백**: 3개 파일 `git checkout --`
- **충족**: AC-6~AC-9

## 3. Intent 태스크 매핑
| intent 태스크 | Step | 제안 결과 |
| :--- | :--- | :--- |
| T-01 [P2] (착수 시 분해 예정) — (intent.md에 태스크 미분해) | Step 1~5 | 비활성: sky 채움 버튼 + 조준선 아이콘 / 활성: ring 강조 + '선택 중' 점멸 인디케이터 |

- 인계 지시("구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 작성")는 이 두 문서로 충족된다. 태스크 분해는 `active` 전이 때 위 Step 기준으로 한다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ③(FR 6건 + AC 9건 = 15건, 기준 ≤3건) 미충족 / 방식: 1-pass

| 구분 | 명령·방법 | 합격 기준 |
| :--- | :--- | :--- |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` | exit 0 |
| 빌드 | `pnpm --filter @csspicker/embed build` | exit 0, 583,680B 미만 |
| 린트 | `pnpm lint` (루트) | exit 0 |
| 포맷 | 변경한 3개 파일에 `pnpm exec oxfmt --check <파일>` | exit 0. 루트 `pnpm format:check`는 기존 11개 파일 때문에 이미 exit 1이라 기준으로 쓰지 않는다 |
| E2E | `pnpm test:e2e --project=ui-shadcn` (빌드 선행) | exit 0 |

브라우저 확인:

| 항목 | 합격 기준 | AC |
| :--- | :--- | :--- |
| 채움·대비 | 두 호스트에서 sky-700 배경, 흰 글자, 4.5:1 이상(실측 `5.86`/`5.61`/`5.33`) | AC-1 |
| 아이콘 | 폭 14px, 접근성 이름이 라벨과 동일 | AC-2 |
| ring·포커스 | ring `rgb(125, 211, 252)` 3px, 포커스 `2px solid rgb(14, 165, 233)` offset `4px` | AC-3 |
| 선택 중 | 활성일 때만 표시, 점의 `opacity` 변화 | AC-4 |
| 모션 최소화 | `animation-name: none`, `opacity` 1 | AC-5 |
| 320px 폭 | 버튼 행·패널의 `scrollWidth`가 `clientWidth` 이하 | AC-9 |
| 콘솔 | 새 오류 0건 | - |

## 5. 리스크 · 파급
- **파급**: embed 패널 사용자(Pick 첫 진입)에게 보이는 Pick 버튼만 바뀐다. DOM 이동·Undo/Redo와 AgentPreviewPanel 토글은 그대로다.
- **제약**: 요청 범위만 최소 수정한다. 신규 라이브러리를 도입하지 않고 번들 상한을 올리지 않는다. 라벨 문구와 hint는 건드리지 않는다(각각 INT-20261224-130819, INT-20261224-124920).
- **결정 준수**: D-03의 폐기 대안(테두리만 진하게, 전폭 대형 버튼)으로 돌아가지 않는다. D-01·D-04에 따라 공통 `Button`·`ToggleButton`은 수정하지 않고, D-02에 따라 구현은 사용자 지시 후 시작한다. Tailwind `ring-*`·`shadow-*`·`focus-visible:outline-2`와 전역 `--tw-*` 보정도 쓰지 않는다.
- **번들 초과(R-1)**: 구현 중 다른 커밋으로 기준 크기가 늘었다면 먼저 `git log`로 원인을 확인한다. `.cp-live`의 `margin-right`처럼 기능과 무관한 선언부터 줄이고, 그래도 넘으면 중단하고 보고한다.
- **`.container` 제외(R-2)**: 빌드 후 생성 CSS를 변경 전과 비교해 다른 유틸리티가 사라지지 않았는지 확인한다.
- **후속 작업**: 남은 번들 여유(약 112B)를 INT-20261224-124920·INT-20261224-125448·INT-20261224-130819 착수 시 전달한다.
- **전체 롤백**: 3개 파일을 `git checkout --`으로 되돌리고 다시 빌드한다. 데이터·설정 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["사용자 구현 지시"] --> S1["Step 1 CSS 추가"]
  S1 --> S2["Step 2 Pick 버튼 교체"]
  S2 --> B{"빌드 583,680B 미만?"}
  B -- "아니오" --> R["선언 축소, 불가하면 중단·보고"]
  R --> S2
  B -- "예" --> S3["Step 3 단위 테스트"]
  S3 --> S4["Step 4 브라우저·E2E 확인"]
  S4 -- "불합격" --> S1
  S4 -- "합격" --> S5["Step 5 최종 검증"]
  S5 --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> C
  C -- "PASS" --> D["사용자 확인 후 완료 처리"]
```
