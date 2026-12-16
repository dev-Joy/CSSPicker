import { spawn } from 'node:child_process';

export type OpenBrowserOptions = {
  readonly spawnFn?: typeof spawn;
  readonly platform?: NodeJS.Platform;
};

/** OS 기본 브라우저로 URL을 연다. 실패는 무시한다(CLI 동작을 막지 않는다). */
export const openBrowser = (url: string, options: OpenBrowserOptions = {}): void => {
  const spawnFn = options.spawnFn ?? spawn;
  const platform = options.platform ?? process.platform;
  const command =
    platform === 'darwin'
      ? { file: 'open', args: [url] }
      : platform === 'win32'
        ? { file: 'cmd', args: ['/c', 'start', '', url] }
        : { file: 'xdg-open', args: [url] };
  try {
    const child = spawnFn(command.file, command.args, {
      stdio: 'ignore',
      detached: true,
      windowsHide: true,
    });
    child.on('error', () => {});
    child.unref();
  } catch {
    // 브라우저 열기 실패는 치명적이지 않다.
  }
};
