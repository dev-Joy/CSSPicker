# Plan: 낮은 대비 경고
- Intent: [INT-20261225-011042](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:42+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2**. `packages/embed` 한 패키지의 읽기 전용 안내다. 공유 계약·저장·전송 내용은 바꾸지 않는다.

## 2. 실행 순서 (Steps)
각 단계는 실패하는 테스트를 먼저 쓴다.

### Step 1. 착수 확인
- 작업: 011039의 `afterTokenValue`가 있는지 보고, 011038의 고른 요소를 읽을 수 있는지 확인한다. 011040까지 합친 최신 코드에서 시작한다. spec의 `경로:라인`을 확인한다.
- **착수 조건**: 최신 코드를 빌드해 남은 여유(786,432 − 현재 크기)를 잰다. 이 건의 증가량(처음 추정 약 5,500 bytes, 실측 7,263)보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다.
- 검증: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`. 롤백: 변경 없음.

### Step 2. 계산 함수
- 파일: `packages/embed/lib/contrast/contrast.ts`(신규)와 테스트.
- 작업: 밝기·대비·겹치기·큰 글자 판정·숫자 내림. 흑백 21:1, 같은 색 1:1을 계산으로 확인하고, 기준 판정은 정확히 4.5와 4.49를 직접 넣어 고정한다.
- 검증: embed 테스트. 롤백: 새 파일 삭제. 충족: AC-2·AC-3·AC-6.

### Step 3. 화면 읽기
- 파일: `packages/embed/lib/contrast/read-contrast.ts`(신규)와 테스트.
- 작업: 글자 유무, 조상 배경, `확인 불가` 조건. `rgbaOf`는 011039가 export한 것을 쓴다. 읽기 전후로 DOM이 같은지 단언한다.
- 검증: embed 테스트. 롤백: 새 파일 삭제. 충족: AC-7·AC-8.

### Step 4. 미리보기 연결
- 파일(`packages/embed/` 기준): `lib/contrast/measure-contrast.ts`·`use-contrast-warning.ts`(신규), `lib/preview/inline-style.ts`(`readSettled` export), `lib/style-request/use-style-request-preview.ts`(`getShown`), `lib/text-request/use-text-request.ts`(고른 요소), `embed/InspectorPanel.tsx`, 테스트. 메시지 파일과 `lib/edit-store/effects.ts`는 고치지 않는다.
- 작업: 관련 속성이 없으면 화면을 읽지 않기, 변경 전 값은 기준 미달일 때만 `withoutPreview`로 읽기, 원래대로 돌아왔는지는 비율이 아니라 두 색과 크기 기준으로 비교, 재기 전후 `outerHTML`·스크롤·전환 상태가 같은지 단언, `afterTokenValue` 있음·없음, 잰 때의 입력과 지금 입력 비교, 테마·hover 감시(잰 뒤에 건다). 훅에는 렌더마다 새로 만들어지는 상태를 입력으로 넣지 않는다. 조작 12개의 순서쌍을 표로 돌려 이전 경고가 남지 않는지 본다. 기대 비율은 손으로 계산한 상수로 적는다.
- 검증: embed 테스트, `pnpm typecheck`. 롤백: 연결 제거. 충족: AC-4·AC-5·AC-11·AC-12·AC-14~AC-21(AC-20의 스크롤·전환과 AC-21은 Step 6에서 브라우저로도 확인).

### Step 5. 경고 표시
- 파일: `components/ContrastWarning.tsx`(신규), `components/EditPanel.tsx`, 테스트.
- 작업: 문구, 원래 낮음, 한 번만 읽기, 버튼 상태와 전송 내용이 그대로임을 단언.
- 검증: embed 테스트. 롤백: 컴포넌트와 사용처 제거. 충족: AC-1·AC-9·AC-10·AC-13.

### Step 6. 브라우저 검증과 크기
- 파일: `e2e/tests/ui/contrast-warning.spec.ts`(신규).
- 작업: 흰 배경·투명 부모·그라데이션·전환 효과 있는 버튼, 변수 색과 테마 전환, 두 색 맞바꾸기, 잰 뒤에도 전환이 이어지고 스크롤 위치가 그대로인지, 320px를 확인한다. 고른 뒤 마우스를 요소 밖으로 옮긴다. `docs/code-asset-index/COMPONENTS.md`에 새 함수·훅·컴포넌트를 적는다.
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
| 9 | AC-6 | | |
- 시나리오 밖 추가 확인: AC-14(두 경로), AC-15(토큰 색), AC-16~AC-21(테마·범위, hover, 미리보기 끄기, 메모 입력, 재기 전후 상태, 두 색 맞바꾸기).
- 완료 조건: embed 테스트·타입 검사·빌드·E2E 통과, 콘솔 오류 0건, 번들 상한 이하.
- 게이트: 조건부-실행 / 근거: 저위험 조건 ①(파일 3개 초과)·③(FR+AC 3건 초과) 미충족 / 방식: 1-pass

## 5. 리스크 · 파급
- 번들은 730,249에서 737,512로 7,263 bytes 늘었다(처음 추정 약 5,500). 상한 786,432까지 약 48,900이 남는다.
- D-04에 따라 경고를 이유로 버튼을 끄거나 색을 고치지 않는다.
- `InspectorPanel.tsx`는 분리 작업(INT-20261225-003526)과 겹친다. 연결 코드만 넣는다.
- 범위 밖: 아이콘·테두리·자식 글자 대비, 상태별 대비, 자동 보정.
- 멈추고 보고할 때: 사용자에게 보이거나 남는 변경 없이는 잴 수 없음, 번들 초과. 한 작업 안에서 걷었다 되돌리는 `withoutPreview`·`readSettled`는 해당하지 않는다(spec §9 재는 방법).

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Step 1 착수 확인"] --> B["Step 2 계산 함수"]
  B --> C["Step 3 화면 읽기"]
  C --> D["Step 4 미리보기 연결"]
  D --> E["Step 5 경고 표시"]
  E --> F["Step 6 E2E와 크기"]
  F --> G["정합성 검증 1-pass"]
  G -- "FAIL" --> H["수정, 합산 최대 3회"]
  H --> G
  G -- "PASS" --> I["사용자 확인"]
```
