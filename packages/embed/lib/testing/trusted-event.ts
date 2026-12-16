export const asTrusted = <T extends Event>(event: T): T => {
  Object.defineProperty(event, 'isTrusted', { value: true, configurable: true });
  return event;
};
