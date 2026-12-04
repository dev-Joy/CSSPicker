import { DAEMON_HOST } from '@csspicker/shared';

// NFR-02 — stdout 이 TTY 일 때만 토큰·/pair URL 을 1회 stdout 에 안내한다. 비TTY 는 포트·/pair URL 만 stderr.
export type StartupBanner = {
  readonly stream: 'stdout' | 'stderr';
  readonly text: string;
};

export const formatStartupBanner = ({
  isTTY,
  port,
  token,
}: {
  readonly isTTY: boolean;
  readonly port: number;
  readonly token: string;
}): StartupBanner => {
  const base = `http://${DAEMON_HOST}:${port}`;
  if (isTTY) {
    return {
      stream: 'stdout',
      text: [
        `CSSPicker daemon listening on ${base}`,
        `Pair the extension: open ${base}/pair or paste this token into the side panel:`,
        `  ${token}`,
        '',
      ].join('\n'),
    };
  }
  return {
    stream: 'stderr',
    text: [
      `[csspicker-daemon] listening on ${base}`,
      `[csspicker-daemon] pair the extension at ${base}/pair`,
      '',
    ].join('\n'),
  };
};
