// spec §6.1.8 — 스키마 필드(ChangeWarning.code, SourceAnchorVerification.reason)는 spec 대로 z.string() 을 유지하고
// 생산자·소비자가 참조할 값 목록만 여기서 정의한다.
export const WARNING_CODES = [
  'react-fiber-not-found',
  'sourcemap-unresolved',
  'protected-area',
  'workspace-root-not-provided',
  'definition-location-unresolved',
  'unsupported-change-kind',
] as const;

export const VERIFICATION_REASONS = [
  'non-local-origin',
  'line-out-of-range',
  'path-outside-project-root',
  'no-fingerprint-match',
  'multiple-matches',
  'file-not-found',
  'insufficient-fingerprint',
  'duplicate-file-candidates',
  'workspace-root-mismatch',
  'file-too-large',
] as const;

export type WarningCode = (typeof WARNING_CODES)[number];
export type VerificationReason = (typeof VERIFICATION_REASONS)[number];
