// FR-04 — Extension 측 라이브러리 경로 휴리스틱. 최종 판정은 데몬 realpath(§6.2-3)가 보정한다.
const LIBRARY_PATH_PATTERNS: readonly RegExp[] = [
  /[\\/]node_modules[\\/]/,
  /\/\.vite\/deps\//,
  /\/_next\/static\/chunks\/(?:framework|main|main-app|webpack|polyfills)[-.]/,
  /\/_next\/static\/chunks\/[^/]*node_modules_/,
  // Next 16 Turbopack: 의존성 청크는 `0ibo__pnpm_<hash>._.js` 처럼 불투명한 이름을 쓴다(실측).
  /\/_next\/static\/chunks\/[^/]*__pnpm_/,
  /[\\/]react-dom[\\/._-]/,
  /react[\\/_]jsx-(?:dev-)?runtime/,
];

/** 번들·소스 경로가 서드파티 라이브러리(node_modules·프레임워크 청크) 경로이면 true. 빈 문자열은 false. */
export const isLibraryPath = (file: string): boolean =>
  file.length > 0 && LIBRARY_PATH_PATTERNS.some((pattern) => pattern.test(file));
