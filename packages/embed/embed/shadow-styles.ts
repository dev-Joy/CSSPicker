// NFR-3 no-inner-html — Shadow DOM 스타일은 adoptedStyleSheets 우선, 미지원 시 style.textContent 로 주입한다.
// style 엘리먼트 생성·주입만 담당하며 제거 함수를 반환한다.

export const applyShadowStyles = (doc: Document, shadow: ShadowRoot, css: string): (() => void) => {
  if (typeof CSSStyleSheet !== 'undefined') {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      const next = [...shadow.adoptedStyleSheets, sheet];
      shadow.adoptedStyleSheets = next;
      return () => {
        shadow.adoptedStyleSheets = shadow.adoptedStyleSheets.filter((item) => item !== sheet);
      };
    } catch {
      // adoptedStyleSheets 미지원·replaceSync 실패 시 style 엘리먼트 폴백으로 내려간다.
    }
  }
  const style = doc.createElement('style');
  style.textContent = css;
  shadow.prepend(style);
  return () => {
    style.remove();
  };
};
