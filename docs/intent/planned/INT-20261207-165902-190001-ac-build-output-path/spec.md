# Spec: 빌드 출력 경로 변경 반영 — INT-20261206-190001 AC 개정
- Intent: [INT-20261207-165902](intent.md) | Status: planned | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T16:59:02+09:00

## 1. 개요
- 원 요구·출처: `1e006da`의 빌드 출력 경로 변경으로 `INT-20261206-190001`(done) spec §1·§2가 현행 파이프라인과 어긋나므로 해당 문구를 개정하고 개정 이력을 남긴다. 출처: `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:38-39` 「범위 밖 변경(사용자 승인)」·「잔여 리스크 및 후속」, 사용자 요청 2026-12-07.
- 문제·영향: 후속 세션이 제거된 가드를 구현 대상으로 오인할 수 있다. 변경 대상은 `docs/intent/done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/spec.md` 한 파일이다.
- 완료 결과: 대상 spec §1 목표와 §2 In-scope 3번째 항목을 `outDir: 'output'`, `output/chrome-mv3` 기준 검증 및 구버전 `output/` 가드 부재에 맞게 정정하고 `## 개정 이력` 1줄을 남긴다.
- 인계 지시: 대상 spec §1 목표·§2 In-scope 3번째 항목을 정정 → `## 개정 이력` 1줄 추가 → 나머지 FR/AC·문구 무변경 확인 순서로 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 대상 완료 intent의 `spec.md` §1 목표 문구를 현행 빌드·검증 경로 기준으로 정정한다.
- 같은 문서 §2 In-scope 3번째 항목에서 구버전 `output/` 미존재 가드를 구현 대상으로 요구하는 표현을 현행 기준으로 정정한다.
- 대상 문서에 `## 개정 이력` 1줄을 추가한다. 날짜: `2026-12-07`; 이유: 커밋 `1e006da`에서 출력 경로가 `.output` → `output`으로 바뀌고 구버전 `output/` 가드가 제거된 것이 의도된 변경임; 근거: `1e006da`.
- 대상 spec의 나머지 FR/AC·문구가 변경되지 않았음을 확인한다.
- `node scripts/verify-docs.mjs` 및 `node scripts/verify-invariants.mjs`를 회귀 확인으로 실행한다.
### Out-of-scope
- 소스 코드·빌드 파이프라인·설정 변경, 문서 폴더/status 이동, `.bak` 생성.
- 대상 spec의 FR/AC 변경 또는 나머지 섹션의 오래된 표현을 이번 범위에서 수정하는 것.
- `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:39`의 “§2 In-scope 2·4항” 번호 표기와 대상 spec `:20`의 세 번째 항목 사이의 번호 불일치 수정. 이는 현 intent에서 요청되지 않은 범위 밖 사실이다.

## 3. 영향 시스템 · 모듈 · 데이터
- 변경 산출물: `docs/intent/done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/spec.md` 단일 문서.
- `packages/extension/wxt.config.ts:7-9` — `outDir: 'output'`.
- `packages/extension/scripts/verify-manifest.mjs:52-55` — 검사 대상 `packageRoot/output/chrome-mv3`; 그 안의 `manifest.json`과 `sidepanel.html` 검사.
- `packages/extension/scripts/verify-manifest.mjs:63-65, 112-135` — 빌드 manifest·sidepanel HTML 및 참조 CSS 존재 검사. `:7-16, 40-50, 128-134` — CSS 필수 Tailwind 유틸리티 규칙 검사. `verifyExtensionBuild`(52-138행)에 구버전 `output/` 부재 가드 없음.
- `.gitignore:17-18` — `.output`, `packages/extension/output/` ignore 대상.
- `docs/intent/done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/spec.md:13-14` — 현행 검증기가 `../.output/.../manifest.json`만 확인하고 CSS·구버전 `output/`을 확인하지 않는다고 서술하고, CSS 및 구버전 경로 부재 가드 추가를 목표로 기록. `:18,20` — `.output` 산출물 및 `packages/extension/output` 부재 가드 추가 In-scope. `:41,44` — 검증 경로 `.output`, `wxt.config.ts`에 `outDir` 미지정이라고 서술. 그 외 `:59,61-64,76,85,89-91`에도 `.output` 및 `output/` 부재 가드가 FR·인터페이스·예외·AC 등에 남음.
- `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:38-39` — commit `1e006da`의 출력경로 `.output`→`output` 변경과 `verify-manifest` 구버전 `output/` 가드 제거가 사용자 확인으로 의도된 변경이라고 기록, §1·§2 AC 개정을 후속 지정. 연구자는 result의 `:39`가 “§2 In-scope 2·4항”이라고 기록했으나 대상 spec `:20`에서는 구버전 output 가드 요구가 세 번째 항목이라 번호가 일치하지 않음.
- 확인 명령: `git show --format= --find-renames 1e006da -- packages/extension/wxt.config.ts packages/extension/scripts/verify-manifest.mjs .gitignore docs/intent/done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/spec.md docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md`: `.gitignore`에 `packages/extension/output/` 추가; verify-manifest에서 경로 `.output/chrome-mv3`→`output/chrome-mv3`, `legacyOutputDir` 및 존재 시 실패 가드 제거; wxt config에 `outDir: 'output'` 추가; 두 done 문서의 diff는 없음.
- 재현 명령(원문 보존): `git show 1e006da -- packages/extension/wxt.config.ts packages/extension/scripts/verify-manifest.mjs .gitignore`.
- 영향 없는 영역: 소스 코드·빌드 파이프라인 및 데이터 스키마는 변경하지 않는다.

## 4. 기능 요구사항 (FR-n)
- **FR-1**: 대상 완료 intent spec §1 목표에서 현재 검증 경로를 `.output`으로 전제한 표현을 `outDir: 'output'` 및 `output/chrome-mv3` 기준 현행 설명으로 정정한다.
- **FR-2**: 대상 spec §2 In-scope 3번째 항목에서 구버전 `output/` 부재 가드를 추가할 변경으로 서술한 부분을, 현행 검증기에 해당 가드가 없고 이번 문서 개정이 이를 구현 대상으로 삼지 않는다는 의미로 정정한다.
- **FR-3**: 대상 spec에 `## 개정 이력` 1줄을 추가해 날짜 `2026-12-07`, 사유 및 근거 커밋 `1e006da`를 기록한다.
- **FR-4**: 대상 spec의 나머지 FR/AC·문구는 수정하지 않으며, 변경 전후 비교와 `node scripts/verify-docs.mjs`, `node scripts/verify-invariants.mjs` 결과로 확인한다.

## 5. 비기능 요구사항 (NFR-n)
- 문서 전용 변경이며 소스 코드·설정·스크립트·빌드 파이프라인 변경은 0건이다.
- intent 관련 `.bak` 사본을 만들지 않는다. 대상 완료 intent의 폴더·상태는 유지한다.
- UTF-8 No BOM, 순수 LF, CR 0건, 파일 끝 개행을 유지한다.
- 검증 및 회귀 확인 명령은 원문 그대로 실행한다: `node scripts/verify-docs.mjs`, `node scripts/verify-invariants.mjs`.

## 6. 인터페이스 · 데이터 스키마
- 외부 인터페이스·데이터 스키마 변경: (해당 사항 없음).
- 단일 문서 본문 수정: 대상 완료 intent `spec.md`의 §1 목표와 §2 In-scope 3번째 항목만 정정한다.
- 개정 이력 요구: 대상 `spec.md`에 `## 개정 이력` 제목과 변경일·이유·근거 `1e006da`가 포함된 1줄을 추가한다.
- 대상 spec의 FR·AC, 나머지 섹션과 다른 파일은 변경하지 않는다.

## 7. 예외 · 엣지 케이스
- 검증 결과가 `output/chrome-mv3`를 가리키는 현행 사실과 다르게 해석되지 않도록 `output/`와 `.output/`을 구별한다.
- 구버전 `output/` 가드가 현행 코드에 없다는 사실을 가드 복원 요구로 바꾸지 않는다.
- `result.md:39`의 항목 번호와 대상 spec `:20`의 실제 항목 번호 불일치는 기록된 범위 밖 사실로 유지하며, 정정 대상에 포함하지 않는다.
- 원본 문서에 미확인 사용자 변경이 있으면 그 부분을 보존하고, 지정된 두 위치 외의 변경이 생기지 않도록 diff를 확인한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: 대상 spec §1 목표가 `outDir: 'output'` 및 `output/chrome-mv3` 기준 현행 출력·검증 사실을 반영한다.
- **AC-2**: 대상 spec §2 In-scope 세 번째 항목이 구버전 `output/` 부재 가드를 추가할 요구로 읽히지 않으며, 이번 문서 수정 범위를 넘지 않는다.
- **AC-3**: 대상 문서에 날짜 `2026-12-07`, 사유, 근거 커밋 `1e006da`를 포함한 개정 이력 1줄이 추가된다.
- **AC-4**: 대상 spec의 나머지 FR/AC·문구가 바뀌지 않고 변경 diff가 지정 위치에 한정된다.
- **AC-5**: `node scripts/verify-docs.mjs` 및 `node scripts/verify-invariants.mjs`가 모두 종료 코드 0으로 끝난다.
- **AC-6**: 변경 산출물이 지정한 단일 문서뿐이고, `.bak` 0건·폴더/status 이동 0건·소스/설정/스크립트 변경 0건이며 UTF-8 No BOM·LF·CR 0건이다.

## 9. 가정과 리스크
- 결정 D-01: 완료 문서를 직접 수정하고 `## 개정 이력` 1줄을 추가한다 — 근거: 원문과 변경 사유를 한 문서에서 대조 가능 / 폐기 대안: 신규 intent 문서에만 기록(대조 비용).
- 가정: `1e006da`의 출력 경로 변경과 가드 제거는 의도된 변경이며, 이를 되돌리지 않고 완료 spec의 해당 표현만 현행 기준으로 정정한다.
- 범위·제약: `verify-manifest.mjs`·빌드 스크립트를 되돌려 가드를 복원하는 작업은 범위 밖이며, `190001`의 나머지 FR/AC 판정은 재검토하지 않는다.
- 리스크: 대상 spec의 다른 섹션에도 `.output` 및 구버전 `output/` 부재 가드 표현이 남아 있다. 이번 intent는 §1 목표와 §2 In-scope 3번째 항목만 대상으로 하므로 해당 표현은 수정하지 않고 잔여 불일치 위험으로 남긴다.
- 번호 불일치: result의 `:39`는 “§2 In-scope 2·4항”이라고 하나 대상 spec `:20`의 구버전 output 가드 요구는 세 번째 항목이다. 이 번호 오기는 본 intent의 확정 범위/태스크에서 고치도록 요청되지 않았으므로 범위 밖이다.
- 환경·재현: macOS(darwin), git 커밋 `1e006da`(2026-12-07) 기준. 재현: `git show 1e006da -- packages/extension/wxt.config.ts packages/extension/scripts/verify-manifest.mjs .gitignore` 와 `190001` spec §1·§2 대조.
- 새 세션 모의 독해: 이 spec과 연결된 plan만으로 대상 완료 spec의 두 지정 위치 및 개정 이력만 수정하고 나머지 요구는 보존·검증할 수 있다.

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `원 요구` | §1에 출처 및 문서 개정 결과 | §2에서 원문 근거 확인 후 변경 | 반영 |
| ② 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1·§2에 오인 위험·영향 범위 | §5에 잔여 불일치 위험 | 반영 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8의 FR·AC | §3에서 T-01·T-02 매핑 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템`, `참조` | §3에 제공된 경로·라인 사실 | §2에서 문서·코드 근거 읽기 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5·§7에 문서 전용·불변 범위 | §5에 코드 무변경·롤백 제약 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `## 배경 · 결정 · 참조` `D-01` | §9에 결정·근거·대안 | §5에 직접 수정 선택과 대안 | 반영 |
| ⑦ 범위 밖·전제 | `## 배경 · 결정 · 참조` `범위 밖·전제` | §2·§9에 제외 항목·번호 불일치 | §5에 코드/다른 문구의 범위 밖 처리 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `D-01`, `참조`, `인계 지시` | §3·§6·§7에서 `.output`/`output/` 구별, 가드 복원 기각 | §2·§5에서 현행 경로만 반영 | 반영 |
| ⑨ 환경·재현 | `## 배경 · 결정 · 참조` `환경·재현` | §3·§5·§9에 macOS, 커밋 및 재현 명령 | §2·§4에 재현·검증 명령 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`, `## 제약` | §9·§10에 가정 명시·미해결 질문 없음 | §5에 가정·리스크 기록 | 반영 |
| ⑪ 다음 단계·인계 지시 | `## 배경 · 결정 · 참조` `인계 지시` | §1·§9에 순서 및 새 세션 판정 | §3·§6에 태스크 매핑·실행 흐름 | 반영 |

## 10. 미해결 질문 (Open questions)
- 없음
