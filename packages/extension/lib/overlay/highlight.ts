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
  /** 마지막 표시 박스를 다시 보여준다(캡처 후 복원용). */
  restore(): void;
  isVisible(): boolean;
  destroy(): void;
};

const BOX_STYLE = [
  'position: fixed',
  'pointer-events: none',
  'box-sizing: border-box',
  'border: 2px solid #2563eb',
  'background: rgba(37, 99, 235, 0.08)',
  'border-radius: 2px',
  'display: none',
].join(';');

const LABEL_STYLE = [
  'position: fixed',
  'pointer-events: none',
  'max-width: 280px',
  'overflow: hidden',
  'text-overflow: ellipsis',
  'white-space: nowrap',
  'font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
  'color: #ffffff',
  'background: #1d4ed8',
  'padding: 2px 6px',
  'border-radius: 3px',
  'display: none',
].join(';');

const isFiniteRect = (rect: HighlightRect): boolean =>
  Number.isFinite(rect.x) &&
  Number.isFinite(rect.y) &&
  Number.isFinite(rect.width) &&
  Number.isFinite(rect.height);

export const createHighlight = (doc: Document, shadow: ShadowRoot): Highlight => {
  const box = doc.createElement('div');
  box.setAttribute('data-cp-highlight', '');
  box.style.cssText = BOX_STYLE;
  const label = doc.createElement('div');
  label.setAttribute('data-cp-highlight-label', '');
  label.style.cssText = LABEL_STYLE;
  shadow.append(box, label);

  let last: { readonly rect: HighlightRect; readonly label: string } | null = null;
  let visible = false;

  const hide = (): void => {
    visible = false;
    box.style.display = 'none';
    label.style.display = 'none';
  };

  const render = (rect: HighlightRect, text: string): void => {
    visible = true;
    box.style.display = 'block';
    box.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
    label.style.display = 'block';
    label.style.transform = `translate(${rect.x}px, ${Math.max(0, rect.y - 20)}px)`;
    label.textContent = text;
  };

  return {
    show(rect, text) {
      if (!isFiniteRect(rect) || rect.width <= 0 || rect.height <= 0) {
        hide();
        return;
      }
      last = { rect, label: text };
      render(rect, text);
    },
    hide,
    restore() {
      if (last !== null) {
        render(last.rect, last.label);
      }
    },
    isVisible: () => visible,
    destroy() {
      box.remove();
      label.remove();
    },
  };
};
