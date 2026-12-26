import { AGENT_PREVIEW_KEY_PREFIX } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { HOVER_PIN_KEY, createPreviewController, type PreviewContext } from './controller';
import { createPreviewEngine, type PreviewEngine } from './engine';
import { FORCE_HOVER_ATTR, PREVIEW_ATTR, buildPreviewRule } from './rule';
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
    const ruleC1 = buildPreviewRule({
      changeId: 'c1',
      changes: [{ property: 'color', after: 'red' }],
      pseudoState: 'hover',
    });
    const ruleC2 = buildPreviewRule({
      changeId: 'c2',
      changes: [{ property: 'padding', after: '4px' }],
    });
    harness.controller.set({ changeId: 'c1', cssRule: ruleC1, targets: { scope: 'instance' } });
    harness.controller.set({ changeId: 'c2', cssRule: ruleC2, targets: { scope: 'instance' } });

    harness.controller.rekey('c1', 'server-1');
    expect(harness.engine.entries().map((entry) => entry.changeId)).toEqual(['server-1', 'c2']);
    expect(element.getAttribute('data-cp-preview')).toBe('server-1 c2');
    expect(hasPreviewMark(document, 'server-1')).toBe(true);

    // 규칙 문자열의 실제 셀렉터도 새 changeId 로 치환되어야 DOM 마크와 일치한다(FR-06).
    const serialized = harness.engine.serialize();
    expect(serialized).toContain(`[${PREVIEW_ATTR}~="server-1"]:hover`);
    expect(serialized).toContain(`[${PREVIEW_ATTR}~="server-1"][${FORCE_HOVER_ATTR}="true"]`);
    expect(serialized).not.toContain(`[${PREVIEW_ATTR}~="c1"]`);
    expect(serialized).toContain(`[${PREVIEW_ATTR}~="c2"]`);

    harness.controller.resetTab(['server-1']);
    expect(harness.engine.entries().map((entry) => entry.changeId)).toEqual(['c2']);
    expect(hasPreviewMark(document, 'server-1')).toBe(false);

    harness.controller.resetTab(['c2']);
    expect(harness.engine.serialize()).toBe('');
  });

  it('keeps two drafts independently previewable after a second pick (FR-08)', () => {
    const first = mount('i-a');
    const second = mount('i-b');
    const harness = createHarness({ mountTokens: ['i-a'] });
    const firstRule = buildPreviewRule({
      changeId: 'first',
      changes: [{ property: 'color', after: 'red' }],
    });
    const secondRule = buildPreviewRule({
      changeId: 'second',
      changes: [{ property: 'padding', after: '4px' }],
    });

    expect(
      harness.controller.set({
        changeId: 'first',
        cssRule: firstRule,
        targets: { scope: 'instance' },
      }),
    ).toEqual({ marked: 1, detached: false });
    expect(
      harness.controller.set({
        changeId: 'second',
        cssRule: secondRule,
        targets: { scope: 'instance', mountTokens: ['i-b'] },
      }),
    ).toEqual({ marked: 1, detached: false });

    // 두 번째 Pick 이후 첫 초안을 다시 PREVIEW_SET 해도 첫 요소에 그대로 매칭된다.
    expect(
      harness.controller.set({
        changeId: 'first',
        cssRule: firstRule,
        targets: { scope: 'instance' },
      }),
    ).toEqual({ marked: 1, detached: false });

    expect(first.getAttribute('data-cp-preview')).toContain('first');
    expect(second.getAttribute('data-cp-preview')).toBe('second');
    const serialized = harness.engine.serialize();
    expect(serialized).toContain(`[${PREVIEW_ATTR}~="first"]`);
    expect(serialized).toContain(`[${PREVIEW_ATTR}~="second"]`);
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

  it('applies and clears agent previews while isolating user drafts and hover-pin (FR-03)', () => {
    const el = mount('i-a');
    el.className = 'card';
    const harness = createHarness({ mountTokens: ['i-a'] });

    harness.controller.set({
      changeId: 'draft-1',
      cssRule: `[${PREVIEW_ATTR}~="draft-1"] { color: blue !important; }`,
      targets: { scope: 'instance' },
    });
    harness.controller.setHoverPinRule('hover-pin-rule');

    const result = harness.controller.applyAgentPreview({
      previewId: 'prev-1',
      variantId: 'v1',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          declarations: [{ property: 'box-shadow', value: '0 2px 6px rgba(0,0,0,0.1)' }],
        },
        {
          target: { kind: 'selector', cssSelector: '.missing' },
          declarations: [{ property: 'color', value: 'red' }],
        },
      ],
    });

    expect(result).toEqual({
      matchedCount: 1,
      unmatchedTargets: ['.missing'],
      truncatedCount: 0,
    });
    const agentKey = `${AGENT_PREVIEW_KEY_PREFIX}prev-1:0`;
    expect(harness.engine.has(agentKey)).toBe(true);
    expect(hasPreviewMark(document, agentKey)).toBe(true);

    // 사용자 clear() 및 remove() 는 에이전트 프리뷰를 보존한다.
    harness.controller.remove(agentKey);
    expect(harness.engine.has(agentKey)).toBe(true);
    harness.controller.clear();
    expect(harness.engine.has('draft-1')).toBe(false);
    expect(hasPreviewMark(document, 'draft-1')).toBe(false);
    expect(harness.engine.has(agentKey)).toBe(true);
    expect(hasPreviewMark(document, agentKey)).toBe(true);
    expect(harness.engine.has(HOVER_PIN_KEY)).toBe(true);

    // 사용자 draft 를 다시 추가한 뒤 clearAgentPreview() 호출 시 사용자 draft·hover-pin 은 보존된다.
    harness.controller.set({
      changeId: 'draft-2',
      cssRule: `[${PREVIEW_ATTR}~="draft-2"] { color: green !important; }`,
      targets: { scope: 'instance' },
    });
    harness.controller.clearAgentPreview('prev-1');
    expect(harness.engine.has(agentKey)).toBe(false);
    expect(hasPreviewMark(document, agentKey)).toBe(false);
    expect(harness.engine.has('draft-2')).toBe(true);
    expect(hasPreviewMark(document, 'draft-2')).toBe(true);
    expect(harness.engine.has(HOVER_PIN_KEY)).toBe(true);
  });
});

describe('부모 규칙 (INT-20261225-011031 FR-13)', () => {
  const PARENT_RULE = '[data-cp-preview~="c1::parent"] { gap: 10px !important; }';
  const setup = () => {
    const box = document.createElement('section');
    document.body.append(box);
    box.append(mount('i-a'), mount('i-a'));
    const harness = createHarness();
    const set = (parentCssRule?: string) =>
      harness.controller.set({
        changeId: 'c1',
        cssRule: '',
        targets: { scope: 'instance', mountTokens: ['i-a'] },
        ...(parentCssRule === undefined ? {} : { parentCssRule }),
      });
    return { box, set, ...harness };
  };

  it('marks the parent once and follows toggle, rekey and remove', () => {
    const { box, set, controller, engine } = setup();
    expect(set(PARENT_RULE)).toEqual({ marked: 2, detached: false });
    expect(box.getAttribute(PREVIEW_ATTR)).toBe('c1::parent');
    expect(engine.serialize()).toBe(PARENT_RULE);
    controller.toggle('c1', false);
    expect(engine.serialize()).toBe('');
    controller.rekey('c1', 'server-1');
    expect(box.getAttribute(PREVIEW_ATTR)).toBe('server-1::parent');
    controller.toggle('server-1', true);
    expect(engine.serialize()).toBe(PARENT_RULE.replace('c1', 'server-1'));
    controller.remove('server-1');
    expect(engine.serialize()).toBe('');
    expect(hasPreviewMark(document, 'server-1::parent')).toBe(false);
  });

  it('drops the parent rule when it is no longer sent, on reset and on clear', () => {
    const { set, controller, engine } = setup();
    const isClean = () => engine.serialize() === '' && !hasPreviewMark(document, 'c1::parent');
    set(PARENT_RULE);
    set();
    expect(isClean()).toBe(true);
    set(PARENT_RULE);
    controller.resetTab(['c1']);
    expect(isClean()).toBe(true);
    set(PARENT_RULE);
    controller.clear();
    expect(isClean()).toBe(true);
  });

  it('never marks body', () => {
    mount('i-a');
    const { engine, controller } = createHarness();
    controller.set({
      changeId: 'c1',
      cssRule: '',
      targets: { scope: 'instance', mountTokens: ['i-a'] },
      parentCssRule: PARENT_RULE,
    });
    expect(document.body.hasAttribute(PREVIEW_ATTR)).toBe(false);
    expect(engine.has('c1::parent')).toBe(true);
  });
});
