import type { Locator, Page, Worker } from '@playwright/test';
import {
  PostChangesResponseSchema,
  TOKEN_HEADER,
  type ColorScheme,
  type CssVariableEntry,
  type PendingChangeDraftInput,
  type PostChangesResponse,
  type ReactTarget,
  type StyleContext,
  type StyleProps,
} from '@csspicker/shared';

// ② 공개 메시지 타입(spec §6.4) — 제품 코드 훅 없이 SidePanel 이 보내는 것과 같은 메시지만 사용한다.
const OVERLAY_PICK_MODE = 'OVERLAY_PICK_MODE';
const EDIT_CONTEXT_REQUEST = 'EDIT_CONTEXT_REQUEST';
const EDIT_CONTEXT_RESULT = 'EDIT_CONTEXT_RESULT';
const PICK_RESULT = 'csspicker:pick-result';

export type CapturedPick =
  | {
      readonly requestId: string;
      readonly ok: true;
      readonly reactTarget: ReactTarget;
      readonly styleContext: StyleContext;
      readonly warnings: ReadonlyArray<{ code: string; message: string }>;
      readonly tabId?: number;
    }
  | {
      readonly requestId: string;
      readonly ok: false;
      readonly error: string;
      readonly tabId?: number;
    };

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
  readonly colorScheme: ColorScheme;
  readonly rootFontSizePx: number;
  readonly cssVariables: CssVariableEntry[];
  readonly instanceCount: number | null;
  readonly instanceCountTruncated: boolean;
  readonly authored: AuthoredDeclaration[];
  readonly portalBoundaryIndexes: number[];
  readonly targetKeySet: string[];
  readonly reactTarget?: ReactTarget;
  /** INT-20261211-140650 — 스타일 결정 props(allowlist, Fiber 탐지 시). */
  readonly styleProps?: StyleProps;
};

const CAPTURE_SOURCE = `
(() => {
  const state = (self.__csspickerE2E ??= { pick: {}, edit: {}, installed: false });
  if (state.installed) return;
  state.installed = true;
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (!message || typeof message !== 'object') return;
    const record = message;
    if (record.type === '${PICK_RESULT}') {
      const payload = record.payload;
      if (payload && typeof payload.requestId === 'string') {
        state.pick[payload.requestId] = { ...payload, tabId: sender.tab && sender.tab.id, frameId: sender.frameId };
      }
    }
    if (record.type === '${EDIT_CONTEXT_RESULT}') {
      const payload = record.payload;
      if (payload && typeof payload.pickId === 'string') {
        state.edit[payload.pickId] = { ...payload, tabId: sender.tab && sender.tab.id, frameId: sender.frameId };
      }
    }
  });
})();
`;

export const installSwCapture = async (sw: Worker): Promise<void> => {
  await sw.evaluate(CAPTURE_SOURCE);
};

export const activateTab = async (sw: Worker, page: Page, tabId: number): Promise<void> => {
  await sw.evaluate(async (id) => {
    const tab = await chrome.tabs.update(id, { active: true });
    const windowId = (tab as { windowId?: number } | undefined)?.windowId;
    if (typeof windowId === 'number') {
      await chrome.windows.update(windowId, { focused: true });
    }
  }, tabId);
  await page.bringToFront();
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export const listPickRequestIds = async (sw: Worker): Promise<string[]> =>
  sw.evaluate(() => Object.keys(self.__csspickerE2E?.pick ?? {}));

const readPick = async (sw: Worker, requestId: string): Promise<CapturedPick | null> =>
  sw.evaluate((id) => {
    const record = self.__csspickerE2E?.pick?.[id];
    return record === undefined ? null : record;
  }, requestId) as Promise<CapturedPick | null>;

const sendFeatureMessage = async (
  sw: Worker,
  tabId: number,
  type: string,
  payload: Record<string, unknown>,
): Promise<void> => {
  await sw.evaluate(
    async ({ id, messageType, body }) => {
      await chrome.tabs.sendMessage(id, { type: messageType, payload: body }, { frameId: 0 });
    },
    { id: tabId, messageType: type, body: payload },
  );
};

export const enablePickMode = async (sw: Worker, tabId: number): Promise<void> => {
  await sendFeatureMessage(sw, tabId, OVERLAY_PICK_MODE, { tabId, enabled: true });
};

export const disablePickMode = async (sw: Worker, tabId: number): Promise<void> => {
  await sendFeatureMessage(sw, tabId, OVERLAY_PICK_MODE, { tabId, enabled: false });
};

const waitForNewPick = async (
  sw: Worker,
  tabId: number,
  existing: ReadonlySet<string>,
  timeoutMs: number,
): Promise<CapturedPick | null> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ids = await listPickRequestIds(sw);
    for (const id of ids) {
      if (existing.has(id)) {
        continue;
      }
      const pick = await readPick(sw, id);
      if (pick !== null && pick.tabId === tabId) {
        return pick;
      }
    }
    await sleep(50);
  }
  return null;
};

export type PickByRealClickOptions = {
  readonly page: Page;
  readonly sw: Worker;
  readonly tabId: number;
  readonly locator: Locator;
  readonly timeoutMs?: number;
  readonly attempts?: number;
};

/**
 * Pick 모드 활성화(② 공개 메시지) → Playwright 실제 클릭 → content script 가 클릭을 가로채
 * MAIN world 픽을 수행한다. 결과 누락 시에만 재시도한다(고정 sleep 없음).
 */
export const pickByRealClick = async (
  options: PickByRealClickOptions,
): Promise<Extract<CapturedPick, { ok: true }>> => {
  const attempts = options.attempts ?? 3;
  const timeoutMs = options.timeoutMs ?? 10_000;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const existing = new Set(await listPickRequestIds(options.sw));
    await enablePickMode(options.sw, options.tabId);
    await options.locator.click();
    const pick = await waitForNewPick(options.sw, options.tabId, existing, timeoutMs);
    if (pick !== null) {
      if (!pick.ok) {
        throw new Error(`click pick failed: ${pick.error}`);
      }
      return pick;
    }
    await disablePickMode(options.sw, options.tabId);
  }
  throw new Error('pickByRealClick: the content script did not produce a PICK_RESULT');
};

export const requestEditContext = async (
  sw: Worker,
  tabId: number,
  pickId: string,
  timeoutMs = 10_000,
): Promise<EditContextResult> => {
  await sendFeatureMessage(sw, tabId, EDIT_CONTEXT_REQUEST, { pickId });
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = (await sw.evaluate((id) => {
      return self.__csspickerE2E?.edit?.[id] ?? null;
    }, pickId)) as EditContextResult | null;
    if (result !== null) {
      return result;
    }
    await sleep(50);
  }
  throw new Error('requestEditContext: EDIT_CONTEXT_RESULT was not captured');
};

export type SwHttpOptions = {
  readonly port: number;
  readonly token: string;
};

/** Extension 컨텍스트에서 단발 HTTP 를 보낸다(코어 E2E 드라이버 — spec §9.2 B-03). 토큰은 반환·로그하지 않는다. */
export const postDraftViaSw = async (
  sw: Worker,
  options: SwHttpOptions,
  draft: PendingChangeDraftInput,
): Promise<PostChangesResponse> => {
  const outcome = await sw.evaluate(
    async ({ port, token, tokenHeader, body }) => {
      const response = await fetch(`http://127.0.0.1:${port}/changes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [tokenHeader]: token },
        body: JSON.stringify(body),
      });
      return { status: response.status, text: await response.text() };
    },
    {
      port: options.port,
      token: options.token,
      tokenHeader: TOKEN_HEADER,
      // styleProps.sx(재귀 JSON 타입)가 Playwright 인자 타입 전개를 TS2589 로 막으므로 unknown 으로 넘긴다(직렬화 동일).
      body: { items: [draft as unknown] },
    },
  );
  if (outcome.status !== 200) {
    throw new Error(`POST /changes failed (HTTP ${outcome.status}): ${outcome.text.slice(0, 500)}`);
  }
  return PostChangesResponseSchema.parse(JSON.parse(outcome.text));
};

export const deleteChangeViaSw = async (
  sw: Worker,
  options: SwHttpOptions,
  id: string,
): Promise<{ status: number; text: string }> =>
  sw.evaluate(
    async ({ port, token, tokenHeader, changeId }) => {
      const response = await fetch(`http://127.0.0.1:${port}/changes/${changeId}`, {
        method: 'DELETE',
        headers: { [tokenHeader]: token },
      });
      return { status: response.status, text: await response.text() };
    },
    { port: options.port, token: options.token, tokenHeader: TOKEN_HEADER, changeId: id },
  );
