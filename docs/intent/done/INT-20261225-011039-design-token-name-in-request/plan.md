# Plan: 프로젝트 색·토큰 이름 해석
- Intent: [INT-20261225-011039](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:39+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3**: 공유 계약(`CssDeclarationDiff`)에 선택 필드를 더하고 `shared`·`embed`·`daemon`·`mcp-server` 네 패키지에 걸친다.

## 2. 실행 순서 (Steps)
0. **전제 확인**: 011028의 `A 말고 B`, 011031·011032의 고르기 버튼, 011035의 `var()` 비교, 011030의 `requestAi`가 있는지 본다. spec §3 위치를 다시 찾는다. teraplan에 색 변수가 있는지 확인하고, 없으면 테스트 페이지로 실화면을 본다.
   - **착수 조건**: 최신 코드를 빌드해 남은 여유(786,432 − 현재 크기)를 잰다. 이 건의 증가량(처음 추정 3,000 bytes, 실측 11,689)보다 작으면 착수하지 않고 보고한다. 상한은 임의로 올리지 않는다.
1. **계약 문서 먼저**: CORE spec(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.4)에 `afterTokenValue`를 더한다.
   - 검증: spec §6.3과 글자 단위로 같은지 비교. 되돌리기: 그 줄 삭제.
2. **공유 스키마**: `packages/shared`에 있는 때와 없는 때의 테스트를 먼저 쓰고 필드를 더한다.
   - 검증: `pnpm test`, `pnpm typecheck`. 되돌리기: 1·2단계를 함께 원복.
3. **전달**: `prompt-builder.test.ts`와 `pending-view` 테스트에 AC-11을 먼저 쓰고 `prompt-builder.ts`에 필드와 지시를 더한다.
   - 검증: `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/mcp-server test`. 되돌리기: 단계 커밋 원복.
4. **이름 찾기**: `token-names.test.ts`에 §6.1 표와 AC-2~AC-5·AC-7을 먼저 쓰고 `token-names.ts`와 파서의 선택 인자를 넣는다.
   - 검증: 기존 파서·코퍼스 테스트 무수정 통과. 되돌리기: 새 파일과 인자 삭제.
5. **적용·저장**: 색 확인, 계산값 회신, `after`·`afterTokenValue` 저장, AI 요청의 `var()` 변환. 다크 모드·조상 재정의·색이 아닌 변수 테스트를 먼저 쓴다.
   - 검증: `pnpm --filter @csspicker/embed test`. 되돌리기: 단계 커밋 원복.
6. **화면**: 고르기 버튼과 안내 문구 3종.
   - 검증: `StyleRequestInput.test.tsx`, `style-preview-flow.test.tsx`.
7. **전체 확인**: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm --filter @csspicker/embed build && wc -c packages/embed/dist/inspector.iife.js`. 실화면에서 AC-2·AC-5·AC-9를 본다.
   - 상한을 넘으면 중단하고 보고한다.

## 3. Intent 태스크 매핑
- T-01=0~3단계(계약·전달), T-02=4·5단계(해석·적용), T-03=6·7단계(화면·확인).

## 4. 검증 계획 (DoD)
게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass

| 시나리오 | AC | 확인 |
| :--- | :--- | :--- |
| 1 | AC-1 | 화면 테스트 |
| 2·4·5·6 | AC-2 | 이름 찾기 테스트, 실화면 |
| 3 | AC-3 | 이름 찾기 테스트 |
| 7 | AC-4 | 이름 찾기 테스트 |
| 8·9 | AC-5 | 화면 테스트, 실화면 |
| 10·11·19·21 | AC-6 | 화면 테스트(변수 0개·일부·64개) |
| 12·13 | AC-7 | 파서 테스트 |
| 14·15 | AC-8 | 파서 테스트 |
| 16·17 | AC-9 | 적용 테스트, 실화면 |
| 18 | AC-10 | 적용 테스트 |
| 20 | AC-11 | daemon·mcp-server 테스트 |
| 22 | AC-12 | 기존 테스트 |
| (추가) AI 요청·옛 데이터 | AC-13·AC-14 | 훅·스키마 테스트 |
| (추가) 강조·영어 이름, HSL 표기, 닫기·두 번 말함 | AC-15·AC-16·AC-17 | 이름 찾기·적용·화면 테스트 |
| 8 (추가: 화면 크기 문장) | AC-18 | 파서·화면 테스트 |

- happy-dom에서는 자식이 물려받은 변수를 `getPropertyValue`로 읽지 못했다(시험 확인). 상속은 `var()`를 넣은 `background-color`의 계산값으로 시험하고 실화면에서 다시 본다.

## 5. 리스크 · 파급
- **계약**: 선택 필드라 옛 데이터는 그대로 읽힌다. 데몬과 embed 버전이 달라도 변수 이름은 `after`로 전달된다.
- **번들**: 705,891에서 717,580으로 11,689 bytes 늘어 처음 추정 3,000을 넘었다. 상한 786,432까지 68,852가 남는다.
- **다른 intent**: 011042(대비 경고)는 `after`가 `var()`일 때 `afterTokenValue`가 있는지 보고, 없으면 `확인 불가`로 둔다. 011037이 복사한 값은 이 필드를 쓰지 않는다.
- **D-04**: `matchedToken`은 바꾸기 전 값의 토큰으로 유지한다.
- AI의 `var()` 금지와 안전 검증 함수는 바꾸지 않는다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[색 자리의 말] --> B{아는 색 이름인가}
  B -->|예| C[지금처럼 적용]
  B -->|아니오| D{맞는 변수 수}
  D -->|0개| E[적용 0건·상황별 안내]
  D -->|2개 이상| F[고르기]
  D -->|1개| G{계산값이 색인가}
  F --> G
  G -->|아니오| H[적용 0건·색이 아님]
  G -->|예| I["var(--이름) 미리보기"]
  I --> J[after와 afterTokenValue 전달]
```
