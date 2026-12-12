import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { createEditItem } from '../lib/testing/edit-item';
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

const buttonByText = (container: HTMLElement, text: string): HTMLButtonElement =>
  Array.from(container.querySelectorAll('button')).find((button) =>
    button.textContent?.includes(text),
  ) as HTMLButtonElement;

describe('QueueItemRow', () => {
  it('summarizes styleRequest-only items instead of "변경 없음" (INT-20261206-005538 FR-11)', () => {
    const short = render(
      <QueueItemRow
        {...baseProps}
        item={createEditItem({ changes: [], styleRequest: ' 배경색 토마토로 ' })}
      />,
    );
    expect(short.container.textContent).toContain('스타일 요청: 배경색 토마토로');
    expect(short.container.textContent).not.toContain('변경 없음');
    cleanupDom();

    const long = 'a'.repeat(41);
    const truncated = render(
      <QueueItemRow {...baseProps} item={createEditItem({ changes: [], styleRequest: long })} />,
    );
    expect(truncated.container.textContent).toContain(`스타일 요청: ${'a'.repeat(40)}…`);
    expect(truncated.container.textContent).not.toContain(long);
    cleanupDom();

    const withRaw = render(
      <QueueItemRow
        {...baseProps}
        item={createEditItem({ changes: [], rawCss: 'color: red;', styleRequest: '토마토' })}
      />,
    );
    expect(withRaw.container.textContent).toContain('Raw CSS');
    expect(withRaw.container.textContent).not.toContain('스타일 요청:');
  });

  it('locks Undo for claimed items and force-releases only after a second confirmation', () => {
    const onUndo = vi.fn();
    const onForceRelease = vi.fn();
    const item = createEditItem({ changeId: 's1', serverId: 's1', status: 'claimed' });
    const { container } = render(
      <QueueItemRow {...baseProps} item={item} onUndo={onUndo} onForceRelease={onForceRelease} />,
    );

    const undo = buttonByText(container, 'Undo');
    expect(undo.disabled).toBe(true);
    act(() => undo.click());
    expect(onUndo).not.toHaveBeenCalled();
    expect(container.textContent).toContain('에이전트 반영 중');

    const release = buttonByText(container, '강제 해제');
    act(() => release.click());
    expect(onForceRelease).not.toHaveBeenCalled();

    const confirm = buttonByText(container, '해제 확인');
    act(() => confirm.click());
    expect(onForceRelease).toHaveBeenCalledTimes(1);
    expect(onForceRelease).toHaveBeenCalledWith(item);
  });

  it('offers resend/delete for unknownAfterSync items (E-04)', () => {
    const onResendUnknown = vi.fn();
    const onRemove = vi.fn();
    const item = createEditItem({
      changeId: 'u1',
      serverId: 'u1',
      status: 'pending',
      unknownAfterSync: true,
    });
    const { container } = render(
      <QueueItemRow
        {...baseProps}
        item={item}
        onResendUnknown={onResendUnknown}
        onRemove={onRemove}
      />,
    );
    expect(container.textContent).toContain('동기화 불확실');

    act(() => buttonByText(container, '재전송').click());
    expect(onResendUnknown).toHaveBeenCalledWith(item);

    act(() => buttonByText(container, '삭제').click());
    expect(onRemove).toHaveBeenCalledWith(item);
  });

  it('shows the resolved definition location for component scope', () => {
    const item = createEditItem({
      changeId: 'c1',
      serverId: 'c1',
      status: 'pending',
      definitionLocationText: '/repo/src/Card.tsx:10:3',
    });
    const { container } = render(<QueueItemRow {...baseProps} item={item} />);
    expect(container.textContent).toContain('/repo/src/Card.tsx:10:3');
  });

  it('surfaces definition-location-unresolved warnings', () => {
    const item = createEditItem({
      changeId: 'c2',
      serverId: 'c2',
      status: 'pending',
      warnings: [{ code: 'definition-location-unresolved', message: '복수 일치' }],
    });
    const { container } = render(<QueueItemRow {...baseProps} item={item} />);
    expect(container.textContent).toContain('정의 위치 미확정');
    expect(container.textContent).toContain('범위: 이 요소만');
    expect(container.textContent).toContain("'이 요소만' 범위로 다시 보내는 것을 권장합니다");
  });

  it('shows the protected-area badge from daemon warnings (NEW-02)', () => {
    const item = createEditItem({
      changeId: 'c3',
      serverId: 'c3',
      status: 'pending',
      warnings: [{ code: 'protected-area', message: '보호 영역' }],
    });
    const { container } = render(<QueueItemRow {...baseProps} item={item} />);
    expect(container.querySelector('[data-badge="protected-area"]')?.textContent).toContain(
      '보호 영역',
    );
  });

  it('forwards preview toggles and shows the skipped reason', () => {
    const onTogglePreview = vi.fn();
    const item = createEditItem({ changeId: 'p1', status: 'pending', serverId: 'p1' });
    const { container, rerender } = render(
      <QueueItemRow {...baseProps} item={item} onTogglePreview={onTogglePreview} />,
    );
    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    act(() => checkbox.click());
    expect(onTogglePreview).toHaveBeenCalledWith('p1', false);

    rerender(
      <QueueItemRow
        {...baseProps}
        item={createEditItem({
          changeId: 'p1',
          status: 'skipped',
          serverId: 'p1',
          skipReason: 'protected-area',
        })}
      />,
    );
    expect(container.textContent).toContain('적용 안 됨: protected-area');
    expect(buttonByText(container, '닫기')).toBeDefined();
  });

  it('wraps a long definition location instead of truncating it (FR-1)', () => {
    const longPath = `/Users/dev/${'nested-directory/'.repeat(14)}ZBCButton.tsx:160:8`;
    expect(longPath.length).toBeGreaterThanOrEqual(200);
    const item = createEditItem({ definitionLocationText: longPath });
    const { container } = render(<QueueItemRow {...baseProps} item={item} />);

    const code = Array.from(container.querySelectorAll('code')).find(
      (element) => element.textContent === longPath,
    ) as HTMLElement;
    expect(code).toBeDefined();
    expect(code.classList.contains('[overflow-wrap:anywhere]')).toBe(true);
    expect(code.classList.contains('truncate')).toBe(false);
    expect(container.textContent).toContain(longPath);
  });

  it('shows blocked notice when verification.reason is path-outside-project-root and hides it for normal items (FR-8 · AC-10)', () => {
    const blocked = createEditItem({
      changeId: 'out-1',
      serverId: 'out-1',
      status: 'pending',
      verification: {
        confidence: 'ambiguous',
        projectRoot: '/home/proj',
        rootResolutionSource: 'port-process-cwd',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
        reason: 'path-outside-project-root',
      },
    });
    const { container, rerender } = render(<QueueItemRow {...baseProps} item={blocked} />);
    const notice = container.querySelector('[data-warning="path-outside-project-root"]');
    expect(notice).not.toBeNull();
    expect(notice?.getAttribute('role')).toBe('status');
    expect(notice?.textContent).toContain(
      '루트 밖 경로 — MCP 전달 차단됨(Undo로 즉시 정리하거나 10분 후 자동 정리됩니다)',
    );

    const normal = createEditItem({
      changeId: 'ok-1',
      serverId: 'ok-1',
      status: 'pending',
    });
    rerender(<QueueItemRow {...baseProps} item={normal} />);
    expect(container.querySelector('[data-warning="path-outside-project-root"]')).toBeNull();
    expect(container.textContent).not.toContain('루트 밖 경로 — MCP 전달 차단됨');
  });

  it('shows a project-root warning only for unresolved items (FR-6 · AC-6)', () => {
    const unresolvedRoot = createEditItem({
      changeId: 'root-1',
      serverId: 'root-1',
      status: 'pending',
      verification: {
        confidence: 'ambiguous',
        rootResolutionSource: 'unresolved',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
        reason: 'file-not-found',
      },
    });
    const { container, rerender } = render(<QueueItemRow {...baseProps} item={unresolvedRoot} />);
    const warning = container.querySelector('[data-warning="project-root-unresolved"]');
    expect(warning).not.toBeNull();
    expect(warning?.getAttribute('role')).toBe('status');
    expect(warning?.textContent).toContain('git init');
    expect(container.querySelector('[data-badge="project-root-unresolved"]')).not.toBeNull();

    rerender(
      <QueueItemRow
        {...baseProps}
        item={createEditItem({
          changeId: 'root-2',
          serverId: 'root-2',
          status: 'pending',
          verification: {
            confidence: 'ambiguous',
            projectRoot: '/home/proj',
            rootResolutionSource: 'port-cwd-fallback',
            originalLine: 1,
            originalColumn: 1,
            matchCount: 0,
            reason: 'file-not-found',
          },
        })}
      />,
    );
    expect(container.querySelector('[data-warning="project-root-unresolved"]')).toBeNull();
    expect(container.querySelector('[data-badge="project-root-unresolved"]')).toBeNull();
  });
});
