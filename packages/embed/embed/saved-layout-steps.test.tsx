import { afterEach, describe, expect, it } from 'vitest';
import { RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import { collectDocumentTarget } from '../lib/document-target/collect-document-target';
import type { EditItem } from '../lib/edit-store/types';
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { testReactTarget, testStyleContext } from '../lib/testing/edit-item';
import { cleanupPanel, settle, setup } from './testing/state-panel';

// INT-20261225-011034 FR-13·AC-25 — 다른 항목에 저장한 배치까지 반영해 조건부 배치를 계산하는지 본다.

afterEach(cleanupPanel);

type Panel = Awaited<ReturnType<typeof setup>>;
type Target = 'parent' | 'inside';

const LATER = '480px 이하에서는 가로 가운데 맞춰줘';
const ALIGN = [{ property: 'align-items', value: 'center' }];
const JUSTIFY = [{ property: 'justify-content', value: 'center' }];

const parentOf = (panel: Panel): HTMLElement => panel.one.parentElement as HTMLElement;
const setupRow = async (target: Target = 'parent'): Promise<Panel> => {
  const panel = await setup();
  parentOf(panel).style.display = 'flex';
  if (target === 'inside') {
    panel.one.innerHTML = '<i></i><i></i>';
    panel.one.style.display = 'flex';
  }
  return panel;
};
const confirm = async (panel: Panel, text: string, target: Target = 'parent'): Promise<void> => {
  await panel.preview(text);
  if (target === 'inside') {
    await panel.click('이 요소 안쪽');
  }
  await panel.click('확정');
};
const newest = (panel: Panel): EditItem | undefined => panel.items().at(-1);
const lastRequest = (item: EditItem | undefined) => {
  const request = item?.structuredRequests?.at(-1);
  return { target: request?.target ?? 'self', declarations: request?.declarations };
};
const idAt = (panel: Panel, at = 0): string => panel.items()[at]?.changeId ?? '';
const hide = (panel: Panel, at = 0): Promise<void> =>
  settle(() => panel.store().togglePreview(idAt(panel, at), false));
const report = (panel: Panel, status: 'applied' | 'skipped'): Promise<void> =>
  settle(() => {
    const id = panel.items()[0]?.serverId ?? '';
    panel.store().dispatch({
      type: 'ws/event',
      event:
        status === 'applied'
          ? { type: 'change:applied', payload: { ids: [id] } }
          : { type: 'change:skipped', payload: { items: [{ id, reason: '건너뜀' }] } },
    });
  });

/** 앞 문장을 확정한 뒤, 뒤 문장을 적기 직전까지의 상태를 만든다. */
const RELATIONS: Readonly<Record<string, (panel: Panel) => Promise<void>>> = {
  '같은 초안': async () => undefined,
  '다른 초안': (panel) => panel.pick('one'),
  전송됨: async (panel) => {
    await panel.sendAll();
    expect(panel.items()[0]?.status).toBe('pending');
    await panel.pick('one');
  },
  '전송 뒤 미리보기 끔': async (panel) => {
    await panel.sendAll();
    await hide(panel);
    expect(panel.items()[0]).toMatchObject({ status: 'pending', previewEnabled: false });
    await panel.pick('one');
  },
  삭제됨: async (panel) => {
    await panel.pick('one');
    await settle(() => panel.store().removeItem(idAt(panel)));
    expect(panel.items()).toHaveLength(1);
  },
  '적용 완료': async (panel) => {
    await panel.sendAll();
    await report(panel, 'applied');
    expect(panel.items()[0]?.status).toBe('applied');
    await panel.pick('one');
  },
  건너뜀: async (panel) => {
    await panel.sendAll();
    await report(panel, 'skipped');
    expect(panel.items()[0]?.status).toBe('skipped');
    await panel.pick('one');
  },
};
const EARLIER = {
  '조건 없음': '세로로 나란히',
  '같은 조건': '480px 이하에서는 세로로',
  '더 넓음': '768px 이하에서는 세로로',
  '더 좁음': '320px 이하에서는 세로로',
  '겹치지 않음': '1024px 이상에서는 세로로',
} as const;
const TARGETS = { 부모: 'parent', 안쪽: 'inside' } as const;

const spokenAtOnce = new Map<string, ReturnType<typeof lastRequest>>();
/** 한 문장으로 확정했을 때의 마지막 요청. */
const atOnce = async (text: string, target: Target): Promise<ReturnType<typeof lastRequest>> => {
  const key = `${target} ${text}`;
  const known = spokenAtOnce.get(key);
  if (known !== undefined) {
    return known;
  }
  const panel = await setupRow(target);
  await confirm(panel, text, target);
  const request = lastRequest(newest(panel));
  cleanupPanel();
  expect(request.declarations).toBeDefined();
  spokenAtOnce.set(key, request);
  return request;
};

describe('나눠 적은 배치는 한 문장으로 적은 것과 같다', () => {
  it.each([
    ['조건 없음', ALIGN],
    ['같은 조건', ALIGN],
    ['더 넓음', ALIGN],
    ['더 좁음', JUSTIFY],
    ['겹치지 않음', JUSTIFY],
  ] as const)('한 문장의 기준값: %s', async (kind, declarations) => {
    expect(await atOnce(`${EARLIER[kind]}, ${LATER}`, 'parent')).toEqual({
      target: 'parent',
      declarations,
    });
  });

  const cases = Object.keys(RELATIONS).flatMap((relation) =>
    (Object.keys(EARLIER) as (keyof typeof EARLIER)[]).flatMap((kind) =>
      (Object.keys(TARGETS) as (keyof typeof TARGETS)[]).map(
        (where) => [relation, kind, where] as const,
      ),
    ),
  );
  it.each(cases)('%s / %s / %s', async (relation, kind, where) => {
    const target = TARGETS[where];
    const isGone =
      ['삭제됨', '건너뜀', '적용 완료'].includes(relation) ||
      // 문장을 고치면 앞 요청이 지워진다(FR-19).
      (relation === '같은 초안' && kind !== '조건 없음');
    const expected = await atOnce(isGone ? LATER : `${EARLIER[kind]}, ${LATER}`, target);
    const panel = await setupRow(target);
    await confirm(panel, EARLIER[kind], target);
    await RELATIONS[relation]?.(panel);
    await confirm(panel, LATER, target);
    expect(newest(panel)?.structuredRequests).toHaveLength(1);
    expect(lastRequest(newest(panel))).toEqual(expected);
  });

  it('적용이 끝나 페이지가 바뀌었으면 그 배치를 기준으로 한다', async () => {
    const panel = await setupRow();
    await confirm(panel, EARLIER['조건 없음']);
    await RELATIONS['적용 완료']?.(panel);
    parentOf(panel).style.flexDirection = 'column';
    await confirm(panel, LATER);
    expect(lastRequest(newest(panel)).declarations).toEqual(ALIGN);
  });
});

describe('저장한 배치를 모으는 범위와 순서', () => {
  it('배치가 없던 부모에 화면 크기 배치를 보낸 뒤에도 방향을 먼저 고르라고 하지 않는다', async () => {
    const panel = await setup();
    await confirm(panel, '모바일에서는 세로로');
    await panel.sendAll();
    await panel.pick('one');
    await panel.preview('모바일에서는 가로 가운데 맞춰줘');
    expect(panel.status()).not.toContain('먼저 가로 또는 세로를 고르세요');
    await panel.click('확정');
    expect(lastRequest(newest(panel))).toEqual({ target: 'parent', declarations: ALIGN });
  });

  it('형제 요소에서 저장한 부모 배치를 본다', async () => {
    const panel = await setupRow();
    await panel.pick('two');
    await confirm(panel, '480px 이하에서는 세로로');
    await panel.pick('one');
    await confirm(panel, LATER);
    expect(lastRequest(newest(panel)).declarations).toEqual(ALIGN);
  });

  it('부모를 직접 골라 안쪽으로 저장한 배치를 본다', async () => {
    const panel = await setupRow();
    await panel.pick('box');
    await panel.preview('세로로 나란히');
    await panel.click('확정');
    expect(newest(panel)?.changes.map(({ property }) => property)).toContain('flex-direction');
    await hide(panel, panel.items().length - 1);
    await panel.pick('one');
    await confirm(panel, LATER);
    expect(lastRequest(newest(panel))).toEqual({ target: 'parent', declarations: ALIGN });
  });

  it('먼저 만든 꺼진 배치가 나중에 만든 켜진 배치를 이기지 않는다', async () => {
    const panel = await setup();
    await confirm(panel, '가로로 나란히');
    await hide(panel);
    await panel.pick('one');
    await confirm(panel, '세로로 나란히');
    expect(
      panel.items().map((item) => [item.previewEnabled, item.parentChange?.changes.length]),
    ).toEqual([
      [false, expect.any(Number)],
      [true, expect.any(Number)],
    ]);
    await panel.pick('one');
    await confirm(panel, LATER);
    expect(lastRequest(newest(panel)).declarations).toEqual(ALIGN);
  });

  it.each([
    ['나중에 만든 항목의 배치도 본다', LATER, ALIGN],
    ['지금 문장이 나중에 만든 항목을 이긴다', `480px 이하에서는 가로로, ${LATER}`, JUSTIFY],
  ])('먼저 만든 초안에서 확정: %s', async (_name, text, declarations) => {
    const panel = await setupRow();
    await confirm(panel, '480px 이하에서는 세로로');
    const [first] = panel.items();
    if (first === undefined) {
      throw new Error('item not found');
    }
    await settle(() =>
      panel.store().dispatch({ type: 'draft/add', item: { ...first, changeId: 'later' } }),
    );
    await confirm(panel, text);
    expect(lastRequest(panel.items()[0]).declarations).toEqual(declarations);
  });

  it('hover 항목에 저장한 안쪽 배치는 보지 않는다', async () => {
    const panel = await setupRow('inside');
    const id = idAt(panel);
    await settle(() =>
      panel
        .store()
        .updateDraft(id, { edits: { 'flex-direction': 'column' }, pseudoState: 'hover' }),
    );
    expect(panel.items()[0]?.changes).toHaveLength(1);
    await hide(panel);
    await panel.pick('one');
    await confirm(panel, LATER, 'inside');
    expect(lastRequest(newest(panel))).toEqual({ target: 'self', declarations: JUSTIFY });
  });

  it('계산해도 페이지를 바꾸지 않고 앞 항목의 값을 저장하지 않는다', async () => {
    const panel = await setupRow();
    await confirm(panel, '세로로 나란히');
    await panel.sendAll();
    await hide(panel);
    await panel.pick('one');
    const before = panel.page.innerHTML;
    await panel.preview(LATER);
    expect(panel.page.innerHTML).toBe(before);
    await panel.click('확정');
    expect(panel.page.innerHTML).toBe(before);
    expect(newest(panel)?.changes).toEqual([]);
    expect(newest(panel)?.parentChange).toBeUndefined();
    expect(newest(panel)?.structuredRequests?.map((entry) => entry.declarations)).toEqual([ALIGN]);
  });

  it('미리보기 중 앞 항목을 지우면 다시 계산한다', async () => {
    const panel = await setupRow();
    await confirm(panel, '480px 이하에서는 세로로');
    await panel.pick('one');
    await panel.preview(LATER);
    await settle(() => panel.store().removeItem(idAt(panel)));
    await panel.click('확정');
    expect(lastRequest(newest(panel)).declarations).toEqual(JUSTIFY);
  });
});

describe('직접 적은 CSS 의 배치', () => {
  const COLUMN = 'flex-direction: column;';
  const typeRaw = async (value: string): Promise<void> => {
    const input = document.querySelector<HTMLTextAreaElement>('#raw-css');
    expect(input).not.toBeNull();
    await settle(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
        input,
        value,
      );
      input?.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  /** 화면에 보이는 방향에 맞는 가로 가운데 정렬. */
  const shownAlign = (element: HTMLElement) =>
    getComputedStyle(element).flexDirection === 'column' ? ALIGN : JUSTIFY;

  const cases = ([true, false] as const).flatMap((isOn) =>
    (['같은 초안', '전송됨'] as const).flatMap((relation) =>
      (Object.keys(TARGETS) as (keyof typeof TARGETS)[]).map(
        (where) => [isOn ? '켜짐' : '꺼짐', relation, where, isOn] as const,
      ),
    ),
  );
  it.each(cases)('%s / %s / %s', async (_name, relation, where, isOn) => {
    const target = TARGETS[where];
    const panel = await setup();
    const element = target === 'inside' ? panel.one : parentOf(panel);
    if (target === 'inside') {
      panel.one.innerHTML = '<i></i><i></i>';
    }
    // 부모의 직접 CSS 는 부모를 골라 적는다. 같은 초안이면 전송하지 않은 채 다시 고른다.
    await confirm(panel, '가로로 나란히', target);
    if (target === 'parent') {
      await panel.pick('box');
    }
    await typeRaw(COLUMN);
    if (relation === '전송됨') {
      await panel.sendAll();
      expect(panel.items().map(({ status }) => status)).not.toContain('draft');
    }
    if (!isOn) {
      await hide(panel, panel.items().length - 1);
    }
    if (target === 'parent' || relation === '전송됨') {
      await panel.pick('one');
    }
    const shown = shownAlign(element);
    await confirm(panel, LATER, target);
    expect(lastRequest(newest(panel))).toEqual({
      target: target === 'inside' ? 'self' : 'parent',
      declarations: isOn ? ALIGN : JUSTIFY,
    });
    if (isOn) {
      expect(shown).toEqual(ALIGN);
    }
  });

  it.each([
    ['직접 CSS 뒤에 확정한 배치', ['raw', '가로로 나란히'], JUSTIFY],
    ['확정한 배치 뒤의 직접 CSS', ['가로로 나란히', 'raw'], ALIGN],
    ['직접 CSS 를 덮은 뒤 다시 적은 직접 CSS', ['raw', '가로로 나란히', 'raw'], ALIGN],
  ])('켜진 항목만 있으면 지금 화면과 같다: %s', async (_name, steps, expected) => {
    const panel = await setup();
    parentOf(panel).style.display = 'flex';
    parentOf(panel).style.flexDirection = 'column';
    for (const step of steps) {
      await panel.pick(step === 'raw' ? 'box' : 'one');
      await (step === 'raw' ? typeRaw(COLUMN) : confirm(panel, step));
      await panel.sendAll();
    }
    expect(panel.items().every(({ previewEnabled }) => previewEnabled)).toBe(true);
    await panel.pick('one');
    const shown = shownAlign(parentOf(panel));
    await confirm(panel, LATER);
    expect(shown).toEqual(expected);
    expect(lastRequest(newest(panel)).declarations).toEqual(shown);
  });
});

it('소스 위치가 없으면 다른 화면의 같은 선택자 요소에 저장한 배치를 보지 않는다', async () => {
  const panel = await setup();
  const targetsOf = (element: Element) => ({
    reactTarget: {
      ...testReactTarget,
      componentChain: [],
      location: { file: '', line: 1, column: 1, source: 'unresolved' as const },
      slotSelector: element.tagName,
    },
    documentTarget: collectDocumentTarget(element, document),
  });
  const show = async (path: string, requestId: string): Promise<void> => {
    history.pushState({}, '', path);
    panel.page.innerHTML =
      '<div class="actions" style="display: flex"><button class="ok">가</button><button>나</button></div>';
    const element = panel.page.querySelector('.ok') as HTMLElement;
    await settle(() =>
      panel.runtime.emitToPanel({
        type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
        payload: {
          requestId,
          ok: true,
          ...targetsOf(element),
          styleContext: testStyleContext,
          warnings: [],
        },
      }),
    );
    await settle(() =>
      panel.runtime.emitToPanel({
        type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
        payload: {
          pickId: requestId,
          viewportWidth: 1280,
          colorScheme: 'light',
          rootFontSizePx: 16,
          cssVariables: [],
          instanceCount: null,
          instanceCountTruncated: false,
          authored: [],
          computed: [],
          parent: {
            ...targetsOf(element.parentElement as Element),
            authored: [],
            computed: [],
          },
          portalBoundaryIndexes: [],
          targetKeySet: [],
        },
      }),
    );
  };
  const before = location.href;
  try {
    await show('/login', 'x1');
    await confirm(panel, '480px 이하에서는 세로로');
    await panel.sendAll();
    await show('/settings', 'x2');
    await confirm(panel, LATER);
    expect(newest(panel)?.documentTarget?.documentPath).toBe('/settings');
    expect(lastRequest(newest(panel))).toEqual({ target: 'parent', declarations: JUSTIFY });
    await show('/login', 'x3');
    await confirm(panel, LATER);
    expect(lastRequest(newest(panel))).toEqual({ target: 'parent', declarations: ALIGN });
  } finally {
    history.pushState({}, '', before);
  }
});
