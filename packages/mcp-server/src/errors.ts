import type { McpErrorCode, McpToolError } from '@csspicker/shared';

// spec §6.5-5 — 구조화 오류. hint 는 데몬 패키지 bin(csspicker-daemon)을 저장소 루트에서 실행하는 명령.
export const DAEMON_START_HINT =
  'Start the CSSPicker daemon from the repository root: pnpm --filter ./packages/daemon start';

export const createMcpToolError = (code: McpErrorCode, message: string): McpToolError => ({
  code,
  message,
  hint: DAEMON_START_HINT,
});
