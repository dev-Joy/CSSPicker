import { afterEach, describe, expect, it } from 'vitest';
import { cleanupDom, render } from '../../lib/testing/render';
import { Badge } from './Badge';
import { Banner } from './Banner';
import { Panel } from './Panel';

afterEach(() => {
  cleanupDom();
});

describe('display & layout (Badge, Panel, Banner)', () => {
  it('renders Badge with tone and size variants', () => {
    const { container } = render(
      <Badge tone="accent" size="sm" data-badge="portal">
        Portal
      </Badge>,
    );
    const el = container.querySelector('span') as HTMLSpanElement;

    expect(el.textContent).toBe('Portal');
    expect(el.className).toContain('inline-flex');
    expect(el.className).toContain('bg-fuchsia-100');
    expect(el.className).toContain('px-2');
    expect(el.getAttribute('data-badge')).toBe('portal');
  });

  it('renders Panel with semantic as tags, padding="none", and custom className', () => {
    const { container, rerender } = render(
      <Panel as="fieldset" className="min-w-0">
        <legend>Scope</legend>
      </Panel>,
    );
    const fieldset = container.querySelector('fieldset') as HTMLFieldSetElement;
    expect(fieldset).not.toBeNull();
    expect(fieldset.classList.contains('min-w-0')).toBe(true);
    expect(fieldset.className).toContain('border-slate-200');
    expect(fieldset.className).toContain('p-2.5');

    rerender(
      <Panel as="section" padding="none" tone="muted">
        Body
      </Panel>,
    );
    const section = container.querySelector('section') as HTMLElement;
    expect(section).not.toBeNull();
    expect(section.className).toContain('bg-slate-50');
    expect(section.className).not.toContain('p-2.5');
    expect(section.className).not.toContain('p-2');
  });

  it('renders Banner with semantic as tags, density, bordered flag, and role', () => {
    const { container, rerender } = render(
      <Banner as="section" tone="warning" role="status">
        Warning
      </Banner>,
    );
    const section = container.querySelector('section') as HTMLElement;
    expect(section).not.toBeNull();
    expect(section.getAttribute('role')).toBe('status');
    expect(section.className).toContain('bg-amber-50');
    expect(section.className).toContain('border-amber-200');
    expect(section.className).toContain('p-2.5');

    rerender(
      <Banner as="p" tone="info" density="compact" bordered={false} role="status">
        Compact
      </Banner>,
    );
    const paragraph = container.querySelector('p') as HTMLParagraphElement;
    expect(paragraph).not.toBeNull();
    expect(paragraph.className).toContain('bg-sky-50');
    expect(paragraph.className).toContain('px-2');
    expect(paragraph.className).not.toContain('border-sky-200');
  });
});
