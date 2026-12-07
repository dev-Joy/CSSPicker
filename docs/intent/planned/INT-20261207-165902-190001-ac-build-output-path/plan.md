# Plan: 빌드 출력 경로 변경 반영 — INT-20261206-190001 AC 개정
- Intent: [INT-20261207-165902](intent.md) | Tier: 1 | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T16:59:02+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 1 (Fast)**: 문서 전용, 변경 대상은 완료 intent의 단일 `spec.md`이며 소스·설정·스크립트·공용 계약 변경이 없다. §1 목표와 §2 In-scope 3번째 항목의 제한된 문구 수정 및 개정 이력 1줄 추가로 범위가 한정된다.
- 위험·영향 근거: 출력 경로 관련 원문 사실은 제공된 researcher 경로:라인 근거와 `1e006da` 확인 내용으로 한정한다. 기존 완료 문서의 나머지 FR/AC는 보존한다.
- §A 등급은 문서 전용 여부와 예정 변경 범위에 따라 검증 계획 §4에 기록한다.

## 2. 실행 순서 (Steps)
1. **대상·기준 diff 확인**: `docs/intent/done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/spec.md`의 §1, §2 세 번째 항목과 기존 FR/AC·문구를 읽고 수정 전 상태를 확인한다. 근거 재현은 `git show 1e006da -- packages/extension/wxt.config.ts packages/extension/scripts/verify-manifest.mjs .gitignore`를 사용한다. **검증:** 변경 대상이 지정 위치에 한정됨을 기록한다. **롤백:** 아직 파일을 수정하지 않았으므로 변경 사항 없음.
2. **두 위치와 이력 수정**: §1 목표와 §2 In-scope 세 번째 항목만 현행 `outDir: 'output'`, `output/chrome-mv3` 및 구버전 `output/` 가드 부재 기준으로 정정하고, 날짜·이유·근거 `1e006da`를 포함한 `## 개정 이력` 1줄을 추가한다. **검증:** diff에서 지정 범위 및 이력 1줄만 바뀌었는지 확인한다. **롤백:** 문제가 있으면 본 작업에서 추가한 변경만 선택적으로 되돌리고 기존 작업 변경은 보존한다.
3. **무변경·회귀 검증**: 대상 spec의 나머지 FR/AC·문구, 완료 상태·폴더, 소스·설정·스크립트가 변하지 않았는지 확인한다. 이어 `node scripts/verify-docs.mjs`와 `node scripts/verify-invariants.mjs`를 실행한다. **검증:** 두 명령 모두 종료 코드 0, 변경 경로 단일 문서, `.bak` 0건, UTF-8 No BOM·LF·CR 0건. **롤백:** 검증 실패 시 본 작업의 지정 문구·이력 변경만 선택적으로 되돌린 뒤 원인과 결과를 보고한다.

## 3. Intent 태스크 매핑
| 태스크 | 계획 작업 | 요구사항·수용 기준 |
| :--- | :--- | :--- |
| T-01 | §1 목표와 §2 In-scope 3번째 항목을 현행 출력·검증 경로 및 가드 부재에 맞게 정정 | FR-1, FR-2 / AC-1, AC-2 |
| T-02 | 대상 spec 말미에 날짜·사유·근거 커밋 `1e006da`의 개정 이력 1줄 추가 | FR-3 / AC-3 |
| T-03 | 나머지 FR/AC·문구 무변경 확인 및 문서 검증 명령 실행 | FR-4 / AC-4, AC-5, AC-6 |

## 4. 검증 계획 (DoD)
- 게이트: 생략(문서전용) / 근거: 코드·설정·스크립트·배포 경로 diff 0건 / 방식: 해당 없음
- 수정 전후 diff가 지정한 §1·§2 세 번째 항목 및 새 `## 개정 이력` 1줄 외에는 없음을 확인한다.
- `node scripts/verify-docs.mjs` 및 `node scripts/verify-invariants.mjs`를 실행하고 각각 종료 코드 0을 확인한다.
- 대상 문서 외 변경 0건, `.bak` 0건, intent 상태·폴더 이동 0건, 소스·설정·스크립트 변경 0건을 확인한다.
- 대상 파일 인코딩이 UTF-8 No BOM·순수 LF이며 CR 0건이고 파일 끝 개행을 확인한다.

## 5. 리스크 · 파급
- 대상 spec의 다른 섹션에 `.output` 및 `output/` 부재 가드 관련 문구가 남아 있어 문서 전체의 표현 일관성 리스크가 잔존한다. 이번 intent는 §1 목표와 §2 In-scope 세 번째 항목에 한정한다.
- `result.md:39`의 “§2 In-scope 2·4항” 표기와 대상 spec `:20`의 세 번째 항목은 번호가 맞지 않는다. 본 intent 범위 밖이며 수정하지 않는다.
- 현행 경로·검증 동작을 뒤집거나 구버전 가드를 복원하지 않는다. 근거 재현 명령 원문: `git show 1e006da -- packages/extension/wxt.config.ts packages/extension/scripts/verify-manifest.mjs .gitignore`.
- 롤백 시 본 작업에서 수정한 지정 문구와 추가한 이력만 되돌리며, 기존 사용자 변경을 덮어쓰거나 다른 파일을 복원하지 않는다. 복구 근거는 git 이력이다.
- 영향받는 파일 외의 변경 또는 검증 실패가 발생하면 작업을 완료 처리하지 말고 해당 증거와 함께 대기한다.

## 6. 실행 흐름
```mermaid
flowchart TD
    A[대상 spec 기준 상태 확인] --> B[§1 목표 및 §2 세 번째 항목 정정]
    B --> C[개정 이력 1줄 추가]
    C --> D{지정 범위 외 변경 없음?}
    D -- 아니오 --> R[본 작업 변경만 선택적 롤백 후 대기]
    D -- 예 --> E[node scripts/verify-docs.mjs]
    E --> F[node scripts/verify-invariants.mjs]
    F --> G{두 명령 종료 코드 0?}
    G -- 아니오 --> R
    G -- 예 --> H[인코딩·파일 범위·무변경 조건 확인]
    H --> I[DoD 충족 보고]
```
