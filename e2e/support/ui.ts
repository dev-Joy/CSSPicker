import { expect, type Page } from '@playwright/test';
import type { Stack } from '../fixtures/stack';
import {
  clickPanelButton,
  clickPanelSelector,
  INSPECTOR_OVERLAY_HOST_ID,
  openPanelAdvancedOptions,
  panelText,
  setPanelSelectValue,
  setPanelTextValue,
} from './inspector';

// INT-20261216-174850 S-01/T-01 — script embed 패널은 fixture 페이지의 Shadow DOM 에 마운트된다.
// `sidePanel` 은 같은 fixture Page 를 가리키며, 패널 내부 조작은 open shadow root 범위에서 수행한다.

export { panelText };

/** script embed 는 단일 페이지·단일 탭이므로 bringToFront 만 수행한다. */
export const activateFixtureTab = async (stack: Stack): Promise<void> => {
  await stack.page.bringToFront();
};

/** embedded Shadow DOM 패널(열림 상태)이 연결될 때까지 기다리고 페이지를 반환한다. */
export const openSidePanel = async (
  stack: Stack,
  options: { readonly waitConnected?: boolean } = {},
): Promise<Page> => {
  await stack.page.locator('[data-cp-embed-panel]').waitFor({ state: 'visible', timeout: 30_000 });
  if (options.waitConnected !== false) {
    await stack.page
      .locator('[data-connection="connected"]')
      .first()
      .waitFor({ state: 'visible', timeout: 30_000 });
  }
  return stack.page;
};

/** 패널 안의 버튼을 DOM click 으로 누른다. scopeSelector 로 섹션을 한정할 수 있다. */
export const domClickButton = async (
  page: Page,
  text: string,
  scopeSelector?: string,
): Promise<void> => clickPanelButton(page, text, scopeSelector);

export const domClickSelector = async (page: Page, selector: string): Promise<void> =>
  clickPanelSelector(page, selector);

/** React controlled input/textarea 에 native setter + input 이벤트로 값을 넣는다. */
export const setTextValue = async (
  page: Page,
  selector: string,
  value: string,
): Promise<void> => setPanelTextValue(page, selector, value);

export const setSelectValue = async (
  page: Page,
  selector: string,
  value: string,
): Promise<void> => setPanelSelectValue(page, selector, value);

/** 편집 패널 "고급 옵션"(기본 접힘)을 펼친다. 이미 펼쳐져 있으면 아무것도 하지 않는다. */
export const openAdvancedOptions = async (sidePanel: Page): Promise<void> =>
  openPanelAdvancedOptions(sidePanel);

/**
 * Pick 클릭 전 대상에 hover 하고 overlay 하이라이트가 대상 영역으로 갱신될 때까지 기다린다.
 * overlay 는 마지막 hover 좌표(rAF 갱신)를 Pick 좌표로 쓰므로, hover 반영 전에 클릭하면
 * 이전 hover 위치가 Pick 된다(실사용자의 hover→click 순서 재현).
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
      stack.page.evaluate(
        ({ hostId, bounds }) => {
          const highlight = document
            .getElementById(hostId)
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
        },
        { hostId: INSPECTOR_OVERLAY_HOST_ID, bounds: box },
      ),
    )
    .toBe(true);
};

export const pickFromSidePanel = async (
  stack: Stack,
  sidePanel: Page,
  target: ReturnType<Page['getByRole']>,
): Promise<void> => {
  await activateFixtureTab(stack);
  await domClickButton(sidePanel, '요소 선택 시작');
  await expect(sidePanel.getByRole('button', { name: '요소 선택 끄기' })).toBeVisible();
  await hoverPickTarget(stack, target);
  await target.click();
  await sidePanel
    .locator('[aria-label="편집 패널"]')
    .waitFor({ state: 'visible', timeout: 20_000 });
};

export const sendPending = async (sidePanel: Page): Promise<void> => {
  await domClickSelector(sidePanel, '[aria-label="변경 대기열"] [data-action="send-selected"]');
};
