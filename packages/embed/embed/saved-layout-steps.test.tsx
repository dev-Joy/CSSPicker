import { afterEach, describe, expect, it } from 'vitest';
import { cleanupPanel, setup } from './testing/state-panel';

// INT-20261229-215442 — LayoutControls 버튼으로 확정한 부모·자식 배치가 초안에 정상 저장되는지 검증한다.

afterEach(cleanupPanel);

describe('LayoutControls button persistence across drafts', () => {
  it('saves parent layout changes from LayoutControls buttons and confirms into parentChange', async () => {
    const panel = await setup();
    await panel.click('가로');
    await panel.setGap('16');
    await panel.click('확정');

    const first = panel.items()[0];
    expect(first?.parentChange?.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'display', after: 'flex' }),
        expect.objectContaining({ property: 'gap', after: '16px' }),
      ]),
    );
  });

  it('applies CSS direct input alongside LayoutControls and confirms both', async () => {
    const panel = await setup();
    await panel.preview('color: #112233; padding: 12px');
    await panel.click('확정');

    const first = panel.items()[0];
    expect(first?.changes.map(({ property, after }) => [property, after])).toEqual([
      ['color', '#112233'],
      ['padding', '12px'],
    ]);
  });
});
