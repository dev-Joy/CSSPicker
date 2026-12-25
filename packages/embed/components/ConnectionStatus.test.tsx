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
    expect(notFound.container.textContent).toContain('연결 안 됨');
    expect(notFound.container.textContent).toContain('자동으로 다시 연결합니다');
    notFound.unmount();

    const repair = render(<ConnectionStatus state={{ ws: 'closed', pairing: 'required' }} />);
    expect(repair.container.textContent).toContain('인증 필요');
    // INT-20261224-130819 U-4 — 틀린 복구 명령을 안내하지 않는다.
    expect(repair.container.textContent).toContain('페이지를 새로고침하세요');
    expect(repair.container.textContent).not.toMatch(/pnpm|pair/);
  });

  it('prioritizes repair-required over the websocket state', () => {
    const { container } = render(<ConnectionStatus state={{ ws: 'open', pairing: 'required' }} />);
    const root = container.querySelector('[data-connection]');
    expect(root?.getAttribute('data-connection')).toBe('repair-required');
  });

  it('keeps the dot and the label from shrinking (INT-20261224-130822 U-3)', () => {
    const { container } = render(<ConnectionStatus state={{ ws: 'open', pairing: 'required' }} />);
    const [dot, label] = Array.from(container.querySelectorAll('[data-connection] > span'));
    expect(dot?.classList).toContain('shrink-0');
    expect(label?.textContent).toBe('인증 필요');
    expect(label?.classList).toContain('shrink-0');
  });
});
