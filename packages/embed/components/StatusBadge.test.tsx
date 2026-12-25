import { afterEach, describe, expect, it } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { StatusBadge } from './StatusBadge';

afterEach(() => {
  cleanupDom();
});

describe('StatusBadge', () => {
  it('maps every queue status to a Korean label', () => {
    const cases = [
      ['draft', '초안'],
      ['pending', '대기'],
      ['claimed', '반영 중'],
      ['applied', '반영 완료'],
      ['skipped', '건너뜀'],
    ] as const;
    for (const [status, label] of cases) {
      const { container, unmount } = render(<StatusBadge status={status} />);
      expect(container.textContent).toContain(label);
      unmount();
    }
  });

  it('shows the skipped reason verbatim', () => {
    const { container } = render(<StatusBadge status="skipped" skipReason="위치 검증 실패" />);
    expect(container.textContent).toContain('적용 안 됨: 위치 검증 실패');
  });

  it('shows definition-location and sync uncertainty badges', () => {
    const unresolved = render(<StatusBadge status="pending" definitionLocationUnresolved />);
    expect(unresolved.container.textContent).toContain('정의 위치 미확정');
    unresolved.unmount();

    const unknown = render(<StatusBadge status="pending" unknownAfterSync />);
    expect(unknown.container.textContent).toContain('동기화 불확실');
    unknown.unmount();
  });

  it('shows the protected-area warning badge (NEW-02)', () => {
    const protectedArea = render(<StatusBadge status="pending" protectedArea />);
    expect(
      protectedArea.container.querySelector('[data-badge="protected-area"]')?.textContent,
    ).toContain('보호 영역');
  });

  it('shows the detached target badge and clears it when remapped (E-14)', () => {
    const detached = render(<StatusBadge status="draft" detachedTarget />);
    expect(
      detached.container.querySelector('[data-badge="detached-target"]')?.textContent,
    ).toContain('화면에서 찾을 수 없음');
    detached.unmount();

    const remapped = render(<StatusBadge status="draft" detachedTarget={false} />);
    expect(remapped.container.querySelector('[data-badge="detached-target"]')).toBeNull();
  });

  it('shows the project-root unresolved badge only when requested (FR-6)', () => {
    const shown = render(<StatusBadge status="pending" projectRootUnresolved />);
    expect(
      shown.container.querySelector('[data-badge="project-root-unresolved"]')?.textContent,
    ).toContain('프로젝트 폴더 미확정');
    shown.unmount();

    const flaggedFalse = render(<StatusBadge status="pending" projectRootUnresolved={false} />);
    expect(
      flaggedFalse.container.querySelector('[data-badge="project-root-unresolved"]'),
    ).toBeNull();
    flaggedFalse.unmount();

    const omitted = render(<StatusBadge status="pending" />);
    expect(omitted.container.querySelector('[data-badge="project-root-unresolved"]')).toBeNull();
  });

  it('keeps badges on one line but lets the skip reason wrap (INT-20261224-130822 U-1)', () => {
    const { container } = render(<StatusBadge status="skipped" skipReason="위치 검증 실패" />);
    expect(container.querySelector('span')?.classList).toContain('whitespace-nowrap');
    expect(container.querySelector('[data-skip-reason]')?.classList).toContain('whitespace-normal');
  });
});
