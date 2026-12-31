import type { BrowserContext, Locator, Page } from '@playwright/test';
import type {
  CssVariableEntry,
  PendingChangeDraftInput,
  ReactTarget,
  StyleContext,
  StyleProps,
} from '@csspicker/shared';

// INT-20261216-174850 S-01/T-01 — script src 주입 모드 E2E 하네스.
// 데몬 `/inspector.js` 를 fixture 문서에 주입하고, 같은 페이지 Shadow DOM 에 마운트된 패널을 조작한다.

export const INSPECTOR_HOST_ID = '__csspicker_inspector_host__' as const;
export const INSPECTOR_OVERLAY_HOST_ID = '__csspicker_overlay_host__' as const;
/** embed `EMBED_TAB_ID`(packages/embed/embed/constants.ts)와 동일 값의 e2e 측 상수. */
export const EMBED_TAB_ID = 1 as const;
export const INSPECTOR_SCRIPT_PATH = '/inspector.js' as const;

export const inspectorScriptUrl = (daemonPort: number): string =>
  `http://127.0.0.1:${daemonPort}${INSPECTOR_SCRIPT_PATH}`;

export type AuthoredDeclaration = {
  readonly property: string;
  readonly before: string | null;
  readonly beforeComputed: string;
  readonly matchedToken?: string;
  readonly resolvedTokenValue?: string;
};

export type EditContextResult = {
  readonly pickId: string;
  readonly viewportWidth: number;
  readonly colorScheme: 'light' | 'dark';
  readonly rootFontSizePx: number;
  readonly cssVariables: CssVariableEntry[];
  readonly instanceCount: number | null;
  readonly instanceCountTruncated: boolean;
  readonly authored: AuthoredDeclaration[];
  readonly portalBoundaryIndexes: number[];
  readonly targetKeySet: string[];
  readonly reactTarget?: ReactTarget;
  readonly styleProps?: StyleProps;
};

export type PickedElement = {
  readonly reactTarget: ReactTarget;
  readonly styleContext: StyleContext;
  readonly warnings: ReadonlyArray<{ code: string; message: string }>;
};

type DraftBody = {
  readonly items?: ReadonlyArray<PendingChangeDraftInput>;
};

type HarnessState = {
  readonly editContexts: EditContextResult[];
  readonly capturedDraftBodies: DraftBody[];
  captureDraft: boolean;
  installed?: boolean;
};

type HarnessWindow = Window & {
  __csspickerE2E?: HarnessState;
};

/** 문서 수준 init script: 편집 컨텍스트 envelope 기록 + 코어 캡처용 POST /changes 가로채기. */
export const installInspectorHarness = async (context: BrowserContext): Promise<void> => {
  await context.addInitScript(
    ({ editContextType }) => {
      const win = window as unknown as {
        __csspickerE2E?: {
          editContexts: unknown[];
          capturedDraftBodies: unknown[];
          captureDraft: boolean;
          installed?: boolean;
        };
        fetch: typeof fetch;
      };
      const state = (win.__csspickerE2E ??= {
        editContexts: [],
        capturedDraftBodies: [],
        captureDraft: false,
      });
      if (state.installed === true) {
        return;
      }
      state.installed = true;
      window.addEventListener('message', (event) => {
        const data = event.data as
          | { readonly type?: unknown; readonly payload?: unknown }
          | null
          | undefined;
        if (
          data === null ||
          data === undefined ||
          typeof data !== 'object' ||
          data.type !== editContextType ||
          typeof data.payload !== 'object' ||
          data.payload === null
        ) {
          return;
        }
        const payload = data.payload as { readonly pickId?: unknown; readonly authored?: unknown };
        if (typeof payload.pickId === 'string' && Array.isArray(payload.authored)) {
          state.editContexts.push(data.payload);
        }
      });
      const originalFetch = win.fetch.bind(window);
      win.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        try {
          const url =
            typeof input === 'string'
              ? input
              : input instanceof URL
                ? input.href
                : input.url;
          const method =
            init?.method ?? (input instanceof Request ? input.method : 'GET');
          if (
            state.captureDraft &&
            method.toUpperCase() === 'POST' &&
            new URL(url, window.location.href).pathname === '/changes' &&
            typeof init?.body === 'string'
          ) {
            const parsed = JSON.parse(init.body) as unknown;
            state.capturedDraftBodies.push(parsed);
            state.captureDraft = false;
            return new Response(JSON.stringify({ error: 'e2e-capture' }), {
              status: 500,
              headers: { 'content-type': 'application/json' },
            });
          }
        } catch {
          // 캡처 실패는 원래 fetch 로 진행한다.
        }
        return originalFetch(input, init);
      }) as typeof fetch;
    },
    { editContextType: 'EDIT_CONTEXT_RESULT' },
  );
};

const injectInspectorScriptTag = (html: string, scriptTag: string): string => {
  const headClose = /<\/head\s*>/i;
  if (headClose.test(html)) {
    return html.replace(headClose, `${scriptTag}\n$&`);
  }
  return `${scriptTag}\n${html}`;
};

/** fixture 문서 응답의 `</head>` 직전에 데몬 `/inspector.js` script 태그를 주입한다. */
export const injectInspectorScript = async (
  context: BrowserContext,
  options: { readonly fixtureOrigin: string; readonly daemonPort: number },
): Promise<void> => {
  const scriptTag = `<script src="${inspectorScriptUrl(options.daemonPort)}"></script>`;
  await context.route('**/*', async (route) => {
    const request = route.request();
    if (request.resourceType() !== 'document') {
      await route.continue();
      return;
    }
    let requestUrl: URL;
    try {
      requestUrl = new URL(request.url());
    } catch {
      await route.continue();
      return;
    }
    if (requestUrl.origin !== options.fixtureOrigin) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const contentType = response.headers()['content-type'] ?? '';
    if (!contentType.includes('text/html')) {
      await route.fulfill({ response });
      return;
    }
    const html = await response.text();
    const body = injectInspectorScriptTag(html, scriptTag);
    const headers = { ...response.headers() };
    delete headers['content-encoding'];
    delete headers['content-length'];
    delete headers['transfer-encoding'];
    await route.fulfill({
      status: response.status(),
      headers,
      body,
    });
  });
};

export const waitForInspectorReady = async (page: Page): Promise<void> => {
  await page.locator(`#${INSPECTOR_HOST_ID}`).waitFor({ state: 'attached', timeout: 30_000 });
  await page.locator('[data-cp-embed-panel]').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('[data-connection="connected"]').first().waitFor({
    state: 'visible',
    timeout: 30_000,
  });
};

export const panelText = (page: Page): Promise<string> =>
  page.evaluate((hostId) => document.getElementById(hostId)?.shadowRoot?.textContent ?? '', INSPECTOR_HOST_ID);

export const clickPanelButton = async (
  page: Page,
  label: string,
  scopeSelector?: string,
): Promise<void> => {
  const clicked = await page.evaluate(
    ({ hostId, text, scope }) => {
      const root = (() => {
        if (typeof document === 'undefined') {
          return null;
        }
        return document.getElementById(hostId)?.shadowRoot ?? null;
      })();
      if (root === null) {
        return false;
      }
      const container = scope === undefined ? root : root.querySelector(scope);
      if (container === null) {
        return false;
      }
      const button = Array.from(container.querySelectorAll('button')).find(
        (candidate) => (candidate.textContent ?? '').trim() === text,
      );
      if (!(button instanceof HTMLButtonElement) || button.disabled) {
        return false;
      }
      button.click();
      return true;
    },
    { hostId: INSPECTOR_HOST_ID, text: label, scope: scopeSelector },
  );
  if (!clicked) {
    throw new Error(`button not found or disabled: ${label}${scopeSelector ? ` in ${scopeSelector}` : ''}`);
  }
};

export const clickPanelSelector = async (page: Page, selector: string): Promise<void> => {
  const clicked = await page.evaluate(
    ({ hostId, target }) => {
      const root = document.getElementById(hostId)?.shadowRoot ?? null;
      const element = root?.querySelector(target);
      if (!(element instanceof HTMLElement) || (element as HTMLButtonElement).disabled === true) {
        return false;
      }
      element.click();
      return true;
    },
    { hostId: INSPECTOR_HOST_ID, target: selector },
  );
  if (!clicked) {
    throw new Error(`element not found: ${selector}`);
  }
};

export const setPanelTextValue = async (
  page: Page,
  selector: string,
  value: string,
): Promise<void> => {
  const updated = await page.evaluate(
    ({ hostId, target, next }) => {
      const root = document.getElementById(hostId)?.shadowRoot ?? null;
      const element = root?.querySelector(target);
      if (element instanceof HTMLTextAreaElement) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        setter?.call(element, next);
        element.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      if (element instanceof HTMLInputElement) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(element, next);
        element.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      return false;
    },
    { hostId: INSPECTOR_HOST_ID, target: selector, next: value },
  );
  if (!updated) {
    throw new Error(`input not found: ${selector}`);
  }
};

export const setPanelSelectValue = async (
  page: Page,
  selector: string,
  value: string,
): Promise<void> => {
  const updated = await page.evaluate(
    ({ hostId, target, next }) => {
      const root = document.getElementById(hostId)?.shadowRoot ?? null;
      const element = root?.querySelector(target);
      if (!(element instanceof HTMLSelectElement)) {
        return false;
      }
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(element, next);
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    },
    { hostId: INSPECTOR_HOST_ID, target: selector, next: value },
  );
  if (!updated) {
    throw new Error(`select not found: ${selector}`);
  }
};

export const openPanelAdvancedOptions = async (page: Page): Promise<void> => {
  const found = await page.evaluate((hostId) => {
    const root = document.getElementById(hostId)?.shadowRoot ?? null;
    const toggle = root?.querySelector('[data-advanced-toggle="true"]');
    if (!(toggle instanceof HTMLButtonElement)) {
      return false;
    }
    if (toggle.getAttribute('aria-expanded') !== 'true') {
      toggle.click();
    }
    return true;
  }, INSPECTOR_HOST_ID);
  if (!found) {
    throw new Error('advanced options toggle not found');
  }
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const waitFor = async <T>(
  probe: () => Promise<T | null | undefined | false>,
  timeoutMs: number,
  message: string,
): Promise<T> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await probe();
    if (value !== null && value !== undefined && value !== false) {
      return value;
    }
    await sleep(50);
  }
  throw new Error(message);
};

const readHarnessCounts = (page: Page): Promise<{ editContexts: number; draftBodies: number }> =>
  page.evaluate((hostId) => {
    const win = window as unknown as HarnessWindow;
    const state = win.__csspickerE2E;
    void hostId;
    return {
      editContexts: state?.editContexts.length ?? 0,
      draftBodies: state?.capturedDraftBodies.length ?? 0,
    };
  }, INSPECTOR_HOST_ID);

const readHarnessState = (page: Page): Promise<HarnessState | null> =>
  page.evaluate(() => {
    const win = window as unknown as HarnessWindow;
    return win.__csspickerE2E ?? null;
  });

const waitForPanelButtonEnabled = async (
  page: Page,
  label: string,
  scopeSelector: string,
  timeoutMs = 15_000,
): Promise<void> => {
  await waitFor(
    () =>
      page.evaluate(
        ({ hostId, text, scope }) => {
          const root = document.getElementById(hostId)?.shadowRoot ?? null;
          const container = root?.querySelector(scope);
          if (container === null || container === undefined) {
            return false;
          }
          const button = Array.from(container.querySelectorAll('button')).find(
            (candidate) => (candidate.textContent ?? '').trim() === text,
          );
          return button instanceof HTMLButtonElement && !button.disabled;
        },
        { hostId: INSPECTOR_HOST_ID, text: label, scope: scopeSelector },
      ),
    timeoutMs,
    `panel button did not become enabled: ${label}`,
  );
};

const waitForNoDraftRows = async (page: Page, timeoutMs = 10_000): Promise<void> => {
  await waitFor(
    () =>
      page.evaluate((hostId) => {
        const root = document.getElementById(hostId)?.shadowRoot ?? null;
        return (root?.querySelectorAll('[aria-label="변경 대기열"] [data-change-id]').length ?? 0) === 0;
      }, INSPECTOR_HOST_ID),
    timeoutMs,
    'panel draft rows were not cleared',
  );
};

const confirmInstanceWarnings = async (page: Page): Promise<void> => {
  await page.evaluate((hostId) => {
    const root = document.getElementById(hostId)?.shadowRoot ?? null;
    if (root === null) {
      return;
    }
    const labels = Array.from(root.querySelectorAll('label')).filter((label) =>
      (label.textContent ?? '').includes('함께 반영될 수 있음을 확인했어요'),
    );
    for (const label of labels) {
      const checkbox = label.querySelector('input[type="checkbox"]');
      if (checkbox instanceof HTMLInputElement && !checkbox.checked) {
        checkbox.click();
      }
    }
  }, INSPECTOR_HOST_ID);
};

const waitForPickEnabled = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: '요소 선택 끄기' }).waitFor({
    state: 'visible',
    timeout: 10_000,
  });
};

export type CapturedInspectorPick = {
  readonly pick: PickedElement;
  readonly editContext: EditContextResult;
  readonly pickId: string;
};

/**
 * 실제 클릭 Pick → 패널 편집 컨텍스트 캡처 → 드래프트 스냅샷 캡처 후 큐 정리.
 * 코어 E2E 의 createRealDraft 가 실제 브라우저 Pick 데이터를 얻기 위한 경로다.
 */
export const captureInspectorPick = async (
  page: Page,
  locator: Locator,
): Promise<CapturedInspectorPick> => {
  await page.locator('[data-cp-embed-panel]').waitFor({ state: 'visible', timeout: 30_000 });
  const before = await readHarnessCounts(page);
  const pickButton = page.getByRole('button', { name: '요소 선택 시작' });
  if (await pickButton.isVisible()) {
    await clickPanelButton(page, '요소 선택 시작');
  }
  await waitForPickEnabled(page);
  await locator.hover();
  await locator.click();

  const editContext = await waitFor(
    async () => {
      const state = await readHarnessState(page);
      if (state === null || state.editContexts.length <= before.editContexts) {
        return null;
      }
      return state.editContexts[state.editContexts.length - 1] ?? null;
    },
    20_000,
    'inspector did not produce an EDIT_CONTEXT_RESULT',
  );

  await page.locator('[aria-label="편집 패널"]').waitFor({ state: 'visible', timeout: 20_000 });
  await confirmInstanceWarnings(page);
  await setPanelTextValue(page, '#edit-style-request', 'e2e-capture');
  await waitForPanelButtonEnabled(page, '선택한 1건 전송', '[aria-label="변경 대기열"]');
  await page.evaluate(() => {
    const win = window as unknown as HarnessWindow;
    if (win.__csspickerE2E !== undefined) {
      win.__csspickerE2E.captureDraft = true;
    }
  });
  await clickPanelButton(page, '선택한 1건 전송', '[aria-label="변경 대기열"]');
  const capturedBody = await waitFor(
    async () => {
      const state = await readHarnessState(page);
      if (state === null || state.capturedDraftBodies.length <= before.draftBodies) {
        return null;
      }
      return state.capturedDraftBodies[state.capturedDraftBodies.length - 1] ?? null;
    },
    15_000,
    'inspector draft capture did not observe POST /changes',
  );
  await waitForPanelButtonEnabled(page, '전체 초기화', '[aria-label="변경 대기열"]', 10_000);
  await clickPanelButton(page, '전체 초기화', '[aria-label="변경 대기열"]');
  await waitForNoDraftRows(page);

  const items = capturedBody.items ?? [];
  const draftItem =
    [...items].reverse().find((item) => {
      return 'styleRequest' in item && item.styleRequest === 'e2e-capture';
    }) ?? items[items.length - 1];
  if (draftItem === undefined || !('reactTarget' in draftItem) || !('styleContext' in draftItem)) {
    throw new Error('captured POST /changes did not contain a style draft');
  }
  const pick: PickedElement = {
    reactTarget: draftItem.reactTarget as ReactTarget,
    styleContext: draftItem.styleContext as StyleContext,
    warnings: [],
  };
  return {
    pick,
    editContext,
    pickId: editContext.pickId,
  };
};

export const readPanelSelectionSummary = (page: Page): Promise<string> =>
  page.evaluate((hostId) => {
    const root = document.getElementById(hostId)?.shadowRoot ?? null;
    return root?.querySelector('[data-selection-summary]')?.textContent ?? '';
  }, INSPECTOR_HOST_ID);
