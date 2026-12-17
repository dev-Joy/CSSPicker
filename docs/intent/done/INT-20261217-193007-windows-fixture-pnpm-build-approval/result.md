# Result: Windows fixture 설치 시 pnpm 버전·빌드 승인 미고정으로 e2e:setup 실패
- Intent: [INT-20261217-193007](intent.md) | 완료일: 2026-12-18 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 단일 앱 fixture 4종에 `packageManager: pnpm@10.26.1`을 선언하고, esbuild install script가 실재하는 fixture 3종(shadcn·mui·monorepo)에 `pnpm.allowBuilds: { "esbuild": true }`를 명시해 전역 pnpm 버전과 무관하게 fixture 설치가 고정되었다.
- Windows(전역 pnpm 12.5.1)·WSL 양쪽에서 README Setup Order 그대로 `e2e:setup` EXIT=0, `ERR_PNPM_IGNORED_BUILDS` 0건, 두 환경 lock diff 0(AC-1~AC-8 Pass).
- 설계→구현→테스트→정합성 검증 완료, 수정 루프 0회. `install-fixtures.mjs`·`pnpm-workspace.yaml`은 무변경.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `examples/vite-react19-shadcn-tw4/package.json` | 수정 | `packageManager: pnpm@10.26.1` + `pnpm.allowBuilds {esbuild:true}` |
| `examples/vite-react18-mui-v5/package.json` | 수정 | `packageManager: pnpm@10.26.1` + `pnpm.allowBuilds {esbuild:true}` |
| `examples/monorepo-pnpm-app/package.json` | 수정 | `pnpm.allowBuilds {esbuild:true}`만 추가(`:5` packageManager 무변경) |
| `examples/next16-react19-antd5/package.json` | 수정 | `packageManager: pnpm@10.26.1`만 추가(install script 패키지 없음) |
| `examples/tanstack-start-react19-vite8/package.json` | 수정 | `packageManager: pnpm@10.26.1`만 추가(install script 패키지 없음) |
| `e2e/README.md` | 수정 | +3줄, `:44-45` 전역 pnpm 버전 무관 packageManager 사용·확인 방법 안내 2줄 |

### FR-2 install script 실측 (빌드 승인 대상 확정 근거)
| 항목 | 실측 |
| :--- | :--- |
| 조회 범위 | lock 전수(next16 144·tanstack 157·mui 178·shadcn 153·monorepo 119)를 npm packument `hasInstallScript`로 조회 |
| `hasInstallScript: true` | esbuild@0.28.2(`postinstall: node install.js`; mui lock `:671`, shadcn `:587`, monorepo `:501`), fsevents@2.3.3(darwin 전용 — E-11에 따라 제외) |
| install script 없음 | sharp@0.35.6·@tailwindcss/oxide@4.3.5·lightningcss@1.33.0·rolldown@1.4.0(로컬 `node_modules` scripts `{}`로 리뷰어 재확인) → spec §6 초안의 next16 `{sharp:true}` 폐기, §6 확정 규칙 준수(리뷰어 판정: spec 위반 아님) |
| `pnpm.allowBuilds` 근거 | pnpm 10.26.1 corepack 번들 `pnpm.cjs:18818-18895`(Record<pattern, boolean>, true→onlyBuiltDependencies). `onlyBuiltDependencies`는 pnpm 11+ 무시라 미사용(FR-4) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계·교차 검증(plan.md §1) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm lint` exit 0(verify-docs r1~r5 0), JSON 파싱 5/5 |
| 단위·통합 테스트 | Pass (설치 실측) | `zAgent-code-tester`: WSL Ubuntu-24.04 clone(`/home/e2e/e2e/csp-wsl`, user e2e) `e2e:setup` EXIT=0·esbuild postinstall Done·ignored builds 경고 0 / Windows `D:\e2e\csp-win`(전역 pnpm 12.5.1) `e2e:setup` EXIT=0·fixture 5종 `using pnpm v10.26.1`·`ERR_PNPM_IGNORED_BUILDS` 0·`pnpm -v` 5/5 10.26.1 / 두 환경 lock diff 0(AC-7). E2E 59/59 재실행은 미수행(사유: plan상 선택 항목, NOTE-2 — 사용자 결정으로 생략) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비F-E — fixture 설치 설정·문서 변경) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 인코딩 Pass / 배포 미수행(사유: 배포·계약 자산 경로 변경 없음) | `zAgent-code-tester`: BOM 0·CR 0 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 ①(파일 6개·2개 모듈)·③(FR 7·AC 8) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A-4) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | AC-1~AC-8 Pass. 비차단 NOTE: NOTE-2 E2E 59/59 재실행 미수행(plan상 선택), NOTE-3 Windows 로그가 재실행본이라 esbuild postinstall 실행 로그 미확보(AC-5 기준은 충족) — 사용자 결정으로 후속 생략 |

## 잔여 리스크 및 후속
- 후속 intent 후보: - (해당 사항 없음)
- 알려진 제약: Windows 로그의 DEP0190 경고는 `install-fixtures.mjs` `shell:true` 기존 동작(범위 밖). spec/plan의 WSL 경로 `~/e2e/csp-wsl`는 user `e2e` 홈(`/home/e2e/e2e/csp-wsl`) 기준. 검증은 커밋 없이 clone에 패치 적용 후 원복(clone HEAD 7f3d3b7로 ff, node_modules 유지). / 롤백: `examples/*/package.json` 5종·`e2e/README.md` `git checkout`(revert)
- 문서 정리: intent.md 원 요구의 모 intent 링크(`../../active/INT-20261211-214414-...`)가 모 intent `done/` 전이로 깨져 있어 이번 전이 시 `../INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md`로 경로만 교정(요구 내용 무변경, `updated_at` 불변).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 프로젝트 — 생성 금지 규약) · 커밋/PR: - (미확정)
