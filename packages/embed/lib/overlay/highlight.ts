// FR-02 — 호버/선택 사각형 + 라벨 렌더(Shadow DOM 내부, inline style). Tailwind 미사용.

export type HighlightRect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type Highlight = {
  show(rect: HighlightRect, label: string): void;
  hide(): void;
  destroy(): void;
};

export type HighlightVariant = 'hover' | 'selected';

const VIEWPORT_MARGIN_PX = 4;

const BOX_STYLE = [
  'position: fixed',
  'top: 0',
  'left: 0',
  'pointer-events: none',
  'box-sizing: border-box',
  'border-radius: 2px',
  'box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.85)',
  'display: none',
].join(';');

const LABEL_STYLE = [
  'position: fixed',
  'top: 0',
  'left: 0',
  'pointer-events: none',
  'box-sizing: border-box',
  'max-width: min(480px, calc(100vw - 8px))',
  'white-space: normal',
  'overflow-wrap: anywhere',
  'font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
  'color: #ffffff',
  'padding: 2px 6px',
  'border-radius: 3px',
  'display: none',
].join(';');

// 색만으로 구분하지 않도록 선 종류·두께·라벨 문구도 다르게 둔다.
const VARIANT_STYLES = {
  hover: {
    box: 'border: 2px dashed #2563eb;background: rgba(37, 99, 235, 0.08);z-index: 1',
    label: 'background: #1d4ed8;z-index: 1',
    labelPrefix: '',
  },
  selected: {
    box: 'border: 3px solid #c2410c;background: transparent',
    label: 'background: #c2410c',
    labelPrefix: '선택됨 · ',
  },
} as const satisfies Record<
  HighlightVariant,
  { readonly box: string; readonly label: string; readonly labelPrefix: string }
>;

const isFiniteRect = (rect: HighlightRect): boolean =>
  Number.isFinite(rect.x) &&
  Number.isFinite(rect.y) &&
  Number.isFinite(rect.width) &&
  Number.isFinite(rect.height);

/** 위 → 아래 → 요소 안쪽 위 순으로 라벨이 화면에 들어가는 자리를 고른다. */
const labelTop = (rect: HighlightRect, height: number, viewportHeight: number): number => {
  const above = rect.y - height - VIEWPORT_MARGIN_PX;
  if (above >= VIEWPORT_MARGIN_PX) {
    return above;
  }
  const below = rect.y + rect.height + VIEWPORT_MARGIN_PX;
  if (below + height <= viewportHeight - VIEWPORT_MARGIN_PX) {
    return below;
  }
  return Math.max(rect.y, 0) + VIEWPORT_MARGIN_PX;
};

export const createHighlight = (
  doc: Document,
  shadow: ShadowRoot,
  variant: HighlightVariant = 'hover',
): Highlight => {
  const variantStyle = VARIANT_STYLES[variant];
  const box = doc.createElement('div');
  box.setAttribute('data-cp-highlight', variant);
  box.style.cssText = `${BOX_STYLE};${variantStyle.box}`;
  const label = doc.createElement('div');
  label.setAttribute('data-cp-highlight-label', variant);
  label.style.cssText = `${LABEL_STYLE};${variantStyle.label}`;
  shadow.append(box, label);

  const hide = (): void => {
    box.style.display = 'none';
    label.style.display = 'none';
  };

  const render = (rect: HighlightRect, text: string): void => {
    box.style.display = 'block';
    box.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
    label.style.display = 'block';
    label.textContent = `${variantStyle.labelPrefix}${text}`;
    // 줄바꿈으로 크기가 달라지므로 문구를 넣은 뒤 측정한다.
    const viewportWidth = doc.defaultView?.innerWidth ?? 0;
    const viewportHeight = doc.defaultView?.innerHeight ?? 0;
    const maxLeft = viewportWidth - label.offsetWidth - VIEWPORT_MARGIN_PX;
    const left = Math.max(VIEWPORT_MARGIN_PX, Math.min(rect.x, maxLeft));
    const top = labelTop(rect, label.offsetHeight, viewportHeight);
    label.style.transform = `translate(${left}px, ${top}px)`;
  };

  return {
    show(rect, text) {
      if (!isFiniteRect(rect) || rect.width <= 0 || rect.height <= 0) {
        hide();
        return;
      }
      render(rect, text);
    },
    hide,
    destroy() {
      box.remove();
      label.remove();
    },
  };
};
