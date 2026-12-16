export const EMBED_SCRIPT_TAG = '<script src="/__csspicker/inspector.js" defer></script>' as const;

const DIRECT_LOOPBACK_SCRIPT_RE =
  /<script\b[^>]*\bsrc\s*=\s*["']https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/inspector\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>\s*/gi;

/** `</head>`(없으면 `</body>`) 직전에 주입한다. 이미 주입된 HTML은 그대로 둔다. */
export const injectEmbedScriptTag = (html: string): string => {
  const cleaned = html.replace(DIRECT_LOOPBACK_SCRIPT_RE, '');
  if (cleaned.includes('/__csspicker/inspector.js')) {
    return cleaned;
  }
  const headMatch = /<\/head\s*>/i.exec(cleaned);
  if (headMatch !== null) {
    const index = headMatch.index;
    return `${cleaned.slice(0, index)}${EMBED_SCRIPT_TAG}${cleaned.slice(index)}`;
  }
  const bodyMatch = /<\/body\s*>/i.exec(cleaned);
  if (bodyMatch !== null) {
    const index = bodyMatch.index;
    return `${cleaned.slice(0, index)}${EMBED_SCRIPT_TAG}${cleaned.slice(index)}`;
  }
  return `${cleaned}${EMBED_SCRIPT_TAG}`;
};
