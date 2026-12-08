import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test as base, expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import type { PendingChangeDraftInput, PostChangesResponse } from '@csspicker/shared';
import { HealthResponseSchema, PairCodeResponseSchema, TOKEN_HEADER } from '@csspicker/shared';
import { launchExtensionBrowser } from './browser';
import { startDaemon, type TestDaemon } from './daemon';
import { fixtureRoot, FIXTURES, type FixtureName, type NextMode } from './fixture-registry';
import { startFixtureServer, type FixtureServer } from './fixture-server';
import { connectMcpClient, type McpClient } from './mcp-client';
import { allocatePort } from './ports';
import { createTempHome, type TempHome } from './temp-home';
import { connectWsEvents, type WsEvents } from './ws-events';
import { detectOS, type E2EOS } from '../support/paths';
import {
  activateTab,
  deleteChangeViaSw,
  installSwCapture,
  pickByRealClick,
  postDraftViaSw,
  requestEditContext,
  type CapturedPick,
  type EditContextResult,
} from '../support/extension';

export type PairingMode = 'inject' | 'code' | 'none';

export type StartStackOptions = {
  readonly fixtureName: FixtureName;
  readonly nextMode?: NextMode;
  /** inject=코어 직접 주입, code=운영 `/pair?code=`, none=미주입(테스트가 직접 수행). */
  readonly pairing?: PairingMode;
  readonly label?: string;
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
  readonly sw: Worker;
  readonly extensionId: string;
  readonly fixtureTabId: number;
  readonly mcp: McpClient;
  readonly ws: WsEvents;
  readonly workspaceRoot: string;
  readonly fixtureDir: string;
  readonly url: string;
  readonly os: E2EOS;
  readonly consoleErrors: string[];
  activateTab(): Promise<void>;
  pickByRealClick(locator: Parameters<typeof pickByRealClick>[0]['locator']): Promise<
    Extract<CapturedPick, { ok: true }>
  >;
  requestEditContext(pickId: string): Promise<EditContextResult>;
  postDraft(draft: PendingChangeDraftInput): Promise<PostChangesResponse>;
  deleteChange(id: string): Promise<{ status: number; text: string }>;
  stop(): Promise<void>;
};

const HYDRATION_TIMEOUT_MS = 120_000;

/** Extension `PAIRING_STORAGE_KEY`(packages/extension/lib/constants.ts)와 동일 값의 e2e 측 상수. */
export const PAIRING_STORAGE_KEY = 'csspicker.pairing';

export const storedPairingMatches = async (
  sw: Worker,
  port: number,
  token: string,
): Promise<boolean> => {
  const stored = await sw.evaluate(
    async (key) => chrome.storage.session.get(key),
    PAIRING_STORAGE_KEY,
  );
  const pairing = stored[PAIRING_STORAGE_KEY] as { port?: unknown; token?: unknown } | undefined;
  return pairing?.port === port && pairing?.token === token;
};

/** 운영 페어링: Node 코드 발급 → `/pair?code=` 페이지 → content script storage 저장 대기. */
const pairWithCode = async (
  browser: Awaited<ReturnType<typeof launchExtensionBrowser>>,
  daemon: Awaited<ReturnType<typeof startDaemon>>,
): Promise<void> => {
  const issued = await fetch(`http://127.0.0.1:${daemon.port}/pair/code`, {
    method: 'POST',
    headers: { [TOKEN_HEADER]: daemon.token },
  });
  if (issued.status !== 200) {
    throw new Error(`POST /pair/code failed (HTTP ${issued.status})`);
  }
  const code = PairCodeResponseSchema.parse(await issued.json()).code;
  const pairPage = await browser.context.newPage();
  try {
    const response = await pairPage.goto(
      `http://127.0.0.1:${daemon.port}/pair?code=${encodeURIComponent(code)}`,
      { waitUntil: 'domcontentloaded' },
    );
    if (response?.status() !== 200) {
      throw new Error(`GET /pair failed (HTTP ${response?.status() ?? 'unknown'})`);
    }
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      if (await storedPairingMatches(browser.sw, daemon.port, daemon.token)) {
        break;
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
    }
    if (!(await storedPairingMatches(browser.sw, daemon.port, daemon.token))) {
      throw new Error('pairing content script did not save chrome.storage.session pairing');
    }
    const health = await fetch(`http://127.0.0.1:${daemon.port}/health`, {
      headers: { [TOKEN_HEADER]: daemon.token },
    });
    const body = HealthResponseSchema.parse(await health.json());
    if (health.status !== 200 || body.service !== 'csspicker-daemon') {
      throw new Error('token-authenticated /health failed after pairing');
    }
  } finally {
    await pairPage.close().catch(() => undefined);
  }
};

const waitForTabId = async (sw: Worker, url: string, timeoutMs = 20_000): Promise<number> => {  const origin = new URL(url).origin;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const tabId = await sw.evaluate(async (prefix) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((candidate) => (candidate.url ?? '').startsWith(prefix));
      return tab?.id ?? null;
    }, `${origin}/`);
    if (typeof tabId === 'number') {
      return tabId;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  }
  throw new Error(`could not locate the fixture tab for ${origin}`);
};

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

    // 2) Chromium persistent context + 3) Extension ID
    const browser = await launchExtensionBrowser({ home: home.dir });
    cleanups.push(() => browser.close());
    await installSwCapture(browser.sw);

    // 4) 테스트 데몬
    const daemonPort = await allocatePort();
    const daemon = await startDaemon({
      home: home.dir,
      port: daemonPort,
      extensionId: browser.extensionId,
    });
    cleanups.push(() => daemon.stop());

    // 5) 페어링 모드: core=직접 주입(tracing 전), ui=운영 코드, none=테스트 직접 수행.
    const pairing = options.pairing ?? 'inject';
    if (pairing === 'inject') {
      await browser.sw.evaluate(
        async ({ key, port, token }) => {
          await chrome.storage.session.set({ [key]: { port, token } });
        },
        { key: PAIRING_STORAGE_KEY, port: daemon.port, token: daemon.token },
      );
    } else if (pairing === 'code') {
      await pairWithCode(browser, daemon);
    }

    // 6) Fixture dev 서버
    const fixturePort = await allocatePort();
    const fixture = await startFixtureServer({
      name: options.fixtureName,
      port: fixturePort,
      nextMode,
      home: home.dir,
    });
    cleanups.push(() => fixture.stop());

    // 7) 페이지 + 수화(hydration) 대기 + 콘솔 오류 수집(AC-01)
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
    const fixtureTabId = await waitForTabId(browser.sw, fixture.url);

    // 8) MCP stdio, 9) WS
    const mcp = await connectMcpClient({ home: home.dir });
    cleanups.push(() => mcp.close());
    const ws = await connectWsEvents({ port: daemon.port, token: daemon.token });
    cleanups.push(() => ws.close());

    const workspaceRoot = realpathSync(fixtureRoot(options.fixtureName));
    const sw = browser.sw;

    const stack: Stack = {
      fixtureName: options.fixtureName,
      nextMode,
      label,
      home,
      daemon,
      fixture,
      context: browser.context,
      page,
      sw,
      extensionId: browser.extensionId,
      fixtureTabId,
      mcp,
      ws,
      workspaceRoot,
      fixtureDir: join(fixtureRoot(options.fixtureName)),
      url: fixture.url,
      os: detectOS(),
      consoleErrors,
      activateTab: () => activateTab(sw, page, fixtureTabId),
      pickByRealClick: (locator) =>
        pickByRealClick({ page, sw, tabId: fixtureTabId, locator }),
      requestEditContext: (pickId) => requestEditContext(sw, fixtureTabId, pickId),
      postDraft: (draft) =>
        postDraftViaSw(sw, { port: daemon.port, token: daemon.token }, draft),
      deleteChange: (id) => deleteChangeViaSw(sw, { port: daemon.port, token: daemon.token }, id),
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
  pairingMode: PairingMode;
  stack: Stack;
};

export const test = base.extend<StackFixtures>({
  fixtureName: ['vite-react19-shadcn-tw4', { option: true }],
  nextMode: ['turbopack', { option: true }],
  pairingMode: ['inject', { option: true }],
  // oxlint-disable-next-line react/rules-of-hooks -- Playwright fixture 의 use 콜백(React 훅 아님)
  stack: async ({ fixtureName, nextMode, pairingMode }, provide) => {
    const stack = await startStack({ fixtureName, nextMode, pairing: pairingMode });
    try {
      await provide(stack);
    } finally {
      await stack.stop();
    }
  },
});

export { expect };
export { FIXTURES };
