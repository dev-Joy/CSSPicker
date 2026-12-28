import { AGENT_PREVIEW_KEY_PREFIX, PREVIEW_STYLE_ID } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { buildPreviewRule } from './rule';
import { createPreviewEngine, type PreviewEngine } from './engine';

const engines: PreviewEngine[] = [];

const createEngine = (): PreviewEngine => {
  const engine = createPreviewEngine({ doc: document });
  engines.push(engine);
  return engine;
};

const previewStyles = (): HTMLStyleElement[] =>
  Array.from(document.querySelectorAll('style')).filter((style) => style.id === PREVIEW_STYLE_ID);

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

afterEach(() => {
  for (const engine of engines) {
    engine.destroy();
  }
  engines.length = 0;
  document.body.innerHTML = '';
});

describe('PreviewEngine', () => {
  it('keeps a single unlayered style and serializes only enabled rules', () => {
    const engine = createEngine();
    engine.set('a', '[data-cp-preview~="a"] { color: red !important; }');
    engine.set('b', '[data-cp-preview~="b"] { color: blue !important; }');

    const styles = previewStyles();
    expect(styles).toHaveLength(1);
    expect(document.head.lastElementChild).toBe(styles[0]);
    expect(styles[0]?.textContent).toContain('color: red');
    expect(styles[0]?.textContent).toContain('color: blue');
    expect(styles[0]?.textContent).not.toContain('@layer');

    engine.toggle('a', false);
    expect(engine.serialize()).not.toContain('color: red');
    expect(engine.serialize()).toContain('color: blue');

    engine.delete('b');
    expect(engine.serialize()).toBe('');

    engine.set('c', 'rule-c');
    engine.clear();
    expect(engine.serialize()).toBe('');
    expect(previewStyles()).toHaveLength(1);
  });

  it('re-inserts the style and re-serializes when the page removes it (E-14)', async () => {
    const engine = createEngine();
    engine.set('a', 'rule-a');
    const style = previewStyles()[0];
    expect(style).toBeDefined();
    style?.remove();
    await flush();

    const restored = previewStyles();
    expect(restored).toHaveLength(1);
    expect(restored[0]?.textContent).toBe('rule-a');
  });

  it('re-serializes 20 entries within 5ms (best of 3 runs, NFR-01)', () => {
    const engine = createEngine();
    for (let index = 0; index < 20; index += 1) {
      engine.set(`c${index}`, `[data-cp-preview~="c${index}"] { color: red !important; }`);
    }
    const times: number[] = [];
    for (let run = 0; run < 3; run += 1) {
      const start = performance.now();
      engine.toggle('c0', false);
      engine.toggle('c0', true);
      times.push(performance.now() - start);
    }
    expect(Math.min(...times)).toBeLessThan(5);
  });

  it('places agent preview entries after user draft and hover-pin entries (R-02)', () => {
    const engine = createEngine();
    engine.set(`${AGENT_PREVIEW_KEY_PREFIX}p1:0`, 'agent-rule-1');
    engine.set('user-draft-1', 'user-rule-1');
    engine.set('__hover-pin__', 'hover-rule');
    engine.set(`${AGENT_PREVIEW_KEY_PREFIX}p1:1`, 'agent-rule-2');

    expect(engine.serialize()).toBe(
      ['user-rule-1', 'hover-rule', 'agent-rule-1', 'agent-rule-2'].join('\n'),
    );
  });
});

describe('상태 규칙의 순서 (INT-20261225-011034)', () => {
  it('넣은 순서와 상관없이 기본·hover·focus·active 순이고 같은 상태는 나중 것이 뒤다', () => {
    const engine = createPreviewEngine({ doc: document });
    const states = ['active', 'hover', 'focus', 'default', 'hover', 'active'] as const;
    for (const [index, pseudoState] of states.entries()) {
      // 확정 전 규칙도 같은 규칙을 따른다.
      const changeId = index === 1 ? `__state__:${index}:hover` : `${index}`;
      engine.set(
        changeId,
        buildPreviewRule({ changeId, pseudoState, changes: [{ property: 'color', after: 'red' }] }),
      );
    }
    const order = Array.from(
      engine.serialize().matchAll(/^\[[^"]*"(?:__state__:)?(\d)/gm),
      (m) => m[1],
    );
    expect(order).toEqual(['3', '1', '4', '2', '0', '5']);
    engine.destroy();
  });
});
