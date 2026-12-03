# Agent Instructions

> 본 문서는 `CSSPicker` pnpm 모노레포의 **최소 검증·운영 규약**만 정의합니다. 전역 `AGENTS.md`의 공통 절차는 재서술하지 않으며 그대로 따릅니다.

## 1. 검증 명령 (저장소 루트 기준)

| 목적 | 명령 | 실행 대상 |
| :--- | :--- | :--- |
| 린트 | `pnpm lint` | `oxlint` |
| 타입 | `pnpm typecheck` | `pnpm -r typecheck` |
| 테스트 | `pnpm test` | `pnpm -r test` |
| 빌드 | `pnpm build` | `pnpm -r build` |

- 타입 검사는 `tsconfig.base.json`의 `strict: true`, `erasableSyntaxOnly: true`, `verbatimModuleSyntax: true` 기준으로 수행합니다.
- 린트 검사는 `.oxlintrc.json`의 `react`, `typescript`, `oxc` 플러그인 기준으로 수행합니다.
- 참고: 모노레포 초기화 시 루트 `package.json`의 `devDependencies`에 `oxlint`를 추가합니다.

## 2. 파일 인코딩 및 줄바꿈 규칙

- 모든 텍스트 파일은 **UTF-8 (No BOM)** 및 **순수 LF** 줄바꿈을 사용합니다.
- `.gitattributes` 및 `.editorconfig` 설정(UTF-8, LF, 파일 끝 개행, 2-space 들여쓰기)을 준수합니다.

## 3. 작업 원칙

- **Surgical Changes**: 요청된 범위만 최소 수정하고 무관한 코드·설정은 변경하지 않습니다.
- **제3자 오픈소스 고지**: 신규 외부 오픈소스 라이브러리·폰트를 도입할 경우 루트 `THIRD_PARTY_NOTICES.md`에 라이선스 고지를 기록합니다.
- **Spec/Plan Gate**: `docs/intent/` 연계 작업은 Spec/Plan Gate를 선행 통과한 뒤 구현에 착수합니다.
