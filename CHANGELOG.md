# Changelog

이 파일은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/) 형식을 따르며, `z_skill_git_commit`·`z_skill_git_to_merge`가 `main`/`master` 반영 시 실제 변경 내역을 기록합니다.

## [0.1.3] - 2026-12-04

### Added

- README.md 추가: 요구사항·빠른 시작(5단계)·패키지 구성·데몬/확장/MCP 사용법·HTTP API 요약·현재 구현 범위·검증 명령·문제 해결 7종·보안 안내

## [0.1.2] - 2026-12-04

### Added

- WIP 체크포인트: CSSPicker 코어 모노레포(shared·daemon·mcp-server·extension) 구현 베이스라인

### Fixed

- 코드 앵커 E-12 결함 수정(약한 지문 확정 차단·owner 선언 컨텍스트 대조)

## [0.1.1] - 2026-12-04

### Added

- AGENTS.md §4 코드 컨벤션(패키지 의존 방향·공유 계약 변경 순서·TS 문법 제약·export·명명·보안·검증 범위)

### Changed

- AGENTS.md: 검증 명령표에 포맷(oxfmt) 추가·설정 파일 표기 정리, 인코딩 규칙 통합

## [0.1.0] - 2026-12-04

### Added

- CSSPicker 초기 아키텍처(`INT-20261204-000207`), 3단 경로 확정·코드 앵커 검증(`INT-20261204-001332`), 3D 컴포넌트 레이어 뷰(`INT-20261204-002044`) 의도·명세·실행 계획 문서 및 `docs/intent/INDEX.md` 추가
- CSSPicker 모노레포 기본 설정 추가(`.editorconfig`, `.gitattributes`, `.gitignore`, `.oxlintrc.json`, `tsconfig.base.json`, `AGENTS.md`)
- intent 3종 및 spec/plan 추가: 코어(공유 계약·Local Bridge 데몬·MCP), Extension UI·편집, Fixture E2E·`z_skill_csspicker` 연동

### Changed

- 기존 7개 분산 intent를 3개로 통합하고 공유 계약 SSOT를 코어 spec §6 단일 스키마 버전으로 일원화
- 코어 계약 보완: `clientChangeId` 짝짓기, MCP `release_changes` 도구, `mark_changes_applied` 빈 `ids` 허용
