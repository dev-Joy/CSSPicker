# Result: npx 캐시 실행 서버의 프로젝트 루트 오도출 방어(Windows)
- Intent: [INT-20261225-003522](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- Windows에서 `npx serve`와 로컬 미설치 `npx vite`를 띄워, npx 캐시 폴더가 프로젝트 루트로 잘못 도출되는 것을 실측으로 확인했다.
- 이제 npx 캐시 경로는 루트 후보에서 건너뛴다. 다른 유효한 인자가 없으면 `null`이 되어 페이지 힌트 단계로 넘어간다.
- 로컬에 설치된 서버의 루트 도출과 수동 바인딩 우선순위는 그대로다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/root/os-adapters/win32.ts` | 수정 | `NPX_CACHE_ROOT` 정규식을 추가하고 `deriveRootFromCommandLine`이 해당 후보를 건너뛰고 다음 인자를 검사 |
| `packages/daemon/src/root/os-adapters/win32.test.ts` | 수정 | 실측 CommandLine 2종과 경계 사례 테스트 11건 추가 |

### Windows 실측 기록 (AC-1)
- 환경: WSL에서 `powershell.exe` interop, Windows node v24.20.0, npm 9.2.0. 리스너는 둘 다 `node.exe`이고, `listenerProcessScript`와 같은 조회를 썼다.
- CommandLine 원문(사용자명은 `dev`, 임시 폴더명은 `npx-sample`로 치환. 공백과 백슬래시 개수는 원문 그대로):

```text
"node"   "C:\Users\dev\AppData\Local\Temp\npx-sample\serve-cache\_npx\aab42732f01924e5\node_modules\.bin\\..\serve\build\main.js" -l tcp://127.0.0.1:51633
"node"   "C:\Users\dev\AppData\Local\Temp\npx-sample\vite-cache\_npx\9ed06546b0653f96\node_modules\.bin\\..\vite\bin\vite.js" --host 127.0.0.1 --port 60405 --strictPort
```

| 항목 | `npx serve` | `npx vite`(로컬 미설치) |
| :--- | :--- | :--- |
| `_npx\<hash>\package.json` | 존재 | 존재 |
| 수정 전 도출 루트 | `C:\Users\dev\AppData\Local\Temp\npx-sample\serve-cache\_npx\aab42732f01924e5` | `C:\Users\dev\AppData\Local\Temp\npx-sample\vite-cache\_npx\9ed06546b0653f96` |

- 실제 경로에는 spec의 예상과 달리 `node_modules` 뒤에 `.bin\\..\`가 들어간다. 첫 `\node_modules\` 앞부분은 예상대로 `...\_npx\<hash>`다.
- 실측은 `--cache`로 지정한 임시 폴더에서 했고 경로에 `npm-cache`가 없었다. 그래서 `npm-cache`가 아니라 `_npx` 폴더를 기준으로 판별한다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 수정 전 재현 | 확인 | 추가한 테스트 11건 중 9건이 수정 전 코드에서 실패 |
| 정적 분석·린트 | Pass | daemon typecheck·oxlint·oxfmt Exit 0 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/daemon test` 839 통과, 2 skip |
| Windows 실기 재확인(수정 후) | 미수행(사유: 실측한 CommandLine을 단위 테스트 입력으로 검증) | 해당 없음 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비F-E) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ③ 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES`(수정 요청 0회) | 비차단 노트 2건은 아래 알려진 제약에 기록 |

## 잔여 리스크 및 후속
- **알려진 제약**
  - `_npx\ab\\node_modules`처럼 `node_modules` 앞에 구분자가 중복되거나 `\.\`가 낀 경로는 막지 못한다. 실측에서 중복은 `node_modules` 뒤에만 나왔다.
  - 상위 폴더 이름이 정확히 `_npx`인 실제 프로젝트는 차단된다. 페이지 힌트나 수동 바인딩으로 복구할 수 있다.
  - 기본 npm 캐시 위치(`%LOCALAPPDATA%\npm-cache`)에서 뜬 리스너는 실측하지 않았고, 단위 테스트로만 확인했다.
- **추가 발견**: 사용자 홈에 `.git`이 있으면 잘못 도출되는 최종 루트가 캐시 폴더가 아니라 홈 전체가 된다. npx 캐시에서 시작되는 경우는 이번 수정으로 막힌다.
- **후속 intent 후보**: 전역 설치 서버(`Roaming\npm\node_modules`)도 같은 원인으로 루트가 잘못 도출될 수 있다(코드 판독, 미실측).
- **롤백**: 커밋을 `git revert`한다. 데이터·계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
