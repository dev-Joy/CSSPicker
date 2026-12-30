# Plan: 낮은 대비 경고
- Intent: [INT-20261225-011042](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-29T22:49:52+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2**. `packages/embed` 한 패키지의 읽기 전용 안내다. 공유 계약·저장·전송 내용은 바꾸지 않는다.
- 선행 조건: INT-20261229-215442 완료. 순서는 이 intent → 011038이다(2026-12-29).

## 2. 실행 순서 (Steps)
각 단계는 실패하는 테스트를 먼저 쓴다.

**앞선 구현 옮겨 쓰기**: 옛 구조로 만든 커밋 `f419d73`(별도 작업 트리)이 있다. 새로 짜지 않고 필요한 파일만 새 구조로 옮긴다. 커밋을 통째로 합치지 않는다.
- 그대로 옮길 것: `lib/contrast/`, `components/ContrastWarning.tsx`, `lib/testing/canvas-colors.ts`와 각 테스트.
- 고쳐 옮길 것: `getShown`(새 훅 모양에 맞춤), 고른 요소(`textRequest.element` 대신 spec §6.3), `직접 CSS 입력`의 `var()`(옛 구현은 화면 색으로 쟀다. FR-14대로 `확인 불가`), 한국어 문장을 쓰는 패널·E2E 테스트(직접 적은 CSS로 바꿈).
- 옮기지 않을 것: `lib/text-request/`, 글자 내용 변경과 겹치는 테스트(011038로 넘김).

### Step 1. 착수 확인
- 작업: INT-20261229-215442가 끝나 합쳐진 최신 코드에서 시작한다. spec §3의 파일·심볼이 그대로인지, `afterTokenValue`를 채우는 코드가 여전히 없는지 다시 확인한다. 생겼으면 AC-15를 고친 뒤 진행한다.
- **착수 조건**: INT-20261229-215442가 끝나지 않았으면 착수하지 않는다. 최신 코드를 빌드해 남은 여유(786,432 − 현재 크기)를 잰다. 이 건의 증가량(옛 구조 실측 7,263 bytes, 참고값)보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다.
- 검증: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`. 롤백: 변경 없음.

### Step 2. 계산 함수
- 파일: `packages/embed/lib/contrast/contrast.ts`(신규)와 테스트.
- 작업: 밝기·대비·겹치기·큰 글자 판정·숫자 내림. 흑백 21:1, 같은 색 1:1을 계산으로 확인하고, 기준 판정은 정확히 4.5와 4.49를 직접 넣어 고정한다.
- 검증: embed 테스트. 롤백: 새 파일 삭제. 충족: AC-2·AC-3·AC-6.

### Step 3. 화면 읽기
- 파일: `packages/embed/lib/contrast/read-contrast.ts`(신규)와 테스트.
- 작업: 글자 유무, 조상 배경, `확인 불가` 조건. `rgbaOf`는 이미 export된 것을 쓴다. 읽기 전후로 DOM이 같은지 단언한다.
- 검증: embed 테스트. 롤백: 새 파일 삭제. 충족: AC-7·AC-8.

### Step 4. 미리보기 연결
- 파일(`packages/embed/` 기준): `lib/contrast/measure-contrast.ts`·`use-contrast-warning.ts`(신규), `lib/preview/inline-style.ts`(`readSettled` export), `lib/style-request/use-style-request-preview.ts`(`getShown`), `lib/pick/picked-element.ts`(신규)·`lib/main-world/install.ts`(고른 요소), `embed/InspectorPanel.tsx`, 테스트. 메시지 파일과 `lib/edit-store/effects.ts`는 고치지 않는다.
- 작업: 고른 요소 기록과 읽기(spec §6.3), 직접 적은 CSS·Chrome 내장 AI·외부 AI 미리보기와 컨트롤을 모두 재기(AI는 모킹), 관련 속성이 없으면 화면을 읽지 않기, 변경 전 값은 기준 미달일 때만 `withoutPreview`로 읽기, 원래대로 돌아왔는지는 비율이 아니라 두 색과 크기 기준으로 비교, 재기 전후 `outerHTML`·스크롤·전환 상태가 같은지 단언, `afterTokenValue` 있음·없음, 잰 때의 입력과 지금 입력 비교, 테마·hover 감시(잰 뒤에 건다). 훅에는 렌더마다 새로 만들어지는 상태를 입력으로 넣지 않는다. 조작 12개의 순서쌍을 표로 돌려 이전 경고가 남지 않는지 본다. 기대 비율은 손으로 계산한 상수로 적는다.
- 검증: embed 테스트, `pnpm typecheck`. 롤백: 연결 제거. 충족: AC-4·AC-5·AC-11·AC-12·AC-14~AC-22(AC-20의 스크롤·전환과 AC-21은 Step 6에서 브라우저로도 확인).

### Step 5. 경고 표시
- 파일: `components/ContrastWarning.tsx`(신규), `components/EditPanel.tsx`, 테스트.
- 작업: 문구, 원래 낮음, 한 번만 읽기, 버튼 상태와 전송 내용이 그대로임을 단언.
- 검증: embed 테스트. 롤백: 컴포넌트와 사용처 제거. 충족: AC-1·AC-9·AC-10·AC-13.

### Step 6. 브라우저 검증과 크기
- 파일: `e2e/tests/ui/contrast-warning.spec.ts`(신규).
- 작업: 흰 배경·투명 부모·그라데이션·전환 효과 있는 버튼, `직접 CSS 입력`의 변수 색과 페이지 테마 전환, 모킹한 Chrome 내장 AI 미리보기, 두 색 맞바꾸기, 잰 뒤에도 전환이 이어지고 스크롤 위치가 그대로인지, 320px를 확인한다. 고른 뒤 마우스를 요소 밖으로 옮긴다. `docs/code-asset-index/COMPONENTS.md`에 새 함수·훅·컴포넌트를 적는다.
- 검증: `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e`, `wc -c packages/embed/dist/inspector.iife.js`. 롤백: 상한을 넘으면 멈추고 보고한다.

## 3. Intent 태스크 매핑
| 태스크 | Step |
| :--- | :--- |
| T-01 [P2] 대비 계산과 화면 읽기 함수 | Step 1~3 |
| T-02 [P2] 미리보기 연결 | Step 4 |
| T-03 [P2] 경고 표시 | Step 5 |
| T-04 [P2] 브라우저 검증과 번들 크기 확인 | Step 6 |

## 4. 검증 계획 (DoD)
| 시나리오 | 확인 | 시나리오 | 확인 |
| :---: | :--- | :---: | :--- |
| 1 | AC-1 | 10 | AC-7 |
| 2 | AC-1 | 11 | AC-8 |
| 3 | AC-2 | 12 | AC-9 |
| 4 | AC-2 | 13 | AC-10 |
| 5 | AC-3 | 14 | AC-11 |
| 6 | AC-4 | 15 | AC-12 |
| 7 | AC-5 | 16 | AC-11 |
| 8 | AC-6 | 17 | AC-13 |
| 9 | AC-6 | 18 | AC-14 |
| 19 | AC-15 | | |
- 시나리오 밖 추가 확인: AC-14(외부 AI·컨트롤), AC-16~AC-22(테마·범위, hover, 미리보기 끄기, 메모 입력, 재기 전후 상태, 두 색 맞바꾸기, 고른 요소).
- 완료 조건: embed 테스트·타입 검사·빌드·E2E 통과, 콘솔 오류 0건, 번들 상한 이하.
- 게이트: 조건부-실행 / 근거: 저위험 조건 ①(`packages/embed`와 `e2e`의 파일 3개 초과)·③(FR 16건 + AC 22건) 미충족. 배포·계약 자산 경로와 공유 계약 변경은 없음 / 방식: 1-pass

## 5. 리스크 · 파급
- 번들 크기와 여유는 INT-20261229-215442가 끝난 뒤 다시 잰다. 상한은 786,432 bytes 그대로다. 옛 구조의 증가량 7,263 bytes는 참고값이다.
- INT-20261229-215442와 `use-style-request-preview.ts`·`InspectorPanel.tsx`·`EditPanel.tsx`·`inline-style.ts`가 겹친다. 그 작업이 끝나기 전에는 고치지 않는다.
- 011038이 쓸 `picked-element.ts`는 이 intent가 소유한다.
- D-04에 따라 경고를 이유로 버튼을 끄거나 색을 고치지 않는다.
- `InspectorPanel.tsx`는 분리 작업(INT-20261225-003526)과 겹친다. 연결 코드만 넣는다.
- 범위 밖: 아이콘·테두리·자식 글자 대비, 상태별 대비, 자동 보정.
- 멈추고 보고할 때: 사용자에게 보이거나 남는 변경 없이는 잴 수 없음, 번들 초과. 한 작업 안에서 걷었다 되돌리는 `withoutPreview`·`readSettled`는 해당하지 않는다(spec §9 재는 방법).

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Step 1 착수 확인(선행 intent 완료)"] --> B["Step 2 계산 함수"]
  B --> C["Step 3 화면 읽기"]
  C --> D["Step 4 미리보기 연결"]
  D --> E["Step 5 경고 표시"]
  E --> F["Step 6 E2E와 크기"]
  F --> G["정합성 검증 1-pass"]
  G -- "FAIL" --> H["수정, 합산 최대 3회"]
  H --> G
  G -- "PASS" --> I["사용자 확인"]
```
