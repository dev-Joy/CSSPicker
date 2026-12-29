import type { CssVariableEntry } from '@csspicker/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditItem } from '../lib/edit-store/types';
import { changesOf, cleanupPanel, setup } from './testing/state-panel';

// INT-20261225-011039 — 변수 이름으로 말한 색을 패널에서 화면과 전송 값까지 확인한다.

const variablesOf = (values: Readonly<Record<string, string>>): readonly CssVariableEntry[] =>
  Object.entries(values).map(([name, value]) => ({ name, value, scope: 'root' }));

const VARIABLES = variablesOf({
  '--primary': 'rgb(1, 2, 3)',
  '--secondary': '221 83% 53%',
  '--radius': '8px',
});
const BOTH = variablesOf({ '--primary': 'rgb(1, 2, 3)', '--color-primary': 'rgb(4, 5, 6)' });
const PRIMARY = 'var(--primary)';
const RGB = 'rgb(1, 2, 3)';
const NOT_COLOR = '색이 아닌 변수예요';

type Panel = Awaited<ReturnType<typeof setup>>;

const backgroundOf = (element: HTMLElement): string =>
  element.style.getPropertyValue('background-color');
const tokensOf = (item: EditItem | undefined): Record<string, string | undefined> =>
  Object.fromEntries(
    (item?.changes ?? []).map(({ property, afterTokenValue }) => [property, afterTokenValue]),
  );
const start = (cssVariables = VARIABLES, options: Parameters<typeof setup>[0] = {}) =>
  setup({ ...options, cssVariables });

beforeEach(() => {
  // happy-dom 은 모든 값을 색이라고 답한다.
  vi.stubGlobal('CSS', {
    escape: CSS.escape,
    supports: (property: string, value: string) =>
      property !== 'color' || !/^\d+px$|gradient/.test(value),
  });
});
afterEach(cleanupPanel);

describe('변수 이름으로 색 요청 (INT-20261225-011039)', () => {
  it('미리보고 확정하면 변수 이름과 화면의 색을 함께 보낸다 (AC-2·AC-11)', async () => {
    const panel = await start();
    await panel.preview('배경 메인 색으로');
    expect(backgroundOf(panel.one)).toBe(PRIMARY);
    await panel.click('확정');
    await panel.sendAll();
    const [sent] = panel.sent;
    expect(sent !== undefined && 'changes' in sent ? sent.changes : null).toEqual([
      expect.objectContaining({
        property: 'background-color',
        after: PRIMARY,
        afterTokenValue: RGB,
      }),
    ]);
  });

  it('숫자만 담긴 HSL 변수는 hsl() 로 감싸 보이고 저장한다', async () => {
    const panel = await start();
    await panel.preview('배경 보조 색으로');
    expect(backgroundOf(panel.one)).toBe('hsl(var(--secondary))');
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toEqual({ 'background-color': 'hsl(var(--secondary))' });
    expect(tokensOf(panel.items()[0])).toEqual({ 'background-color': 'hsl(221 83% 53%)' });
  });

  it('상태에 쓴 변수도 색과 함께 저장한다', async () => {
    const panel = await start();
    await panel.confirm('배경 파란색, 마우스 올리면 메인 색으로');
    expect(panel.byState()).toEqual({
      default: { 'background-color': 'blue' },
      hover: { 'background-color': PRIMARY },
    });
    expect(panel.items().map(tokensOf)).toEqual([
      { 'background-color': undefined },
      { 'background-color': RGB },
    ]);
  });

  it.each([
    ['배경 메인 색으로', PRIMARY],
    ['배경 보조 색으로', 'hsl(var(--secondary))'],
  ])('화면 크기 요청에는 확인한 값만 담는다: %s', async (input, value) => {
    const panel = await start();
    await panel.confirm(`모바일에서는 ${input}`);
    expect(panel.items()[0]?.structuredRequests?.[0]?.declarations).toEqual([
      { property: 'background-color', value },
    ]);
    expect(backgroundOf(panel.one)).toBe('');
  });

  it.each([
    ['배경 radius로', 0],
    ['마우스 올리면 배경 radius로', 0],
    ['모바일에서는 배경 radius로', 0],
    ['배경 radius로, 글자 흰색', 1],
    ['모바일에서는 배경 radius로, 글자 흰색', 0],
  ])('색이 아닌 변수는 적용하지 않고 알린다 (AC-10): %s', async (input, count) => {
    const panel = await start();
    await panel.preview(input);
    expect(panel.status()).toContain(NOT_COLOR);
    expect(panel.status()).not.toContain('테두리가 없는');
    expect(backgroundOf(panel.one)).toBe('');
    await panel.click('확정');
    expect(panel.items()[0]?.changes ?? []).toHaveLength(count);
    expect(JSON.stringify(panel.items()[0]?.structuredRequests ?? [])).not.toContain('radius)');
  });

  it('그라데이션이 담긴 변수는 적용하지 않고 알린다 (AC-16)', async () => {
    const panel = await start(variablesOf({ '--primary': 'linear-gradient(red, blue)' }));
    await panel.preview('배경 메인 색으로');
    expect(panel.status()).toContain(NOT_COLOR);
    expect(backgroundOf(panel.one)).toBe('');
    await panel.click('확정');
    expect(panel.items()[0]?.changes).toEqual([]);
  });

  it('목록에는 있지만 요소에 정의가 없으면 못 찾았다고 알린다', async () => {
    const panel = await start();
    panel.one.style.removeProperty('--primary');
    await panel.preview('배경 메인 색으로');
    expect(panel.status()).toContain('맞는 변수를 찾지 못했어요');
    expect(backgroundOf(panel.one)).toBe('');
  });

  it('못 찾은 이름은 AI 로 넘기지 않고 실패 기록에도 남기지 않는다 (AC-6)', async () => {
    const panel = await start(VARIABLES, { collectsUnparsed: true });
    await panel.preview('배경 브랜드 색으로');
    expect(panel.status()).toContain('브랜드 색에 맞는 변수를 찾지 못했어요');
    expect(panel.requests).not.toContain('/style-previews/config');
    await panel.preview('배경 메인 색으로');
    await panel.preview('배경 radius로');
    expect(panel.unparsed).toEqual([]);
  });

  it('AI 에는 변수 대신 화면의 색을 보낸다 (AC-13)', async () => {
    const panel = await start(VARIABLES, {
      aiPatches: [
        {
          target: 'self',
          declarations: [
            { property: 'opacity', value: '0.5' },
            { property: 'color', value: 'var(--primary)' },
          ],
        },
      ],
    });
    await panel.preview('배경 메인 색으로, 뭔가 멋지게');
    const button = Array.from(document.querySelectorAll('button')).find((entry) =>
      /^AI/.test(entry.textContent ?? ''),
    );
    await panel.click(button?.getAttribute('aria-label') ?? button?.textContent?.trim() ?? '');
    expect(panel.generated).toHaveLength(1);
    expect(panel.generated[0]).toMatchObject({
      appliedDeclarations: [{ property: 'background-color', value: RGB }],
    });
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toEqual({ opacity: '0.5', 'background-color': PRIMARY });
    expect(tokensOf(panel.items()[0])).toMatchObject({ 'background-color': RGB });
  });
});

describe('변수 고르기 (INT-20261225-011039 FR-3)', () => {
  it('속성을 고르기 전에는 적용하지 않는다 (AC-1)', async () => {
    const panel = await start();
    await panel.preview('메인 색으로');
    expect(backgroundOf(panel.one)).toBe('');
    await panel.click('글자색 --primary');
    expect(panel.one.style.getPropertyValue('color')).toBe(PRIMARY);
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toEqual({ color: PRIMARY });
    expect(tokensOf(panel.items()[0])).toEqual({ color: RGB });
  });

  it('닫으면 문장은 두고 버튼만 숨기며, 다시 실행하면 또 묻는다 (AC-5)', async () => {
    const panel = await start(BOTH);
    await panel.preview('배경 메인 색으로');
    expect(panel.find('배경색 --color-primary')).toBeDefined();
    await panel.click('닫기');
    expect(panel.find('배경색 --primary')).toBeUndefined();
    expect(panel.textarea().value).toBe('배경 메인 색으로');
    expect(backgroundOf(panel.one)).toBe('');
    expect(panel.items()[0]?.changes).toEqual([]);
    await panel.click('미리보기 적용');
    expect(panel.find('배경색 --primary')).toBeDefined();
  });

  it('닫아도 함께 말한 다른 값은 남는다', async () => {
    const panel = await start(BOTH);
    await panel.preview('배경 메인 색으로, 글자 흰색');
    await panel.click('닫기');
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toEqual({ color: 'white' });
  });

  it('한 말의 두 고르기는 따로 답한다', async () => {
    const panel = await start(BOTH);
    await panel.preview('배경이랑 글자 둘 다 메인 색으로');
    await panel.click('배경색 --primary');
    await panel.click('글자색 --color-primary');
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toEqual({
      'background-color': PRIMARY,
      color: 'var(--color-primary)',
    });
  });
});

describe('고르기 견본과 요소의 색 (INT-20261225-011039 FR-3·FR-6)', () => {
  const swatchOf = (panel: Panel, name: string): string | undefined =>
    panel.find(name)?.querySelector('span')?.style.backgroundColor;

  it.each([
    ['메인 색으로', '배경색 --primary'],
    ['배경 메인 색으로', '배경색 --primary'],
    ['배경 메인 색으로, 글자 흰색', '배경색 --primary'],
    ['마우스 올리면 배경 메인 색으로', '배경색 --primary'],
  ])('견본은 모은 값이 아니라 요소에서 지금 계산한 색이다: %s', async (input, name) => {
    const panel = await start(BOTH);
    panel.one.style.setProperty('--primary', 'rgb(9, 9, 9)');
    const before = panel.one.outerHTML;
    await panel.preview(input);
    expect(swatchOf(panel, name)).toBe('rgb(9, 9, 9)');
    expect(swatchOf(panel, '배경색 --color-primary')).toBe('rgb(4, 5, 6)');
    expect(backgroundOf(panel.one)).toBe('');
    if (!input.includes('흰색')) {
      expect(panel.one.outerHTML).toBe(before);
    }
  });

  it('고르기만 있는 문장은 앞 미리보기를 걷고 저장할 것이 없다', async () => {
    const panel = await start(BOTH);
    await panel.preview('배경 파란색');
    await panel.preview('배경 메인 색으로');
    expect(backgroundOf(panel.one)).toBe('');
    await panel.click('확정');
    expect(panel.items()[0]?.changes).toEqual([]);
  });

  it('색이 아니거나 요소에 없는 변수에는 견본이 없다', async () => {
    const panel = await start(BOTH);
    panel.one.style.setProperty('--primary', '8px');
    panel.one.style.removeProperty('--color-primary');
    await panel.preview('배경 메인 색으로');
    expect(panel.find('배경색 --primary')).toBeDefined();
    expect(swatchOf(panel, '배경색 --primary')).toBeUndefined();
    expect(swatchOf(panel, '배경색 --color-primary')).toBeUndefined();
  });

  it('테마를 따르는 변수도 요소에서 계산한 색으로 AI 에 보내고 저장한다 (AC-13)', async () => {
    const panel = await start(variablesOf({ '--primary': 'light-dark(white, black)' }), {
      aiPatches: [{ target: 'self', declarations: [{ property: 'opacity', value: '0.5' }] }],
    });
    const host = document.querySelector('[data-cp-overlay]');
    const before = host?.shadowRoot?.childElementCount;
    // happy-dom 은 light-dark() 를 계산하지 못한다.
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
      element.getRootNode() === host?.shadowRoot
        ? ({ getPropertyValue: () => RGB } as unknown as CSSStyleDeclaration)
        : real(element),
    );
    await panel.preview('배경 메인 색으로, 뭔가 멋지게');
    const button = Array.from(document.querySelectorAll('button')).find((entry) =>
      /^AI/.test(entry.textContent ?? ''),
    );
    await panel.click(button?.getAttribute('aria-label') ?? button?.textContent?.trim() ?? '');
    expect(panel.generated[0]).toMatchObject({
      appliedDeclarations: [{ property: 'background-color', value: RGB }],
    });
    await panel.click('확정');
    vi.restoreAllMocks();
    expect(before).toBeGreaterThan(0);
    expect(host?.shadowRoot?.childElementCount).toBe(before);
    expect(tokensOf(panel.items()[0])).toMatchObject({ 'background-color': RGB });
  });

  it('미리보기를 꺼 둔 저장 배치값의 변수는 AI 에 보내지 않는다 (AC-13)', async () => {
    const panel = await start(VARIABLES, { aiPatches: [] });
    panel.one.parentElement?.style.setProperty('display', 'flex');
    const { act } = await import('react');
    await act(async () => {
      const id = panel.items()[0]?.changeId ?? '';
      panel.store().updateDraft(id, { edits: { 'margin-top': 'var(--radius)' } });
      panel.store().togglePreview(id, false);
    });
    await panel.preview('이것만 오른쪽, 뭔가 멋지게');
    const button = Array.from(document.querySelectorAll('button')).find((entry) =>
      /^AI/.test(entry.textContent ?? ''),
    );
    await panel.click(button?.getAttribute('aria-label') ?? button?.textContent?.trim() ?? '');
    expect(panel.generated).toHaveLength(1);
    expect(JSON.stringify(panel.generated[0])).toContain('margin-left');
    expect(JSON.stringify(panel.generated[0])).not.toContain('var(');
  });
});

describe('변수 색을 쓴 뒤의 동작 (INT-20261225-011039)', () => {
  const byStore =
    (patch: Parameters<ReturnType<Panel['store']>['updateDraft']>[1]) => async (panel: Panel) => {
      const { act } = await import('react');
      await act(async () => panel.store().updateDraft(panel.items()[0]?.changeId ?? '', patch));
    };
  const confirm = (panel: Panel) => panel.click('확정');

  it.each<
    readonly [
      name: string,
      input: string,
      steps: readonly ((panel: Panel) => Promise<unknown>)[],
      changes: Readonly<Record<string, string>>,
      token: string | undefined,
    ]
  >([
    [
      '이어받기는 다른 말만 바꾼다',
      '배경 메인 색으로, 글자 크게',
      [(panel) => panel.preview('글자 더 크게'), confirm],
      { 'background-color': PRIMARY, 'font-size': '1.375em' },
      RGB,
    ],
    [
      '색은 이어서 키우지 않고 그대로 둔다',
      '배경 메인 색으로',
      [(panel) => panel.preview('조금 더'), confirm],
      { 'background-color': PRIMARY },
      RGB,
    ],
    [
      '되돌리면 앞 변수로 돌아온다',
      '배경 메인 색으로',
      [(panel) => panel.preview('배경 파란색'), (panel) => panel.preview('되돌려줘'), confirm],
      { 'background-color': PRIMARY },
      RGB,
    ],
    [
      '확정한 뒤 다른 값을 확정해도 남는다',
      '배경 메인 색으로',
      [confirm, (panel) => panel.confirm('글자 흰색')],
      { 'background-color': PRIMARY, color: 'white' },
      RGB,
    ],
    [
      '확정한 뒤 이어받아도 컨트롤로 바꾼 것으로 보지 않는다',
      '배경 보조 색으로, 글자 크게',
      [confirm, (panel) => panel.confirm('글자 더 크게')],
      { 'background-color': 'hsl(var(--secondary))', 'font-size': '1.375em' },
      'hsl(221 83% 53%)',
    ],
    [
      '다른 변수로 다시 확정하면 새 색이 된다',
      '배경 메인 색으로',
      [confirm, (panel) => panel.confirm('배경 보조 색으로')],
      { 'background-color': 'hsl(var(--secondary))' },
      'hsl(221 83% 53%)',
    ],
    [
      '컨트롤로 색을 바꾸면 계산한 색도 빠진다',
      '배경 메인 색으로',
      [confirm, byStore({ edits: { 'background-color': 'red' } })],
      { 'background-color': 'red' },
      undefined,
    ],
    [
      '다른 컨트롤을 바꾸면 변수는 그대로다',
      '배경 메인 색으로',
      [confirm, byStore({ edits: { width: '10px' } })],
      { 'background-color': PRIMARY, width: '10px' },
      RGB,
    ],
    [
      '미리본 뒤 항목 상태를 바꿔도 다시 읽는다',
      '배경 메인 색으로',
      [(panel) => panel.setState('hover'), confirm],
      { 'background-color': PRIMARY },
      RGB,
    ],
  ])('%s', async (_name, input, steps, changes, token) => {
    const panel = await start();
    await panel.preview(input);
    for (const step of steps) {
      await step(panel);
    }
    const [item] = panel.items();
    expect(changesOf(item)).toEqual(changes);
    expect(tokensOf(item)['background-color']).toBe(token);
  });

  it('이름을 고른 뒤 이어받아도 고른 변수가 남는다', async () => {
    const panel = await start(BOTH);
    await panel.preview('배경 메인 색으로, 글자 크게');
    await panel.click('배경색 --color-primary');
    await panel.preview('글자 더 크게');
    expect(panel.textarea().value).toContain('background-color: var(--color-primary)');
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toMatchObject({
      'background-color': 'var(--color-primary)',
    });
    expect(tokensOf(panel.items()[0])['background-color']).toBe('rgb(4, 5, 6)');
  });

  it.each([
    ['방금 거 말고 배경 메인 색으로', '배경색 --primary'],
    ['방금 거 말고 메인 색으로', '배경색 --primary'],
    ['방금 거 말고 가운데로', '가로 가운데'],
  ])('%s: 고르기 전에는 버튼을 보이고 적용했다고 알리지 않는다', async (input, name) => {
    const panel = await start(BOTH);
    panel.one.parentElement?.style.setProperty('display', 'flex');
    await panel.preview('배경 파란색');
    await panel.preview(input);
    expect(panel.find(name)).toBeDefined();
    expect(panel.status()).not.toContain('이어서 적용했어요');
    expect(backgroundOf(panel.one)).toBe('');
    await panel.click(name);
    expect(panel.one.parentElement?.outerHTML).toMatch(/var\(--primary\) !important|center/);
  });

  it('고르기만 열려 있어도 남은 말은 AI 로 이어 가고 고른 값과 함께 저장한다', async () => {
    const panel = await start(BOTH, {
      aiPatches: [{ target: 'self', declarations: [{ property: 'opacity', value: '0.5' }] }],
    });
    await panel.preview('배경 메인 색으로, 뭔가 멋지게');
    const button = Array.from(document.querySelectorAll('button')).find((entry) =>
      /^AI/.test(entry.textContent ?? ''),
    );
    await panel.click(button?.getAttribute('aria-label') ?? button?.textContent?.trim() ?? '');
    expect(panel.one.style.opacity).toBe('0.5');
    await panel.click('배경색 --primary');
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toEqual({ opacity: '0.5', 'background-color': PRIMARY });
  });

  it('사진 맞춤을 고르기 전에도 버튼을 남긴다', async () => {
    const panel = await start(BOTH);
    const image = document.createElement('img');
    image.setAttribute('data-cp-mount', 'i-one');
    panel.one.replaceWith(image);
    await panel.preview('배경 파란색');
    await panel.preview('방금 거 말고 사진 비율 유지');
    expect(panel.find('꽉 채우기(일부 잘림)')).toBeDefined();
    expect(panel.status()).not.toContain('이어서 적용했어요');
  });

  it('다른 요소를 고르면 그 요소의 색을 쓴다', async () => {
    const panel = await start();
    await panel.confirm('배경 메인 색으로');
    await panel.pick('two');
    const two = panel.page.querySelector<HTMLElement>('[data-cp-mount="i-two"]');
    two?.style.setProperty('--primary', 'rgb(9, 9, 9)');
    await panel.confirm('배경 메인 색으로');
    expect(panel.items().map((item) => tokensOf(item)['background-color'])).toEqual([
      RGB,
      'rgb(9, 9, 9)',
    ]);
  });
});
