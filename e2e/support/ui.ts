import { expect, type Page } from '@playwright/test';
import type { Stack } from '../fixtures/stack';

// ② SidePanel 은 실제 extension 페이지 탭으로 연다(브라우저 chrome side panel 은 자동화 불가).
// 입력/클릭은 DOM 레벨로 수행해 SidePanel 탭이 포그라운드로 올라오지 않게 한다(활성 탭 = fixture 유지).

export const sidePanelUrl = (stack: Stack): string =>
  `chrome-extension://${stack.extensionId}/sidepanel.html`;

const RELAY_TYPES = [
  'OVERLAY_PICK_MODE',
  'PREVIEW_SET',
  'PREVIEW_TOGGLE_ITEM',
  'PREVIEW_REMOVE_ITEM',
  'PREVIEW_RESET_TAB',
  'PREVIEW_REKEY',
  'EDIT_CONTEXT_REQUEST',
  'SET_HOVER_PIN',
  'HIGHLIGHT_2D_NODE',
  'CAPTURE_3D_SNAPSHOT',
  'PREPARE_CAPTURE_HIDE',
  'RESTORE_AFTER_CAPTURE',
] as const;

type RelayState = {
  sidePanelTabId: number | null;
  fixtureTabId: number;
  forwarded: string[];
};

/**
 * sidepanel.html 을 일반 탭으로 열면 sender.tab 이 존재해 ② SW 라우터가 메시지를
 * content→SidePanel 방향으로 오판한다(실 side panel 은 sender.tab 이 없다).
 * 테스트 하네스는 sidepanel 탭이 보낸 ② 명령만 fixture content 로 1회 중계해 실제 역할을 복원한다.
 * 제품 코드는 변경하지 않으며, 이 중계가 없으면 PREVIEW/EDIT_CONTEXT/hover 명령이 전달되지 않는다.
 */
const installSidePanelRelay = async (stack: Stack): Promise<void> => {
  const tabId = await stack.sw.evaluate(async () => {
    const tabs = await chrome.tabs.query({});
    const page = tabs.find((tab) => (tab.url ?? '').includes('/sidepanel.html'));
    return page?.id ?? null;
  });
  if (tabId === null) {
    throw new Error('sidepanel tab id not found');
  }
  await stack.sw.evaluate(
    ({ sideId, fixtureId, types }) => {
      const target = self as unknown as {
        __e2eRelay?: RelayState;
        __e2eRelayInstalled?: boolean;
      };
      if (target.__e2eRelayInstalled === true) {
        if (target.__e2eRelay !== undefined) {
          target.__e2eRelay.sidePanelTabId = sideId;
          target.__e2eRelay.fixtureTabId = fixtureId;
        }
        return;
      }
      target.__e2eRelayInstalled = true;
      target.__e2eRelay = { sidePanelTabId: sideId, fixtureTabId: fixtureId, forwarded: [] };
      chrome.runtime.onMessage.addListener((message: unknown, sender) => {
        if (sender.tab?.id !== sideId || typeof message !== 'object' || message === null) {
          return;
        }
        const record = message as { type?: unknown; payload?: unknown; frameId?: unknown };
        if (typeof record.type !== 'string' || !(types as string[]).includes(record.type)) {
          return;
        }
        target.__e2eRelay?.forwarded.push(record.type);
        const frameId = typeof record.frameId === 'number' ? record.frameId : 0;
        void chrome.tabs
          .sendMessage(
            fixtureId,
            { type: record.type, payload: record.payload },
            { frameId },
          )
          .catch(() => undefined);
      });
    },
    { sideId: tabId, fixtureId: stack.fixtureTabId, types: [...RELAY_TYPES] },
  );
};

const waitForRelayed = async (
  stack: Stack,
  type: string,
  timeoutMs = 10_000,
): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const forwarded = await stack.sw.evaluate(
      () =>
        (self as unknown as { __e2eRelay?: { forwarded?: string[] } }).__e2eRelay?.forwarded ??
        [],
    );
    if (forwarded.includes(type)) {
      return;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  }
  throw new Error(`SidePanel→content ${type} was not relayed to the fixture`);
};

export const openSidePanel = async (
  stack: Stack,
  options: { readonly waitConnected?: boolean } = {},
): Promise<Page> => {
  const page = await stack.context.newPage();
  await page.goto(sidePanelUrl(stack), { waitUntil: 'domcontentloaded' });
  await page.locator('main').waitFor({ state: 'visible' });
  await installSidePanelRelay(stack);
  if (options.waitConnected !== false) {
    await page.locator('[data-connection="connected"]').waitFor({ timeout: 30_000 });
  }
  return page;
};

/** SW 로 fixture 탭을 active 로 만든다(사이드패널 탭은 백그라운드 유지). */
export const activateFixtureTab = async (stack: Stack): Promise<void> => {
  await stack.sw.evaluate(async (tabId) => {
    await chrome.tabs.update(tabId, { active: true });
  }, stack.fixtureTabId);
};

/**
 * SidePanel 안의 버튼을 DOM click 으로 누른다. scopeSelector 로 섹션을 한정할 수 있다.
 * (Playwright locator.click 은 사이드패널 탭을 앞으로 가져와 활성 탭 가정을 깨뜨린다.)
 */
export const domClickButton = async (
  page: Page,
  text: string,
  scopeSelector?: string,
): Promise<void> => {
  const clicked = await page.evaluate(
    ({ label, scope }) => {
      const root = scope === undefined ? document : document.querySelector(scope);
      if (root === null) {
        return false;
      }
      const button = Array.from(root.querySelectorAll('button')).find(
        (candidate) => (candidate.textContent ?? '').trim() === label,
      );
      if (!(button instanceof HTMLButtonElement) || button.disabled) {
        return false;
      }
      button.click();
      return true;
    },
    { label: text, scope: scopeSelector },
  );
  if (!clicked) {
    throw new Error(`button not found or disabled: ${text}${scopeSelector ? ` in ${scopeSelector}` : ''}`);
  }
};

export const domClickSelector = async (page: Page, selector: string): Promise<void> => {
  const clicked = await page.evaluate((target) => {
    const element = document.querySelector(target);
    if (!(element instanceof HTMLElement)) {
      return false;
    }
    element.click();
    return true;
  }, selector);
  if (!clicked) {
    throw new Error(`element not found: ${selector}`);
  }
};

/** React controlled input/textarea 에 native setter + input 이벤트로 값을 넣는다. */
export const setTextValue = async (
  page: Page,
  selector: string,
  value: string,
): Promise<void> => {
  const updated = await page.evaluate(
    ({ target, next }) => {
      const element = document.querySelector(target);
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
    { target: selector, next: value },
  );
  if (!updated) {
    throw new Error(`input not found: ${selector}`);
  }
};

export const setSelectValue = async (
  page: Page,
  selector: string,
  value: string,
): Promise<void> => {
  const updated = await page.evaluate(
    ({ target, next }) => {
      const element = document.querySelector(target);
      if (!(element instanceof HTMLSelectElement)) {
        return false;
      }
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(element, next);
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    },
    { target: selector, next: value },
  );
  if (!updated) {
    throw new Error(`select not found: ${selector}`);
  }
};

/**
 * INT-20261206-185956 — 편집 패널 "고급 옵션"(기본 접힘)을 펼친다. 이미 펼쳐져 있으면 아무것도 하지 않는다.
 * 포커스 탈취를 피하려고 locator.click 대신 DOM click 을 쓴다(domClickButton 과 같은 이유).
 */
export const openAdvancedOptions = async (sidePanel: Page): Promise<void> => {
  const found = await sidePanel.evaluate(() => {
    const toggle = document.querySelector('[data-advanced-toggle="true"]');
    if (!(toggle instanceof HTMLButtonElement)) {
      return false;
    }
    if (toggle.getAttribute('aria-expanded') !== 'true') {
      toggle.click();
    }
    return true;
  });
  if (!found) {
    throw new Error('advanced options toggle not found');
  }
};

/**
 * Pick 클릭 전 대상에 hover 하고 overlay 하이라이트가 대상 영역으로 갱신될 때까지 기다린다.
 * overlay 는 마지막 hover 좌표(rAF 갱신)를 Pick 좌표로 쓰므로, hover 반영 전에 클릭하면
 * headed 창 위의 실제 OS 커서 등 이전 hover 위치가 Pick 된다(실사용자의 hover→click 순서 재현).
 */
const hoverPickTarget = async (
  stack: Stack,
  target: ReturnType<Page['getByRole']>,
): Promise<void> => {
  await target.hover();
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error('pick target has no bounding box');
  }
  await expect
    .poll(() =>
      stack.page.evaluate((bounds) => {
        const highlight = document
          .getElementById('__csspicker_overlay_host__')
          ?.shadowRoot?.querySelector('[data-cp-highlight]');
        if (!(highlight instanceof HTMLElement) || highlight.style.display === 'none') {
          return false;
        }
        const rect = highlight.getBoundingClientRect();
        return (
          rect.left >= bounds.x - 1 &&
          rect.top >= bounds.y - 1 &&
          rect.right <= bounds.x + bounds.width + 1 &&
          rect.bottom <= bounds.y + bounds.height + 1
        );
      }, box),
    )
    .toBe(true);
};

export const pickFromSidePanel = async (
  stack: Stack,
  sidePanel: Page,
  target: ReturnType<Page['getByRole']>,
): Promise<void> => {
  await activateFixtureTab(stack);
  await domClickButton(sidePanel, 'Pick 시작');
  await expect(sidePanel.getByRole('button', { name: 'Pick 끄기' })).toBeVisible();
  await waitForRelayed(stack, 'OVERLAY_PICK_MODE');
  await hoverPickTarget(stack, target);
  await target.click();
  await sidePanel.locator('[aria-label="편집 패널"]').waitFor({ timeout: 20_000 });
};

export const DETACHED_3D_WINDOW_PATH = '/layer-3d-window.html';

/**
 * INT-20261209-165952 — SidePanel [3D 뷰 열기] → chrome.windows.create popup 페이지를 잡는다.
 * persistent context 이므로 popup 창 페이지도 context.pages() 에 잡힌다. 창이 OS 포커스를 가져가므로
 * 클릭은 DOM 레벨로 수행한다.
 */
export const open3DWindow = async (stack: Stack, sidePanel: Page): Promise<Page> => {
  const prefix = `chrome-extension://${stack.extensionId}${DETACHED_3D_WINDOW_PATH}`;
  const before = new Set(stack.context.pages());
  await domClickSelector(sidePanel, '[data-layer3d-window-button]');
  let popup: Page | undefined;
  await expect
    .poll(
      () => {
        popup = stack.context
          .pages()
          .find((candidate) => !before.has(candidate) && candidate.url().startsWith(prefix));
        return popup !== undefined;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  const page = popup as Page;
  await page.waitForLoadState('domcontentloaded');
  expect(new URL(page.url()).searchParams.get('tabId')).toBe(String(stack.fixtureTabId));
  return page;
};

export const sendPending = async (sidePanel: Page): Promise<void> => {
  await domClickButton(sidePanel, 'Pending 일괄 전송', '[aria-label="배치 큐"]');
};
