import type { ComponentNode } from '@csspicker/shared';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { Breadcrumb } from './Breadcrumb';

const node = (name: string, isUserCode: boolean, line?: number): ComponentNode => {
  const value: ComponentNode = { name, isUserCode };
  if (line !== undefined) {
    value.location = { file: '/repo/src/App.tsx', line, column: 3, source: 'debugSource' };
  }
  return value;
};

// ① componentChain 은 leaf → ancestor 순서다.
const chain: ComponentNode[] = [
  node('span', false, 42),
  node('MuiButtonBase', false, 30),
  node('CustomButton', true, 18),
  node('MuiPaper', false),
  node('Card', true, 8),
  node('Page', true, 3),
];

afterEach(() => {
  cleanupDom();
});

describe('Breadcrumb', () => {
  it('renders the chain ancestor → leaf and re-selects a layer by its original index', () => {
    const onSelect = vi.fn();
    const { container } = render(<Breadcrumb chain={chain} onSelect={onSelect} />);
    const buttons = Array.from(container.querySelectorAll('button'));

    expect(buttons.map((button) => button.textContent)).toEqual([
      'Page',
      'Card',
      'MuiPaper',
      'CustomButton',
      'MuiButtonBase',
      'span',
    ]);

    act(() => {
      buttons[0]?.click();
    });
    expect(onSelect).toHaveBeenCalledWith(5);
  });

  it('distinguishes user code and disables layers without a source location', () => {
    const { container } = render(<Breadcrumb chain={chain} onSelect={() => undefined} />);
    const buttons = Array.from(container.querySelectorAll('button'));

    expect(buttons[0]?.className).toContain('bg-sky-50');
    expect(buttons[5]?.className).toContain('bg-slate-100');

    const paper = buttons[2];
    expect(paper?.disabled).toBe(true);
    expect(paper?.getAttribute('title')).toContain('소스 위치가 없어');
  });

  it('shows a Portal badge at boundary indexes only', () => {
    const { container } = render(
      <Breadcrumb chain={chain} portalBoundaryIndexes={[3]} onSelect={() => undefined} />,
    );
    const badges = Array.from(container.querySelectorAll('span')).filter(
      (element) => element.textContent === 'Portal',
    );
    expect(badges).toHaveLength(1);
    expect(badges[0]?.parentElement?.textContent).toContain('MuiPaper');
  });

  it('shows one Portal badge per nested portal boundary (E-06)', () => {
    const { container } = render(
      <Breadcrumb chain={chain} portalBoundaryIndexes={[3, 5]} onSelect={() => undefined} />,
    );
    const badges = Array.from(container.querySelectorAll('span')).filter(
      (element) => element.textContent === 'Portal',
    );
    expect(badges).toHaveLength(2);
    const labels = badges.map((badge) => badge.parentElement?.textContent ?? '');
    expect(labels.some((label) => label.includes('MuiPaper'))).toBe(true);
    expect(labels.some((label) => label.includes('Page'))).toBe(true);
  });

  it('marks only the active layer with aria-current and no ring utility', () => {
    const { container } = render(
      <Breadcrumb chain={chain} activeIndex={2} onSelect={() => undefined} />,
    );
    const current = container.querySelectorAll('[aria-current]');
    expect(current).toHaveLength(1);
    expect(current[0]?.tagName).toBe('BUTTON');
    expect(current[0]?.getAttribute('aria-current')).toBe('true');
    expect(current[0]?.textContent).toBe('CustomButton');
    expect(current[0]?.classList.contains('bg-sky-50')).toBe(true);
    expect(current[0]?.classList.contains('ring-1')).toBe(false);

    const inactive = render(<Breadcrumb chain={chain} onSelect={() => undefined} />);
    expect(inactive.container.querySelectorAll('[aria-current]')).toHaveLength(0);
  });

  it('renders an empty state when the chain is empty', () => {
    const { container } = render(<Breadcrumb chain={[]} onSelect={() => undefined} />);
    expect(container.textContent).toContain('컴포넌트 체인을 찾지 못했습니다');
  });
});
