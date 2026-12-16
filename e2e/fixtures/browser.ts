import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type BrowserContext } from '@playwright/test';
import { stringEnv } from '../support/env';

// INT-20261216-174850 S-01/T-01 — 일반 Chromium persistent context 를 띄운다.
// inspector.js 는 stack fixture 의 context.route 로 fixture HTML 에 주입된다.

export type InspectorBrowser = {
  readonly context: BrowserContext;
  readonly userDataDir: string;
  close(): Promise<void>;
};

export type LaunchBrowserOptions = {
  readonly home: string;
};

const diagnose = (reason: string): string =>
  [
    `Failed to start Chromium for CSSPicker E2E: ${reason}`,
    '- install the Playwright Chromium build: pnpm e2e:install',
  ].join('\n');

export const launchBrowser = async (
  options: LaunchBrowserOptions,
): Promise<InspectorBrowser> => {
  const userDataDir = await mkdtemp(join(tmpdir(), 'csspicker-e2e-chrome-'));
  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      headless: true,
      viewport: { width: 1280, height: 900 },
      env: {
        ...stringEnv(),
        HOME: options.home,
        USERPROFILE: options.home,
        XDG_CONFIG_HOME: join(options.home, '.config'),
        XDG_CACHE_HOME: join(options.home, '.cache'),
      },
      args: [
        '--no-first-run',
        '--no-default-browser-check',
        // context.route 문서 주입 시 loopback 하위 리소스가 Local Network Access 검사로 차단되지 않게 한다.
        '--disable-features=LocalNetworkAccessChecks',
      ],
    });
  } catch (error) {
    await rm(userDataDir, { recursive: true, force: true });
    throw new Error(
      diagnose(error instanceof Error ? error.message : String(error)),
    );
  }

  return {
    context,
    userDataDir,
    close: async () => {
      await context.close().catch(() => undefined);
      await rm(userDataDir, { recursive: true, force: true });
    },
  };
};
