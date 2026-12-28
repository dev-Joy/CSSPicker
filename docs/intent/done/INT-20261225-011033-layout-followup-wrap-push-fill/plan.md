# Plan: 배치 후속(줄바꿈·한쪽 밀기·채우기·칸 병합)
- Intent: [INT-20261225-011033](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:33+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: Tier 2 (Standard)
- **근거**: `packages/embed` 한 패키지에서 011031이 만든 규칙과 컨트롤을 확장한다. 공유 계약과 저장 구조는 바꾸지 않는다. 둘 중 하나를 바꿔야 하면 멈추고 등급을 다시 정한다.

## 2. 실행 순서 (Steps)
- **공통**: 원 요구는 토큰을 쓰지 않는 CSS 수정이다. 각 Step은 실패하는 테스트를 먼저 쓴다. 검증이 Exit 0일 때 다음으로 간다. 되돌릴 때는 그 Step의 파일만 되돌린다.
- **공통 검증**: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`

### Step 0. 착수 확인
- INT-20261225-011031이 끝나 `packages/embed/lib/layout/`, 대상 선택, `parentChange` 저장이 동작하는지 확인한다. 아니면 시작하지 않는다.
- INT-20261225-011032의 한쪽 여백과 `white-space`가 로컬 목록에 있는지 확인한다.
- **착수 조건**: 최신 코드를 빌드해 남은 여유(737,280 − 현재 크기)를 잰다. 이 건의 처음 추정 증가량 1,500 bytes(실제 18,200)보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다(583,680에서 737,280으로 올린 것은 사용자 승인).
- **검증**: `pnpm --filter @csspicker/shared build && pnpm --filter @csspicker/embed build`
- **되돌리기**: 변경 없음

### Step 1. 방향별 규칙
- **파일**: `packages/embed/lib/layout/`의 규칙 파일과 테스트, `packages/embed/lib/style-request/dictionary.ts`(속성 5종), `packages/embed/lib/preview/inline-style.ts`, `packages/embed/lib/edit-store/`(밀기 기록 `placed`), `packages/embed/lib/messages/types.ts`·`schemas.ts`·`install-content.ts`(컨트롤 상태)
- **먼저 실패할 테스트**: spec §6.1·§6.2의 모든 칸, reverse·rtl·`wrap-reverse`, 칸 수 상한, block과 `absolute` 거부, 반대쪽 `auto` 제거
- **작업**: `collect-preview-context.test.ts`의 로컬 속성 수를 5만큼 늘린다. 공유 목록 포함 단언은 유지한다.
- **검증**: 공통 검증
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-3·4·5·6·7·8·9, AC-4~9

### Step 2. 문장 해석
- **파일**: `packages/embed/lib/style-request/dictionary.ts`, `parse-style-request.ts`와 테스트, `packages/embed/components/StyleRequestInput.tsx`(안내)
- **먼저 실패할 테스트**: 시나리오 23개 중 문장이 있는 22개, `이것만`이 없는 문장, 부정, 순서 변경 안내, 줄바꿈 고르기 전 적용 0건
- **작업**: 말은 의도로만 바꾸고 CSS는 Step 1의 규칙이 만든다. 고르기 버튼은 011031·011032의 것을 쓴다.
- **검증**: 공통 검증
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-1·2·10·11, AC-1·2·3·10·11

### Step 3. 컨트롤
- **파일**: `packages/embed/components/LayoutControls.tsx`와 테스트
- **먼저 실패할 테스트**: 문장과 같은 선언, 쓸 수 없는 컨트롤의 비활성과 이유, 취소 원복, 부모와 선택 요소를 함께 확정
- **검증**: 공통 검증 + `pnpm --filter @csspicker/embed build`로 크기 측정
- **되돌리기**: 해당 파일 되돌림
- **충족**: FR-12·13, AC-10·12·13·14

### Step 4. 브라우저 검증과 문서
- **파일**: `e2e/tests/ui/layout-controls.spec.ts`(011031이 만듦), `README.md`
- **작업**: 실제 브라우저에서 밀기·채우기·칸 병합의 요소 위치를 재고, 취소와 전송을 확인한다. README의 로컬 지원 목록을 갱신한다.
- **검증**: §4 전체 명령
- **되돌리기**: 해당 파일 되돌림
- **충족**: AC-1·3·6·7·10·12·13

## 3. Intent 태스크 매핑
| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 (완료) | `넘치면 다음 줄로` | 1·2·3 |
| T-02 (완료) | 한쪽 밀기, 하나만 정렬 | 1·2·3 |
| T-03 (완료) | 채우기, 칸 병합 | 1·2·3 |
| T-04 (완료) | 배치가 없을 때 안내 | 1·2 |
| T-05 (완료) | 전체 검증 | 0·4 |

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 3개 초과)·③(FR+AC 3건 초과) 미충족 / 방식: 1-pass
- **전체 명령(모두 Exit 0)**: `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build` → `pnpm typecheck:e2e` → `pnpm test:e2e`
- **브라우저**: `ego-browser` → `Aside MCP` → 프로젝트 E2E 순. intent와 같은 환경은 teraplan `http://localhost:5173/user/login`이다. 실행 중인 서버는 끄지 않는다.

| 시나리오 | AC | 테스트 위치(Step) |
| :---: | :--- | :--- |
| 1 | AC-1 | 1·2·4 |
| 2 | AC-2 | 2 |
| 3 | AC-3 | 1·2·4 |
| 4 | AC-3 | 2 |
| 5 | AC-4 | 1·2 |
| 6 | AC-6 | 1·2·4 |
| 7 | AC-6 | 2 |
| 8 | AC-6 | 1·2 |
| 9 | AC-6 | 1·2 |
| 10 | AC-7 | 1·2·4 |
| 11 | AC-7 | 2 |
| 12 | AC-8 | 1·2 |
| 13 | AC-7 | 1·2 |
| 14 | AC-7 | 2 |
| 15 | AC-9 | 1·2 |
| 16 | AC-9 | 1·2 |
| 17 | AC-5 | 1·2 |
| 18 | AC-10 | 2·3·4 |
| 19 | AC-10 | 2 |
| 20 | AC-11 | 2 |
| 21 | AC-12 | 2·3·4 |
| 22 | AC-11 | 2 |
| 23 | AC-13 | 3·4 |

- AC-14는 Step 0·3에서 확인한다.

## 5. 리스크 · 파급
- **지켜야 할 것**: `html`·`body` 부모 불변, 한쪽 여백이 `margin` 단축 속성을 덮어쓰지 않음, 요소 순서 불변.
- **결정 유지**: D-01~D-04와 S-1~S-6을 따른다. `order` 속성, AI 보완, 칸 수 자동 조정으로 바꾸지 않는다.
- **범위 밖**: 자유 위치 이동, grid 영역 이름, `grid-row`, 저장 구조 변경.
- **측정 값**: 번들은 661,357 bytes(+18,200, 상한 737,280)다.
- **용어**: `칸`은 grid의 열이다. `한 줄 개수`는 상자의 설정이고 `N칸 차지`는 요소의 설정이다.
- **파급**: 011041(자동완성)이 새 문장을 후보로 쓸 수 있다. INT-20261225-003526의 `parse-style-request.ts` 분리는 이 묶음 뒤에 한다.
- **중단 조건**: 번들 상한 초과, 저장 구조나 공유 계약 변경 필요 시 멈추고 보고한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0 011031·011032 완료 확인"] --> S1["Step 1 방향별 규칙"]
  S1 --> S2["Step 2 문장 해석"]
  S2 --> S3["Step 3 컨트롤"]
  S3 --> S4["Step 4 브라우저·문서"]
  S4 --> G["정합성 검증 1-pass"]
  G -- "FAIL" --> F["수정 후 재판정"]
  F --> G
  G -- "PASS" --> N["011034로 진행"]
```
