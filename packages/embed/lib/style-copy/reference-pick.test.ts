import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReferencePick } from './reference-pick';

const REQUEST = {
  changeId: 'change-1',
  targets: { scope: 'instance' as const, mountTokens: ['i-1'] },
};

let hovered: Element | null;
let self: HTMLElement;
let reference: HTMLElement;
let send: ReturnType<typeof vi.fn<(payload: unknown) => void>>;
let onCancel: ReturnType<typeof vi.fn<() => void>>;

const setup = (entries: { changeId: string; cssRule: string; enabled: boolean }[] = []) =>
  createReferencePick({ doc: document, previewEntries: () => entries, send, onCancel });

const add = (tag: string, style: string): HTMLElement => {
  const element = document.createElement(tag);
  element.setAttribute('style', style);
  element.matches = ((selector: string) =>
    selector === ':hover, :active'
      ? hovered === element
      : Element.prototype.matches.call(element, selector)) as Element['matches'];
  document.body.append(element);
  return element;
};

beforeEach(() => {
  vi.useFakeTimers();
  send = vi.fn();
  onCancel = vi.fn();
  self = add('button', 'color: black');
  self.setAttribute('data-cp-mount', 'i-1');
  reference = add('h2', 'color: red');
  hovered = reference;
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('createReferencePick (INT-20261225-011037)', () => {
  it('reads only after the mouse left and the transition ended (FR-4)', () => {
    const pick = setup();
    pick.begin(REQUEST);
    expect(pick.isPicking()).toBe(true);
    pick.pick(reference);
    expect(pick.isPicking()).toBe(false);
    vi.advanceTimersByTime(300);
    expect(send).not.toHaveBeenCalled();
    hovered = null;
    let running = true;
    reference.getAnimations = () =>
      running ? [{ transitionProperty: 'color', playState: 'running' } as CSSTransition] : [];
    vi.advanceTimersByTime(300);
    expect(send).not.toHaveBeenCalled();
    running = false;
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: true,
        changeId: 'change-1',
        groups: { color: { color: 'red' } },
        differentKind: true,
      }),
    );
    vi.advanceTimersByTime(1_000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('also waits for the hover and the transition of the compared selection', () => {
    const other = add('button', '');
    other.setAttribute('data-cp-mount', 'i-1');
    hovered = self;
    const pick = setup();
    pick.begin(REQUEST);
    pick.pick(reference);
    vi.advanceTimersByTime(300);
    expect(send).not.toHaveBeenCalled();
    let running = true;
    self.getAnimations = () =>
      running ? [{ transitionProperty: 'color', playState: 'running' } as CSSTransition] : [];
    // 비교에 쓰지 않는 나머지 목록 요소는 기다리지 않는다.
    hovered = other;
    vi.advanceTimersByTime(300);
    expect(send).not.toHaveBeenCalled();
    running = false;
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));
  });

  it('cancels with Escape only while waiting', () => {
    const press = (init: KeyboardEventInit = {}, trusted = true): boolean => {
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
        ...init,
      });
      Object.defineProperty(event, 'isTrusted', { value: trusted });
      return !reference.dispatchEvent(event);
    };
    const pick = setup();
    pick.begin(REQUEST);
    // 고르는 중에는 Pick 컨트롤러가 처리한다.
    expect(press()).toBe(false);
    pick.pick(reference);
    expect([press({ key: 'a' }), press({ isComposing: true }), press({}, false)]).toEqual([
      false,
      false,
      false,
    ]);
    expect(onCancel).not.toHaveBeenCalled();
    expect(press()).toBe(true);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(press()).toBe(false);
    hovered = null;
    vi.advanceTimersByTime(10_000);
    expect(send).not.toHaveBeenCalled();

    // 읽기를 마치거나, 요소가 사라지거나, 밖에서 끝내면 Escape 를 더 받지 않는다.
    for (const finish of [
      () => vi.advanceTimersByTime(100),
      () => pick.end(),
      () => {
        self.remove();
        vi.advanceTimersByTime(100);
      },
    ]) {
      pick.begin(REQUEST);
      pick.pick(reference);
      finish();
      expect(press()).toBe(false);
    }
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('asks once to move the mouse away after 5 seconds and keeps waiting', () => {
    const pick = setup();
    pick.begin(REQUEST);
    pick.pick(reference);
    vi.advanceTimersByTime(12_000);
    expect(send.mock.calls).toEqual([[{ ok: false, changeId: 'change-1', reason: 'hover-wait' }]]);
    hovered = null;
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ ok: true }));
  });

  it('reports the same element, including other places of the same list item', () => {
    const sibling = add('button', '');
    sibling.setAttribute('data-cp-mount', 'i-1');
    const pick = setup();
    for (const target of [self, sibling]) {
      pick.begin(REQUEST);
      pick.pick(target);
      expect(send).toHaveBeenLastCalledWith({
        ok: false,
        changeId: 'change-1',
        reason: 'same-element',
      });
    }
  });

  it('compares with the first element when the selection is a list', () => {
    add('button', '').setAttribute('data-cp-mount', 'i-1');
    hovered = null;
    const pick = setup();
    pick.begin(REQUEST);
    pick.pick(reference);
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));
  });

  it.each(['reference', 'self'])('reports not-found when the %s disappears (AC-11)', (which) => {
    const pick = setup();
    pick.begin(REQUEST);
    pick.pick(reference);
    (which === 'self' ? self : reference).remove();
    vi.advanceTimersByTime(100);
    expect(send.mock.calls).toEqual([[{ ok: false, changeId: 'change-1', reason: 'not-found' }]]);
  });

  it('stops the timer and unblocks the mouse on end', () => {
    const press = (target: Element): boolean =>
      target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    const pick = setup();
    pick.begin(REQUEST);
    expect(press(reference)).toBe(false);
    pick.end();
    expect(press(reference)).toBe(true);
    pick.begin(REQUEST);
    pick.pick(reference);
    expect(press(reference)).toBe(true);
    pick.end();
    hovered = null;
    vi.advanceTimersByTime(10_000);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['turned off', [], { color: { color: 'black' } }],
    [
      'disabled',
      [{ changeId: 'change-1', cssRule: 'x{}', enabled: false }],
      { color: { color: 'black' } },
    ],
    ['shown', [{ changeId: 'change-1', cssRule: 'x{}', enabled: true }], {}],
  ])('compares earlier edits when their preview is %s', (_name, entries, groups) => {
    reference.setAttribute('style', 'color: black');
    hovered = null;
    const pick = setup(entries);
    pick.begin({ ...REQUEST, edited: ['color'] });
    pick.pick(reference);
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ ok: true, groups }));
  });

  it.each([
    ['enabled rule', { changeId: 'other', cssRule: 'x{}', enabled: true }, true],
    ['disabled rule', { changeId: 'other', cssRule: 'x{}', enabled: false }, false],
  ])('marks the reference as previewed only for an %s (AC-8)', (_name, entry, previewed) => {
    reference.setAttribute('data-cp-preview', 'other');
    hovered = null;
    const pick = setup([entry]);
    pick.begin(REQUEST);
    pick.pick(reference);
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ reference: expect.objectContaining({ previewed }) }),
    );
  });
});
