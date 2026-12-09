import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { PortLike } from '../../lib/layer-3d/direct-transport';
import { DetachedLayer3DApp, type DetachedWindowBridges } from './DetachedLayer3DApp';
import './style.css';

// INT-20261206-005147 — 별도 3D 창(popup) 엔트리. WXT auto-import `browser` 는 이 어댑터에서만 주입한다.
const bridges: DetachedWindowBridges = {
  runtime: {
    sendMessage: (message) => browser.runtime.sendMessage(message),
    onMessage: browser.runtime.onMessage,
  },
  tabs: {
    sendMessage: (tabId, message, options) =>
      browser.tabs.sendMessage(tabId, message, options === undefined ? {} : { ...options }),
    connect: (tabId, connectInfo) =>
      browser.tabs.connect(tabId, { ...connectInfo }) as unknown as PortLike,
  },
};

const container = document.getElementById('root');
if (container !== null) {
  createRoot(container).render(
    <StrictMode>
      <DetachedLayer3DApp search={window.location.search} bridges={bridges} />
    </StrictMode>,
  );
}
