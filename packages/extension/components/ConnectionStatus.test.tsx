import { afterEach, describe, expect, it } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { ConnectionStatus } from './ConnectionStatus';

afterEach(() => {
  cleanupDom();
});

describe('ConnectionStatus', () => {
  it('renders the 4 documented states', () => {
    const connected = render(<ConnectionStatus state={{ ws: 'open', pairing: 'ok' }} />);
    expect(connected.container.textContent).toContain('연결됨');
    connected.unmount();

    const connecting = render(<ConnectionStatus state={{ ws: 'connecting', pairing: 'ok' }} />);
    expect(connecting.container.textContent).toContain('연결 중');
    connecting.unmount();

    const notFound = render(<ConnectionStatus state={{ ws: 'closed', pairing: 'ok' }} />);
    expect(notFound.container.textContent).toContain('데몬 미발견');
    expect(notFound.container.textContent).toContain('csspicker-daemon');
    notFound.unmount();

    const repair = render(<ConnectionStatus state={{ ws: 'closed', pairing: 'required' }} />);
    expect(repair.container.textContent).toContain('재페어링 필요');
  });

  it('prioritizes repair-required over the websocket state', () => {
    const { container } = render(<ConnectionStatus state={{ ws: 'open', pairing: 'required' }} />);
    const root = container.querySelector('[data-connection]');
    expect(root?.getAttribute('data-connection')).toBe('repair-required');
  });
});
