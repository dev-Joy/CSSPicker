import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OVERLAY_Z_INDEX } from '../lib/overlay/host';
import { isOwnOverlayElement } from '../lib/overlay/pick-guard';
import { isOwnCollectorElement } from '../lib/main-world/install';
import { EmbedAuthMode, type InspectorEmbedConfig } from './config';
import { EMBED_MOUNTED_GUARD, EMBED_PANEL_HOST_ID } from './constants';
import { mountInspectorEmbed, type EmbedMountHandle } from './embed-app';

const CONFIG: InspectorEmbedConfig = {
  authMode: EmbedAuthMode.PROXY,
  apiBase: '/__csspicker/api',
  wsUrl: 'ws://localhost:5173/__csspicker/ws',
  defaultDock: 'floating',
};

class FakeWebSocket {
  onopen: unknown = null;
  onclose: unknown = null;
  onerror: unknown = null;
  onmessage: unknown = null;
  closed = false;
  readonly url: string;
  readonly protocols: unknown;
  constructor(url: string, protocols: unknown) {
    this.url = url;
    this.protocols = protocols;
  }
  close(): void {
    this.closed = true;
  }
}

let handle: EmbedMountHandle | null = null;

const mount = async (options: Parameters<typeof mountInspectorEmbed>[0] = {}): Promise<void> => {
  await act(async () => {
    handle = mountInspectorEmbed({
      win: window,
      doc: document,
      config: CONFIG,
      pageUrl: 'http://localhost:5173/',
      ...options,
    });
    await Promise.resolve();
  });
};

const shadowOf = (host: Element): ShadowRoot => {
  const shadow = host.shadowRoot;
  if (shadow === null) {
    throw new Error('shadow root missing');
  }
  return shadow;
};

const cssTextOf = (shadow: ShadowRoot): string => {
  const adopted = shadow.adoptedStyleSheets ?? [];
  if (adopted.length > 0) {
    const rules = adopted
      .flatMap((sheet) => {
        try {
          return Array.from(sheet.cssRules).map((rule) => rule.cssText);
        } catch {
          return [];
        }
      })
      .join('\n');
    if (rules.length > 0) {
      return rules;
    }
  }
  return shadow.querySelector('style')?.textContent ?? '';
};

afterEach(() => {
  act(() => {
    handle?.destroy();
  });
  handle = null;
  delete (globalThis as Record<string, unknown>)[EMBED_MOUNTED_GUARD];
  vi.unstubAllGlobals();
  for (const element of Array.from(document.querySelectorAll(`#${EMBED_PANEL_HOST_ID}`))) {
    element.remove();
  }
  for (const element of Array.from(document.querySelectorAll('[data-cp-overlay]'))) {
    element.remove();
  }
  document.body.innerHTML = '';
});

describe('mountInspectorEmbed', () => {
  it('mounts one isolated Shadow DOM host with overlay exclusion attributes and z-index', async () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    await mount();

    expect(handle).not.toBeNull();
    expect((globalThis as Record<string, unknown>)[EMBED_MOUNTED_GUARD]).toBe(handle);
    const hosts = document.querySelectorAll(`#${EMBED_PANEL_HOST_ID}`);
    expect(hosts).toHaveLength(1);
    const host = hosts[0] as HTMLElement;
    expect(host.getAttribute('data-cp-overlay')).toBe('');
    expect(host.style.zIndex).toBe(String(OVERLAY_Z_INDEX));
    expect(host.style.position).toBe('fixed');
    expect(host.style.pointerEvents).toBe('none');
    expect(host.shadowRoot?.mode).toBe('open');
    expect(isOwnCollectorElement(host)).toBe(true);
    expect(isOwnOverlayElement(host)).toBe(true);
  });

  it('blocks duplicate mounts and reuses the existing handle', async () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    await mount();
    const firstHandle = handle;
    let secondHandle: EmbedMountHandle | null = null;
    await act(async () => {
      secondHandle = mountInspectorEmbed({
        win: window,
        doc: document,
        config: CONFIG,
        pageUrl: 'http://localhost:5173/',
      });
    });
    expect(secondHandle).toBe(firstHandle);
    expect(document.querySelectorAll(`#${EMBED_PANEL_HOST_ID}`)).toHaveLength(1);

    // 전역 가드가 없어도 기존 호스트 id 가 있으면 중복 마운트하지 않는다.
    delete (globalThis as Record<string, unknown>)[EMBED_MOUNTED_GUARD];
    await act(async () => {
      secondHandle = mountInspectorEmbed({
        win: window,
        doc: document,
        config: CONFIG,
        pageUrl: 'http://localhost:5173/',
      });
    });
    expect(secondHandle).toBeNull();
    expect(document.querySelectorAll(`#${EMBED_PANEL_HOST_ID}`)).toHaveLength(1);
  });

  it('skips mounting inside an iframe', async () => {
    const fakeWindow = { top: {}, self: {} } as unknown as Window;
    let mounted: EmbedMountHandle | null = null;
    await act(async () => {
      mounted = mountInspectorEmbed({
        win: fakeWindow,
        doc: document,
        config: CONFIG,
      });
    });
    expect(mounted).toBeNull();
    expect(document.querySelectorAll(`#${EMBED_PANEL_HOST_ID}`)).toHaveLength(0);
  });

  it('applies embed CSS into the shadow root without relying on innerHTML', async () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    vi.stubGlobal('__CSSPICKER_EMBED_CSS__', '.cp-embed-fab{color:red}');
    await mount();
    const host = document.querySelector(`#${EMBED_PANEL_HOST_ID}`) as HTMLElement;
    const shadow = shadowOf(host);
    expect(cssTextOf(shadow)).toContain('.cp-embed-fab');
  });

  it('renders FAB, panel dock controls, CDP-unsupported toggle and collapse behavior', async () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    await mount();
    const host = document.querySelector(`#${EMBED_PANEL_HOST_ID}`) as HTMLElement;
    const shadow = shadowOf(host);

    const fab = shadow.querySelector('[data-cp-embed-fab]') as HTMLButtonElement | null;
    expect(fab).not.toBeNull();
    let panel = shadow.querySelector('[data-cp-embed-panel]') as HTMLElement | null;
    expect(panel).not.toBeNull();
    expect(panel?.getAttribute('data-dock')).toBe('floating');
    expect(shadow.querySelector('[data-cdp-unsupported="true"]')).not.toBeNull();

    const dockButtons = Array.from(shadow.querySelectorAll('[data-cp-embed-dock]'));
    expect(dockButtons.map((button) => button.getAttribute('data-cp-embed-dock'))).toEqual([
      'floating',
      'right',
      'bottom',
    ]);
    const pressedDocks = () =>
      Array.from(shadow.querySelectorAll('[data-cp-embed-dock][aria-pressed="true"]')).map(
        (button) => button.getAttribute('data-cp-embed-dock'),
      );
    expect(pressedDocks()).toEqual(['floating']);
    const collapse = shadow.querySelector('[data-cp-embed-collapse]');
    expect(collapse?.getAttribute('aria-label')).toBe('패널 접기');
    for (const button of [...dockButtons, collapse, fab]) {
      expect(button?.classList.contains('cp-btn')).toBe(true);
    }
    expect(fab?.classList.contains('cp-embed-fab')).toBe(true);

    act(() => {
      (shadow.querySelector('[data-cp-embed-dock="right"]') as HTMLButtonElement).click();
    });
    panel = shadow.querySelector('[data-cp-embed-panel]') as HTMLElement | null;
    expect(panel?.getAttribute('data-dock')).toBe('right');
    expect(pressedDocks()).toEqual(['right']);

    act(() => {
      (shadow.querySelector('[data-cp-embed-collapse]') as HTMLButtonElement).click();
    });
    expect(shadow.querySelector('[data-cp-embed-panel]')).toBeNull();
    expect(shadow.querySelector('[data-cp-embed-fab]')).not.toBeNull();

    act(() => {
      (shadow.querySelector('[data-cp-embed-fab]') as HTMLButtonElement).click();
    });
    expect(shadow.querySelector('[data-cp-embed-panel]')).not.toBeNull();
  });

  describe('panel focus and Escape (INT-20261224-130821)', () => {
    const setup = async () => {
      vi.stubGlobal('WebSocket', FakeWebSocket);
      await mount();
      const shadow = shadowOf(document.querySelector(`#${EMBED_PANEL_HOST_ID}`) as HTMLElement);
      const panel = () => shadow.querySelector<HTMLElement>('[data-cp-embed-panel]');
      const fab = shadow.querySelector('[data-cp-embed-fab]') as HTMLButtonElement;
      const press = (target: Element, init: KeyboardEventInit): KeyboardEvent => {
        const event = new KeyboardEvent('keydown', {
          bubbles: true,
          cancelable: true,
          composed: true,
          ...init,
        });
        act(() => {
          target.dispatchEvent(event);
        });
        return event;
      };
      return { shadow, panel, fab, press };
    };

    it('moves focus only when the user opens or closes the panel (U-1)', async () => {
      const { shadow, panel, fab } = await setup();
      expect(panel()).not.toBeNull();
      expect(shadow.activeElement).toBeNull();

      act(() => {
        (shadow.querySelector('[data-cp-embed-collapse]') as HTMLButtonElement).click();
      });
      expect(shadow.activeElement).toBe(fab);

      act(() => {
        fab.click();
      });
      expect(panel()).not.toBeNull();
      expect(shadow.activeElement).toBe(panel());
    });

    it('closes on Escape inside the panel without reaching the page (U-2)', async () => {
      const { shadow, panel, fab, press } = await setup();
      const onPageKeyDown = vi.fn();
      document.addEventListener('keydown', onPageKeyDown);
      try {
        const button = shadow.querySelector('[data-cp-embed-dock]') as HTMLButtonElement;
        press(button, { key: 'a' });
        expect(onPageKeyDown).toHaveBeenCalledTimes(1);

        press(button, { key: 'Escape' });
        expect(panel()).toBeNull();
        expect(shadow.activeElement).toBe(fab);
        expect(onPageKeyDown).toHaveBeenCalledTimes(1);
      } finally {
        document.removeEventListener('keydown', onPageKeyDown);
      }
    });

    it('keeps the panel for composing, repeated or already handled Escape (U-3)', async () => {
      const { panel, press } = await setup();
      const target = panel() as HTMLElement;
      press(target, { key: 'Escape', isComposing: true });
      expect(panel()).not.toBeNull();
      press(target, { key: 'Escape', repeat: true });
      expect(panel()).not.toBeNull();

      const handled = (event: Event): void => event.preventDefault();
      document.addEventListener('keydown', handled, true);
      try {
        press(target, { key: 'Escape' });
      } finally {
        document.removeEventListener('keydown', handled, true);
      }
      expect(panel()).not.toBeNull();

      press(target, { key: 'Escape' });
      expect(panel()).toBeNull();
    });
  });

  it('cleans up the host, styles and guard on pagehide', async () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    await mount();
    expect(document.querySelectorAll(`#${EMBED_PANEL_HOST_ID}`)).toHaveLength(1);
    expect((globalThis as Record<string, unknown>)[EMBED_MOUNTED_GUARD]).toBe(handle);

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(document.querySelectorAll(`#${EMBED_PANEL_HOST_ID}`)).toHaveLength(0);
    expect((globalThis as Record<string, unknown>)[EMBED_MOUNTED_GUARD]).toBeUndefined();
  });

  it('warns generically and skips when config cannot be resolved', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await act(async () => {
      handle = mountInspectorEmbed({
        win: window,
        doc: document,
        config: null,
      });
    });
    expect(handle).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).not.toContain('token');
    warn.mockRestore();
  });

  it('skips silently on a non-loopback page when config cannot be resolved', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fakeWin = {
      location: { origin: 'https://app.example.com', href: 'https://app.example.com/' },
    } as Record<string, unknown>;
    fakeWin.top = fakeWin;
    fakeWin.self = fakeWin;
    await act(async () => {
      handle = mountInspectorEmbed({
        win: fakeWin as unknown as Window,
        doc: document,
        config: null,
      });
    });
    expect(handle).toBeNull();
    expect(document.querySelectorAll(`#${EMBED_PANEL_HOST_ID}`)).toHaveLength(0);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
