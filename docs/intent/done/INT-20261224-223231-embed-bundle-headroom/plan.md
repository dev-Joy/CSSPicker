# Plan: embed 번들 크기 여유 확보
- Intent: [INT-20261224-223231](intent.md) | Tier: 2 | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T22:32:43+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 2 (Standard)**
- **근거**: `packages/embed`의 2개 파일만 바뀌고 공유 계약과 UI 코드는 그대로다. 다만 빌드 스크립트가 배포 번들의 내용을 바꾸므로 Tier 1로 볼 수 없다.
- **추가 확인**: vitest는 이 빌드 설정을 거치지 않는다. 그래서 실제 번들을 쓰는 e2e 전체를 완료 조건에 넣는다.

## 2. 실행 순서 (Steps)
- **원 요구 기준**: "상한까지 112B만 남아" 후속 UI intent가 막히는 상태를 상한 변경 없이 해소한다.
- **공통**: 착수 직전 `git log`와 spec §3의 라인을 다시 확인한다. 측정용 파일은 모두 저장소 밖 임시 폴더에 둔다.

### Step 1. 변경 전 기준값 기록
- **변경 파일**: 없음
- **작업**:
  1. `pnpm --filter @csspicker/embed build`로 크기를 확인한다(기준 583,568B, CSS 16,698B).
  2. CSS pass와 같은 설정에 `cssMinify: false`만 바꿔 압축하지 않은 CSS를 임시 폴더에 저장한다.
  3. `visible`·`fixed`·`outline`·`shadow`가 class로 쓰이지 않는지 `packages/embed/components`와 `packages/embed/embed`에서 다시 검색한다.
- **검증**: 크기가 기준과 같고 class 사용이 0건이다. 사용이 있으면 그 클래스는 제외하지 않고 보고한다.
- **롤백**: 임시 파일 삭제
- **충족**: AC-5의 비교 기준

### Step 2. zod 스텁 플러그인
- **변경 파일**: `packages/embed/scripts/build-embed.mjs`(`:3`·`:20` 앞·`:62`)
- **작업**: spec §6의 플러그인을 그대로 넣고 JS pass에만 등록한다. 상한 `:18`은 바꾸지 않는다.
- **검증**:
  1. 빌드가 exit 0이다.
  2. 가드: `ZOD_STUB_FILES`의 이름 하나를 잠시 틀리게 바꿔 빌드한다. exit 1과 오류 문구를 확인하고, 빌드 전후 `dist/inspector.iife.js`의 해시가 같은지 본다. 확인 후 이름을 되돌리고 다시 빌드한다.
- **롤백**: `git checkout -- packages/embed/scripts/build-embed.mjs`
- **충족**: FR-1·FR-2·FR-3, AC-2

### Step 3. CSS 제외
- **변경 파일**: `packages/embed/embed/styles.css`(`:11` 뒤 4줄)
- **작업**: spec §6의 4줄을 넣는다.
- **검증**: 빌드 크기가 571,392B 이하다(시제품 565,274B). Step 1과 같은 방법으로 만든 CSS를 `diff`해 AC-5를 확인한다.
- **롤백**: `git checkout -- packages/embed/embed/styles.css`
- **충족**: FR-4·FR-5, AC-1·AC-5

### Step 4. safeParse 비교
- **변경 파일**: 없음
- **작업**:
  1. `packages/shared/src/index.ts`의 모든 export와 `packages/shared/src/testing/fixtures.ts`를 다시 내보내는 진입 파일을 임시 폴더에 만든다.
  2. 이 파일을 JS pass와 같은 `minify`·`target`·`define`으로 두 번 번들한다. 한 번은 플러그인 없이, 한 번은 `build-embed.mjs`에서 복사한 플러그인을 넣는다. 형식은 `es`, `preserveEntrySignatures: 'strict'`로 하고, `onwarn`으로 경고 수를 센다.
  3. `safeParse`가 있는 모든 export에 같은 값을 넣어 결과를 JSON으로 비교한다. 값은 정상 payload와 `null`·`{}`·`[]`·`'x'`·`1`이다.
  4. 정상 payload는 `samplePendingChange()`와 `packages/shared/src/schemas/dom-move.test.ts:38`·`:62`·`:75`의 샘플로 만든다. AC-4의 4개 스키마는 다음 모양을 쓴다.
     - `PendingResponseSchema`·`PostChangesResponseSchema`: `{ changes: [스타일 변경, DOM 이동 변경] }`
     - `GetChangesResponseSchema`: 위 값에 `notFoundIds: ['x']` 추가
     - `PostStylePreviewGenerateResponseSchema`: `{ patches: [{ target: 'self', declarations: [{ property: 'opacity', value: '0.9' }] }], droppedCount: 0 }`
  5. 플러그인을 넣은 번들에서 `PendingResponseSchema.toJSONSchema()`를 불러 오류 문구를 확인한다.
- **검증**: 차이 0건, 4개 스키마 모두 `success: true` 포함, 경고 0건
- **롤백**: 임시 파일 삭제. 차이가 있으면 Step 2로 돌아가고, 스텁 방식 자체가 원인이면 멈추고 설계로 되돌린다.
- **충족**: AC-3·AC-4

### Step 5. 전체 검증
- **변경 파일**: 없음
- **작업**: §4의 명령을 모두 실행하고 `git status --short`로 코드 변경이 2개 파일뿐인지 확인한다. e2e가 실패하면 변경 전 코드로 같은 테스트를 돌려 기존 실패인지 구분한다. 임시 파일을 삭제한다.
- **검증**: §4 합격 기준 충족
- **롤백**: §5 전체 롤백
- **충족**: FR-6, AC-1·AC-6~AC-8

## 3. Intent 태스크 매핑
| intent 태스크 | 제안 결과 | Step |
| :--- | :--- | :--- |
| T-01 [P1] (착수 시 분해 예정) — (intent.md에 태스크 미분해) | 상한을 올리지 않고 여유 12KB 이상 확보 | Step 1·2·3 |
| 〃 | 패널의 기능·화면 불변 | Step 3·4·5 |

- 인계 지시 중 `spec.md`·`plan.md` 작성은 이 두 문서로 충족된다. D-04의 4개 클래스 재확인은 명세 단계에서 0건이었고 Step 1에서 한 번 더 한다. 태스크 분해는 `active` 전이 때 위 Step 기준으로 한다.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: 저위험 조건 ③(FR 6건 + AC 8건 = 14건, 기준 ≤3건) 미충족 / 방식: 1-pass

- `packages/embed/scripts/`는 전역 규칙 §A가 정한 `[배포·계약 자산 경로]`(저장소 루트의 `scripts/` 등)에 들지 않고 공개 계약도 바뀌지 않으므로 `필수(하드)`가 아니다.

| 구분 | 명령·방법 | 합격 기준 | AC |
| :--- | :--- | :--- | :--- |
| 빌드 | `pnpm --filter @csspicker/embed build` | exit 0, 571,392B 이하 | AC-1 |
| 가드 실패 경로 | Step 2의 이름 변경 빌드 | exit 1, 오류 문구 출력, dist 해시 동일 | AC-2 |
| 번들러 경고 | Step 4의 `onwarn` | 0건 | AC-3 |
| `safeParse` 비교 | Step 4 | 차이 0건, 4개 스키마 성공 포함 | AC-4 |
| CSS 비교 | Step 3의 `diff` | 4개 규칙과 `--tw-outline-style`만 삭제 | AC-5 |
| E2E | `pnpm build` 후 `pnpm test:e2e` | exit 0. 환경 문제로 못 돌리면 사유를 보고하고 완료 처리하지 않는다 | AC-6 |
| 단위 테스트 | `pnpm --filter @csspicker/embed test` | exit 0 | AC-7 |
| 타입 | `pnpm --filter @csspicker/embed typecheck` | exit 0 | AC-7 |
| 린트 | `pnpm lint` (루트) | exit 0 | AC-7 |
| 포맷 | `pnpm format:check` (루트) | 변경한 파일이 목록에 없음. 기존 11개 파일 때문에 지금도 exit 1이다 | - |
| 변경 범위 | `git status --short` | 코드 변경 2개 파일 | AC-8 |

- 브라우저 확인은 e2e의 `ui-shadcn`·`single-html` 프로젝트가 실제 번들로 패널을 여는 것으로 대신한다. 화면 차이는 CSS 비교로 확인한다.

## 5. 리스크 · 파급
- **파급**: `packages/embed/dist/inspector.iife.js`와 CLI 사본의 내용이 바뀐다. 패널 사용자에게 보이는 변화는 없고, embed UI intent를 구현하는 개발자의 빌드 여유가 늘어난다.
- **제약**: 상한 `570*1024`, `packages/shared`, 의존성을 바꾸지 않는다. 매칭 가드를 빼거나 경고로 낮추지 않는다.
- **결정 준수**: D-03~D-05에 따라 폐기한 접근(zod/mini, manualPureFunctions, `@property`·preflight·라이선스 주석 제거, 상한 상향)으로 되돌아가지 않는다.
- **목표 미달**: 크기가 571,392B를 넘으면 다른 절감 방법을 임의로 추가하지 말고 중단·보고한다.
- **zod 업그레이드(R-1)**: 이후 zod를 올릴 때 빌드가 가드에서 멈추면 대상 파일의 새 위치를 확인한다.
- **순서**: 사용자가 확정한 대로 INT-20261224-124920·125448·130819보다 먼저 처리한다(D-01·D-02). 완료 후 INT-20261224-124920을 착수할 때 spec §9 인계 메모의 라인 이동과 번들 기준값을 반영한다.
- **범위 밖**: INT-20261224-223232는 이 작업과 의존 관계가 없다.
- **가정**: 후속 작업의 필요량은 추정치다. 여유가 다시 부족해지면 별도 intent로 다룬다.
- **전체 롤백**: `git checkout -- packages/embed/scripts/build-embed.mjs packages/embed/embed/styles.css` 후 `pnpm build`. 데이터·설정 변경은 없다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["사용자 구현 지시"] --> S1["Step 1 기준값 기록"]
  S1 --> S2["Step 2 zod 스텁 플러그인"]
  S2 --> B1{"빌드 성공, 가드 동작?"}
  B1 -- "아니오" --> S2
  B1 -- "예" --> S3["Step 3 CSS 제외"]
  S3 --> B2{"571,392B 이하?"}
  B2 -- "아니오" --> X["중단·보고"]
  B2 -- "예" --> S4["Step 4 safeParse 비교"]
  S4 -- "차이 있음" --> S2
  S4 -- "차이 0건" --> S5["Step 5 전체 검증·e2e"]
  S5 -- "불합격" --> F
  S5 -- "합격" --> C["정합성 검증 1-pass"]
  C -- "FAIL" --> F["수정 후 재검증, 합산 최대 3회"]
  F --> S5
  C -- "PASS" --> D["사용자 확인 후 완료 처리"]
```
