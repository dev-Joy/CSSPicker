import type { DomMoveMutation } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createEditItem } from '../lib/testing/edit-item';
import { cleanupDom, render } from '../lib/testing/render';
import { QueueItemRow } from './QueueItemRow';

afterEach(() => {
  cleanupDom();
});

const baseProps = {
  onTogglePreview: () => undefined,
  onConfirmInstance: () => undefined,
  onUndo: () => undefined,
  onRemove: () => undefined,
  onForceRelease: () => undefined,
  onResendUnknown: () => undefined,
};

const mutation: DomMoveMutation = {
  kind: 'dom_move',
  action: 'reorder',
  movedElementSource: null,
  referenceElementSource: null,
  newPosition: 'after',
  parentSelector: 'ul.list',
  movedSelector: '.item-a',
  referenceSelector: '.item-b',
  fromIndex: 0,
  toIndex: 1,
};

describe('QueueItemRow — dom_move', () => {
  it('renders dom_move summary and hides CSS preview checkbox', () => {
    const view = render(
      <QueueItemRow
        {...baseProps}
        item={createEditItem({
          kind: 'dom_move',
          domMove: mutation,
          changes: [],
          previewEnabled: false,
        })}
      />,
    );

    expect(view.container.textContent).toContain(
      '[순서 바꾸기] .item-a → .item-b 뒤 (1번째 → 2번째)',
    );
    expect(
      view.container.querySelector('input[type="checkbox"][aria-label^="미리보기"]'),
    ).toBeNull();
  });

  it('disables dom_move Undo and delete with lockDomMove, leaving style rows unaffected', () => {
    const buttonByText = (container: HTMLElement, text: string) =>
      Array.from(container.querySelectorAll('button')).find(
        (button) => button.textContent === text,
      ) as HTMLButtonElement | undefined;
    const domMoveItem = createEditItem({
      kind: 'dom_move',
      domMove: mutation,
      changes: [],
      previewEnabled: false,
      unknownAfterSync: true,
    });
    const moveView = render(<QueueItemRow {...baseProps} item={domMoveItem} lockDomMove />);
    expect(buttonByText(moveView.container, '되돌리기')?.disabled).toBe(true);
    expect(buttonByText(moveView.container, '삭제')?.disabled).toBe(true);
    moveView.unmount();

    const styleView = render(
      <QueueItemRow {...baseProps} item={createEditItem({ unknownAfterSync: true })} lockDomMove />,
    );
    expect(buttonByText(styleView.container, '되돌리기')?.disabled).toBe(false);
    expect(buttonByText(styleView.container, '삭제')?.disabled).toBe(false);
  });
});
