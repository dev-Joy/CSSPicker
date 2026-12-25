import { OVERLAY_Z_INDEX } from './host';

// FR-5·FR-7·AC-8·NFR-9 — 우클릭 층 목록 팝업(Shadow DOM 내부, inline style, textContent 전용).

export type LayerMenuItem = {
  readonly index: number;
  readonly label: string;
  readonly componentName?: string;
};

export type LayerMenuDeps = {
  readonly doc: Document;
  readonly shadow: ShadowRoot;
  readonly onHover: (index: number) => void;
  readonly onSelect: (index: number) => void;
  readonly onClose?: () => void;
};

export type LayerMenu = {
  open(point: { readonly x: number; readonly y: number }, items: readonly LayerMenuItem[]): void;
  updateNames(namesByIndex: ReadonlyMap<number, string>): void;
  close(): void;
  isOpen(): boolean;
  containsEvent(event: Event): boolean;
  destroy(): void;
};

const VIEWPORT_MARGIN_PX = 8;
const FALLBACK_MENU_WIDTH_PX = 240;
const FALLBACK_MENU_HEIGHT_PX = 200;

const ROOT_STYLE = [
  'position: fixed',
  'left: 0',
  'top: 0',
  'pointer-events: auto',
  `z-index: ${OVERLAY_Z_INDEX}`,
  'min-width: 180px',
  'max-width: 320px',
  'max-height: 280px',
  'overflow-y: auto',
  'box-sizing: border-box',
  'padding: 4px',
  'border-radius: 6px',
  'border: 1px solid rgba(148, 163, 184, 0.45)',
  'background: #0f172a',
  'color: #f8fafc',
  'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35)',
  'display: flex',
  'flex-direction: column',
  'gap: 2px',
  'font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
].join(';');

const ITEM_STYLE = [
  'display: block',
  'width: 100%',
  'text-align: left',
  'border: 0',
  'border-radius: 4px',
  'padding: 4px 8px',
  'background: transparent',
  'color: #f8fafc',
  'cursor: pointer',
  'overflow: hidden',
  'text-overflow: ellipsis',
  'white-space: nowrap',
  'font: inherit',
  'outline: none',
  'outline-offset: -2px',
].join(';');

const formatItemText = (label: string, componentName?: string): string =>
  componentName !== undefined && componentName.length > 0 ? `${componentName} · ${label}` : label;

const clampCoordinate = (value: number, size: number, viewportSize: number): number => {
  const max = Math.max(VIEWPORT_MARGIN_PX, viewportSize - size - VIEWPORT_MARGIN_PX);
  return Math.max(VIEWPORT_MARGIN_PX, Math.min(value, max));
};

export const createLayerMenu = (deps: LayerMenuDeps): LayerMenu => {
  let root: HTMLDivElement | null = null;
  let currentItems: readonly LayerMenuItem[] = [];
  const itemButtons = new Map<number, HTMLButtonElement>();

  const removeRoot = (): void => {
    root?.remove();
    root = null;
    currentItems = [];
    itemButtons.clear();
  };

  const positionRoot = (point: { readonly x: number; readonly y: number }): void => {
    if (root === null) {
      return;
    }
    const view = deps.doc.defaultView;
    const viewportW =
      view !== null && Number.isFinite(view.innerWidth) && view.innerWidth > 0
        ? view.innerWidth
        : 1024;
    const viewportH =
      view !== null && Number.isFinite(view.innerHeight) && view.innerHeight > 0
        ? view.innerHeight
        : 768;
    const rect = root.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : FALLBACK_MENU_WIDTH_PX;
    const height = rect.height > 0 ? rect.height : FALLBACK_MENU_HEIGHT_PX;
    const left = clampCoordinate(point.x, width, viewportW);
    const top = clampCoordinate(point.y, height, viewportH);
    root.style.left = `${left}px`;
    root.style.top = `${top}px`;
  };

  const menu: LayerMenu = {
    open(point, items) {
      removeRoot();
      if (items.length === 0) {
        return;
      }
      const container = deps.doc.createElement('div');
      container.setAttribute('data-cp-layer-menu', '');
      container.setAttribute('role', 'menu');
      container.style.cssText = ROOT_STYLE;

      currentItems = items;
      for (const item of items) {
        const button = deps.doc.createElement('button');
        button.type = 'button';
        button.setAttribute('role', 'menuitem');
        button.setAttribute('data-cp-layer-item', '');
        button.setAttribute('data-layer-index', String(item.index));
        button.style.cssText = ITEM_STYLE;
        button.textContent = formatItemText(item.label, item.componentName);

        button.addEventListener('pointerenter', (event) => {
          if (!event.isTrusted) {
            return;
          }
          button.style.background = 'rgba(37, 99, 235, 0.35)';
          deps.onHover(item.index);
        });
        button.addEventListener('pointerleave', () => {
          button.style.background = 'transparent';
        });
        // 인라인 스타일로는 :focus-visible 을 쓸 수 없어 리스너로 표시한다.
        button.addEventListener('focus', () => {
          button.style.outline = '2px solid #93c5fd';
        });
        button.addEventListener('blur', () => {
          button.style.outline = 'none';
        });
        button.addEventListener('click', (event) => {
          if (!event.isTrusted) {
            return;
          }
          event.preventDefault();
          event.stopImmediatePropagation();
          deps.onSelect(item.index);
        });

        itemButtons.set(item.index, button);
        container.append(button);
      }

      root = container;
      deps.shadow.append(container);
      positionRoot(point);
    },

    updateNames(namesByIndex) {
      if (root === null) {
        return;
      }
      for (const item of currentItems) {
        const name = namesByIndex.get(item.index);
        if (name === undefined || name.length === 0) {
          continue;
        }
        const button = itemButtons.get(item.index);
        if (button !== undefined) {
          button.textContent = formatItemText(item.label, name);
        }
      }
    },

    close() {
      if (root === null) {
        return;
      }
      removeRoot();
      deps.onClose?.();
    },

    isOpen: () => root !== null,

    containsEvent(event) {
      if (root === null) {
        return false;
      }
      if (typeof event.composedPath === 'function' && event.composedPath().includes(root)) {
        return true;
      }
      const target = event.target;
      return target instanceof Node && root.contains(target);
    },

    destroy() {
      removeRoot();
    },
  };

  return menu;
};
