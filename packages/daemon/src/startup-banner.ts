import { DAEMON_HOST } from '@csspicker/shared';

// NFR-02 — TTY 에서는 1회용 코드 URL 만 1회 stdout 에 출력하고 토큰 원문은 절대 출력하지 않는다.
// 비TTY 는 `csspicker-daemon pair` 안내만 stderr 로 남긴다(코드·토큰 0건).
export type StartupBanner = {
  readonly stream: 'stdout' | 'stderr';
  readonly text: string;
};

export const formatStartupBanner = ({
  isTTY,
  port,
  pairCode,
}: {
  readonly isTTY: boolean;
  readonly port: number;
  readonly pairCode?: string;
}): StartupBanner => {
  const base = `http://${DAEMON_HOST}:${port}`;
  if (isTTY) {
    const lines = [`CSSPicker daemon listening on ${base}`, `Script mode: ${base}/inspector.js`];
    if (pairCode === undefined) {
      lines.push('Get a one-time pairing URL with: csspicker-daemon pair');
    } else {
      lines.push(
        'Pair the extension once (the code expires in 60 seconds):',
        `  ${base}/pair?code=${pairCode}`,
      );
    }
    lines.push('');
    return { stream: 'stdout', text: lines.join('\n') };
  }
  return {
    stream: 'stderr',
    text: [
      `[csspicker-daemon] listening on ${base}`,
      `[csspicker-daemon] Script mode: ${base}/inspector.js`,
      '[csspicker-daemon] pair the extension with: csspicker-daemon pair',
      '',
    ].join('\n'),
  };
};
