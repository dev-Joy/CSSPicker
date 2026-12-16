export const EMBED_SCRIPT_TAG = '<script src="/__csspicker/inspector.js" defer></script>' as const;

/** `</head>`(없으면 `</body>`) 직전에 주입한다. 이미 주입된 HTML은 그대로 둔다. */
export const injectEmbedScriptTag = (html: string): string => {
  if (html.includes('/__csspicker/inspector.js')) {
    return html;
  }
  const headMatch = /<\/head\s*>/i.exec(html);
  if (headMatch !== null) {
    const index = headMatch.index;
    return `${html.slice(0, index)}${EMBED_SCRIPT_TAG}${html.slice(index)}`;
  }
  const bodyMatch = /<\/body\s*>/i.exec(html);
  if (bodyMatch !== null) {
    const index = bodyMatch.index;
    return `${html.slice(0, index)}${EMBED_SCRIPT_TAG}${html.slice(index)}`;
  }
  return `${html}${EMBED_SCRIPT_TAG}`;
};
