# E2E Cross-OS 결과표

기준: 2026-12-08, macOS(zsh), Chromium headed, `pnpm test:e2e` 2회 실행(1회차 47 passed + 1 failed → flaky 단독 재실행 통과, 2회차 48 passed) + 프로젝트 단위 재확인.
`Pass` = 단언 통과, `Not run` = 장비 미가용.

| OS (`CSSPICKER_E2E_OS`) | Fixture / project | 시나리오 묶음 | 결과 | 실행 명령 |
| :--- | :--- | :--- | :--- | :--- |
| `macos` | `vite-react19-shadcn-tw4` (shadcn) | driver.pipeline·driver.resolution·read-only·domirror-gaps | Pass | `pnpm test:e2e:core` |
| `macos` | `next16-react19-antd5` (next-turbopack) | driver.pipeline·driver.resolution | Pass | `pnpm test:e2e:core` |
| `macos` | `next16-react19-antd5` (next-webpack) | driver.pipeline / driver.resolution | Pass | `pnpm test:e2e:core` |
| `macos` | `vite-react19-shadcn-tw4` + `vite-react18-mui-v5` (isolation) | workspaceRoot 격리 | Pass | `pnpm test:e2e:core` |
| `macos` | 4종 (fixture-smoke) | 수화 + 콘솔/페이지 오류 0 | Pass | `pnpm test:e2e:core` / `pnpm test:e2e` |
| `macos` | path-only (path-normalization) | WSL↔Windows 드라이브·UNC·`/mnt`·protected 비교 | Pass | `pnpm test:e2e:core` |
| `macos` | `vite-react18-mui-v5` (mui) | mui-portal (mui-sx-or-slotprops·Dialog Portal·outline) | Pass | `pnpm test:e2e --project=mui` |
| `macos` | `monorepo-pnpm-app` (monorepo) | symlink (공용/로컬 Button realpath·projectRoot·3D isLibrary:false) | Pass | `pnpm test:e2e --project=monorepo` |
| `macos` | `vite-react19-shadcn-tw4` (ui-shadcn) | pairing / preview-release / force-release / security / token-batch | Pass | `pnpm test:e2e --project=ui-shadcn` |
| `macos` | `vite-react19-shadcn-tw4` (ui-shadcn) | hover-portal (`@layer` clone·Popover Portal·3D 스냅샷/인스펙터) | Pass | `pnpm test:e2e --project=ui-shadcn` |
| `windows` | 4종 | core·isolation·symlink·ui | **Not run — hardware unavailable** | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `wsl-hybrid` | 4종 | 동일 + `/mnt/c`·`\\wsl$` 변환 | **Not run — hardware unavailable** | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |

- `pnpm test:e2e:core`: **31 passed**, Exit 0(2026-12-08 재실행, HEAD 9327ab2 + 작업트리).
- `pnpm test:e2e` 전체 1회차: **47 passed + 1 failed**, Exit 1 — `ui/token-batch.spec.ts` hoverPredicate 타임아웃(기존 flaky `INT-20261208-125716`과 동일 시그니처, 단독 재실행 3.2s 통과).
- `pnpm test:e2e` 전체 2회차: **48 passed**, Exit 0(flaky·skip 0).
- 코어에는 `fixture-smoke`(shadcn·next 2모드), `path-normalization`(4 tests), `domirror-gaps`(16 tests), E-5 ambiguous 1건이 포함된다.
- 3D: `hover-portal`은 shadcn `UpgradeButton` 스냅샷 노드 `isLibrary:false`·인스펙터 사용자 배지를, `symlink`는 공용 Button 노드의 `packages/ui/.../Button.tsx` `reactTarget`·`isLibrary:false`를 단언한다.
- `windows`/`wsl-hybrid`는 실제 장비가 없어 AC-07(3 OS × 4 Fixture)을 통과로 주장하지 않는다.
- UI는 실제 Chrome side panel을 주소 지정할 수 없어 `sidepanel.html` 탭 + SW 중계 하네스를 사용한다(`e2e/README.md`).
