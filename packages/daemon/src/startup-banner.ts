import { DAEMON_HOST, DEFAULT_PORT, EMBED_SCRIPT_PATH } from '@csspicker/shared';

// NFR-02 — TTY 에서는 1회용 코드 URL 만 1회 stdout 에 출력하고 토큰 원문은 절대 출력하지 않는다.
// 비TTY 는 `csspicker-daemon pair` 안내만 stderr 로 남긴다(코드·토큰 0건).
export type StartupBanner = {
  readonly stream: 'stdout' | 'stderr';
  readonly text: string;
};

/** T-07 — 데몬 1명령(루트 `pnpm daemon`). */
export const DAEMON_START_COMMAND = 'pnpm daemon' as const;

/** 페이지 `<head>` 에 붙일 script 한 줄(실제 포트 반영). */
export const formatScriptSnippet = (port: number): string =>
  `<script src="http://${DAEMON_HOST}:${port}${EMBED_SCRIPT_PATH}"></script>`;

const portNote = (port: number): string | null =>
  port === DEFAULT_PORT
    ? null
    : `Note: default port ${DEFAULT_PORT} is busy — use the port above in your snippet.`;

const BUNDLE_MISSING_WARNING =
  'Warning: inspector bundle not found — run `pnpm build` in the CSSPicker checkout.';

export const formatStartupBanner = ({
  isTTY,
  port,
  pairCode,
  inspectorBundleMissing,
}: {
  readonly isTTY: boolean;
  readonly port: number;
  readonly pairCode?: string;
  readonly inspectorBundleMissing?: boolean;
}): StartupBanner => {
  const base = `http://${DAEMON_HOST}:${port}`;
  const snippet = formatScriptSnippet(port);
  const note = portNote(port);
  if (isTTY) {
    const lines = [
      `CSSPicker daemon listening on ${base}`,
      '',
      "Paste this one line into your page's <head> (dev only):",
      `  ${snippet}`,
    ];
    if (note !== null) {
      lines.push(note);
    }
    if (inspectorBundleMissing === true) {
      lines.push(BUNDLE_MISSING_WARNING);
    }
    lines.push('');
    if (pairCode === undefined) {
      lines.push(
        'Chrome Extension users (optional) — get a one-time pairing URL with: csspicker-daemon pair',
      );
    } else {
      lines.push(
        'Chrome Extension users (optional) — pair once within 60 seconds:',
        `  ${base}/pair?code=${pairCode}`,
      );
    }
    lines.push('');
    return { stream: 'stdout', text: lines.join('\n') };
  }
  const lines = [
    `listening on ${base}`,
    "paste this one line into your page's <head> (dev only):",
    `  ${snippet}`,
  ];
  if (note !== null) {
    lines.push(note);
  }
  if (inspectorBundleMissing === true) {
    lines.push(BUNDLE_MISSING_WARNING);
  }
  lines.push('Chrome Extension users (optional): pair with `csspicker-daemon pair`');
  return {
    stream: 'stderr',
    text: `${lines.map((line) => `[csspicker-daemon] ${line}`).join('\n')}\n`,
  };
};

/** 이미 데몬이 실행 중일 때 — 기존 데몬에 붙일 스니펫을 다시 안내한다. */
export const formatAlreadyRunningNotice = (port: number): string =>
  [
    `[csspicker-daemon] a daemon is already running on http://${DAEMON_HOST}:${port} — reuse it:`,
    `[csspicker-daemon]   ${formatScriptSnippet(port)}`,
    '',
  ].join('\n');
