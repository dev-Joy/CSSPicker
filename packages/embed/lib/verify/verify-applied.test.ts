import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PREVIEW_STYLE_ID } from '@csspicker/shared';
import { applyInlineStylePreview, clearInlineStylePreview } from '../preview/inline-style';
import { createEditItem } from '../testing/edit-item';
import { cleanupDom } from '../testing/render';
import { measureEntry, verifyEntryOf, type VerifyEntry } from './verify-applied';

// INT-20261225-011035 — 대상 찾기와 측정 전 확인(다른 미리보기·흔들림·상태).

let probeRoot: ShadowRoot;
let target: HTMLElement;

beforeEach(() => {
  const host = document.createElement('div');
  probeRoot = host.attachShadow({ mode: 'open' });
  const parent = document.createElement('section');
  target = document.createElement('button');
  target.setAttribute('data-cp-mount', 'i-a');
  target.style.paddingLeft = '8px';
  parent.append(target);
  document.body.append(host, parent);
});

afterEach(() => {
  clearInlineStylePreview(document);
  document.getElementById(PREVIEW_STYLE_ID)?.remove();
  vi.restoreAllMocks();
  cleanupDom();
});

const item = createEditItem({
  changes: [{ property: 'padding-left', before: null, beforeComputed: '0px', after: '8px' }],
  previewTargets: { scope: 'instance', mountTokens: ['i-a'] },
});

const entry = (overrides: Partial<VerifyEntry> = {}): VerifyEntry => {
  const built = verifyEntryOf(document, item);
  if (built === null) {
    throw new Error('entry expected');
  }
  return { ...built, ...overrides };
};

const measure = (overrides?: Partial<VerifyEntry>) =>
  measureEntry(document, entry(overrides), probeRoot);

describe('verifyEntryOf', () => {
  it('collects changes, raw CSS and a selector without classes', () => {
    target.className = 'px-4';
    expect(verifyEntryOf(document, { ...item, rawCss: 'opacity: 0.5;' })).toMatchObject({
      path: location.pathname,
      selectors: ['button'],
      state: 'default',
      expected: [
        { property: 'padding-left', value: '8px' },
        { property: 'opacity', value: '0.5' },
      ],
    });
  });

  it('skips sentence-only and move items', () => {
    expect(verifyEntryOf(document, { ...item, changes: [], styleRequest: '예쁘게' })).toBeNull();
    expect(verifyEntryOf(document, { ...item, kind: 'dom_move' })).toBeNull();
  });
});

describe('measureEntry', () => {
  it('matches the current value and falls back to the selector', () => {
    expect(measure()).toEqual({ kind: 'match' });
    const built = entry();
    target.removeAttribute('data-cp-mount');
    expect(measureEntry(document, built, probeRoot)).toEqual({ kind: 'match' });
  });

  it('is unknown when the target is missing, repeated or on another path', () => {
    const built = entry();
    expect(measure({ path: '/other' })).toEqual({ kind: 'unknown', reason: 'not-found' });

    const twin = target.cloneNode() as HTMLElement;
    target.after(twin);
    expect(measureEntry(document, built, probeRoot)).toEqual({
      kind: 'unknown',
      reason: 'ambiguous',
    });
    const { target: _target, ...stored } = built;
    expect(measureEntry(document, stored, probeRoot)).toEqual({
      kind: 'unknown',
      reason: 'ambiguous',
    });
    twin.remove();
    target.remove();
    expect(measureEntry(document, built, probeRoot)).toEqual({
      kind: 'unknown',
      reason: 'not-found',
    });
  });

  it('does not compare a state item with the default value', () => {
    expect(measure({ state: 'hover' })).toEqual({
      kind: 'unknown',
      reason: 'state',
      state: 'hover',
    });
  });

  it('never succeeds while a preview is on the element or an ancestor', () => {
    const active = { kind: 'unknown', reason: 'preview-active' };
    const style = document.createElement('style');
    style.id = PREVIEW_STYLE_ID;
    document.head.append(style);
    const parent = target.parentElement as HTMLElement;
    parent.setAttribute('data-cp-preview', 'other');
    // 미리보기를 끄면 규칙이 빠지고 표시만 남는다.
    expect(measure()).toEqual({ kind: 'match' });
    style.textContent = '[data-cp-preview~="other"] { color: red !important; }';
    expect(measure()).toEqual(active);
    style.textContent = '';

    parent.setAttribute('data-cp-force-hover', 'true');
    expect(measure()).toEqual(active);
    parent.removeAttribute('data-cp-force-hover');

    applyInlineStylePreview(document, {
      changeId: 'x',
      declarations: [{ property: 'color', value: 'red' }],
      target: { scope: 'instance', mountTokens: ['i-a'] },
    });
    expect(measure()).toEqual(active);
  });

  it('is busy while animating, hovered or focused', () => {
    const busy = { kind: 'unknown', reason: 'busy' };
    const animations = vi.spyOn(target, 'getAnimations');
    animations.mockReturnValue([{ playState: 'running' } as Animation]);
    expect(measure()).toEqual(busy);
    animations.mockReturnValue([{ playState: 'finished' } as Animation]);
    expect(measure()).toEqual({ kind: 'match' });
    const matches = target.matches.bind(target);
    vi.spyOn(target, 'matches').mockImplementation((selector) =>
      selector.includes(':hover') ? true : matches(selector),
    );
    expect(measure()).toEqual(busy);
  });

  it('measures again once the focus left by picking moves into the panel', () => {
    // happy-dom 은 :focus-within 을 계산하지 못한다.
    vi.spyOn(target, 'matches').mockImplementation(
      (selector) => selector.includes(':focus-within') && document.activeElement === target,
    );
    target.focus();
    expect(measure()).toEqual({ kind: 'unknown', reason: 'busy' });
    const button = document.createElement('button');
    probeRoot.append(button);
    button.focus();
    expect(measure()).toEqual({ kind: 'match' });
  });

  it('checks the saved parent change, also without own changes (INT-20261225-011031 FR-18)', () => {
    const parentChange = {
      reactTarget: item.reactTarget,
      affectedCount: 2,
      changes: [{ property: 'padding-top', before: null, beforeComputed: '0px', after: '10px' }],
    };
    const built = verifyEntryOf(document, { ...item, changes: [], parentChange });
    if (built === null) {
      throw new Error('entry expected');
    }
    expect(built).toMatchObject({
      expected: [],
      parentExpected: [{ property: 'padding-top', value: '10px' }],
    });
    (target.parentElement as HTMLElement).style.paddingTop = '2px';
    expect(measureEntry(document, built, probeRoot).kind).toBe('mismatch');
    const overridden = { later: ['parent padding-top'] };
    expect(measureEntry(document, { ...built, overridden }, probeRoot)).toEqual({
      kind: 'excluded',
    });
    (target.parentElement as HTMLElement).style.paddingTop = '10px';
    expect(measureEntry(document, built, probeRoot)).toEqual({ kind: 'match' });
  });

  it('needs both the element and its parent to match', () => {
    const parentExpected = [{ property: 'padding-top', value: '4px' }];
    const parent = target.parentElement as HTMLElement;
    parent.style.paddingTop = '2px';
    expect(measure({ parentExpected })).toEqual({
      kind: 'mismatch',
      diffs: [{ property: 'padding-top', expected: '4px', actual: '2px' }],
    });
    parent.style.paddingTop = '4px';
    expect(measure({ parentExpected })).toEqual({ kind: 'match' });
  });
});

describe('색 변수로 보낸 값 (INT-20261225-011039)', () => {
  const tokenItem = createEditItem({
    changes: [
      {
        property: 'color',
        before: null,
        beforeComputed: 'black',
        after: 'var(--primary)',
        afterTokenValue: 'blue',
      },
    ],
    previewTargets: { scope: 'instance', mountTokens: ['i-a'] },
  });
  const measureToken = () =>
    measureEntry(document, verifyEntryOf(document, tokenItem) as VerifyEntry, probeRoot);

  it('keeps the computed color to compare with', () => {
    expect(verifyEntryOf(document, tokenItem)?.expected).toEqual([
      { property: 'color', value: 'var(--primary)', tokenValue: 'blue' },
    ]);
  });

  it('reads the variable again so that a theme change is not a mismatch', () => {
    target.style.setProperty('--primary', 'red');
    target.style.color = 'red';
    expect(measureToken()).toEqual({ kind: 'match' });
  });

  it('falls back to the sent color', () => {
    target.style.color = 'blue';
    expect(measureToken()).toEqual({ kind: 'match' });
  });

  it('resolves rawCss color variables from the element when tokenValue is absent', () => {
    const rawItem = createEditItem({
      changes: [],
      rawCss: 'background-color: var(--brand);',
      previewTargets: { scope: 'instance', mountTokens: ['i-a'] },
    });
    const measureRaw = () =>
      measureEntry(document, verifyEntryOf(document, rawItem) as VerifyEntry, probeRoot);

    // 변수가 정의되지 않았으면 확인 불가로 둔다.
    target.style.backgroundColor = 'rgb(255, 0, 0)';
    expect(measureRaw()).toEqual({ kind: 'unknown', reason: 'not-comparable' });

    // 색이 아닌 값이면 확인 불가로 둔다.
    target.style.setProperty('--brand', '16px');
    expect(measureRaw()).toEqual({ kind: 'unknown', reason: 'not-comparable' });

    // hsl() 없이 숫자 채널만 담긴 변수는 var(--brand)와 형식이 달라 확인 불가로 둔다.
    target.style.setProperty('--brand', '221 83% 53%');
    expect(measureRaw()).toEqual({ kind: 'unknown', reason: 'not-comparable' });

    // 요소에 색 변수가 정의돼 있으면 현재 변수 색과 비교한다.
    target.style.setProperty('--brand', 'rgb(255, 0, 0)');
    expect(measureRaw()).toEqual({ kind: 'match' });

    target.style.backgroundColor = 'rgb(0, 0, 255)';
    expect(measureRaw()).toEqual({
      kind: 'mismatch',
      diffs: [
        { property: 'background-color', expected: 'var(--brand)', actual: 'rgb(0, 0, 255)' },
      ],
    });
  });
});
