import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanupDom, render } from '../../lib/testing/render';
import { Input } from './Input';
import { Select } from './Select';
import { Textarea } from './Textarea';

afterEach(() => {
  cleanupDom();
});

describe('form controls (Textarea, Select, Input)', () => {
  it('renders Textarea with ref forwarding, size, and mono flag', () => {
    const ref = createRef<HTMLTextAreaElement>();
    const { container } = render(
      <Textarea ref={ref} size="sm" mono aria-label="Prompt" defaultValue="hello" />,
    );
    const el = container.querySelector('textarea') as HTMLTextAreaElement;

    expect(ref.current).toBe(el);
    expect(el.className).toContain('w-full');
    expect(el.className).toContain('cp-field');
    expect(el.className).toContain('p-1.5');
    expect(el.className).toContain('text-[11px]');
    expect(el.className).toContain('font-mono');
    expect(el.getAttribute('aria-label')).toBe('Prompt');
  });

  it('renders Select with size variants and native props', () => {
    const ref = createRef<HTMLSelectElement>();
    const { container } = render(
      <Select ref={ref} size="xs" aria-label="Unit" defaultValue="px">
        <option value="px">px</option>
        <option value="rem">rem</option>
      </Select>,
    );
    const el = container.querySelector('select') as HTMLSelectElement;

    expect(ref.current).toBe(el);
    expect(el.className).toContain('cp-field');
    expect(el.className).toContain('text-xs');
    expect(el.className).toContain('min-h-[32px]');
    expect(el.value).toBe('px');
  });

  it('renders Input with ref forwarding, size, and mono flag', () => {
    const ref = createRef<HTMLInputElement>();
    const { container } = render(
      <Input ref={ref} type="number" size="xs" mono aria-label="Width" defaultValue="16" />,
    );
    const el = container.querySelector('input') as HTMLInputElement;

    expect(ref.current).toBe(el);
    expect(el.type).toBe('number');
    expect(el.className).toContain('cp-field');
    expect(el.className).toContain('text-xs');
    expect(el.className).toContain('min-h-[32px]');
    expect(el.className).toContain('font-mono');
  });
});
