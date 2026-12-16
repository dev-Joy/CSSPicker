import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { InstanceImpactBadge } from './InstanceImpactBadge';

afterEach(() => {
  cleanupDom();
});

describe('InstanceImpactBadge', () => {
  it('renders nothing for null/1 instances', () => {
    const none = render(
      <InstanceImpactBadge
        instanceCount={null}
        confirmed={false}
        onConfirmChange={() => undefined}
      />,
    );
    expect(none.container.textContent).toBe('');
    none.unmount();

    const single = render(
      <InstanceImpactBadge instanceCount={1} confirmed={false} onConfirmChange={() => undefined} />,
    );
    expect(single.container.textContent).toBe('');
  });

  it('shows the impact count and requires confirmation', () => {
    const onConfirmChange = vi.fn();
    const { container } = render(
      <InstanceImpactBadge
        instanceCount={20}
        confirmed={false}
        onConfirmChange={onConfirmChange}
      />,
    );
    expect(container.textContent).toContain('함께 바뀌는 요소: 20개');
    expect(container.textContent).toContain('같은 요소 20개에 함께 반영될 수 있음을 확인했어요');

    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    act(() => checkbox.click());
    expect(onConfirmChange).toHaveBeenCalledWith(true);
  });

  it('marks truncated counts with 개 이상', () => {
    const { container } = render(
      <InstanceImpactBadge
        instanceCount={20}
        instanceCountTruncated
        confirmed
        onConfirmChange={() => undefined}
      />,
    );
    expect(container.textContent).toContain('함께 바뀌는 요소: 20개 이상');
    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
  });
});
