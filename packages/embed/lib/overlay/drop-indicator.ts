// FR-02·NFR-02 — Shadow DOM 내부 Drop Indicator(삽입선) 렌더러.
// document.createElement + style.cssText 만 사용하며 innerHTML 은 절대 사용하지 않는다(no-inner-html).

export type DropIndicatorOrientation = 'horizontal' | 'vertical';

export type DropIndicatorLine = {
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly orientation: DropIndicatorOrientation;
};

export type DropIndicator = {
  show(line: DropIndicatorLine): void;
  hide(): void;
  destroy(): void;
};

const LINE_THICKNESS_PX = 3;

const INDICATOR_STYLE = [
  'position: fixed',
  'top: 0',
  'left: 0',
  'pointer-events: none',
  'box-sizing: border-box',
  'background: #2563eb',
  'border-radius: 2px',
  'box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.85)',
  'display: none',
].join(';');

const isValidLine = (line: DropIndicatorLine): boolean =>
  Number.isFinite(line.x) &&
  Number.isFinite(line.y) &&
  Number.isFinite(line.length) &&
  line.length > 0;

export const createDropIndicator = (doc: Document, shadow: ShadowRoot): DropIndicator => {
  const element = doc.createElement('div');
  element.setAttribute('data-cp-drop-indicator', '');
  element.style.cssText = INDICATOR_STYLE;
  shadow.append(element);

  const hide = (): void => {
    element.style.display = 'none';
  };

  return {
    show(line) {
      if (!isValidLine(line)) {
        hide();
        return;
      }
      element.style.display = 'block';
      if (line.orientation === 'horizontal') {
        const y = line.y - LINE_THICKNESS_PX / 2;
        element.style.transform = `translate(${line.x}px, ${y}px)`;
        element.style.width = `${line.length}px`;
        element.style.height = `${LINE_THICKNESS_PX}px`;
      } else {
        const x = line.x - LINE_THICKNESS_PX / 2;
        element.style.transform = `translate(${x}px, ${line.y}px)`;
        element.style.width = `${LINE_THICKNESS_PX}px`;
        element.style.height = `${line.length}px`;
      }
    },
    hide,
    destroy() {
      element.remove();
    },
  };
};
