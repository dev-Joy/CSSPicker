import { join } from 'node:path';
import { repoRoot } from '../support/paths';
import { withoutLlmEnv } from './daemon';
import { FIXTURES } from './fixture-registry';
import { allocatePort, waitForHttp } from './ports';
import { spawnManaged, type ManagedProcess } from './process-group';
import type { Stack } from './stack';

export type CliWrapper = {
  readonly url: string;
  readonly port: number;
  readonly process: ManagedProcess;
  stop(): Promise<void>;
};

const START_TIMEOUT_MS = 30_000;

/** CLI 는 프로젝트 루트 바인딩까지 마친 뒤 이 문구를 출력한다. */
const waitForReadyLine = async (wrapper: ManagedProcess): Promise<void> => {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!wrapper.output().includes('CSSPicker ready:')) {
    if (wrapper.exited()) {
      throw new Error('the process exited before it was ready');
    }
    if (Date.now() >= deadline) {
      throw new Error('timed out waiting for the ready message');
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  }
};

/** `csspicker dev` 로 single-html fixture 를 띄운다. 같은 임시 홈의 실행 중인 데몬을 재사용한다. */
export const startCliWrapper = async (
  stack: Pick<Stack, 'home' | 'daemon'>,
): Promise<CliWrapper> => {
  const port = await allocatePort();
  const targetPort = await allocatePort();
  const fixture = FIXTURES['single-html-static'];
  const wrapper = spawnManaged({
    command: process.execPath,
    args: [
      join(repoRoot, 'packages/cli/dist/bin.js'),
      'dev',
      '--no-open',
      '--no-mcp',
      '--port',
      String(port),
      '--target-port',
      String(targetPort),
      '--',
      process.execPath,
      ...fixture.args(targetPort, 'turbopack'),
    ],
    cwd: fixture.cwd,
    env: { ...withoutLlmEnv(process.env), HOME: stack.home.dir, USERPROFILE: stack.home.dir },
    label: 'csspicker-dev',
  });
  const url = `http://127.0.0.1:${port}/`;
  try {
    await waitForHttp(url, { timeoutMs: START_TIMEOUT_MS });
    await waitForReadyLine(wrapper);
  } catch (error) {
    await wrapper.stop();
    const reason = error instanceof Error ? error.message : String(error);
    const output = wrapper.output().replaceAll(stack.daemon.token, '[redacted]').slice(-2_000);
    throw new Error(`${wrapper.label} failed to start: ${reason}\n${output}`);
  }
  return { url, port, process: wrapper, stop: () => wrapper.stop() };
};
