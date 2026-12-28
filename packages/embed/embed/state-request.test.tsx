import { act } from 'react';
import { PendingChangeDraftInputSchema } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { domMoveEditItemOf } from '../lib/edit-store/dom-move';
import { draftInputOf, type EditItem } from '../lib/edit-store/types';
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { PREVIEW_STYLE_SELECTOR } from '../lib/preview/engine';
import { changesOf, cleanupPanel, settle, setup } from './testing/state-panel';

// INT-20261225-011034 — 상태·화면 크기·위치 요청을 패널에서 화면과 전송 값까지 실제 모듈로 확인한다.

afterEach(cleanupPanel);

const MIXED = '배경 파란색, 마우스 올리면 배경 빨간색, 부드럽게 바뀌게';
/** 보내는 값이 공유 계약을 지키고 이 화면에서만 쓰는 필드가 없는지 본다. */
const sentOf = (item: EditItem | undefined) => {
  if (item === undefined) {
    throw new Error('item not found');
  }
  const input = draftInputOf(item);
  expect(PendingChangeDraftInputSchema.safeParse(input).success).toBe(true);
  expect(JSON.stringify(input)).not.toMatch(/derivedFrom|intents|saysDefault/);
  return input;
};

describe('상태 요청 (INT-20261225-011034)', () => {
  it('겹치는 기본 값도 규칙으로 보여 마우스를 올렸을 때의 값을 막지 않는다', async () => {
    const panel = await setup();
    const before = panel.page.innerHTML;
    await panel.preview(MIXED);
    const [base, hover, ...rest] = panel.stateRules();
    expect(rest).toEqual([]);
    expect(base).toContain('background-color: blue');
    expect(base).toContain('transition: background-color 0.2s');
    expect(hover).toContain(':hover');
    expect(hover).toContain('background-color: red');
    expect(panel.one.getAttribute('style')).toBeNull();
    expect(panel.status()).toContain('요소에 마우스를 올려 확인하세요');
    expect(panel.status()).toContain('0.2초');
    await panel.click('미리보기 취소');
    expect(panel.stateRules()).toEqual([]);
    expect(panel.page.innerHTML).toBe(before);
  });

  it('겹치지 않는 기본 값은 인라인으로 보인다', async () => {
    const panel = await setup();
    await panel.preview('글자 흰색, 누르면 배경 빨간색');
    expect(panel.one.style.getPropertyValue('color')).toBe('white');
    expect(panel.stateRules()).toHaveLength(1);
    expect(panel.stateRules()[0]).toContain(':active');
    expect(panel.status()).toContain('누르는 동안에만 바뀝니다. 클릭한 뒤 유지되지 않습니다');
  });

  it('올렸을 때보다 누르는 동안의 값이 뒤에 온다', async () => {
    const panel = await setup();
    await panel.preview('누르면 배경 검정, 마우스 올리면 배경 빨간색');
    expect(panel.stateRules().map((rule) => /:(hover|active)/.exec(rule)?.[1])).toEqual([
      'hover',
      'active',
    ]);
  });

  it.each([
    ['취소', (panel: Awaited<ReturnType<typeof setup>>) => panel.click('미리보기 취소')],
    ['확정', (panel: Awaited<ReturnType<typeof setup>>) => panel.click('확정')],
    ['다른 요소 선택', (panel: Awaited<ReturnType<typeof setup>>) => panel.pick('two')],
    ['문장 지움', (panel: Awaited<ReturnType<typeof setup>>) => panel.type('')],
    ['Reset', (panel: Awaited<ReturnType<typeof setup>>) => settle(() => panel.store().resetTab())],
    [
      '항목 삭제',
      (panel: Awaited<ReturnType<typeof setup>>) =>
        settle(() => panel.store().removeItem(panel.items()[0]?.changeId ?? '')),
    ],
  ])('%s 뒤 임시 규칙과 표식이 남지 않는다', async (_name, act_) => {
    const panel = await setup();
    await panel.preview(MIXED);
    expect(panel.stateRules()).toHaveLength(2);
    await act_(panel);
    expect(panel.stateRules()).toEqual([]);
    expect(panel.page.innerHTML).not.toContain('__state__');
    expect(panel.one.getAttribute('style')).toBeNull();
  });

  it('확정하면 상태마다 항목을 나누고 다시 확정해도 늘지 않는다', async () => {
    const panel = await setup();
    await panel.preview(`${MIXED}, 누르면 배경 검정`);
    await panel.click('확정');
    expect(panel.items()).toHaveLength(3);
    const [base, hover, active] = panel.items();
    expect(changesOf(base)).toEqual({
      'background-color': 'blue',
      transition: 'background-color 0.2s',
    });
    expect(changesOf(hover)).toEqual({ 'background-color': 'red' });
    expect(changesOf(active)).toEqual({ 'background-color': 'black' });
    expect([hover, active].map((item) => item?.styleContext.pseudoState)).toEqual([
      'hover',
      'active',
    ]);
    expect(sentOf(hover)).not.toHaveProperty('styleRequest');
    sentOf(base);
    sentOf(active);

    await panel.preview('배경 파란색, 마우스 올리면 배경 초록색');
    await panel.click('확정');
    expect(panel.items()).toHaveLength(3);
    expect(changesOf(panel.items()[1])).toEqual({ 'background-color': 'green' });
  });

  it('상태만 확정해도 현재 항목은 기본 상태로 두고 상태 항목을 만든다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색');
    expect(panel.byState()).toEqual({ default: {}, hover: { 'background-color': 'red' } });
    expect(panel.items()[0]?.styleRequest).toBe('마우스 올리면 배경 빨간색');
    expect(panel.text()).toContain('스타일 요청: 마우스 올리면 배경 빨간색');
    expect(panel.text()).toContain('마우스 올림: background-color');
    await panel.confirm('마우스 올리면 배경 빨간색');
    expect(panel.items()).toHaveLength(2);
  });

  it('상태를 먼저 확정한 뒤의 표시 없는 값은 기본 항목에 저장한다 (AC-20)', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 초록색');
    await panel.confirm('배경 빨간색, 마우스 올리면 파란색');
    expect(panel.byState()).toEqual({
      default: { 'background-color': 'red' },
      hover: { 'background-color': 'blue' },
    });
    await panel.confirm('글자 검정, 마우스 올리면 배경 파란색');
    expect(panel.byState()).toEqual({
      default: { 'background-color': 'red', color: 'black' },
      hover: { 'background-color': 'blue' },
    });
  });

  it('상태를 확정한 뒤에도 평소 값과 화면 크기 요청을 저장한다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색');
    await panel.confirm('모바일에서는 글자 14px');
    expect(panel.items()[0]?.structuredRequests).toHaveLength(1);
    await panel.confirm('평소에는 배경 초록색');
    expect(panel.byState()).toEqual({
      default: { 'background-color': 'green' },
      hover: { 'background-color': 'red' },
    });
    expect(panel.items()[1]).not.toHaveProperty('structuredRequests');
  });

  it('부드럽게를 다시 확정하면 앞서 확정한 속성도 남긴다 (AC-21)', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색, 부드럽게 바뀌게');
    await panel.confirm('마우스 올리면 글자 흰색, 부드럽게 바뀌게');
    expect(panel.byState()).toEqual({
      default: { transition: 'background-color 0.2s, color 0.2s' },
      hover: { 'background-color': 'red', color: 'white' },
    });
  });

  const existingTransition = (value: string): void => {
    const style = document.createElement('style');
    style.textContent = `button { ${value} }`;
    document.head.append(style);
  };

  it.each([
    ['transition: transform 0.3s', 'transform 0.3s, color 0.2s'],
    // Tailwind 처럼 속성만 여럿이고 시간은 하나인 작성 값.
    [
      'transition-property: opacity, transform; transition-duration: 0.15s',
      'opacity 0.15s, transform 0.15s, color 0.2s',
    ],
  ])('요소에 원래 있던 전환을 지우지 않고, 보인 값을 저장한다: %s', async (css, expected) => {
    existingTransition(css);
    const panel = await setup();
    await panel.preview('마우스 올리면 글자 흰색, 부드럽게 바뀌게');
    expect(panel.stateRules()[0]).toContain(`transition: ${expected} !important`);
    // 같은 문장을 다시 미리봐도 제 미리보기를 원래 값으로 읽지 않는다.
    await panel.click('미리보기 적용');
    expect(panel.stateRules()[0]).toContain(`transition: ${expected} !important`);
    await panel.click('확정');
    expect(panel.byState()['default']).toEqual({ transition: expected });
  });

  it('전송한 뒤 같은 요소를 다시 골라도 앞서 보낸 전환을 남긴다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색, 부드럽게 바뀌게');
    await panel.sendAll();
    await panel.pick('one');
    await panel.confirm('마우스 올리면 글자 흰색, 부드럽게 바뀌게');
    expect(changesOf(panel.items()[2])).toEqual({
      transition: 'background-color 0.2s, color 0.2s',
    });
  });

  it('두 번째 부드럽게의 미리보기도 저장한 값과 합쳐 보이고, 꺼 둔 편집도 잃지 않는다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색, 부드럽게 바뀌게');
    await settle(() => panel.store().togglePreview(panel.items()[0]?.changeId ?? '', false));
    await panel.preview('마우스 올리면 글자 흰색, 부드럽게 바뀌게');
    expect(panel.stateRules()[0]).toContain('transition: background-color 0.2s, color 0.2s');
  });

  it('읽을 수 없는 전환은 덮지 않고 알린다', async () => {
    const panel = await setup();
    const id = panel.items()[0]?.changeId ?? '';
    await settle(() =>
      panel.store().updateDraft(id, { edits: { transition: 'color var(--speed)' } }),
    );
    await panel.preview('마우스 올리면 글자 흰색, 부드럽게 바뀌게');
    expect(panel.status()).toContain('지금 쓰는 전환 값을 읽지 못해');
    expect(panel.stateRules()).toHaveLength(1);
    await panel.click('확정');
    expect(panel.byState()).toEqual({
      default: { transition: 'color var(--speed)' },
      hover: { color: 'white' },
    });
  });

  it('문장을 고친 직후의 확정은 앞 문장의 결과를 저장하지 않는다', async () => {
    const panel = await setup();
    await panel.preview('배경 빨간색');
    await panel.type('배경 파란색');
    await panel.click('확정');
    expect(panel.byState()).toEqual({ default: {} });
    expect(panel.one.style.getPropertyValue('background-color')).toBe('blue');
    await panel.click('확정');
    expect(panel.byState()).toEqual({ default: { 'background-color': 'blue' } });
  });

  it.each([
    ['로컬', '배경 빨간색', { 'background-color': 'red' }],
    ['AI', '보기 좋게 꾸며줘', { opacity: '0.5' }],
  ])('%s 결과를 적용한 문장으로 돌아오면 바로 확정한다', async (name, request, expected) => {
    const panel = await setup();
    await panel.preview(request);
    if (name === 'AI') {
      await panel.click('AI로 미리보기');
    }
    await panel.type(`${request} `);
    await panel.click('확정');
    expect(panel.byState()).toEqual({ default: expected });
    expect(panel.status()).not.toContain('한 번 더');
    expect(panel.one.getAttribute('style')).toBeNull();
  });

  it('고친 문장을 먼저 보여 준 확정은 저장 전임을 알리고, 저장하면 안내를 지운다', async () => {
    const panel = await setup();
    await panel.preview('배경 빨간색');
    await panel.type('마우스 올리면 배경 파란색');
    await panel.click('확정');
    expect(panel.status()).toContain('새 문장을 미리봤어요. 확정을 한 번 더 눌러 주세요');
    expect(panel.status()).toContain('요소에 마우스를 올려 확인하세요');
    await panel.click('확정');
    expect(panel.byState()).toEqual({ default: {}, hover: { 'background-color': 'blue' } });
    expect(panel.status()).not.toContain('한 번 더');
  });

  it.each([
    ['못 읽음', '마우스 올리면 멋지게', '아직 저장하지 않았어요', '마우스 올리면 멋지게'],
    ['고르기만 있음', '그림자 넣어줘', '아직 저장하지 않았어요', '그림자'],
    ['고르기가 남음', '배경 파란색, 그림자 넣어줘', '남은 것을 고르거나', '그림자'],
    ['배치 고르기가 남음', '배경 파란색, 가운데로 보내줘', '확정을 한 번 더', '1개 속성'],
    ['바꿀 것이 없음', '평소에는 그대로 두고', '아직 저장하지 않았어요', ''],
  ])('고친 문장이 %s: 안내가 서로 덮지 않는다', async (_name, request, notice, other) => {
    const panel = await setup();
    await panel.preview('배경 빨간색');
    await panel.type(request);
    await panel.click('확정');
    expect(panel.status()).toContain(notice);
    expect(panel.status()).toContain(other);
    // 앞 문장의 결과는 화면에도 저장 값에도 남지 않는다.
    await panel.click('확정');
    expect(JSON.stringify(panel.byState())).not.toContain('red');
    expect(panel.one.style.getPropertyValue('background-color')).not.toBe('red');
  });

  it('기본값과 같은 상태 값으로 다시 확정해도 버리지 않는다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색');
    await panel.confirm('마우스 올리면 배경 흰색');
    expect(panel.byState()).toEqual({ default: {}, hover: { 'background-color': 'white' } });
  });

  it('상태 항목이 여럿이면 다시 확정·삭제·전송이 서로 섞이지 않는다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색, 포커스되면 배경 파란색');
    await panel.confirm('포커스되면 배경 초록색');
    expect(panel.byState()).toEqual({
      default: {},
      hover: { 'background-color': 'red' },
      focus: { 'background-color': 'green' },
    });
    await settle(() => panel.store().removeItem(panel.items()[1]?.changeId ?? ''));
    expect(Object.keys(panel.byState())).toEqual(['default', 'focus']);
    await panel.confirm('마우스 올리면 글자 흰색');
    expect(panel.byState()).toEqual({
      default: {},
      focus: { 'background-color': 'green' },
      hover: { color: 'white' },
    });
    await panel.sendAll();
    expect(panel.sent.map(({ clientChangeId }) => clientChangeId)).toHaveLength(3);
    expect(panel.items().map(({ status }) => status)).toEqual(['pending', 'pending', 'pending']);
  });

  it('문장을 비우면 상태 항목만 보내고, 그 뒤의 확정은 새 상태 항목이 된다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색');
    await panel.type('');
    await panel.sendAll();
    expect(panel.sent).toHaveLength(1);
    expect(panel.sent[0]).toMatchObject({ styleContext: { pseudoState: 'hover' } });
    await panel.confirm('마우스 올리면 배경 파란색');
    expect(panel.items().map(changesOf)).toEqual([
      {},
      { 'background-color': 'red' },
      { 'background-color': 'blue' },
    ]);
  });

  it('같은 요소를 다시 선택하면 앞선 확정을 건드리지 않고 새 항목에 담는다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색');
    await panel.pick('one');
    await panel.confirm('글자 검정, 마우스 올리면 배경 파란색');
    expect(
      panel.items().map((item) => [item.styleContext.pseudoState ?? 'default', changesOf(item)]),
    ).toEqual([
      ['default', {}],
      ['hover', { 'background-color': 'red' }],
      ['default', { color: 'black' }],
      ['hover', { 'background-color': 'blue' }],
    ]);
  });

  it('함께 바뀌는 요소 확인 한 번으로 상태 항목까지 보낼 수 있다', async () => {
    const panel = await setup({ instanceCount: 3 });
    await panel.confirm('마우스 올리면 배경 빨간색');
    const check = panel.instanceCheck();
    expect(check).not.toBeNull();
    await settle(() => check?.click());
    expect(panel.items().map(({ instanceConfirmed }) => instanceConfirmed)).toEqual([true, true]);
    await panel.sendAll();
    expect(panel.sent).toHaveLength(2);
  });

  it('직접 고른 상태의 항목에는 표시 없는 값만 그 상태로 저장하고 나머지는 알린다', async () => {
    const panel = await setup();
    await settle(() =>
      panel.store().updateDraft(panel.items()[0]?.changeId ?? '', { pseudoState: 'hover' }),
    );
    for (const request of [
      '평소에는 배경 파란색',
      '모바일에서는 글자 14px',
      '위에 고정해줘',
      MIXED,
    ]) {
      await panel.preview(request);
      expect(panel.status(), request).toContain('요소를 다시 선택하면');
      expect(panel.stateRules(), request).toEqual([]);
      expect(panel.find('확정')?.disabled, request).toBe(true);
    }
    await panel.confirm('배경 빨간색');
    expect(panel.byState()).toEqual({ hover: { 'background-color': 'red' } });
  });

  describe('한쪽 밀기·스타일 가져오기와 함께 (INT-20261225-011033·011037)', () => {
    const PUSH = '이것만 오른쪽 끝으로';
    const HOVER = '마우스 올리면 배경 빨간색';
    const setupFlex = async () => {
      const panel = await setup();
      (panel.one.parentElement as HTMLElement).style.display = 'flex';
      return panel;
    };

    it('밀기를 확정한 뒤 상태를 확정해도 밀기 기록이 그대로다', async () => {
      const panel = await setupFlex();
      await panel.confirm(PUSH);
      await panel.confirm(HOVER);
      expect(panel.byState()).toEqual({
        default: { 'margin-left': 'auto' },
        hover: { 'background-color': 'red' },
      });
      const [base, hover] = panel.items();
      expect(base).toMatchObject({
        placed: { 'margin-left': 'horizontal' },
        layoutEdits: ['margin-left'],
      });
      expect(Object.keys(hover?.placed ?? {})).toEqual([]);
    });

    it('상태 항목이 있는 요소를 밀고 반대로 다시 밀어도 상태 값은 그대로다', async () => {
      const panel = await setupFlex();
      await panel.confirm('마우스 올리면 배경 빨간색, 부드럽게 바뀌게');
      await panel.confirm(PUSH);
      const hover = { 'background-color': 'red' };
      const transition = 'background-color 0.2s';
      expect(panel.byState()).toEqual({ default: { transition, 'margin-left': 'auto' }, hover });
      await panel.click('이것만 왼쪽');
      await panel.click('확정');
      expect(panel.byState()).toEqual({ default: { transition, 'margin-right': 'auto' }, hover });
      expect(panel.items()[0]?.placed).toEqual({ 'margin-right': 'horizontal' });
    });

    it('밀기와 상태를 한 문장으로 적으면 각 항목에 나눠 저장한다', async () => {
      const panel = await setupFlex();
      await panel.preview(`${PUSH}, ${HOVER}, 부드럽게 바뀌게`);
      expect(panel.one.style.marginLeft).toBe('auto');
      expect(panel.stateRules()).toHaveLength(2);
      await panel.click('확정');
      expect(panel.byState()).toEqual({
        default: { transition: 'background-color 0.2s', 'margin-left': 'auto' },
        hover: { 'background-color': 'red' },
      });
      expect(panel.items()[0]?.placed).toEqual({ 'margin-left': 'horizontal' });
    });

    it('스타일을 가져오고 취소해도 상태 항목과 밀기 기록을 건드리지 않는다', async () => {
      const panel = await setupFlex();
      await panel.confirm(PUSH);
      await panel.confirm(HOVER);
      const before = panel.items();
      await panel.copyStyle({ 'background-color': 'rgb(1, 2, 3)' });
      expect(panel.byState()).toEqual({
        default: { 'margin-left': 'auto', 'background-color': 'rgb(1, 2, 3)' },
        hover: { 'background-color': 'red' },
      });
      expect(panel.items()[1]).toBe(before[1]);
      await panel.click('가져오기 취소');
      expect(panel.byState()['default']).toEqual({ 'margin-left': 'auto' });
      expect(panel.items()[0]?.placed).toEqual({ 'margin-left': 'horizontal' });
      expect(panel.items()[1]).toBe(before[1]);
    });
  });

  const setState = (
    panel: Awaited<ReturnType<typeof setup>>,
    pseudoState: 'default' | 'hover',
  ): Promise<void> =>
    settle(() => panel.store().updateDraft(panel.items()[0]?.changeId ?? '', { pseudoState }));

  it.each([
    ['평소에는 배경 초록색', false],
    [`평소에는 배경 초록색, 마우스 올리면 배경 빨간색`, false],
    ['평소에는 배경 초록색, 보기 좋게 꾸며줘', true],
  ])('미리본 뒤 상태를 바꾸면 평소 값을 그 상태에 저장하지 않는다: %s', async (text, usesAi) => {
    const panel = await setup();
    await panel.preview(text);
    if (usesAi) {
      await panel.click('AI로 미리보기');
      expect(panel.one.style.opacity).toBe('0.5');
    }
    await setState(panel, 'hover');
    expect(panel.status()).toContain('요소를 다시 선택하면');
    expect(panel.one.getAttribute('style')).toBeNull();
    expect(panel.stateRules()).toEqual([]);
    expect(panel.find('AI로 미리보기')).toBeUndefined();
    expect(panel.find('확정')?.disabled).toBe(true);
    await panel.click('확정');
    expect(panel.byState()).toEqual({ hover: {} });

    await setState(panel, 'default');
    expect(panel.status()).not.toContain('요소를 다시 선택하면');
    await panel.click('확정');
    expect(panel.byState()['default']).toEqual({ 'background-color': 'green' });
  });

  it('기본 상태가 아닌 항목에서는 평소 모습을 AI 에 맡기지 않는다', async () => {
    const panel = await setup();
    await setState(panel, 'hover');
    await panel.preview('평소에는 보기 좋게 꾸며줘');
    expect(panel.status()).toContain('요소를 다시 선택하면');
    expect(panel.find('AI로 미리보기')).toBeUndefined();
  });

  it.each([MIXED, '마우스 올리면 배경 빨간색', '포커스되면 배경 빨간색'])(
    '저장한 변경이 없는 항목에 메모를 적어도 미리보기가 남는다: %s',
    async (text) => {
      const panel = await setup();
      await panel.preview(text);
      const rules = panel.stateRules();
      expect(rules).not.toEqual([]);
      const changeId = panel.items()[0]?.changeId ?? '';
      await settle(() => panel.store().updateDraft(changeId, { note: '메모' }));
      expect(panel.stateRules()).toEqual(rules);
      expect(panel.one.getAttribute('data-cp-preview')).toContain('__state__:');
      expect(panel.status()).toContain('미리보기 적용됨');
      await settle(() => panel.store().removeItem(changeId));
      expect(panel.stateRules()).toEqual([]);
      expect(panel.page.innerHTML).not.toContain('__state__');
    },
  );

  it('AI 결과 뒤 공백을 넣었다 지워도 상태 미리보기가 남고, 문장을 바꾸면 지워진다', async () => {
    const text = '보기 좋게 꾸며줘, 마우스 올리면 배경 빨간색';
    const panel = await setup();
    await panel.preview(text);
    await panel.click('AI로 미리보기');
    const rules = panel.stateRules();
    expect(rules).toHaveLength(1);
    await panel.type(`${text} `);
    await panel.type(text);
    await panel.click('미리보기 적용');
    expect(panel.stateRules()).toEqual(rules);
    expect(panel.one.style.opacity).toBe('0.5');
    expect(panel.generated).toHaveLength(1);
    await panel.preview('글자 흰색');
    expect(panel.stateRules()).toEqual([]);
  });

  it('포커스 상태를 확정하고 전송한 뒤 되돌리면 그 항목의 규칙만 지워진다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 배경 빨간색, 포커스되면 배경 파란색');
    const css = () => document.querySelector(PREVIEW_STYLE_SELECTOR)?.textContent ?? '';
    expect(css()).toMatch(/:focus[^{]*\{[^}]*background-color: blue/);
    const focus = panel.items()[2];
    expect(sentOf(focus)).toMatchObject({
      styleContext: { pseudoState: 'focus' },
      changes: [{ property: 'background-color', after: 'blue' }],
    });
    await panel.sendAll();
    expect(panel.sent).toMatchObject([
      { styleContext: { pseudoState: 'default' } },
      { styleContext: { pseudoState: 'hover' } },
      { styleContext: { pseudoState: 'focus' } },
    ]);
    await act(async () => panel.store().undo(panel.items()[2] as EditItem));
    expect(Object.keys(panel.byState())).toEqual(['default', 'hover']);
    expect(css()).not.toContain('blue');
    expect(css()).toMatch(/:hover[^{]*\{[^}]*background-color: red/);
  });

  it('이동 되돌리기·다시 실행은 상태 미리보기와 상태 항목을 건드리지 않는다', async () => {
    const panel = await setup();
    await panel.confirm('마우스 올리면 글자 흰색');
    await panel.preview('포커스되면 배경 빨간색');
    const [rules, items] = [panel.stateRules(), panel.byState()];
    const move = domMoveEditItemOf(
      'm1',
      {
        kind: 'dom_move',
        action: 'reorder',
        movedElementSource: null,
        referenceElementSource: null,
        newPosition: 'after',
        parentSelector: 'section',
        movedSelector: 'button',
        referenceSelector: 'button',
        fromIndex: 0,
        toIndex: 1,
      },
      1,
      0,
      'http://localhost:5173/',
    );
    await settle(() => panel.store().dispatch({ type: 'draft/add', item: move }));
    for (const moved of [
      { undoCount: 0, redoCount: 1, revertedMoveId: 'm1' },
      { undoCount: 1, redoCount: 0, reappliedMoveId: 'm1' },
    ]) {
      await settle(() =>
        panel.runtime.emitToPanel({
          type: FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED,
          payload: moved,
        }),
      );
      expect(panel.items().at(-1)?.hiddenByUndo).toBe(moved.undoCount === 0);
      expect(panel.stateRules()).toEqual(rules);
      expect(panel.items().slice(0, -1).map(changesOf)).toEqual(Object.values(items));
    }
    await panel.click('확정');
    expect(panel.byState()).toMatchObject({
      hover: { color: 'white' },
      focus: { 'background-color': 'red' },
    });
  });

  it('AI 에는 상태가 붙은 말을 보내지 않는다', async () => {
    const panel = await setup();
    await panel.preview('보기 좋게 꾸며줘, 마우스 올리면 배경 빨간색');
    await panel.click('AI로 미리보기');
    expect(panel.generated).toHaveLength(1);
    const body = JSON.stringify(panel.generated[0]);
    expect(body).toContain('보기 좋게 꾸며줘');
    expect(body).not.toMatch(/마우스|빨간색|"red"/);
    expect(panel.stateRules()).toHaveLength(1);
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toEqual({ opacity: '0.5' });
    expect(changesOf(panel.items()[1])).toEqual({ 'background-color': 'red' });
  });

  it('상태 말만 실패하면 AI 를 권하지 않는다', async () => {
    const panel = await setup();
    await panel.preview('마우스 올리면 멋지게');
    expect(panel.requests.filter((path) => path.startsWith('/style-previews'))).toEqual([]);
    expect(panel.find('확정')?.disabled).toBe(true);
  });

  it('무엇을 진하게 할지 고르게 하고, 색을 고르면 입력란만 채운다', async () => {
    const panel = await setup();
    await panel.preview('글자 흰색, 마우스 올리면 진하게');
    expect(panel.stateRules()).toEqual([]);
    await panel.click('글자 굵게');
    expect(panel.stateRules()[0]).toContain('font-weight: bold');
    await panel.click('배경색 정하기');
    expect(panel.textarea().value).toBe('글자 흰색, 마우스 올리면 배경색 ');
    expect(panel.stateRules()).toEqual([]);
    expect(panel.one.getAttribute('style')).toBeNull();
  });
});

describe('조건부 배치는 확정한 뒤의 모습에서 계산한다 (AC-22)', () => {
  type Panel = Awaited<ReturnType<typeof setup>>;
  const valuesOf = (entries: readonly { readonly property: string; readonly value: string }[]) =>
    Object.fromEntries(entries.map(({ property, value }) => [property, value]));
  const requested = (panel: Panel) =>
    (panel.items()[0]?.structuredRequests ?? []).map(({ declarations }) => valuesOf(declarations));
  const parentOf = (panel: Panel): HTMLElement => panel.one.parentElement as HTMLElement;
  const hideSaved = (panel: Panel): Promise<void> =>
    settle(() => panel.store().togglePreview(panel.items()[0]?.changeId ?? '', false));

  it('같은 문장의 조건 없는 배치에 맞춰 정렬 축을 고른다', async () => {
    const panel = await setup();
    parentOf(panel).style.display = 'flex';
    await panel.confirm('세로로 나란히, 모바일에서는 가로 가운데 맞춰줘');
    expect(requested(panel)).toEqual([{ 'align-items': 'center' }]);
  });

  it('미리보기를 꺼 둔 저장 배치에 맞춰 정렬 축을 고른다', async () => {
    const panel = await setup();
    parentOf(panel).style.display = 'flex';
    await panel.confirm('세로로 나란히');
    await hideSaved(panel);
    await panel.confirm('모바일에서는 가로 가운데 맞춰줘');
    expect(requested(panel)).toEqual([{ 'align-items': 'center' }]);
  });

  it.each([
    ['세로로 나란히, 모바일에서는 간격 10px', { gap: '10px' }],
    ['가로로 나란히, 모바일에서는 넘치면 다음 줄로', { 'flex-wrap': 'wrap' }],
  ])('배치가 없던 부모에서도 저장한다: %s', async (text, expected) => {
    const panel = await setup();
    const before = panel.page.innerHTML;
    await panel.preview(text);
    await panel.click('미리보기 취소');
    expect(panel.page.innerHTML).toBe(before);
    await panel.confirm(text);
    expect(requested(panel)).toEqual([expected]);
  });

  it('배치가 없던 부모에 저장하고 미리보기를 꺼도 저장하고, 계산하면서 화면을 바꾸지 않는다', async () => {
    const panel = await setup();
    await panel.confirm('세로로 나란히');
    await hideSaved(panel);
    const before = panel.page.innerHTML;
    await panel.preview('모바일에서는 간격 10px');
    expect(panel.page.innerHTML).toBe(before);
    await panel.click('확정');
    expect(requested(panel)).toEqual([{ gap: '10px' }]);
  });

  it('이 요소 안쪽에 저장하고 꺼 둔 배치에 맞춘다', async () => {
    const panel = await setup();
    panel.one.innerHTML = '<i></i><i></i>';
    await panel.preview('세로로 나란히');
    await panel.click('이 요소 안쪽');
    await panel.click('확정');
    expect(changesOf(panel.items()[0])).toMatchObject({ 'flex-direction': 'column' });
    await hideSaved(panel);
    await panel.confirm('모바일에서는 가로 가운데 맞춰줘');
    expect(requested(panel)).toEqual([{ 'align-items': 'center' }]);
  });

  it('AI 가 바꾼 부모 배치에 맞춘다', async () => {
    const panel = await setup({
      aiPatches: [
        {
          target: 'parent',
          declarations: [
            { property: 'display', value: 'flex' },
            { property: 'flex-direction', value: 'column' },
          ],
        },
      ],
    });
    await panel.preview(
      '보기 좋게 꾸며줘, 모바일에서는 간격 10px, 모바일에서는 가로 가운데 맞춰줘',
    );
    await panel.click('AI로 미리보기');
    await panel.click('확정');
    expect(requested(panel)).toEqual([{ gap: '10px' }, { 'align-items': 'center' }]);
  });

  const COLUMN = { display: 'flex', 'flex-direction': 'column' };
  it.each([
    ['모바일에서는 세로로, 모바일에서는 가로 가운데 맞춰줘', { 'align-items': 'center' }],
    ['768px 이하에서는 세로로, 480px 이하에서는 가로 가운데 맞춰줘', { 'align-items': 'center' }],
    [
      '480px 이하에서는 세로로, 768px 이하에서는 가로 가운데 맞춰줘',
      { 'justify-content': 'center' },
    ],
    ['모바일에서는 세로로, 태블릿에서는 가로 가운데 맞춰줘', { 'justify-content': 'center' }],
  ])('함께 적용되는 앞 요청만 반영한다: %s', async (text, expected) => {
    const panel = await setup();
    parentOf(panel).style.display = 'flex';
    await panel.confirm(text);
    expect(requested(panel)).toEqual([COLUMN, expected]);
  });
});

describe('항목 상태를 바꾸면 다시 해석한다 (AC-23)', () => {
  const HINT = '요소를 다시 선택하면';

  it('평소 값을 AI 로 만드는 중이면 중단하고 늦은 응답을 버린다', async () => {
    const panel = await setup();
    await panel.preview('평소에는 보기 좋게 꾸며줘');
    const release = panel.holdAi();
    await panel.click('AI로 미리보기');
    await panel.setState('hover');
    expect(panel.status()).toContain(HINT);
    await release();
    expect(panel.one.getAttribute('style')).toBeNull();
    expect(panel.find('확정')?.disabled).toBe(true);
    await panel.click('확정');
    expect(panel.byState()).toEqual({ hover: {} });
  });

  it('평소 값의 AI 권유만 떠 있으면 버튼을 없애고 알린다', async () => {
    const panel = await setup();
    await panel.preview('평소에는 보기 좋게 꾸며줘');
    expect(panel.find('AI로 미리보기')).toBeDefined();
    await panel.setState('hover');
    expect(panel.find('AI로 미리보기')).toBeUndefined();
    expect(panel.status()).toContain(HINT);
  });

  it('해석이 같으면 AI 생성을 이어 간다', async () => {
    const panel = await setup();
    await panel.preview('보기 좋게 꾸며줘');
    const release = panel.holdAi();
    await panel.click('AI로 미리보기');
    await panel.setState('hover');
    await release();
    await panel.click('확정');
    expect(panel.generated).toHaveLength(1);
    expect(panel.byState()).toEqual({ hover: { opacity: '0.5' } });
  });

  it('상태 값이 이 항목의 값이 되면 AI 생성을 중단하고 다시 권한다', async () => {
    const panel = await setup();
    await panel.preview('보기 좋게 꾸며줘, 마우스 올리면 배경 빨간색');
    const release = panel.holdAi();
    await panel.click('AI로 미리보기');
    await panel.setState('hover');
    await release();
    expect(panel.one.style.opacity).toBe('');
    expect(panel.find('AI로 미리보기')).toBeDefined();
    await panel.click('확정');
    expect(panel.byState()).toEqual({ hover: { 'background-color': 'red' } });
  });

  it('확정한 뒤의 전환은 저장한 값을 다시 미리보지 않는다', async () => {
    const panel = await setup();
    await panel.confirm('배경 빨간색');
    await panel.setState('hover');
    expect(panel.one.getAttribute('style')).toBeNull();
    expect(panel.status()).toBe('');
    expect(panel.byState()).toEqual({ hover: { 'background-color': 'red' } });
  });

  it('기본이 아닌 상태끼리 바꿔도 다시 해석한다', async () => {
    const panel = await setup();
    await panel.setState('hover');
    await panel.preview('마우스 올리면 배경 빨간색');
    expect(panel.one.style.getPropertyValue('background-color')).toBe('red');
    await panel.setState('focus');
    expect(panel.one.getAttribute('style')).toBeNull();
    expect(panel.stateRules()).toHaveLength(1);
    await panel.click('확정');
    expect(panel.byState()).toEqual({ focus: {}, hover: { 'background-color': 'red' } });
  });

  it('막혔던 배치 문장은 기본 상태로 돌아오면 적용한다', async () => {
    const panel = await setup();
    await panel.setState('hover');
    await panel.preview('가로로 나란히');
    expect(panel.status()).toContain('배치는 기본 상태에서');
    await panel.setState('default');
    expect(panel.status()).not.toContain('배치는 기본 상태에서');
    expect(panel.one.parentElement?.style.display).toBe('flex');
  });
});

describe('고른 상태를 가리키는 말은 표시 없는 말과 같다 (AC-24)', () => {
  const SAME = '이 항목은 기본 상태가 아니라서';
  const BOTH = '배경 초록색, 마우스 올리면 배경 빨간색';
  const setupIn = async (state: 'hover' | 'focus', options?: Parameters<typeof setup>[0]) => {
    const panel = await setup(options);
    await panel.setState(state);
    return panel;
  };

  it('같은 속성은 나중 값만 보이고 저장하며, 버린 값은 알린다', async () => {
    const panel = await setupIn('hover');
    await panel.preview(BOTH);
    expect(panel.status()).toContain(SAME);
    expect(panel.status()).toContain('1개 속성 적용, 1개 항목 미적용');
    const { one } = panel;
    // 규칙으로 보인 값과 인라인으로 보인 값을 함께 센다.
    expect(panel.stateRules().length + one.style.length).toBe(1);
    expect(one.style.getPropertyValue('background-color')).toBe('red');
    await panel.click('확정');
    expect(panel.items().flatMap(({ changes }) => changes)).toHaveLength(1);
    expect(panel.byState()).toEqual({ hover: { 'background-color': 'red' } });
    expect(panel.status()).toBe('');
    await panel.sendAll();
    expect(panel.sent).toMatchObject([
      {
        styleContext: { pseudoState: 'hover' },
        changes: [{ property: 'background-color', after: 'red' }],
      },
    ]);
  });

  it('속성이 다르면 둘 다 그 상태에 저장한다', async () => {
    const panel = await setupIn('hover');
    await panel.preview('글자 검정, 마우스 올리면 배경 빨간색');
    expect(panel.stateRules()).toEqual([]);
    expect(panel.one.style.getPropertyValue('color')).toBe('black');
    expect(panel.one.style.getPropertyValue('background-color')).toBe('red');
    expect(panel.status()).not.toContain(SAME);
    await panel.click('확정');
    expect(panel.byState()).toEqual({ hover: { color: 'black', 'background-color': 'red' } });
  });

  it('다른 상태를 가리키면 나눠 저장한다', async () => {
    const panel = await setupIn('focus');
    await panel.preview(BOTH);
    expect(panel.status()).not.toContain(SAME);
    await panel.click('확정');
    expect(panel.byState()).toEqual({
      focus: { 'background-color': 'green' },
      hover: { 'background-color': 'red' },
    });
  });

  it('값까지 같으면 알리지 않는다', async () => {
    const panel = await setupIn('hover');
    await panel.preview('배경 빨간색, 마우스 올리면 배경 빨간색');
    expect(panel.status()).toBe('미리보기 적용됨: 1개 속성');
  });

  it('고르기로 만든 값끼리 겹쳐도 하나만 남기고 알린다', async () => {
    const panel = await setupIn('hover');
    await panel.preview('글자 얇게, 마우스 올리면 진하게');
    expect(panel.status()).not.toContain(SAME);
    await panel.click('글자 굵게');
    expect(panel.status()).toContain(SAME);
    await panel.click('확정');
    expect(panel.byState()).toEqual({ hover: { 'font-weight': 'bold' } });
  });

  it('AI 값과 같은 속성이면 말한 값 하나만 저장한다', async () => {
    const panel = await setupIn('hover', {
      aiPatches: [
        { target: 'self', declarations: [{ property: 'background-color', value: 'blue' }] },
        { target: 'parent', declarations: [{ property: 'color', value: 'blue' }] },
      ],
    });
    await panel.preview('보기 좋게 꾸며줘, 마우스 올리면 배경 빨간색');
    await panel.click('AI로 미리보기');
    expect(panel.one.style.getPropertyValue('background-color')).toBe('red');
    await panel.click('확정');
    expect(panel.items().flatMap(({ changes }) => changes)).toHaveLength(1);
    expect(panel.byState()).toEqual({ hover: { 'background-color': 'red' } });
  });
});

describe('화면 크기·위치 요청 (INT-20261225-011034)', () => {
  it('화면을 바꾸지 않고 확정한 뒤에만 저장한다', async () => {
    const panel = await setup();
    const before = panel.page.innerHTML;
    await panel.preview('모바일에서는 글자 14px');
    expect(panel.page.innerHTML).toBe(before);
    expect(panel.status()).toContain(
      '모바일 화면에서만 적용되도록 전달합니다. 지금 화면에서는 바뀌지 않습니다',
    );
    expect(panel.items()[0]?.structuredRequests).toBeUndefined();
    await panel.click('확정');
    const sent = sentOf(panel.items()[0]);
    expect(sent).toMatchObject({
      changes: [],
      styleRequest: '모바일에서는 글자 14px',
      structuredRequests: [
        {
          kind: 'responsive',
          viewport: { device: 'mobile' },
          declarations: [{ property: 'font-size', value: '14px' }],
        },
      ],
    });
    expect(panel.text()).toContain('화면 크기·위치 요청 1건');
    // 문장을 고치면 저장한 것을 지운다(FR-19).
    await panel.type('모바일에서는 글자 15px');
    expect(sentOf(panel.items()[0])).not.toHaveProperty('structuredRequests');
  });

  it('부모와 선택 요소의 조건을 대상별로 나눠 저장한다', async () => {
    const panel = await setup();
    const before = panel.page.innerHTML;
    await panel.preview('모바일에서는 글자 14px, 모바일에서는 세로로');
    expect(panel.page.innerHTML).toBe(before);
    await panel.click('확정');
    const [item] = panel.items();
    expect(sentOf(item)).toMatchObject({
      structuredRequests: [
        { declarations: [{ property: 'font-size', value: '14px' }] },
        {
          target: 'parent',
          declarations: [
            { property: 'display', value: 'flex' },
            { property: 'flex-direction', value: 'column' },
          ],
        },
      ],
      structuredParent: { reactTarget: { slotSelector: 'box' }, affectedCount: 2 },
    });
    expect(item?.parentChange).toBeUndefined();
  });

  it('부모 위치를 모르면 부모 요청은 저장하지 않고 알린다', async () => {
    const panel = await setup({ withParent: false });
    await panel.preview('모바일에서는 세로로');
    await panel.click('확정');
    expect(panel.items()[0]?.structuredRequests).toBeUndefined();
    expect(panel.text()).toContain('부모 위치를 찾지 못해');
  });

  it('고정과 겹침은 고른 것만 저장하고, 닫으면 그 구절만 뺀다', async () => {
    const panel = await setup();
    await panel.preview('글자 흰색, 위에 고정해줘');
    await panel.click('스크롤 영역 안에서 고정');
    expect(panel.status()).toContain('확정하면 에이전트에 전달합니다');
    await panel.click('닫기');
    expect(panel.textarea().value).toBe('글자 흰색');
    expect(panel.one.style.getPropertyValue('color')).toBe('white');
    await panel.click('확정');
    expect(panel.items()[0]?.structuredRequests).toBeUndefined();

    await panel.preview('다른 거에 가려져');
    expect(panel.find('확정')?.disabled).toBe(true);
    await panel.click('이 요소를 위로 올리기');
    await panel.click('확정');
    expect(sentOf(panel.items()[0])).toMatchObject({
      structuredRequests: [{ kind: 'raise-above', declarations: [], text: '다른 거에 가려져' }],
    });
  });

  it('8개를 넘으면 저장할 것이 없다고 알린다', async () => {
    const panel = await setup();
    const sizes = Array.from(
      { length: 8 },
      (_, at) => `${500 + at}px 이하에서는 글자 ${10 + at}px`,
    );
    await panel.preview(['위에 고정해줘', ...sizes].join(', '));
    expect(panel.find('확정')?.disabled).toBe(false);
    await panel.click('화면 위에 고정');
    expect(panel.status()).toContain('한 번에 8개까지');
    expect(panel.find('확정')?.disabled).toBe(true);
  });
});
