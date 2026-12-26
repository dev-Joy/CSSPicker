import { act, createElement, useEffect, useRef, type RefObject } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditItem } from '../edit-store/types';
import { createEditItem } from '../testing/edit-item';
import { cleanupDom, render, type RenderResult } from '../testing/render';
import { useAppliedVerification, type AppliedVerification } from './use-applied-verification';
import { VERIFY_STORAGE_KEY } from './verify-storage';

// INT-20261225-011035 FR-1·FR-3·FR-5·FR-10~FR-13 — 시계·건수·보관 규칙.

const timers = {
  setTimeout: (callback: () => void, ms: number) => window.setTimeout(callback, ms),
  clearTimeout: (handle: unknown) => window.clearTimeout(handle as number),
};

let shadow: ShadowRoot;
let target: HTMLElement;
let mounted: RenderResult | null = null;
let latest: AppliedVerification;

const Harness = ({ items }: { readonly items: readonly EditItem[] }) => {
  const anchorRef: RefObject<Element | null> = useRef(shadow.firstElementChild);
  const verification = useAppliedVerification({ items, doc: document, anchorRef, timers });
  useEffect(() => {
    latest = verification;
  });
  return null;
};

const show = (items: readonly EditItem[]): void => {
  const element = createElement(Harness, { items });
  if (mounted === null) {
    mounted = render(element);
  } else {
    mounted.rerender(element);
  }
};

const reload = (): void => {
  mounted?.unmount();
  mounted = null;
  target.removeAttribute('data-cp-mount');
  show([]);
};

const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const draft = (id: string, property = 'padding-left', after = '8px'): EditItem =>
  createEditItem({
    changeId: id,
    changes: [{ property, before: null, beforeComputed: '', after }],
    previewTargets: { scope: 'instance', mountTokens: ['i-a'] },
  });

const sent = (item: EditItem, status: EditItem['status'] = 'pending'): EditItem => ({
  ...item,
  changeId: `s-${item.changeId}`,
  serverId: `s-${item.changeId}`,
  status,
});

/** 전송 성공까지 진행한다. */
const send = (...drafts: readonly EditItem[]): void => {
  const prepared = latest.prepare(drafts);
  show(drafts.map((item) => sent(item)));
  act(() => {
    latest.rememberSent(
      prepared,
      drafts.map((item) => ({
        fromId: item.changeId,
        toId: `s-${item.changeId}`,
        serverId: `s-${item.changeId}`,
      })),
    );
  });
};

const storedIds = (): string[] =>
  JSON.parse(sessionStorage.getItem(VERIFY_STORAGE_KEY) ?? '[]').map(
    ({ id }: { id: string }) => id,
  );

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  const host = document.createElement('div');
  shadow = host.attachShadow({ mode: 'open' });
  shadow.append(document.createElement('div'));
  target = document.createElement('button');
  target.setAttribute('data-cp-mount', 'i-a');
  document.body.append(host, target);
  show([]);
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  vi.useRealTimers();
  cleanupDom();
});

describe('useAppliedVerification', () => {
  it('waits 500ms after applied, then stops at the first match', () => {
    const item = draft('a');
    send(item);
    expect(latest.summary).toBeNull();
    target.style.paddingLeft = '8px';
    show([sent(item, 'applied')]);
    expect(latest.resultOf('s-a')).toEqual({ kind: 'checking' });
    advance(499);
    expect(latest.resultOf('s-a')).toEqual({ kind: 'checking' });
    advance(1);
    expect(latest.resultOf('s-a')).toEqual({ kind: 'match' });
    expect(latest.summary).toEqual({ done: true, total: 1, matched: 1, unknown: 0 });
    expect(storedIds()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('hides early mismatches and reports them only after 10 seconds', () => {
    const first = draft('a');
    const second = draft('b', 'padding-top', '4px');
    send(first, second);
    show([sent(first, 'applied'), sent(second, 'applied')]);
    advance(1500);
    target.style.paddingLeft = '8px';
    advance(1500);
    expect(latest.resultOf('s-a')).toEqual({ kind: 'match' });
    expect(latest.resultOf('s-b')).toEqual({ kind: 'checking' });
    expect(latest.summary?.done).toBe(false);
    target.style.paddingTop = '2px';
    advance(7000);
    expect(latest.resultOf('s-b')).toEqual({
      kind: 'mismatch',
      diffs: [{ property: 'padding-top', expected: '4px', actual: '2px' }],
    });
    expect(latest.summary).toEqual({ done: true, total: 2, matched: 1, unknown: 0 });
    // 정적 HTML 은 새로고침해야 맞으므로 불일치 기록을 남긴다.
    expect(storedIds()).toEqual(['s-b']);

    target.style.paddingTop = '4px';
    act(() => latest.recheck('s-b'));
    expect(latest.resultOf('s-b')).toEqual({ kind: 'match' });
    expect(vi.getTimerCount()).toBe(0);
    expect(storedIds()).toEqual([]);
  });

  it('leaves sentence-only and skipped items out of the count', () => {
    const plain = draft('a');
    const sentence = { ...draft('b'), changes: [], styleRequest: '예쁘게' };
    const skipped = draft('c', 'color', 'red');
    send(plain, sentence, skipped);
    target.style.paddingLeft = '8px';
    show([sent(plain, 'applied'), sent(sentence, 'applied'), sent(skipped, 'skipped')]);
    advance(500);
    expect(latest.summary).toEqual({ done: true, total: 1, matched: 1, unknown: 0 });
  });

  it('expects only the later value for the same property of the same element', () => {
    const first = draft('a', 'padding-left', '4px');
    const second = draft('b', 'padding-left', '8px');
    send(first, second);
    target.style.paddingLeft = '8px';
    show([sent(first, 'applied'), sent(second, 'applied')]);
    advance(500);
    expect(latest.resultOf('s-a')).toEqual({ kind: 'excluded' });
    expect(latest.summary).toEqual({ done: true, total: 1, matched: 1, unknown: 0 });
  });

  it('restores the earlier expectation when the later item is skipped', () => {
    const first = draft('a', 'padding-left', '4px');
    const second = draft('b', 'padding-left', '8px');
    send(first, second);
    target.style.paddingLeft = '4px';
    show([sent(first, 'applied'), sent(second, 'skipped')]);
    advance(500);
    expect(latest.resultOf('s-a')).toEqual({ kind: 'match' });
  });

  it('checks a restored record after a reload and then forgets it', () => {
    send(draft('a'));
    reload();
    expect(latest.storedIds()).toEqual(['s-a']);
    expect(latest.summary).toBeNull();
    act(() => latest.resolve(['s-a', 'unrelated'], []));
    expect(latest.storedIds()).toEqual([]);
    target.style.paddingLeft = '2px';
    advance(10_000);
    expect(latest.summary).toEqual({ done: true, total: 1, matched: 0, unknown: 0 });
    expect(latest.restored).toMatchObject([{ id: 's-a', result: { kind: 'mismatch' } }]);
    expect(storedIds()).toEqual([]);
  });

  it('forgets restored records the daemon skipped or does not know', () => {
    send(draft('a'));
    reload();
    act(() => latest.resolve([], ['s-a']));
    expect(latest.summary).toBeNull();
    expect(storedIds()).toEqual([]);
  });

  it('keeps a record of another path without checking it', () => {
    send(draft('a'));
    const records = JSON.parse(sessionStorage.getItem(VERIFY_STORAGE_KEY) ?? '[]');
    sessionStorage.setItem(
      VERIFY_STORAGE_KEY,
      JSON.stringify([{ ...records[0], path: '/elsewhere' }]),
    );
    reload();
    expect(latest.storedIds()).toEqual([]);
    act(() => latest.resolve(['s-a'], []));
    advance(10_000);
    expect(latest.summary).toBeNull();
    send(draft('b'));
    expect(storedIds()).toEqual(['s-a', 's-b']);
  });

  it('drops the record when the user removes the item and clears timers on unmount', () => {
    const item = draft('a');
    send(item);
    show([sent(item, 'applied')]);
    show([]);
    expect(latest.summary).toBeNull();
    expect(storedIds()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);

    send(item);
    show([sent(item, 'applied')]);
    expect(vi.getTimerCount()).toBe(1);
    mounted?.unmount();
    mounted = null;
    expect(vi.getTimerCount()).toBe(0);
  });
});
