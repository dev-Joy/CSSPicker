export const redactTokenShapes = (text: string): string =>
  text.replace(/\b[0-9a-f]{64}\b/gi, '[REDACTED]');
