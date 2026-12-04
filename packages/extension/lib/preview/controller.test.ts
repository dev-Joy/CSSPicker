import { afterEach, describe, expect, it } from 'vitest';
import { HOVER_PIN_KEY, createPreviewController, type PreviewContext } from './controller';
import { createPreviewEngine, type PreviewEngine } from './engine';
import { hasPreviewMark } from './targets';

type Harness = {
  readonly engine: PreviewEngine;
  readonly context: PreviewContext;
  readonly controller: ReturnType<typeof createPreviewController>;
};

const harnesses: Harness[] = [];

const mount = (tokens: string): HTMLDivElement => {
  const element = document.createElement('div');
  element.setAttribute('data-cp-mount', tokens);
  document.body.append(element);
  return element;
};

const createHarness = (lastContext: PreviewContext = {}): Harness => {
  const engine = createPreviewEngine({ doc: document });
  const context: PreviewContext = { ...lastContext };
  const controller = createPreviewController({ doc: document, engine, lastContext: context });
  const harness: Harness = { engine, context, controller };
  harnesses.push(harness);
  return harness;
};

afterEach(() => {
  for (const harness of harnesses) {
    harness.engine.destroy();
  }
  harnesses.length = 0;
  document.body.innerHTML = '';
});

describe('createPreviewController', () => {
  it('marks targets, sets the rule and reports detached targets', () => {
    const element = mount('i-a c-x');
    const harness = createHarness({ mountTokens: ['i-a'] });

    const result = harness.controller.set({
      changeId: 'c1',
      cssRule: 'rule-c1',
      targets: { scope: 'instance' },
    });

    expect(result).toEqual({ marked: 1, detached: false });
    expect(element.getAttribute('data-cp-preview')).toBe('c1');
    expect(harness.engine.has('c1')).toBe(true);
    expect(harness.engine.serialize()).toBe('rule-c1');

    const missing = harness.controller.set({
      changeId: 'c2',
      cssRule: 'rule-c2',
      targets: { scope: 'instance', mountTokens: [] },
    });
    expect(missing).toEqual({ marked: 0, detached: true });
  });

  it('toggles and removes rules together with DOM marks', () => {
    mount('i-a');
    const harness = createHarness({ mountTokens: ['i-a'] });
    harness.controller.set({ changeId: 'c1', cssRule: 'rule-c1', targets: { scope: 'instance' } });

    harness.controller.toggle('c1', false);
    expect(harness.engine.serialize()).toBe('');
    harness.controller.toggle('c1', true);
    expect(harness.engine.serialize()).toBe('rule-c1');

    harness.controller.remove('c1');
    expect(harness.engine.has('c1')).toBe(false);
    expect(hasPreviewMark(document, 'c1')).toBe(false);
  });

  it('resets only the requested tab rules and rekeys engine + DOM tokens', () => {
    const element = mount('i-a');
    const harness = createHarness({ mountTokens: ['i-a'] });
    harness.controller.set({ changeId: 'c1', cssRule: 'rule-1', targets: { scope: 'instance' } });
    harness.controller.set({ changeId: 'c2', cssRule: 'rule-2', targets: { scope: 'instance' } });

    harness.controller.rekey('c1', 'server-1');
    expect(harness.engine.entries().map((entry) => entry.changeId)).toEqual(['server-1', 'c2']);
    expect(element.getAttribute('data-cp-preview')).toBe('server-1 c2');
    expect(hasPreviewMark(document, 'server-1')).toBe(true);

    harness.controller.resetTab(['server-1']);
    expect(harness.engine.entries().map((entry) => entry.changeId)).toEqual(['c2']);
    expect(hasPreviewMark(document, 'server-1')).toBe(false);

    harness.controller.resetTab(['c2']);
    expect(harness.engine.serialize()).toBe('');
  });

  it('keeps the reserved hover-pin rule across clear/reset and removes it on null', () => {
    mount('i-a');
    const harness = createHarness({ mountTokens: ['i-a'] });
    harness.controller.set({ changeId: 'c1', cssRule: 'rule-1', targets: { scope: 'instance' } });
    harness.controller.setHoverPinRule('hover-pin-rule');

    expect(harness.engine.has(HOVER_PIN_KEY)).toBe(true);
    harness.controller.resetTab(['c1', HOVER_PIN_KEY]);
    expect(harness.engine.has(HOVER_PIN_KEY)).toBe(true);

    harness.controller.clear();
    expect(harness.engine.has(HOVER_PIN_KEY)).toBe(true);
    expect(hasPreviewMark(document, 'c1')).toBe(false);

    harness.controller.setHoverPinRule(null);
    expect(harness.engine.has(HOVER_PIN_KEY)).toBe(false);
  });
});
