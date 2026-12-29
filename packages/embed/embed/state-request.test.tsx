import { act } from 'react';
import { PendingChangeDraftInputSchema } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

type Prop = 'fs' | 'pad' | 'dir' | 'gap';
type Said = { value: string; at: number };
type ModelStep = {
  text: string;
  said: Partial<Record<Prop, Said>>;
  hasChoice: boolean;
  confirmed: boolean;
};

const PROPS: readonly Prop[] = ['fs', 'pad', 'dir', 'gap'];
const isLayoutProp = (prop: Prop): prop is 'dir' | 'gap' => prop === 'dir' || prop === 'gap';

/**
 * 속성마다 값을 정한 때(`at`)만 적는 모델. 확정할 때마다 가장 나중에 정한 값과 저장된 값을 비교한다.
 * 화면의 기존 규칙을 따른다: 문장을 보이는 채로 확정하면 그 문장이 마지막 출처가 되고,
 * 컨트롤에 진 배치를 같은 말로 다시 적으면 컨트롤이 이기며, 방향이 없으면 간격을 적용하지 않는다.
 */
const runSourceModel = async (
  ui: Awaited<ReturnType<typeof setup>>,
  seed: number,
): Promise<void> => {
  let random = (seed + 1) * 2_654_435_761;
  const below = (count: number): number => {
    random = (Math.imul(random ^ (random >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return (random >>> 8) % count;
  };
  const choose = <T,>(values: readonly T[]): T => values[below(values.length)] as T;
  let now = 1;
  let history: ModelStep[] = [];
  let shown: ModelStep | undefined;
  /** 문장이 아닌 출처: 컨트롤, 처음 값으로, 확정한 값. */
  let others: Partial<Record<Prop, { value: string | undefined; at: number }>> = {};
  let controls = new Set<Prop>();
  let lost = new Set<string>();
  const log: string[] = [];

  const isSaidLast = (step: ModelStep | undefined, prop: Prop): boolean =>
    (step?.said[prop]?.at ?? -1) > (others[prop]?.at ?? 0);
  const valueOf = (prop: Prop): string | undefined =>
    isSaidLast(shown, prop) ? shown?.said[prop]?.value : others[prop]?.value;
  const show = (
    text: string,
    values: Partial<Record<Prop, string>>,
    hasChoice: boolean,
    confirmed = false,
  ): void => {
    const said: ModelStep['said'] = {};
    for (const prop of PROPS) {
      const value = values[prop];
      if (value !== undefined) {
        said[prop] = { value, at: controls.has(prop) && lost.has(`${prop}${value}`) ? 0 : now };
      }
    }
    shown = { text, said, hasChoice, confirmed };
    history = [...(history.at(-1)?.text === text ? history.slice(0, -1) : history), shown];
  };
  const valuesOf = (step: ModelStep): Partial<Record<Prop, string>> =>
    Object.fromEntries(
      PROPS.flatMap((prop) => {
        const said = step.said[prop];
        return said === undefined ? [] : [[prop, said.value]];
      }),
    );

  const actions: Record<string, () => Promise<void>> = {
    문장: async () => {
      const values: Partial<Record<Prop, string>> = {};
      const parts: string[] = [];
      const kind = below(6);
      if (kind === 2 || kind === 3) {
        values.dir = choose(['row', 'column']);
        values.gap = choose(['10px', '12px']);
        parts.push(values.dir === 'row' ? '가로로 나란히' : '세로로 나란히', `간격 ${values.gap}`);
      }
      if (kind !== 2 && kind !== 5) {
        values.fs = choose(['20px', '24px']);
        parts.push(`글자 ${values.fs}`);
      }
      if (kind === 1 || kind === 5) {
        values.pad = choose(['10px', '12px']);
        parts.push(`패딩 ${values.pad}`);
      }
      const hasChoice = kind === 4;
      if (hasChoice) {
        parts.push('여백 넓게');
      }
      const text = parts.join(', ');
      const same = history.at(-1);
      await ui.preview(text);
      // 이미 고른 답은 같은 문장을 다시 적용할 때만 남는다.
      const kept = same?.text === text && shown?.text === text ? same.said.pad?.value : undefined;
      show(
        text,
        hasChoice && kept !== undefined ? { ...values, pad: kept } : values,
        hasChoice,
        same?.text === text && same.confirmed,
      );
    },
    실패: async () => {
      await ui.preview('예쁘게');
      shown = undefined;
    },
    지움: async () => {
      await ui.type('');
      shown = undefined;
      if (controls.size === 0) {
        lost = new Set();
      }
    },
    편집: async () => {
      const prop = choose(['fs', 'pad'] as const);
      const value = choose(['30px', '40px']);
      await settle(() =>
        ui.store().updateDraft(ui.items()[0]?.changeId ?? '', {
          edits: { [prop === 'fs' ? 'font-size' : 'padding']: value },
        }),
      );
      // 같은 값으로 바꾼 것은 바뀐 것이 아니다.
      if (others[prop]?.value !== value) {
        others[prop] = { value, at: now };
      }
    },
    배치: async () => {
      const prop = valueOf('dir') === undefined ? 'dir' : choose(['dir', 'gap'] as const);
      const value = prop === 'dir' ? choose(['row', 'column']) : choose(['30px', '40px']);
      // 간격 입력란은 취소한 뒤에도 적은 숫자가 남아, 같은 숫자를 넣으면 바뀐 것이 없다.
      if (prop === 'gap' && ui.gapText() === value.replace('px', '')) {
        return;
      }
      await (prop === 'dir'
        ? ui.click(value === 'row' ? '가로' : '세로')
        : ui.setGap(value.replace('px', '')));
      const values = shown === undefined ? {} : valuesOf(shown);
      lost = new Set(
        (['dir', 'gap'] as const).flatMap((it) => {
          const said = values[it];
          return said !== undefined && (it === prop || lost.has(`${it}${said}`))
            ? [`${it}${said}`]
            : [];
        }),
      );
      controls.add(prop);
      others[prop] = { value, at: now };
    },
    고르기: async () => {
      if (shown?.hasChoice !== true) {
        return;
      }
      const value = choose(['16px', '24px']);
      await ui.click('안쪽 여백');
      await ui.click(value === '16px' ? '보통 16px' : '강하게 24px');
      shown.said.pad = { value, at: now };
      shown.confirmed = false;
    },
    되돌림: async () => {
      if (ui.find('처음 값으로') === undefined) {
        return;
      }
      await ui.click('처음 값으로');
      controls = new Set();
      others = {
        ...others,
        dir: { value: undefined, at: now },
        gap: { value: undefined, at: now },
      };
      for (const prop of ['dir', 'gap'] as const) {
        const said = shown?.said[prop];
        if (said !== undefined) {
          said.at = now + 0.5;
        }
      }
    },
    취소: async () => {
      // 미리보기가 없으면 누를 수 없고 이력도 남는다.
      if (ui.find('미리보기 취소')?.disabled !== false) {
        return;
      }
      await ui.click('미리보기 취소');
      if (controls.size > 0) {
        // 확정하지 않은 컨트롤 값은 앞서 저장한 값으로 돌아간다.
        for (const prop of ['dir', 'gap'] as const) {
          others[prop] = { value: saved[prop], at: now };
        }
      }
      history = [];
      shown = undefined;
      controls = new Set();
      lost = new Set();
    },
    확정: async () => {
      const button = ui.find('확정');
      if (button === undefined || button.disabled) {
        return;
      }
      await ui.click('확정');
      for (const prop of PROPS) {
        const said = shown?.said[prop];
        if (shown !== undefined && said !== undefined) {
          if (!isLayoutProp(prop)) {
            said.at = now;
          }
          if (isSaidLast(shown, prop) || said.at === now) {
            others[prop] = { value: said.value, at: said.at - 0.25 };
          }
        }
      }
      // 방향이 없는 부모에는 간격을 적용하지 않는다(`먼저 가로 또는 세로를 고르세요`).
      if (others.dir?.value === undefined && others.gap?.value !== undefined) {
        others.gap = { value: undefined, at: now };
      }
      if (shown !== undefined) {
        shown.confirmed = true;
      }
      shown = undefined;
      controls = new Set();
      lost = new Set();
      const item = ui.items()[0];
      const own = changesOf(item);
      const parent = Object.fromEntries(
        (item?.parentChange?.changes ?? []).map(({ property, after }) => [property, after]),
      );
      saved = { dir: parent['flex-direction'], gap: parent['gap'] };
      expect(
        { fs: own['font-size'], pad: own['padding'], ...saved },
        `${seed}: ${log.join(' > ')}`,
      ).toEqual(Object.fromEntries(PROPS.map((prop) => [prop, others[prop]?.value])));
    },
    '글자 더 크게': () => adjust('fs', 2),
    '간격 더 늘려': () => adjust('gap', 4),
    '아까 걸로': async () => {
      await ui.preview('아까 걸로');
      if (history.length === 0 || history.at(-1)?.confirmed === true) {
        return;
      }
      history = history.slice(0, -1);
      const previous = history.at(-1);
      if (previous === undefined) {
        shown = undefined;
        if (controls.size === 0) {
          lost = new Set();
        }
        return;
      }
      show(previous.text, valuesOf(previous), previous.hasChoice, previous.confirmed);
    },
  };
  let saved: Partial<Record<'dir' | 'gap', string | undefined>> = {};
  const adjust = async (prop: 'fs' | 'gap', by: number): Promise<void> => {
    const phrase = prop === 'fs' ? '글자 더 크게' : '간격 더 늘려';
    const basis = history.at(-1);
    await ui.preview(phrase);
    const said = basis?.said[prop];
    if (basis === undefined || said === undefined || !isSaidLast(basis, prop)) {
      expect(ui.textarea().value, `${seed}: ${log.join(' > ')}`).toBe(phrase);
      return;
    }
    expect(ui.textarea().value, `${seed}: ${log.join(' > ')}`).not.toBe(phrase);
    // 미리보는 문장의 배치는 컨트롤에 졌어도 문장에 남는다.
    const keepsLost = shown === basis && !basis.confirmed;
    const values = Object.fromEntries(
      Object.entries(valuesOf(basis)).filter(
        ([key]) => isSaidLast(basis, key as Prop) || (keepsLost && isLayoutProp(key as Prop)),
      ),
    );
    show(
      ui.textarea().value,
      { ...values, [prop]: `${Number.parseInt(said.value, 10) + by}px` },
      basis.hasChoice && basis.said.pad === undefined,
    );
  };

  const run = async (name: string): Promise<void> => {
    now += 1;
    log.push(name);
    await actions[name]?.();
    log.push(`[${ui.textarea().value}]`);
  };
  const names = Object.keys(actions);
  await run('문장');
  for (let at = 0; at < 9; at += 1) {
    await run(choose([...names, '편집', '배치', '문장']));
  }
  await run('글자 더 크게');
  await run('확정');
};

describe('앞 요청 이어받기 (INT-20261225-011040)', () => {
  it('화면 크기 요청을 잃지 않고, 어느 값인지 먼저 묻는다', async () => {
    const ui = await setup();
    await ui.preview('글자 크게, 모바일에서는 글자 14px');
    await ui.preview('조금 더');
    expect(ui.one.style.fontSize).toBe('1.25em');
    await ui.click('글자 크기');
    expect(ui.textarea().value).toBe('font-size: 1.375em, 모바일에서는 글자 14px');
    await ui.click('확정');
    expect(ui.items()[0]?.structuredRequests).toMatchObject([
      { kind: 'responsive', declarations: [{ property: 'font-size', value: '14px' }] },
    ]);
    expect(changesOf(ui.items()[0])).toEqual({ 'font-size': '1.375em' });
    await ui.preview('모바일에서는 글자 14px');
    await ui.preview('조금 더');
    expect(ui.status()).toContain('얼마로 바꿀지 적어 주세요');
    expect(ui.textarea().value).toBe('조금 더');
    await ui.click('확정');
    expect(ui.textarea().value).toBe('모바일에서는 글자 14px');
    expect(ui.items()[0]?.structuredRequests).toHaveLength(1);
  });

  it('고른 위치 요청도 문장과 함께 남는다', async () => {
    const ui = await setup();
    await ui.preview('글자 크게, 위에 고정해줘');
    await ui.click('화면 위에 고정');
    await ui.preview('글자 더 크게');
    await ui.click('확정');
    expect(changesOf(ui.items()[0])).toEqual({ 'font-size': '1.375em' });
    expect(ui.items()[0]?.structuredRequests).toMatchObject([
      { kind: 'pin-viewport', text: '위에 고정해줘' },
    ]);
  });

  it('간격은 바꾸고 다른 배치는 남긴다', async () => {
    const ui = await setup();
    await ui.preview('가로로 나란히, 간격 8px');
    await ui.preview('조금 더');
    expect(ui.textarea().value).toBe('가로로 나란히, 간격 12px');
  });

  it('확정한 값을 상태별로 이어받고, 컨트롤로 바꾼 값은 안내한다 (AC-11)', async () => {
    const ui = await setup();
    await ui.preview('마우스 올리면 글자 크게');
    await ui.click('확정');
    await ui.preview('아까 걸로');
    expect(ui.status()).toContain('변경 목록에서 지워 주세요');
    await ui.preview('조금 더');
    await ui.click('확정');
    const [own, hover] = ui.items();
    expect(own?.styleRequest).toBe('마우스 올리면 font-size: 1.375em');
    expect(changesOf(hover)).toEqual({ 'font-size': '1.375em' });
    await settle(() =>
      ui.store().updateDraft(hover?.changeId ?? '', { edits: { 'font-size': '30px' } }),
    );
    await ui.preview('조금 더');
    expect(ui.status()).toContain('컨트롤로 값이 바뀌었어요');
  });

  it.each([
    ['확정 전', ['gap'], '가로로 나란히, '],
    ['확정하고 컨트롤 미리보기 중', ['확정', 'gap'], ''],
    ['컨트롤 값까지 따로 확정한 뒤', ['확정', 'gap', '확정'], ''],
    ['컨트롤 값과 함께 확정한 뒤', ['gap', '확정'], ''],
  ] as const)(
    '간격을 컨트롤로 바꾸면 이어받지 않는다: %s (§7·AC-11)',
    async (_name, actions, layout) => {
      const ui = await setup();
      await ui.preview('가로로 나란히, 간격 10px');
      for (const action of actions) {
        await (action === 'gap' ? ui.setGap('30') : ui.click(action));
      }
      await ui.preview('조금 더');
      expect(ui.status()).toContain('컨트롤로 값이 바뀌었어요');
      expect(ui.textarea().value).toBe('조금 더');
      // 문장으로 다시 정하면 그 값에서 이어 간다.
      await ui.preview(`${layout}간격 12px`);
      await ui.preview('조금 더');
      expect(ui.textarea().value).toBe(`${layout}간격 16px`);
    },
  );

  it('확정하기 전에 컨트롤로 바꾼 값도 안내하고, 바꾸지 않은 값은 이어 간다', async () => {
    const ui = await setup();
    await ui.preview('글자 20px, 패딩 10px');
    const control = (edits: Record<string, string>): Promise<void> =>
      settle(() => ui.store().updateDraft(ui.items()[0]?.changeId ?? '', { edits }));
    await control({ padding: '30px' });
    await ui.preview('글자 조금 더');
    await ui.preview('글자 더 크게');
    // 옛 `패딩 10px` 을 다시 쓰면 컨트롤로 바꾼 30px 을 덮는다.
    expect(ui.textarea().value).toBe('font-size: 22px');
    await control({ 'font-size': '40px' });
    await ui.preview('글자 더 크게');
    expect(ui.status()).toContain('컨트롤로 값이 바뀌었어요');
    await ui.preview('font-size: 22px, 패딩 10px');
    await ui.preview('글자 더 크게');
    expect(ui.textarea().value).toBe('font-size: 24px, 패딩 10px');
  });

  it.each([[[]], [['확정']]])(
    '컨트롤로 바꾼 값은 다른 속성을 이어받아 확정해도 남는다 (먼저 %j)',
    async (actions: readonly string[]) => {
      const ui = await setup();
      await ui.preview('글자 20px, 패딩 10px');
      for (const action of actions) {
        await ui.click(action);
      }
      const id = ui.items()[0]?.changeId ?? '';
      await settle(() => ui.store().updateDraft(id, { edits: { padding: '30px' } }));
      await ui.preview('글자 더 크게');
      expect(ui.textarea().value).toBe('font-size: 22px');
      await ui.click('확정');
      expect(changesOf(ui.items()[0])).toEqual({ 'font-size': '22px', padding: '30px' });
    },
  );

  it.each([
    ['확정 전', ['gap']],
    ['확정하고 컨트롤 미리보기 중', ['확정', 'gap']],
    ['컨트롤 값까지 따로 확정한 뒤', ['확정', 'gap', '확정']],
    ['컨트롤 값과 함께 확정한 뒤', ['gap', '확정']],
    ['문장을 지우고 컨트롤을 쓴 뒤', ['지움', '가로', 'gap']],
  ] as const)(
    '컨트롤로 바꾼 간격은 다른 속성을 이어받아 확정해도 남는다: %s',
    async (_name, actions) => {
      const ui = await setup();
      await ui.preview('가로로 나란히, 간격 10px, 글자 20px');
      for (const action of actions) {
        await (action === 'gap'
          ? ui.setGap('30')
          : action === '지움'
            ? ui.type('')
            : ui.click(action));
      }
      await ui.preview('글자 더 크게');
      expect(ui.textarea().value).toContain('font-size: 22px');
      await ui.click('확정');
      expect(ui.items()[0]?.parentChange?.changes).toContainEqual(
        expect.objectContaining({ property: 'gap', after: '30px' }),
      );
    },
  );

  it('확정한 뒤 컨트롤로 바꾼 방향도 다른 속성을 이어받을 때 남는다', async () => {
    const ui = await setup();
    await ui.preview('가로로 나란히, 글자 20px');
    await ui.click('확정');
    await ui.click('세로');
    await ui.preview('글자 더 크게');
    await ui.click('확정');
    expect(ui.items()[0]?.parentChange?.changes).toContainEqual(
      expect.objectContaining({ property: 'flex-direction', after: 'column' }),
    );
    expect(changesOf(ui.items()[0])).toEqual({ 'font-size': '22px' });
  });

  it('컨트롤 뒤에 고른 정도를 이어받는다', async () => {
    const ui = await setup();
    const setPadding = (padding: string): Promise<void> =>
      settle(() => ui.store().updateDraft(ui.items()[0]?.changeId ?? '', { edits: { padding } }));
    await ui.preview('글자 20px, 여백 넓게');
    await setPadding('30px');
    await ui.click('안쪽 여백');
    await ui.click('보통 16px');
    await ui.preview('글자 더 크게');
    await ui.click('확정');
    expect(changesOf(ui.items()[0])).toEqual({ 'font-size': '22px', padding: '16px' });

    await ui.preview('여백 넓게');
    await ui.click('안쪽 여백');
    await ui.click('보통 16px');
    await setPadding('30px');
    await ui.click('강하게 24px');
    await ui.preview('조금 더');
    expect(ui.textarea().value).toBe('padding: 28px');
  });

  it('`처음 값으로` 되돌린 배치는 이어받지 않는다', async () => {
    const ui = await setup();
    await ui.preview('가로로 나란히, 간격 10px, 글자 20px');
    await ui.click('확정');
    await ui.click('처음 값으로');
    await ui.preview('간격 조금 더');
    expect(ui.status()).toContain('컨트롤로 값이 바뀌었어요');
    await ui.preview('글자 더 크게');
    await ui.click('확정');
    expect(ui.items()[0]?.parentChange).toBeUndefined();
    expect(changesOf(ui.items()[0])).toEqual({ 'font-size': '22px' });
  });

  it('컨트롤의 배치만 남은 실패한 문장은 이력에 넣지 않는다', async () => {
    const ui = await setup();
    await ui.preview('글자 20px');
    await ui.click('세로');
    await ui.preview('예쁘게');
    await ui.preview('조금 더');
    expect(ui.textarea().value).toBe('font-size: 22px');
  });

  it.each(Array.from({ length: Number(process.env['MODEL_SEEDS'] ?? 40) }, (_, seed) => seed))(
    '섞어 써도 확정한 값은 속성마다 마지막 출처의 값이다 (순서 %i)',
    async (seed) => {
      const ui = await setup();
      await runSourceModel(ui, seed);
    },
  );

  it('한쪽만 컨트롤로 바꿨으면 나머지 쪽을 잃지 않도록 적용하지 않고 안내한다', async () => {
    const ui = await setup();
    await ui.preview('글자 20px, 패딩 10px');
    const id = ui.items()[0]?.changeId ?? '';
    await settle(() => ui.store().updateDraft(id, { edits: { 'padding-top': '30px' } }));
    await ui.preview('글자 더 크게');
    expect(ui.status()).toContain('컨트롤로 값이 바뀌었어요');
    expect(ui.textarea().value).toBe('글자 더 크게');
  });

  it.each([
    ['패딩 10px', { 'padding-top': '30' }, false],
    ['패딩 10px', { 'padding-top': '30' }, true],
    ['모서리 10px', { 'border-top-left-radius': '30' }, false],
  ])('%s 의 한쪽만 컨트롤로 바꿔도 이어받지 않는다', async (sentence, edits, isConfirmed) => {
    const ui = await setup();
    await ui.preview(sentence);
    if (isConfirmed) {
      await ui.click('확정');
    }
    await settle(() => ui.store().updateDraft(ui.items()[0]?.changeId ?? '', { edits }));
    await ui.preview('조금 더');
    expect(ui.status()).toContain('컨트롤로 값이 바뀌었어요');
  });

  it.each(['아까 걸로', '다 취소'])(
    '실행하지 않은 `%s` 는 전달하는 문장에서 뺀다',
    async (phrase) => {
      const ui = await setup();
      await ui.preview('글자 크게');
      await ui.type(phrase);
      expect(ui.status()).toContain('Enter를 누르면');
      await settle(() => ui.find('초안 모두 전송')?.click());
      expect(ui.items()[0]?.styleRequest).toBe('글자 크게');
    },
  );

  it('이어받을 것이 없는 `다 취소` 도 전달하지 않는다', async () => {
    const ui = await setup();
    await ui.type('다 취소');
    await ui.pick('two');
    expect(ui.items()[0]?.styleRequest ?? '').toBe('');
  });

  it('실행하지 않은 말은 이어받을 문장과 함께 전달한다', async () => {
    const ui = await setup();
    await ui.preview('글자 크게');
    await ui.type('조금 더');
    await settle(() => ui.find('초안 모두 전송')?.click());
    expect(ui.items()[0]?.styleRequest).toBe('글자 크게, 조금 더');
    expect(ui.one.style.fontSize).toBe('');
  });

  it('범위를 바꾸면 이력을 지운다 (AC-10)', async () => {
    const ui = await setup();
    await ui.preview('글자 크게');
    await ui.chooseScope('component');
    await ui.preview('조금 더');
    expect(ui.status()).toContain('먼저 바꿀 것을 적어 주세요');
    expect(ui.generated).toHaveLength(0);
  });

  it('고른 상태의 항목에서 그 상태를 말한 값을 이어받는다', async () => {
    const ui = await setup();
    await ui.setState('hover');
    await ui.confirm('마우스 올리면 글자 20px');
    expect(ui.byState()).toEqual({ hover: { 'font-size': '20px' } });
    await ui.preview('조금 더');
    expect(ui.textarea().value).toBe('font-size: 22px');
    expect(ui.one.style.fontSize).toBe('22px');
    expect(ui.stateRules()).toEqual([]);
    await ui.click('확정');
    expect(ui.byState()).toEqual({ hover: { 'font-size': '22px' } });
    await settle(() =>
      ui.store().updateDraft(ui.items()[0]?.changeId ?? '', { edits: { 'font-size': '30px' } }),
    );
    await ui.preview('조금 더');
    expect(ui.status()).toContain('컨트롤로 값이 바뀌었어요');
  });

  it('같은 상태의 말에 밀린 값의 안내는 이어받은 뒤에도 남는다', async () => {
    const notice = '같은 속성은 하나만 쓸 수 있어';
    const ui = await setup();
    await ui.setState('hover');
    await ui.preview('글자 16px, 마우스 올리면 글자 20px');
    expect(ui.status()).toContain(notice);
    await ui.preview('조금 더');
    expect(ui.textarea().value).toBe('글자 16px, 마우스 올리면 font-size: 22px');
    expect(ui.status()).toContain(notice);
    expect(ui.status()).toContain('이어서 적용했어요');
    await ui.click('확정');
    expect(ui.byState()).toEqual({ hover: { 'font-size': '22px' } });
  });

  it('밀어낸 값을 컨트롤로 바꾸면 밀린 값을 되살리지 않고 안내한다', async () => {
    const ui = await setup();
    await ui.setState('hover');
    await ui.preview('패딩 5px, 글자 20px, 마우스 올리면 패딩 10px');
    await settle(() =>
      ui.store().updateDraft(ui.items()[0]?.changeId ?? '', { edits: { padding: '30px' } }),
    );
    await ui.preview('글자 더 크게');
    expect(ui.status()).toContain('컨트롤로 값이 바뀌었어요');
    expect(ui.textarea().value).toBe('글자 더 크게');
  });

  it.each([
    ['글자 20px, 보기 좋게 꾸며줘', false],
    ['글자 20px, 보기 좋게 꾸며줘, 마우스 올리면 배경 빨간색', true],
  ])('이력이 있는 채 AI 생성 중에 상태를 바꾼다: %s', async (sentence, isAborted) => {
    const ui = await setup();
    await ui.preview('글자 10px');
    await ui.preview(sentence);
    const release = ui.holdAi();
    await ui.click('AI로 미리보기');
    expect(ui.generated).toHaveLength(1);
    await ui.preview('조금 더');
    expect(ui.status()).toContain('AI 미리보기를 먼저 확정하거나 취소해 주세요');
    await ui.setState('hover');
    await release();
    expect(ui.one.style.opacity).toBe(isAborted ? '' : '0.5');
    await ui.preview('조금 더');
    if (isAborted) {
      expect(ui.textarea().value).toBe('조금 더');
      await ui.click('글자 크기');
      expect(ui.one.style.fontSize).toBe('22px');
      await ui.preview('아까 걸로');
      expect(ui.textarea().value).toBe(sentence);
    } else {
      expect(ui.status()).toContain('AI 미리보기를 먼저 확정하거나 취소해 주세요');
      await ui.click('확정');
      expect(ui.byState()).toEqual({
        hover: { 'font-size': '20px', opacity: '0.5' },
      });
    }
  });

  it('이어받는 말을 적는 중에 상태를 바꿔도 안내와 이력이 남는다', async () => {
    const ui = await setup();
    await ui.preview('마우스 올리면 글자 20px');
    await ui.type('조금 더');
    await ui.setState('hover');
    expect(ui.status()).toContain('Enter를 누르면');
    expect(ui.one.style.fontSize).toBe('20px');
    await ui.click('미리보기 적용');
    expect(ui.one.style.fontSize).toBe('22px');
  });

  it.each([[[]], [['확정']]])(
    '조건부 배치를 남긴 채 이어받는다 (먼저 %j)',
    async (actions: readonly string[]) => {
      const ui = await setup();
      await ui.preview('가로로 나란히, 간격 8px, 모바일에서는 세로로 나란히');
      for (const action of actions) {
        await ui.click(action);
      }
      await ui.preview('간격 조금 더');
      expect(ui.textarea().value).toBe('가로로 나란히, 간격 12px, 모바일에서는 세로로 나란히');
      await ui.click('확정');
      const [item] = ui.items();
      expect(item?.parentChange?.changes).toContainEqual(
        expect.objectContaining({ property: 'gap', after: '12px' }),
      );
      expect(item?.structuredRequests).toMatchObject([
        {
          kind: 'responsive',
          target: 'parent',
          declarations: expect.arrayContaining([{ property: 'flex-direction', value: 'column' }]),
        },
      ]);
    },
  );

  it('확정한 여백이 앞서 민 값을 덮어도 컨트롤로 바꾼 것으로 보지 않는다', async () => {
    const ui = await setup();
    (ui.one.parentElement as HTMLElement).style.display = 'flex';
    await ui.preview('이것만 오른쪽 끝으로');
    await ui.click('확정');
    expect(Object.keys(ui.items()[0]?.placed ?? {})).toContain('margin-left');
    await ui.preview('마진 10px');
    await ui.click('확정');
    await ui.preview('조금 더');
    expect(ui.textarea().value).toBe('margin: 14px');
  });

  it.each([
    '글자 좀 굵고 크게 해주세요',
    '글자 굵고 크게',
    '마우스 올리면 글자 굵고 크게',
    '글자 좀 굵고 크게 해주세요, 말줄임',
  ])('따로 말한 속성이 둘이면 한 구절이어도 고르게 한다: %s (FR-6)', async (sentence) => {
    const state = sentence.startsWith('마우스') ? '마우스 올리면 ' : '';
    const ui = await setup();
    await ui.preview(sentence);
    await ui.preview('조금 더');
    expect(ui.textarea().value).toBe('조금 더');
    expect(ui.find(`${state}글자 굵기`)).toBeDefined();
    await ui.click(`${state}글자 크기`);
    await ui.click('확정');
    expect(ui.byState()[state === '' ? 'default' : 'hover']).toMatchObject({
      'font-size': '1.375em',
      'font-weight': 'bold',
    });
  });

  it('한 낱말이 펼쳐진 속성들은 한 대상으로 본다 (FR-6)', async () => {
    const ui = await setup();
    await ui.preview('말줄임');
    await ui.preview('조금 더');
    expect(ui.find('말줄임')).toBeUndefined();
    expect(ui.status()).toContain('얼마로 바꿀지 적어 주세요');
    await ui.preview('글자 크게, 말줄임');
    await ui.preview('조금 더');
    expect(ui.find('글자 크기')).toBeDefined();
    expect(ui.find('말줄임')).toBeDefined();
  });

  type Ui = Awaited<ReturnType<typeof setup>>;
  const BIG = '글자 크게';
  const PIN = `${BIG}, 위에 고정해줘`;
  const DARK = '마우스 올리면 더 진하게';
  const previewAi = async (ui: Ui): Promise<void> => {
    await ui.preview(BIG);
    await ui.preview('예쁘게');
    await ui.click('AI로 미리보기');
    expect(ui.one.style.opacity).toBe('0.5');
  };
  const press = (ui: Ui, key: string): Promise<void> =>
    settle(() => ui.textarea().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
  const CONFIRMED = '변경 목록에서 지워 주세요';
  const EMPTY = '먼저 바꿀 것을 적어 주세요';

  // [경로, 준비, 이어받는 말을 적은 뒤 할 일, 입력란, 다른 요소를 고른 뒤 남는 문장, `방금 거 취소` 안내]
  it.each<[string, (ui: Ui) => Promise<void>, (ui: Ui) => Promise<void>, string, string, string]>([
    ['닫기', (ui) => ui.preview(PIN), (ui) => ui.click('닫기'), BIG, BIG, '앞 변경으로 되돌렸어요'],
    [
      '배경색 정하기',
      (ui) => ui.preview(`${BIG}, ${DARK}`),
      (ui) => ui.click('배경색 정하기'),
      `${BIG}, 마우스 올리면 배경색 `,
      `${BIG}, 마우스 올리면 배경색 `,
      '앞 변경으로 되돌렸어요',
    ],
    [
      '문장을 바꾸지 않는 고르기',
      (ui) => ui.preview(PIN),
      (ui) => ui.click('화면 위에 고정'),
      '조금 더',
      `${PIN}, 조금 더`,
      '앞 변경으로 되돌렸어요',
    ],
    ['확정', (ui) => ui.preview(BIG), (ui) => ui.click('확정'), BIG, BIG, CONFIRMED],
    [
      '미리보기 취소',
      (ui) => ui.preview(BIG),
      (ui) => ui.click('미리보기 취소'),
      '조금 더',
      '조금 더',
      EMPTY,
    ],
    [
      '추천 문장',
      (ui) => ui.preview('배경 파란색'),
      async (ui) => {
        await ui.type('글자 크');
        await press(ui, 'ArrowDown');
        await press(ui, 'Enter');
      },
      BIG,
      BIG,
      '앞 변경으로 되돌렸어요',
    ],
    [
      '스타일 가져오기',
      (ui) => ui.preview(BIG),
      (ui) => ui.copyStyle({ 'background-color': 'rgb(1, 2, 3)' }),
      `${BIG}, 조금 더`,
      `${BIG}, 조금 더`,
      EMPTY,
    ],
    [
      'AI 미리보기',
      previewAi,
      async () => undefined,
      '조금 더',
      '예쁘게, 조금 더',
      'AI 미리보기를 먼저 확정하거나 취소해 주세요',
    ],
    ['AI 확정', previewAi, (ui) => ui.click('확정'), '예쁘게', '예쁘게', CONFIRMED],
  ])(
    '이어받는 말을 적은 뒤 입력란이 바뀌면 이력도 맞는다: %s',
    async (_name, prepare, act, input, left, notice) => {
      for (const isLeaving of [true, false]) {
        const ui = await setup();
        await prepare(ui);
        await ui.type('조금 더');
        await act(ui);
        expect(ui.textarea().value).toBe(input);
        if (isLeaving) {
          await ui.pick('two');
          expect(ui.items()[0]?.styleRequest).toBe(left);
        } else {
          await ui.preview('방금 거 취소');
          expect(ui.status()).toContain(notice);
        }
        cleanupPanel();
      }
    },
  );

  it.each([
    ['AI 만 쓴 문장', '예쁘게'],
    ['섞어 쓴 문장', '배경 파란색, 예쁘게'],
  ])('확정한 AI 결과는 되돌리지 않고 안내한다: %s (§7)', async (_name, sentence) => {
    const ui = await setup();
    await ui.preview(BIG);
    await ui.preview(sentence);
    await ui.click('AI로 미리보기');
    await ui.click('확정');
    const saved = ui.byState();
    for (const phrase of ['방금 거 취소', '방금 거 말고 글자 빨간색']) {
      await ui.preview(phrase);
      expect(ui.status()).toContain(CONFIRMED);
      expect(ui.textarea().value).toBe(phrase);
    }
    await ui.preview('조금 더');
    // 확정한 적 없는 앞 문장을 되살리지 않는다.
    expect(ui.status()).toContain('적어 주세요');
    expect(ui.textarea().value).toBe('조금 더');
    expect(ui.one.style.fontSize).toBe('');
    expect(ui.byState()).toEqual(saved);
  });

  describe('실패한 문장 모으기를 켠 패널 (AC-15)', () => {
    const start = async () => {
      const ui = await setup({ collectsUnparsed: true });
      vi.useFakeTimers();
      /** 자동 해석 0.7초와 입력 없음 5초가 지난다. */
      const idle = (): Promise<void> =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(5_700);
        });
      return { ui, idle };
    };

    it('이어받는 말은 5초를 기다리거나 적용해도 기록하지 않는다', async () => {
      const { ui, idle } = await start();
      await ui.type('조금 더');
      await idle();
      await ui.click('미리보기 적용');
      expect(ui.status()).toContain('먼저 바꿀 것을 적어 주세요');
      await ui.type('글자 크게');
      await idle();
      await ui.type('조금 더');
      await idle();
      expect(ui.one.style.fontSize).toBe('1.25em');
      await ui.click('미리보기 적용');
      expect(ui.textarea().value).toBe('font-size: 1.375em');
      await idle();
      expect(ui.unparsed).toEqual([]);
      await ui.type('조금 더, 예쁘게');
      await idle();
      expect(ui.unparsed).toEqual([['예쁘게']]);
    });

    it('범위를 바꿔 앞 문장에 붙은 이어받는 말도 기록하지 않는다', async () => {
      const { ui, idle } = await start();
      await ui.preview('글자 크게');
      await ui.type('조금 더');
      await ui.chooseScope('component');
      expect(ui.textarea().value).toBe('글자 크게, 조금 더');
      await ui.click('미리보기 적용');
      await ui.type('글자 크게, 조금 더, 예쁘게');
      await idle();
      expect(ui.unparsed).toEqual([['예쁘게']]);
    });
  });
});
