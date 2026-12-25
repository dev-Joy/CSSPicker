---
id: INT-20261225-003522
title: npx 캐시 실행 서버의 프로젝트 루트 오도출 방어(Windows)
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T00:35:22+09:00
---

# Intent: npx 캐시 실행 서버의 프로젝트 루트 오도출 방어(Windows)

## 문제 (Problem)
- `npx serve`처럼 npx 캐시에서 실행되는 정적 서버는 리스닝 CommandLine이 `%LOCALAPPDATA%\npm-cache\_npx\...\node_modules\`를 가리켜, Windows에서 프로젝트 루트가 npx 캐시 폴더로 잘못 도출될 수 있다(코드 판독 결과이며 Windows 실측은 없음).
- 포트 결과가 페이지 힌트(`fromSourcePathHints`)보다 우선하므로, 잘못된 루트가 나오면 힌트로 복구할 기회도 없어진다.
- 영향: Windows에서 npx로 개발 서버를 띄우고 CSSPicker를 쓰는 사용자.

## 제안 결과 (Proposed outcome)
- npx 캐시 경로가 프로젝트 루트로 채택되지 않는다.
- 이 경우 포트 해석은 null로 끝나 페이지 힌트 단계로 넘어간다.
- 실제 Windows CommandLine 문자열이 기록되고, 그 사례가 단위 테스트에 들어간다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Windows 네이티브 데몬 사용자.
- 모듈: `@csspicker/daemon` — `packages/daemon/src/root/os-adapters/win32.ts`, `packages/daemon/src/root/os-adapters/win32.test.ts`, 필요 시 `packages/daemon/src/root/project-root-resolver.ts`.

## 제약 (Constraints)
- 이미 실측된 `pnpm dev`·`npm run dev`·`npx vite`·`next dev`의 정상 도출을 깨지 않는다(INT-20261217-193005 D-05).
- 수동 바인딩이 항상 최우선인 현재 순서를 유지한다.
- 로컬 설치가 없는 `npx vite`도 캐시에서 실행된다(2026-12-25 Windows 실측으로 확인).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `npx serve` 등 npx 캐시 정적 서버의 리스닝 CommandLine이 `%LOCALAPPDATA%\npm-cache\_npx\...\node_modules\`를 가리켜 Windows `deriveRootFromCommandLine`이 프로젝트 루트를 npx 캐시로 오도출할 가능성 실측·방어(미실측) — planner 리스크 R-b, INT-20261217-193005 재실측(2026-12-18) (출처: IDEA-20261218-030506)
- D-01: Windows 실측을 먼저 하고 방어를 정한다 — 근거: 오도출은 코드 판독으로만 확인됐고 실제 CommandLine은 미확인
- 참조: `packages/daemon/src/root/os-adapters/win32.ts:74-86` 첫 절대경로 인자에서 `\node_modules\` 앞부분을 그대로 반환. `_npx`·`npm-cache` 필터는 `packages/daemon/src` 전체에서 0건
- 참조: `packages/daemon/src/root/os-adapters/win32.test.ts:106-115` vite, next, `--require=`, 상대경로만 다루며 npx 사례 없음
- 참조: `packages/daemon/src/root/project-root-resolver.ts` `fromPortQuery` — 표식(`package.json` 등)이 있으면 가드를 거치지 않고 그 경로를 바로 채택
- 참조: `packages/daemon/src/root/cwd-root-guard.ts` 홈, 홈의 조상, 드라이브·UNC 루트, 비실경로만 차단(npx 캐시는 차단하지 않음)
- 참조: `docs/intent/done/INT-20261217-193005-win32-native-port-root-unresolved/spec.md` §2 Out-of-scope, §9 R-05 "미실측, 범위 밖"
- 참조: `docs/intent/done/INT-20261218-030507-single-html-win32-root-unresolved/intent.md` `## 배경 · 결정 · 참조`의 범위 밖·전제 "미실측 아이디어로 별도 캡처", 같은 폴더 `plan.md` §5 결정 근거의 제품 보강안 (a)를 npx 오도출 위험 때문에 기각
- 범위 밖·전제: ID가 비슷한 done/INT-20261218-030506은 선택자 이스케이프 건으로 다른 내용이다. Linux·macOS 루트 해석은 다루지 않는다.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. 코드 판독상 `...\npm-cache\_npx\<hash>\node_modules\serve\build\main.js` 입력 시 `...\npm-cache\_npx\<hash>`가 나온다(`<hash>`는 npx가 만드는 폴더명). 미확인: 실제 Windows CommandLine 문자열, `_npx\<hash>`에 `package.json`이 있는지. 검증 `pnpm --filter @csspicker/daemon test`
- 인계 지시: 첫 행동은 Windows에서 `npx serve`를 띄워 CommandLine과 도출 루트를 실측하는 것이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] Windows `npx serve`·로컬 미설치 `npx vite`의 CommandLine·도출 루트·`package.json` 유무 실측 (2026-12-25)
- [x] T-02 [P2] `win32.ts` `deriveRootFromCommandLine`에서 npx 캐시 경로 차단 (depends: T-01) (2026-12-25)
- [x] T-03 [P2] `win32.test.ts`에 실측 사례·경계·무회귀 테스트 추가 (depends: T-02) (2026-12-25)
- [x] T-04 [P2] `@csspicker/daemon` test·typecheck 최종 검증 (depends: T-03) (2026-12-25)

## 결과
- 완료일: 2026-12-25. Windows에서 npx 캐시 폴더가 프로젝트 루트로 채택되지 않고 페이지 힌트 단계로 넘어간다(`daemon` 단위 839건 통과, 정합성 1-pass `PASS_WITH_NOTES`).
- 실측한 `npx serve`·`npx vite` CommandLine을 단위 테스트에 넣었다. 수정 후 Windows 실기 재확인은 하지 않았다.
- 상세: [result.md](result.md)
