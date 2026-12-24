import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import type { LlmProviderId, PendingChangeDraftInput, PostChangesResponse } from '@csspicker/shared';
import { PostChangesResponseSchema, TOKEN_HEADER } from '@csspicker/shared';
import { launchBrowser } from './browser';
import { startDaemon, type TestDaemon } from './daemon';
import { fixtureRoot, FIXTURES, type FixtureName, type NextMode } from './fixture-registry';
import { startFixtureServer, type FixtureServer } from './fixture-server';
import { connectMcpClient, type McpClient } from './mcp-client';
import { allocatePort } from './ports';
import { createTempHome, writeLlmConfig, type TempHome } from './temp-home';
import { connectWsEvents, type WsEvents } from './ws-events';
import {
  EMBED_TAB_ID,
  injectInspectorScript,
  installInspectorHarness,
  waitForInspectorReady,
} from '../support/inspector';
import { detectOS, type E2EOS } from '../support/paths';

export type StartStackOptions = {
  readonly fixtureName: FixtureName;
  readonly nextMode?: NextMode;
  readonly label?: string;
  readonly daemonEnv?: Readonly<Record<string, string>>;
  /** 지정하면 데몬 기동 전에 가짜 LLM 키 파일을 만들고 이 회사를 활성으로 둔다. */
  readonly llmProvider?: LlmProviderId;
};

export type Stack = {
  readonly fixtureName: FixtureName;
  readonly nextMode: NextMode;
  readonly label: string;
  readonly home: TempHome;
  readonly daemon: TestDaemon;
  readonly fixture: FixtureServer;
  readonly context: BrowserContext;
  readonly page: Page;
  /** script embed 패널이 사용하는 고정 탭 id(EMBED_TAB_ID) 와 동일 값. */
  readonly fixtureTabId: number;
  readonly mcp: McpClient;
  readonly ws: WsEvents;
  readonly workspaceRoot: string;
  readonly fixtureDir: string;
  readonly url: string;
  readonly webOrigin: string;
  readonly os: E2EOS;
  readonly consoleErrors: string[];
  activateTab(): Promise<void>;
  postDraft(draft: PendingChangeDraftInput): Promise<PostChangesResponse>;
  deleteChange(id: string): Promise<{ status: number; text: string }>;
  stop(): Promise<void>;
};

const HYDRATION_TIMEOUT_MS = 120_000;

const daemonHttpUrl = (port: number): string => `http://127.0.0.1:${port}`;

export const startStack = async (options: StartStackOptions): Promise<Stack> => {
  const nextMode = options.nextMode ?? 'turbopack';
  const label = options.label ?? `${options.fixtureName}:${nextMode}`;
  const cleanups: Array<() => Promise<void>> = [];
  const runCleanups = async (): Promise<void> => {
    for (let index = cleanups.length - 1; index >= 0; index -= 1) {
      const cleanup = cleanups[index];
      if (cleanup === undefined) {
        continue;
      }
      await cleanup().catch(() => undefined);
    }
  };

  try {
    // 1) 임시 홈
    const home = await createTempHome();
    if (realpathSync(home.dir) === realpathSync(homedir())) {
      throw new Error('E2E temp HOME must not be the real user home (X-06)');
    }
    cleanups.push(() => home.remove());
    if (options.llmProvider !== undefined) {
      await writeLlmConfig(home.dir, options.llmProvider);
    }

    // 2) 일반 Chromium persistent context + 하네스 init script
    const browser = await launchBrowser({ home: home.dir });
    cleanups.push(() => browser.close());
    await installInspectorHarness(browser.context);

    // 3) 테스트 데몬
    const daemonPort = await allocatePort();
    const daemon = await startDaemon({
      home: home.dir,
      port: daemonPort,
      ...(options.daemonEnv === undefined ? {} : { env: options.daemonEnv }),
    });
    cleanups.push(() => daemon.stop());

    // 4) Fixture dev 서버
    const fixturePort = await allocatePort();
    const fixture = await startFixtureServer({
      name: options.fixtureName,
      port: fixturePort,
      nextMode,
      home: home.dir,
    });
    cleanups.push(() => fixture.stop());
    const webOrigin = new URL(fixture.url).origin;

    // 5) script 모드: fixture 문서 응답에 데몬 /inspector.js 주입
    await injectInspectorScript(browser.context, {
      fixtureOrigin: webOrigin,
      daemonPort: daemon.port,
    });

    // 6) 페이지 + 수화(hydration) 대기 + 콘솔 오류 수집(AC-01)
    const page = await browser.context.newPage();
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(`console: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => {
      consoleErrors.push(`pageerror: ${error.message}`);
    });
    await page.goto(fixture.url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => document.documentElement.dataset.fixtureHydrated === 'true',
      undefined,
      { timeout: HYDRATION_TIMEOUT_MS },
    );
    await waitForInspectorReady(page);

    // 7) MCP stdio, 8) WS
    const mcp = await connectMcpClient({ home: home.dir });
    cleanups.push(() => mcp.close());
    const ws = await connectWsEvents({ port: daemon.port, token: daemon.token });
    cleanups.push(() => ws.close());

    const workspaceRoot = realpathSync(fixtureRoot(options.fixtureName));
    const headers = {
      'content-type': 'application/json',
      [TOKEN_HEADER]: daemon.token,
      origin: webOrigin,
    };

    const stack: Stack = {
      fixtureName: options.fixtureName,
      nextMode,
      label,
      home,
      daemon,
      fixture,
      context: browser.context,
      page,
      fixtureTabId: EMBED_TAB_ID,
      mcp,
      ws,
      workspaceRoot,
      fixtureDir: join(fixtureRoot(options.fixtureName)),
      url: fixture.url,
      webOrigin,
      os: detectOS(),
      consoleErrors,
      activateTab: async () => {
        await page.bringToFront();
      },
      postDraft: async (draft) => {
        const response = await fetch(`${daemonHttpUrl(daemon.port)}/changes`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ items: [draft as unknown] }),
        });
        if (response.status !== 200) {
          throw new Error(
            `POST /changes failed (HTTP ${response.status}): ${(await response.text()).slice(0, 500)}`,
          );
        }
        return PostChangesResponseSchema.parse(await response.json());
      },
      deleteChange: async (id) => {
        const response = await fetch(
          `${daemonHttpUrl(daemon.port)}/changes/${encodeURIComponent(id)}`,
          {
            method: 'DELETE',
            headers: { [TOKEN_HEADER]: daemon.token, origin: webOrigin },
          },
        );
        return { status: response.status, text: await response.text() };
      },
      stop: runCleanups,
    };
    return stack;
  } catch (error) {
    await runCleanups();
    throw error;
  }
};

type StackFixtures = {
  fixtureName: FixtureName;
  nextMode: NextMode;
  stack: Stack;
};

export const test = base.extend<StackFixtures>({
  fixtureName: ['vite-react19-shadcn-tw4', { option: true }],
  nextMode: ['turbopack', { option: true }],
  // oxlint-disable-next-line react/rules-of-hooks -- Playwright fixture 의 use 콜백(React 훅 아님)
  stack: async ({ fixtureName, nextMode }, provide) => {
    const stack = await startStack({ fixtureName, nextMode });
    try {
      await provide(stack);
    } finally {
      await stack.stop();
    }
  },
});

export { expect };
export { FIXTURES };
