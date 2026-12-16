import { createRoot } from 'react-dom/client';
import { OVERLAY_Z_INDEX } from '../lib/overlay/host';
import { EditStoreProvider } from '../lib/edit-store/provider';
import { createEmbedDaemonClient } from './auth-client';
import { isLoopbackPage, resolveEmbedConfig, type InspectorEmbedConfig } from './config';
import { EMBED_MOUNTED_GUARD, EMBED_PANEL_HOST_ID } from './constants';
import { InspectorPanel } from './InspectorPanel';
import { createEmbedSession } from './session';
import { applyShadowStyles } from './shadow-styles';

// INT-20261215-140847 FR-2·E-5 — <script> 로 로드된 단일 IIFE 가 Shadow DOM 호스트 1개만 마운트한다.
// 중복 로드 시 기존 호스트/전역 가드로 재마운트하지 않는다. 페이지 전역 CSS 와 격리된 Shadow DOM 안에서만 렌더한다.

export type EmbedMountHandle = {
  destroy(): void;
};

export type MountInspectorEmbedOptions = {
  readonly win?: Window;
  readonly doc?: Document;
  readonly config?: InspectorEmbedConfig | null;
  readonly pageUrl?: string;
};

export type MountInspectorEmbedResult = EmbedMountHandle | null;

type EmbedGuardGlobal = typeof globalThis & {
  [EMBED_MOUNTED_GUARD]?: EmbedMountHandle;
};

const HOST_STYLE = [
  'all: initial',
  'position: fixed',
  'inset: 0',
  'pointer-events: none',
  `z-index: ${OVERLAY_Z_INDEX}`,
  'contain: layout style',
].join(';');

const readEmbedCss = (): string =>
  typeof __CSSPICKER_EMBED_CSS__ !== 'undefined' ? __CSSPICKER_EMBED_CSS__ : '';

export function mountInspectorEmbed(
  options: MountInspectorEmbedOptions = {},
): MountInspectorEmbedResult {
  const win = options.win ?? window;
  const doc = options.doc ?? document;

  // cross-origin iframe 포함: 최상위 프레임에서만 마운트한다.
  try {
    if (win.top !== win.self) {
      return null;
    }
  } catch {
    return null;
  }

  const guardStore = globalThis as EmbedGuardGlobal;
  const existingHandle = guardStore[EMBED_MOUNTED_GUARD];
  if (existingHandle !== undefined) {
    return existingHandle;
  }
  if (doc.getElementById(EMBED_PANEL_HOST_ID) !== null) {
    return null;
  }

  const config = options.config !== undefined ? options.config : resolveEmbedConfig();
  if (config === null) {
    // 비루프백 페이지(배포본에 남은 script)에서는 콘솔 소음 없이 조용히 건너뛴다.
    const location = win.location;
    if (location !== undefined && location !== null && isLoopbackPage(location)) {
      console.warn('[CSSPicker] Inspector script source is not supported; embed skipped.');
    }
    return null;
  }

  const client = createEmbedDaemonClient({ config });
  const session = createEmbedSession({ win, doc, client });

  const host = doc.createElement('div');
  host.id = EMBED_PANEL_HOST_ID;
  host.setAttribute('data-cp-overlay', '');
  host.style.cssText = HOST_STYLE;
  const shadow = host.attachShadow({ mode: 'open' });
  const detachStyles = applyShadowStyles(doc, shadow, readEmbedCss());

  const container = doc.createElement('div');
  container.className = 'cp-embed-root';
  shadow.append(container);
  doc.documentElement.append(host);

  const root = createRoot(container);
  const pageUrl = options.pageUrl ?? win.location?.href ?? '';
  root.render(
    <EditStoreProvider runtime={session.runtime}>
      <InspectorPanel config={config} runtime={session.runtime} client={client} pageUrl={pageUrl} />
    </EditStoreProvider>,
  );

  let destroyed = false;
  const handle: EmbedMountHandle = {
    destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      win.removeEventListener('pagehide', handle.destroy);
      win.removeEventListener('beforeunload', handle.destroy);
      try {
        root.unmount();
      } catch {
        // 이미 해제된 루트 정리 실패는 무시한다.
      }
      detachStyles();
      session.destroy();
      host.remove();
      if (guardStore[EMBED_MOUNTED_GUARD] === handle) {
        delete guardStore[EMBED_MOUNTED_GUARD];
      }
    },
  };
  guardStore[EMBED_MOUNTED_GUARD] = handle;
  win.addEventListener('pagehide', handle.destroy);
  win.addEventListener('beforeunload', handle.destroy);
  return handle;
}
