---
id: INT-20261207-165902
title: 빌드 출력 경로 변경 반영 — INT-20261206-190001 AC 개정
status: done
priority: P2
created: 2026-12-07
updated: 2026-12-07
updated_at: 2026-12-07T16:59:02+09:00
---

# Intent: 빌드 출력 경로 변경 반영 — INT-20261206-190001 AC 개정

## 문제 (Problem)
- 커밋 `1e006da`에서 확장 빌드 출력이 `.output` → `output`으로 바뀌고 `verify-manifest`의 구버전 `output/` 미존재 가드가 제거됐다.
- 그 결과 `done` 상태인 `INT-20261206-190001`의 `spec.md` §1 목표와 §2 In-scope 항목이 현행 빌드 파이프라인과 불일치한다(문서만 읽는 후속 세션이 이미 제거된 가드를 구현 대상으로 오인할 수 있다).

## 제안 결과 (Proposed outcome)
- `INT-20261206-190001` `spec.md`의 해당 문구가 현행 파이프라인(`outDir: 'output'`, `output/chrome-mv3` 기준 `verify-manifest` 검증) 기준으로 정정된다.
- `## 개정 이력` 1줄(날짜·사유·근거 커밋)로 변경 이유가 원문과 같은 문서에서 대조 가능하다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 문서 소비자: 후속 intent 착수자, `z_skill_intent_to_specplan`/`zAgent-code-implementer`(명세 근거로 `190001` spec을 참조하는 세션).
- 시스템: `docs/intent/done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/spec.md` 단일 문서. 소스 코드·빌드 파이프라인 무변경.

## 제약 (Constraints)
- 소스 코드 변경 0건(문서 전용), `spec.md`의 나머지 AC·문구는 보존.
- intent 관련 문서의 `.bak` 사본 생성 금지(이력은 git).
- UTF-8 No BOM·순수 LF, 2-space 들여쓰기.
- `190001`은 `done` 상태이므로 폴더 이동·`status` 변경 없이 문서 본문만 수정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `1e006da`의 빌드 출력 경로 변경으로 `INT-20261206-190001`(done) spec §1·§2가 현행 파이프라인과 어긋나므로 해당 AC를 개정하고 개정 이력을 남긴다. (출처: `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:38-39` 「범위 밖 변경(사용자 승인)」·「잔여 리스크 및 후속」, 사용자 요청 2026-12-07)
- D-01: done 문서를 직접 수정하고 `## 개정 이력` 1줄을 추가한다 — 근거: 원문과 변경 사유를 한 문서에서 대조 가능 / 폐기 대안: 신규 intent 문서에만 기록(대조 비용).
- 참조: `packages/extension/wxt.config.ts:8` `outDir: 'output'`(현행 출력 경로).
- 참조: `packages/extension/scripts/verify-manifest.mjs:53` `path.join(packageRoot, 'output', 'chrome-mv3')` — 구버전 비점 `output/` 미존재 가드는 현행 코드에 없다.
- 참조: `.gitignore:18` `packages/extension/output/` — 현행 출력 디렉터리는 gitignore 대상.
- 참조: `docs/intent/done/INT-20261206-190001-extension-tailwind-utility-build-cleanup/spec.md` §1 목표·§2 In-scope 3항(`verify-manifest` 구버전 `output` 미존재 검증 추가)·§4 FR-3·§8 AC-3 — 구버전 `output/` 미존재 가드를 구현 대상으로 기술.
- 참조: `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:38` 출력 경로 `.output`→`output` 및 가드 제거가 사용자 확인으로 의도된 변경임을 기록, `:39` 190001 AC 개정을 후속 항목으로 지정.
- 범위 밖·전제: `verify-manifest.mjs`·빌드 스크립트를 되돌려 가드를 복원하는 작업은 범위 밖(경로 변경은 의도된 결정). `190001`의 나머지 FR/AC 판정은 재검토하지 않는다.
- 환경·재현: macOS(darwin), git 커밋 `1e006da`(2026-12-07) 기준. 재현: `git show 1e006da -- packages/extension/wxt.config.ts packages/extension/scripts/verify-manifest.mjs .gitignore` 와 `190001` spec §1·§2 대조.
- 인계 지시: `190001` spec §1 목표·§2 In-scope 3항의 `output`/가드 문구를 현행 기준으로 정정 → `## 개정 이력` 1줄 추가 → 나머지 AC 보존 확인 순서. 구현 착수 전 `z_skill_intent_to_specplan`으로 본 intent의 spec/plan을 먼저 산출한다.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] `190001` spec §1 목표·§2 In-scope 3항을 현행 파이프라인(`outDir: 'output'`, `output/chrome-mv3` 검증, 구버전 `output/` 가드 부재) 기준으로 정정 (2026-12-07)
- [x] T-02 [P1] spec 말미에 `## 개정 이력` 1줄 추가(날짜·사유·근거 커밋 `1e006da`) (2026-12-07)
- [x] T-03 [P2] 나머지 FR/AC·문구 무변경 확인 및 `node scripts/verify-docs.mjs`·`node scripts/verify-invariants.mjs` 회귀 확인 (2026-12-07)

## 결과
- 완료일: 2026-12-07 — `190001` spec §1·§2 3항 정정 + `## 개정 이력` 1줄 반영(커밋 `eb19c6c`, 소스·설정·스크립트 변경 0건), `verify-invariants` Exit 0·`verify-docs` 기존 결함만 잔존(비차단).
- 상세: [result.md](result.md)
