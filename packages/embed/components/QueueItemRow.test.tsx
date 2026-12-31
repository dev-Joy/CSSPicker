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
  it('marks only the row being edited (INT-20261224-125449 U-1)', () => {
    const item = createEditItem({});
    const { container, rerender } = render(<QueueItemRow {...baseProps} item={item} editing />);
    const row = container.querySelector('li');
    expect(row?.getAttribute('aria-current')).toBe('true');
    expect(row?.textContent).toContain('편집 중');

    rerender(<QueueItemRow {...baseProps} item={item} />);
    expect(row?.hasAttribute('aria-current')).toBe(false);
    expect(row?.textContent).not.toContain('편집 중');
  });

  it('summarizes the parent change (INT-20261225-011031 FR-14)', () => {
    const parentChange = {
      reactTarget: createEditItem().reactTarget,
      affectedCount: 2,
      changes: [
        { property: 'display', before: null, beforeComputed: 'block', after: 'flex' },
        { property: 'gap', before: null, beforeComputed: 'normal', after: '10px' },
      ],
    };
    const only = render(
      <QueueItemRow {...baseProps} item={createEditItem({ changes: [], parentChange })} />,
    );
    expect(only.container.textContent).toContain('부모: display: flex, gap: 10px');
    expect(only.container.textContent).not.toContain('변경 없음');
    cleanupDom();
    const item = createEditItem({
      changes: [{ property: 'color', before: null, beforeComputed: 'red', after: 'blue' }],
      parentChange,
    });
    expect(render(<QueueItemRow {...baseProps} item={item} />).container.textContent).toContain(
      'color: blue, 부모: display: flex, gap: 10px',
    );
  });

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
    expect(withRaw.container.textContent).toContain('직접 CSS 입력');
    expect(withRaw.container.textContent).not.toContain('스타일 요청:');
  });

  it('names the preview checkbox by summary, not changeId (INT-20261224-130819 U-3)', () => {
    const item = createEditItem({ changes: [], rawCss: 'color: red;' });
    const { container } = render(<QueueItemRow {...baseProps} item={item} />);
    const label = container.querySelector('input[type="checkbox"]')?.getAttribute('aria-label');
    expect(label).toBe('미리보기: 직접 CSS 입력');
    expect(label).not.toContain(item.changeId);
  });

  it('locks Undo for claimed items and force-releases only after a second confirmation', () => {
    const onUndo = vi.fn();
    const onForceRelease = vi.fn();
    const item = createEditItem({ changeId: 's1', serverId: 's1', status: 'claimed' });
    const { container } = render(
      <QueueItemRow {...baseProps} item={item} onUndo={onUndo} onForceRelease={onForceRelease} />,
    );

    const undo = buttonByText(container, '되돌리기');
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
      '프로젝트 폴더 밖 파일 — 에이전트에 전달되지 않습니다(되돌리기로 바로 정리하거나 10분 후 자동 정리됩니다)',
    );

    const normal = createEditItem({
      changeId: 'ok-1',
      serverId: 'ok-1',
      status: 'pending',
    });
    rerender(<QueueItemRow {...baseProps} item={normal} />);
    expect(container.querySelector('[data-warning="path-outside-project-root"]')).toBeNull();
    expect(container.textContent).not.toContain('프로젝트 폴더 밖 파일');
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

  it('renders root candidate controls under the warning and invokes bind/release/load callbacks', () => {
    const unresolvedRoot = createEditItem({
      changeId: 'root-controls',
      serverId: 'root-controls',
      status: 'pending',
      origin: 'http://localhost:5173',
      verification: {
        confidence: 'ambiguous',
        rootResolutionSource: 'unresolved',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
      },
    });
    const onBindRoot = vi.fn();
    const onReleaseRoot = vi.fn();
    const onLoadRootCandidates = vi.fn();
    const candidates = [
      {
        projectRoot: '/repo',
        source: 'page-hint-walkup' as const,
        hint: '/repo/src/App.tsx',
      },
    ];
    const binding = {
      origin: 'http://127.0.0.1:5173',
      projectRoot: '/bound',
      source: 'manual-binding' as const,
      updatedAt: '2026-12-17T00:00:00.000Z',
    };
    const { container, rerender } = render(
      <QueueItemRow
        {...baseProps}
        item={unresolvedRoot}
        rootCandidates={candidates}
        activeRootBinding={binding}
        onBindRoot={onBindRoot}
        onReleaseRoot={onReleaseRoot}
        onLoadRootCandidates={onLoadRootCandidates}
      />,
    );

    const warning = container.querySelector('[data-warning="project-root-unresolved"]');
    const controls = container.querySelector('[data-root-controls="project-root"]');
    expect(warning).not.toBeNull();
    expect(controls).not.toBeNull();
    expect(
      warning!.compareDocumentPosition(controls!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(container.querySelector('[data-badge="project-root-unresolved"]')).not.toBeNull();

    const candidateItem = container.querySelector('[data-project-root-candidate="/repo"]');
    expect(candidateItem?.textContent).toContain('/repo');
    expect(candidateItem?.textContent).toContain('/repo/src/App.tsx');
    const bindCandidate = container.querySelector(
      '[data-action="bind-root-candidate"]',
    ) as HTMLButtonElement;
    act(() => bindCandidate.click());
    expect(onBindRoot).toHaveBeenCalledWith('http://localhost:5173', '/repo');

    const bindingText = container.querySelector('[data-project-root-binding="/bound"]');
    expect(bindingText?.textContent).toContain('/bound');
    const releaseButton = container.querySelector(
      '[data-action="release-project-root"]',
    ) as HTMLButtonElement;
    act(() => releaseButton.click());
    expect(onReleaseRoot).toHaveBeenCalledWith('http://localhost:5173');

    const input = container.querySelector(
      'input[aria-label="프로젝트 폴더 직접 입력"]',
    ) as HTMLInputElement;
    const bindPath = container.querySelector('[data-action="bind-root-path"]') as HTMLButtonElement;
    expect(bindPath.disabled).toBe(true);
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '  /direct/repo  ');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(bindPath.disabled).toBe(false);
    act(() => bindPath.click());
    expect(onBindRoot).toHaveBeenLastCalledWith('http://localhost:5173', '/direct/repo');

    rerender(
      <QueueItemRow
        {...baseProps}
        item={unresolvedRoot}
        rootCandidatesLoading
        onLoadRootCandidates={onLoadRootCandidates}
      />,
    );
    expect(container.textContent).toContain('후보 경로를 찾는 중…');
    const rootControls = container.querySelector('[data-root-controls]');
    expect(rootControls?.getAttribute('aria-busy')).toBe('true');
    expect(rootControls?.querySelector('.cp-live')?.textContent).toBe('후보 경로를 찾는 중…');

    rerender(
      <QueueItemRow
        {...baseProps}
        item={unresolvedRoot}
        rootCandidates={[]}
        onLoadRootCandidates={onLoadRootCandidates}
      />,
    );
    expect(container.textContent).toContain(
      '자동으로 찾은 후보가 없습니다. 직접 경로를 입력하세요.',
    );
    expect(rootControls?.isConnected).toBe(true);
    expect(rootControls?.hasAttribute('aria-busy')).toBe(false);
    expect(rootControls?.querySelector('.cp-live')).toBeNull();
    const retry = container.querySelector(
      '[data-action="load-root-candidates"]',
    ) as HTMLButtonElement;
    act(() => retry.click());
    expect(onLoadRootCandidates).toHaveBeenCalledWith('http://localhost:5173');

    rerender(
      <QueueItemRow
        {...baseProps}
        item={unresolvedRoot}
        rootNotice="데몬에 연결할 수 없습니다."
        onLoadRootCandidates={onLoadRootCandidates}
      />,
    );
    const notice = container.querySelector('[data-root-controls] [role="alert"]');
    expect(notice?.textContent).toBe('데몬에 연결할 수 없습니다.');
    act(() =>
      (
        container.querySelector('[data-action="load-root-candidates"]') as HTMLButtonElement
      ).click(),
    );
    expect(onLoadRootCandidates).toHaveBeenCalledTimes(2);

    rerender(
      <QueueItemRow
        {...baseProps}
        item={createEditItem({
          changeId: 'resolved-root',
          serverId: 'resolved-root',
          status: 'pending',
          verification: {
            confidence: 'exact',
            projectRoot: '/repo',
            rootResolutionSource: 'manual-binding',
            originalLine: 1,
            originalColumn: 1,
            matchCount: 1,
          },
        })}
        rootCandidates={candidates}
        activeRootBinding={binding}
        onBindRoot={onBindRoot}
        onReleaseRoot={onReleaseRoot}
        onLoadRootCandidates={onLoadRootCandidates}
      />,
    );
    expect(container.querySelector('[data-root-controls]')).toBeNull();
    expect(container.querySelector('[data-project-root-candidate]')).toBeNull();
    expect(container.querySelector('[data-action="release-project-root"]')).toBeNull();
    expect(container.querySelector('[data-badge="project-root-unresolved"]')).toBeNull();
  });

  it('renders selection checkbox and single-send button only on draft rows independent of preview (INT-20261231-135323 AC-1·AC-5)', () => {
    const onToggleSelect = vi.fn();
    const onTogglePreview = vi.fn();
    const onSendSingle = vi.fn();
    const draft = createEditItem({ changeId: 'd-1', status: 'draft', previewEnabled: true });

    const { container, rerender } = render(
      <QueueItemRow
        {...baseProps}
        item={draft}
        selected
        onToggleSelect={onToggleSelect}
        onTogglePreview={onTogglePreview}
        onSendSingle={onSendSingle}
      />,
    );

    const selectBox = container.querySelector('[data-action="select-draft"]') as HTMLInputElement;
    const previewBox = container.querySelector(
      'input[type="checkbox"][aria-label^="미리보기:"]',
    ) as HTMLInputElement;
    const singleSend = container.querySelector('[data-action="send-single"]') as HTMLButtonElement;

    expect(selectBox).not.toBeNull();
    expect(selectBox.checked).toBe(true);
    expect(previewBox.checked).toBe(true);
    expect(singleSend.textContent).toBe('이 항목만 전송');
    expect(singleSend.disabled).toBe(false);

    act(() => selectBox.click());
    expect(onToggleSelect).toHaveBeenCalledWith('d-1', false);
    expect(onTogglePreview).not.toHaveBeenCalled();

    act(() => previewBox.click());
    expect(onTogglePreview).toHaveBeenCalledWith('d-1', false);
    expect(onToggleSelect).toHaveBeenCalledTimes(1);

    act(() => singleSend.click());
    expect(onSendSingle).toHaveBeenCalledWith('d-1');

    for (const status of ['pending', 'claimed', 'applied', 'skipped'] as const) {
      rerender(
        <QueueItemRow
          {...baseProps}
          item={createEditItem({ changeId: 'd-1', serverId: 's-1', status })}
          selected
          onToggleSelect={onToggleSelect}
          onSendSingle={onSendSingle}
        />,
      );
      expect(container.querySelector('[data-action="select-draft"]')).toBeNull();
      expect(container.querySelector('[data-action="send-single"]')).toBeNull();
    }
  });

  it('disables checkbox and single-send button and shows block reason for unsendable drafts (INT-20261231-135323 AC-2)', () => {
    const onToggleSelect = vi.fn();
    const onSendSingle = vi.fn();
    const reason = '함께 바뀌는 요소 확인 체크가 필요합니다';
    const item = createEditItem({
      changeId: 'blocked-1',
      status: 'draft',
      instanceCount: 5,
      instanceConfirmed: false,
    });

    const { container } = render(
      <QueueItemRow
        {...baseProps}
        item={item}
        selected
        selectDisabled
        selectBlockReason={reason}
        onToggleSelect={onToggleSelect}
        singleSendDisabled
        singleSendBlockReason={reason}
        onSendSingle={onSendSingle}
      />,
    );

    const selectBox = container.querySelector('[data-action="select-draft"]') as HTMLInputElement;
    const singleSend = container.querySelector('[data-action="send-single"]') as HTMLButtonElement;
    const blockNotice = container.querySelector('[data-send-block="true"]') as HTMLElement;

    expect(selectBox.disabled).toBe(true);
    expect(selectBox.checked).toBe(false);
    expect(selectBox.getAttribute('aria-describedby')).toBe(blockNotice.id);
    expect(singleSend.disabled).toBe(true);
    expect(singleSend.getAttribute('aria-describedby')).toBe(blockNotice.id);
    expect(blockNotice.textContent).toContain(reason);

    act(() => singleSend.click());
    expect(onSendSingle).not.toHaveBeenCalled();
  });
});
