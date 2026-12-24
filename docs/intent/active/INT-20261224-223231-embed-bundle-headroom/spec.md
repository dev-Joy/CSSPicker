# Spec: embed 번들 크기 여유 확보
- Intent: [INT-20261224-223231](intent.md) | Status: planned | 작성일: 2026-12-24
- Intent updated_at: 2026-12-24T22:32:43+09:00

> 코드 근거 기준은 HEAD `8f1b7cf`다. "스텁"은 원래 모듈 대신 번들에 넣는 짧은 대체 코드, "여유"는 상한 583,680B에서 번들 크기를 뺀 값이다. `(D-n)`은 intent 결정, `(S-n)`은 이 명세의 설계 결정(§9)이다. "시제품 실측"은 §6을 저장소 밖 사본에 그대로 적용해 잰 값이다.

## 1. 개요
- **원 요구**: "embed 번들 여유 확보: 상한까지 112B만 남아 후속 UI intent(INT-20261224-124920·125448·130819)가 빌드에서 막힐 가능성이 큽니다. 이 intent들보다 먼저 처리하는 편이 좋습니다." (출처: 대화 요청 2026-12-24)
- **문제**: `packages/embed/dist/inspector.iife.js`가 583,568B이고 상한은 `570*1024`=583,680B라 여유가 112B뿐이다. 상한 이상이면 빌드가 exit 1로 끝나, planned embed UI intent 8건을 구현하는 개발자가 막힌다.
- **해결**: embed가 쓰지 않는 zod의 JSON Schema 생성 코드를 빌드 때 스텁으로 바꾸고, 실제로 쓰지 않는 Tailwind 클래스 4개를 CSS에서 뺀다. 시제품 실측 크기는 565,274B(여유 18,406B)다.
- **유지하는 것**: 상한 값, 패널의 기능과 화면, `packages/shared` 계약.
- **다음 단계**: `plan.md` Step 1부터 진행한다. 구현 착수는 사용자 명시 지시 후에 한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/embed/scripts/build-embed.mjs`의 JS pass에 zod 스텁 플러그인과 실패 가드 추가.
- `packages/embed/embed/styles.css`에 `@source not inline` 4줄 추가.
### Out-of-scope
- 상한 값 변경, 의존성 교체·버전 변경, UI 변경, `packages/shared` 변경.
- INT-20261224-223232('Pick 끄기' 클릭 현상). 같은 요청에서 나왔지만 별도 intent다.
- INT-20261224-124920 문서의 라인·번들 기준값 갱신. 인계 메모만 §9에 남긴다.

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상 (2개 파일)
| 파일 | 현재 근거 | 변경 |
| :--- | :--- | :--- |
| `packages/embed/scripts/build-embed.mjs` | `:3` `import { fileURLToPath } from 'node:url';` | `pathToFileURL` 추가 |
| 〃 | `:20` `const collectCss = (result) => {` | 바로 앞에 플러그인 추가 |
| 〃 | `:62` `plugins: [react()],` (JS pass `:57-94`) | 플러그인 등록 |
| `packages/embed/embed/styles.css` | `:11` `@source not inline('container');` | 바로 뒤에 4줄 추가 |

### 변경하지 않지만 관련된 코드
- 상한: `packages/embed/scripts/build-embed.mjs:18` `const SIZE_LIMIT_BYTES = 570 * 1024;`, 판정 `:108`, exit 1 `:110`. 플러그인 오류는 `:114-117`의 `main().catch`가 `[build-embed] failed: …`로 출력하고 exit 1로 끝낸다.
- CSS pass(`:35-55`)는 zod를 다루지 않으므로 플러그인을 넣지 않는다.
- CLI: `packages/cli/scripts/build.mjs:97`이 번들을 복사하고 `:114-118`이 600KiB 상한을 판정한다. 수정할 것은 없고 사본 크기만 함께 줄어든다.
- e2e 최신성 검사: `e2e/global-setup.ts:62`가 embed의 스크립트 중 `scripts/build-embed.mjs`만 입력으로 본다(S-3의 근거).
- zod 4.6.7의 대상 파일은 `v4/core/to-json-schema.js`와 `v4/core/json-schema-processors.js`다. `v4/classic/schemas.js:3`·`:5`가 둘을 import한다.
- embed가 데몬 응답을 zod로 검사하는 곳: `packages/embed/embed/connection.ts:120`·`:140`, `packages/embed/lib/edit-store/daemon-adapter.ts:343`·`:571`.
- 산출물 `packages/embed/dist`는 git에서 무시된다. 데이터·API: (해당 사항 없음)

## 4. 기능 요구사항 (FR-n)
- **FR-1 (zod 스텁)**: embed JS pass는 zod의 두 대상 파일을 스텁으로 바꾼다. 스텁 함수는 호출되면 `[csspicker] zod JSON Schema is stubbed in the embed bundle` 오류를 던진다.
- **FR-2 (매칭 가드)**: 두 대상 파일이 각각 정확히 1번 매칭되지 않으면 빌드는 매칭된 파일 목록을 출력하고 exit 1로 끝난다. 이때 기존 `dist/inspector.iife.js`는 바뀌지 않는다.
- **FR-3 (export 자동 도출)**: 스텁의 export 이름은 설치된 zod 모듈에서 빌드할 때 읽는다. 이름 목록을 코드에 적지 않는다.
- **FR-4 (CSS 제외)**: `visible`·`fixed`·`outline`·`shadow` 유틸리티를 CSS에서 제외한다.
- **FR-5 (여유)**: 상한 `570 * 1024`를 유지한 채 여유 12,288B 이상을 확보한다.
- **FR-6 (불변)**: 패널의 기능과 화면은 바뀌지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (최소 변경)**: §3의 2개 파일만 수정한다.
- **NFR-2 (의존성)**: 신규 라이브러리를 추가하지 않는다. `THIRD_PARTY_NOTICES.md`도 변경하지 않는다.
- **NFR-3 (이식성)**: 경로 비교 전에 `\`를 `/`로 바꿔 Windows와 Linux에서 같은 규칙을 쓴다.
- **NFR-4 (라이선스)**: CSS의 Tailwind 라이선스 주석을 지우지 않는다.

## 6. 인터페이스 · 데이터 스키마
- 공개 인터페이스와 데이터 스키마 변경은 없다.
- **플러그인(확정, 시제품 실측 통과)**: `collectCss` 바로 앞에 넣는다.

```js
// zod의 JSON Schema 생성 코드는 embed에서 쓰지 않는다. 호출되면 원인을 알리는 오류를 던지는 스텁으로 바꾼다.
const ZOD_STUB_FILES = ['to-json-schema.js', 'json-schema-processors.js'];

const stubZodJsonSchema = () => {
  const matched = [];
  return {
    name: 'csspicker:stub-zod-json-schema',
    enforce: 'pre',
    async load(id) {
      const normalizedId = id.replaceAll('\\', '/');
      const file = ZOD_STUB_FILES.find((name) => normalizedId.endsWith(`/zod/v4/core/${name}`));
      if (!file) {
        return null;
      }
      matched.push(file);
      // export 목록은 실제 모듈에서 읽어 zod 업그레이드 때 어긋나지 않게 한다.
      const exports = Object.entries(await import(pathToFileURL(id).href));
      const lines = exports.map(([name, value]) =>
        typeof value === 'function' ? `export { stub as ${name} };` : `export const ${name} = {};`,
      );
      return [
        "const stub = () => { throw new Error('[csspicker] zod JSON Schema is stubbed in the embed bundle'); };",
        ...lines,
      ].join('\n');
    },
    buildEnd(error) {
      if (!error && matched.toSorted().join() !== ZOD_STUB_FILES.toSorted().join()) {
        this.error(`zod stub targets must each match once: [${matched.join(', ')}]`);
      }
    },
  };
};
```

- **등록(확정)**: JS pass의 `plugins: [react()]`를 `plugins: [stubZodJsonSchema(), react()]`로 바꾼다.
- **CSS(확정, 시제품 실측 통과)**: `styles.css:11` 바로 뒤에 넣는다.

```css
@source not inline('visible');
@source not inline('fixed');
@source not inline('outline');
@source not inline('shadow');
```

## 7. 예외 · 엣지 케이스
1. **스텁이 호출되는 경우**: `schema.toJSONSchema()`, `schema['~standard']`, 문자열·숫자 스키마의 `format`·`minLength`·`maxLength` 같은 getter를 쓰면 오류가 난다. 현재 `packages`·`e2e`·`scripts`·`examples`의 사용은 0건이다. 앞으로 embed에서 필요해지면 스텁을 제거해야 한다.
2. **zod가 파일을 옮기거나 이름을 바꾼 경우**: 매칭이 없어 빌드가 실패한다(FR-2).
3. **zod가 두 버전 설치된 경우**: 같은 파일이 2번 매칭되면 빌드가 실패한다. 중복 번들도 문제이므로 의도한 동작이다.
4. **zod가 export를 추가·삭제한 경우**: 자동으로 반영된다. 새 함수가 `safeParse` 중에 호출된다면 스텁이 오류를 던지고 e2e가 잡는다.
5. **번들러 경고**: `logLevel: 'silent'`라 export 누락 경고(`IMPORT_IS_UNDEFINED`)가 보이지 않는다. 그래서 목록을 손으로 적지 않고 실제 모듈에서 읽는다.
6. **다른 오류로 빌드가 실패한 경우**: `buildEnd`에 오류가 전달되면 가드는 건너뛰어 원래 오류를 가리지 않는다.
7. **제외한 클래스를 나중에 쓰는 경우**: 해당 스타일이 적용되지 않는다. 그때는 `styles.css`의 해당 줄을 지운다. `shadow-sm`·`outline-none`처럼 이름이 다른 클래스는 영향이 없다.
8. **`ring-1`**: `packages/embed/components/Breadcrumb.tsx:52`가 쓰는 `--tw-shadow` 변수는 `shadow`를 제외해도 남는다.

## 8. 수용 기준 (AC-n)
- **AC-1** (FR-1, FR-5): `pnpm --filter @csspicker/embed build`가 exit 0이고 크기가 571,392B 이하다. `SIZE_LIMIT_BYTES`는 `570 * 1024` 그대로다.
- **AC-2** (FR-2): `ZOD_STUB_FILES`의 이름 하나를 일부러 틀리게 바꾸면 빌드가 `zod stub targets must each match once`를 출력하고 exit 1로 끝나며, `dist/inspector.iife.js`는 바뀌지 않는다.
- **AC-3** (FR-3): 플러그인을 넣은 빌드의 번들러 경고가 0건이다.
- **AC-4** (FR-1, FR-6): 스텁 전후 `safeParse` 결과 차이가 0건이다. `PendingResponseSchema`·`GetChangesResponseSchema`·`PostChangesResponseSchema`·`PostStylePreviewGenerateResponseSchema`는 정상 payload로 `success: true`가 나온 비교를 포함한다. 스텁 빌드에서 `toJSONSchema()`를 부르면 FR-1의 오류가 난다.
- **AC-5** (FR-4, FR-6): 압축하지 않은 CSS의 전후 차이가 4개 유틸리티 규칙과 `--tw-outline-style`(초깃값 1줄, `@property` 1개) 삭제뿐이다.
- **AC-6** (FR-6): `pnpm build` 후 `pnpm test:e2e`가 exit 0이다.
- **AC-7** (FR-6): embed의 `test`·`typecheck`와 루트 `pnpm lint`가 exit 0이다.
- **AC-8** (NFR-1): 코드 diff가 §3의 2개 파일뿐이다.

## 9. 가정과 리스크
### intent 결정
- **D-01**: 번들 여유 확보만 단독으로 분리한다(그룹 1/2). 근거: 독립 결과, 영향 경계, 독립 검증. 폐기 대안: 1개로 묶음.
- **D-02**: 우선순위 P1. 근거: 사용자가 후속 intent보다 먼저 처리하도록 지정했다. 2026-12-24에 '223231 먼저' 순서를 확정했다.
- **D-03**: 빌드 플러그인으로 zod의 `core/to-json-schema.js`·`json-schema-processors.js`를 스텁한다. 근거: 인메모리 빌드 실측 -18,143B, `packages`에 `toJSONSchema` 사용 0건(zod 4.6.7, 대상 파일은 `v4/core/`). 폐기 대안: zod/mini(-71,749B 상한 참고치, shared 스키마 재작성과 daemon·mcp-server 파급), manualPureFunctions(-3,505B, 전역 이름 기준이라 부수효과 위험).
- **D-04**: `visible`·`fixed`·`outline`·`shadow`를 `@source not inline`으로 제외한다. 근거: 실측 -463B, `styles.css:11`에 같은 방식이 있음. 폐기 대안: CSS `@property` 제거(-1,279B, INT-20261224-124920의 `--tw-*` 보정과 순서 충돌), preflight 제거(시각 회귀), Tailwind 라이선스 주석 제거(MIT 고지). 재확인 결과 4개 이름은 변수명, variant 키, 인라인 스타일 문자열로만 쓰이고 class로 쓰인 곳은 0건이다.
- **D-05**: 상한을 올리지 않는다. 근거: 직전 intent들의 방침. 폐기 대안: 상한 상향. 과거 `550 KiB → 570 KiB` 상향은 사용자 승인을 받은 것이다(`docs/intent/done/INT-20261224-123629-local-korean-style-parser-normalization/result.md:6`·`:34`).

### 명세 단계 설계 결정
- **S-1**: 스텁은 아무것도 하지 않는 대신 오류를 던진다. 근거: 잘못 쓰면 바로 원인이 드러난다. 폐기 대안: 빈 함수(약 0.9KB 더 줄지만 조용히 틀린 값을 낸다).
- **S-2**: export 목록을 빌드 때 실제 모듈에서 읽는다. 근거: 목록 관리와 불일치 검사 코드가 모두 필요 없다. 폐기 대안: 목록을 적고 실제 export와 비교.
- **S-3**: 플러그인을 별도 파일로 빼지 않는다. 근거: e2e 최신성 검사가 `build-embed.mjs`만 보므로, 별도 파일을 고치면 낡은 번들로 e2e가 통과할 수 있다. 폐기 대안: `scripts/` 아래 새 모듈.
- **S-4**: `safeParse` 비교는 영구 테스트로 두지 않고 구현 때 1회 잰다. 근거: 영구 테스트에는 번들 2개를 만드는 코드와 플러그인 파일 분리가 필요하다. 이후 회귀는 매칭 가드, 오류를 던지는 스텁, 실제 번들을 쓰는 e2e가 잡는다.

### 환경·재현
- HEAD `8f1b7cf`, pnpm 모노레포, zod 4.6.7, Vite 8.4.1, Tailwind 4.3.5. 시제품은 Linux(WSL2), Node v24.22.2에서 쟀다.
- 번들 구성 실측(변경 전): react-dom 206,656 / zod 92,688 / CSS 16,698 (B).

| 항목 | 변경 전 | 시제품 |
| :--- | :--- | :--- |
| 번들 | 583,568B | 565,274B (-18,294B) |
| 여유 | 112B | 18,406B |
| CSS | 16,698B | 16,235B (-463B) |
| 번들러 경고 | 0건 | 0건 |
| `safeParse` 비교 | - | 2,278건(성공 138건) 차이 0건 |
| 가드(이름 1개를 틀리게 변경) | - | exit 1, 기존 dist 유지 |

- 위 `safeParse` 비교는 AC-4의 4개 스키마 모두에서 성공 결과를 포함한다. intent의 1,206건 비교에서 약했던 정상 payload 검증을 보강한 것이다.
- **시제품에서 확인하지 않은 것**: e2e(저장소의 dist를 바꿔야 해서 구현 때 실행), Windows 빌드, zod가 2번 매칭되는 경우.

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | zod 내부 경로에 의존한다 | 중간 | 매칭 가드로 빌드를 실패시킨다. 그때는 새 경로로 고치거나 플러그인을 제거한다 |
| R-2 | 확보한 여유를 후속 작업이 다시 소진한다 | 낮음 | 후속 8건의 추정 필요량은 4~12KB, 그중 124920·125448·130819 합계는 1.5~4.5KB다(모두 추정). 여유 18,406B로 감당할 수 있다 |
| R-3 | Windows에서 모듈 id 구분자가 확인되지 않았다 | 낮음 | 구분자를 정규화했다. 어긋나도 가드가 빌드를 멈춘다 |
| R-4 | INT-20261224-124920 문서의 근거가 낡는다 | 낮음 | 아래 인계 메모 참조 |

- **인계 메모(INT-20261224-124920)**: 이 작업 후 `styles.css`의 11행 아래가 4줄씩 밀린다(`:18`→`:22`, `:28`→`:32`, `:31`→`:35`, `:93`→`:97`). 번들 기준값 583,568B와 여유 수치도 새 실측값으로 바뀐다. 수정하는 규칙은 서로 겹치지 않는다. 그 intent의 plan은 착수 직전 라인 재확인을 요구하므로 그때 반영한다.

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` | §1·§2 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §1·§4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3·§9 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-05:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `D-n`의 폐기 대안 | 머리말·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §9 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 제약`의 가정, `## 미해결 질문`(없음) | §9·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(D-04 재확인) | §3·§6 | 기록 |

- **새 세션 모의 독해**: 통과. 넣을 코드 전문과 위치, 측정 방법과 합격 수치가 있어 이 두 문서만으로 Step 1부터 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
