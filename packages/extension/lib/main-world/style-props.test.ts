import { describe, expect, it } from 'vitest';
import {
  createComponentFiber,
  createHostFiber,
  type MutableFiber,
} from '../testing/synthetic-fiber';
import { collectStyleProps } from './style-props';

// INT-20261211-140650 — spec §6.1.12 Q1 (a) 수집 Fiber · Q2 (a) 값 규칙.

const hostOf = (): MutableFiber => createHostFiber(document.createElement('button'));

const chain = (host: MutableFiber, ...ancestors: MutableFiber[]): MutableFiber => {
  let child = host;
  for (const ancestor of ancestors) {
    child.return = ancestor;
    child = ancestor;
  }
  child.return = null;
  return host;
};

const withProps = (fiber: MutableFiber, props: unknown): MutableFiber => {
  fiber.memoizedProps = props;
  return fiber;
};

const nestedOfDepth = (depth: number): unknown => {
  let value: unknown = 1;
  for (let level = 0; level < depth; level += 1) value = { k: value };
  return value;
};

describe('collectStyleProps', () => {
  it('collects allowlisted props from the nearest composite and drops other keys (AC-3·AC-4)', () => {
    const button = withProps(createComponentFiber('Button'), {
      variant: 'outlined',
      size: 'small',
      sx: { p: 2 },
      onClick: () => undefined,
      value: 'secret',
      className: 'btn',
    });
    const host = chain(withProps(hostOf(), { className: 'MuiButton-root' }), button);
    expect(collectStyleProps(host)).toEqual({
      componentName: 'Button',
      variant: 'outlined',
      size: 'small',
      sx: { p: 2 },
    });
  });

  it('returns undefined for a null fiber or when no composite has allowlisted keys (E-1·E-2)', () => {
    expect(collectStyleProps(null)).toBeUndefined();
    const host = chain(
      hostOf(),
      withProps(createComponentFiber('Card'), { onClick: () => undefined, variant: undefined }),
    );
    expect(collectStyleProps(host)).toBeUndefined();
  });

  it('skips host fibers and unnamed composites, ascending via return only', () => {
    const unnamed = withProps({ tag: 0, type: {} } as MutableFiber, { variant: 'skip-me' });
    const hostWithProps = withProps(createHostFiber(document.createElement('div')), {
      variant: 'host',
    });
    const paper = withProps(createComponentFiber('Paper'), { sx: { p: 2 } });
    const host = chain(hostOf(), hostWithProps, unnamed, paper);
    host._debugOwner = withProps(createComponentFiber('Owner'), { variant: 'owner' });
    expect(collectStyleProps(host)).toEqual({ componentName: 'Paper', sx: { p: 2 } });
  });

  it('stops ascending after MAX_COMPONENT_ASCENT (64) fibers', () => {
    const fillers = Array.from({ length: 63 }, () => createComponentFiber('Filler'));
    const reachable = chain(
      hostOf(),
      ...fillers.slice(0, 62),
      withProps(createComponentFiber('Near'), { variant: 'near' }),
    );
    expect(collectStyleProps(reachable)?.componentName).toBe('Near');
    const beyond = chain(
      hostOf(),
      ...fillers,
      withProps(createComponentFiber('Far'), { variant: 'far' }),
    );
    expect(collectStyleProps(beyond)).toBeUndefined();
  });

  it('omits only sx when it is not JSON-safe or over limits (AC-5)', () => {
    const circular: Record<string, unknown> = { p: 2 };
    circular['self'] = circular;
    const element = { $$typeof: Symbol.for('react.element'), type: 'div', props: {} };
    const invalidSx: unknown[] = [
      () => ({ p: 2 }),
      { color: (theme: unknown) => theme },
      circular,
      nestedOfDepth(5),
      { a: 'x'.repeat(4_096) },
      new Date(0),
      new Map([['p', 2]]),
      element,
      { p: Infinity },
      [1, undefined],
      document.createElement('div'),
    ];
    for (const sx of invalidSx) {
      const host = chain(
        hostOf(),
        withProps(createComponentFiber('Button'), { variant: 'outlined', sx }),
      );
      expect(() => collectStyleProps(host)).not.toThrow();
      expect(collectStyleProps(host)).toEqual({ componentName: 'Button', variant: 'outlined' });
    }
  });

  it('keeps a depth-4 sx and drops undefined object values', () => {
    const host = chain(
      hostOf(),
      withProps(createComponentFiber('Box'), {
        sx: { ...(nestedOfDepth(4) as object), skip: undefined, list: [1, 'a', null, true] },
      }),
    );
    expect(collectStyleProps(host)?.sx).toEqual({
      k: { k: { k: { k: 1 } } },
      list: [1, 'a', null, true],
    });
  });

  it('omits non-string or over-long variant/size without ascending further (E-4)', () => {
    const outer = withProps(createComponentFiber('Outer'), { variant: 'outer' });
    const host = chain(
      hostOf(),
      withProps(createComponentFiber('Inner'), { variant: 1, size: 'x'.repeat(129) }),
      outer,
    );
    expect(collectStyleProps(host)).toBeUndefined();
    const mixed = chain(
      hostOf(),
      withProps(createComponentFiber('Inner'), { variant: { xs: 'a' }, size: 'small' }),
      outer,
    );
    expect(collectStyleProps(mixed)).toEqual({ componentName: 'Inner', size: 'small' });
  });

  it('omits styleProps entirely when componentName exceeds 128 characters', () => {
    const host = chain(
      hostOf(),
      withProps(createComponentFiber('C'.repeat(129)), { variant: 'outlined' }),
    );
    expect(collectStyleProps(host)).toBeUndefined();
  });

  it('returns undefined without throwing when a prop getter throws', () => {
    const props = Object.defineProperty({}, 'variant', {
      enumerable: true,
      get: () => {
        throw new Error('boom');
      },
    });
    const host = chain(hostOf(), withProps(createComponentFiber('Button'), props));
    expect(() => collectStyleProps(host)).not.toThrow();
    expect(collectStyleProps(host)).toBeUndefined();
  });
});
