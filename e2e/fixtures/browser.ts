import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type BrowserContext, type Worker } from '@playwright/test';
import { extensionPath } from '../support/paths';

export type ExtensionBrowser = {
  readonly context: BrowserContext;
  readonly sw: Worker;
  readonly extensionId: string;
  readonly userDataDir: string;
  close(): Promise<void>;
};

export type LaunchExtensionBrowserOptions = {
  readonly home: string;
};

const stringEnv = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );

const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;

const diagnose = (reason: string): string =>
  [
    `Failed to start the CSSPicker extension in Chromium: ${reason}`,
    `- extension path: ${extensionPath} (exists: ${existsSync(extensionPath)})`,
    '- MV3 extensions cannot load in legacy headless mode; this harness runs headed Chromium (spec §7 X-01).',
    '- build the extension: pnpm --filter @csspicker/extension build',
    '- install the Playwright Chromium build: pnpm e2e:install',
  ].join('\n');

export const launchExtensionBrowser = async (
  options: LaunchExtensionBrowserOptions,
): Promise<ExtensionBrowser> => {
  if (!existsSync(join(extensionPath, 'manifest.json'))) {
    throw new Error(diagnose('manifest.json is missing'));
  }
  const userDataDir = await mkdtemp(join(tmpdir(), 'csspicker-e2e-chrome-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    viewport: { width: 1280, height: 900 },
    env: {
      ...stringEnv(),
      HOME: options.home,
      USERPROFILE: options.home,
      XDG_CONFIG_HOME: join(options.home, '.config'),
      XDG_CACHE_HOME: join(options.home, '.cache'),
    },
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--no-first-run',
      '--no-default-browser-check',
    ],
  });

  let sw: Worker | undefined = context.serviceWorkers()[0];
  if (sw === undefined) {
    try {
      sw = await context.waitForEvent('serviceworker', { timeout: 30_000 });
    } catch {
      await context.close();
      await rm(userDataDir, { recursive: true, force: true });
      throw new Error(diagnose('the extension service worker never registered'));
    }
  }

  let extensionId = '';
  try {
    extensionId = new URL(sw.url()).hostname;
  } catch {
    extensionId = '';
  }
  if (!EXTENSION_ID_PATTERN.test(extensionId)) {
    await context.close();
    await rm(userDataDir, { recursive: true, force: true });
    throw new Error(diagnose(`unexpected service worker URL: ${sw.url()}`));
  }

  return {
    context,
    sw,
    extensionId,
    userDataDir,
    close: async () => {
      await context.close().catch(() => undefined);
      await rm(userDataDir, { recursive: true, force: true });
    },
  };
};
