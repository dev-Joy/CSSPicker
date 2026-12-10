import { describe, expect, it } from 'vitest';
import type { Layer3DCloneBundle } from './dom-clone-types';
import {
  TEXTURE_UNAVAILABLE_COPY,
  clonedNodeIdsOf,
  cloneStatusOf,
  textureNoticeOf,
  textureSourceOf,
  type TextureUnavailableCode,
} from './texture-source';

const bundleOf = (overrides: Partial<Layer3DCloneBundle> = {}): Layer3DCloneBundle => ({
  schemaVersion: 1,
  targetOrigin: 'http://localhost:5173',
  styleTable: [],
  planes: [
    {
      nodeId: 'with-root',
      width: 10,
      height: 10,
      root: { kind: 'element', tag: 'div', styleIdx: 0, children: [] },
    },
    { nodeId: 'no-root', width: 10, height: 10, skippedReason: 'offscreen' },
  ],
  byteLength: 10,
  captureMs: 1,
  ...overrides,
});

describe('texture-source (INT-20261209-165953)', () => {
  it('maps all 11 unavailable codes to a label and next action', () => {
    const expected: Record<TextureUnavailableCode, string> = {
      'capture-failed': '캡처 실패',
      quota: '호출 한도 초과',
      unsupported: '지원되지 않는 탭',
      'target-tab-not-active': '원본 탭 비활성',
      'permission-expired': '캡처 권한 만료',
      'non-react': 'React 페이지가 아님',
      'react-version-below-18.2': 'React 18.2 미만',
      'budget-exceeded': '복제 예산 초과',
      'clone-error': '복제 오류',
      'clone-empty': '복제 가능한 평면 없음',
      'clone-absent': '복제 번들 없음',
    };
    expect(Object.keys(TEXTURE_UNAVAILABLE_COPY).sort()).toEqual(Object.keys(expected).sort());
    for (const [code, label] of Object.entries(expected)) {
      const copy = TEXTURE_UNAVAILABLE_COPY[code as TextureUnavailableCode];
      expect(copy.label).toBe(label);
      expect(copy.nextAction.length).toBeGreaterThan(0);
    }
    expect(TEXTURE_UNAVAILABLE_COPY.quota.nextAction).toBe('잠시 후 [스냅샷 갱신]으로 다시 캡처');
    expect(TEXTURE_UNAVAILABLE_COPY['target-tab-not-active'].nextAction).toBe(
      '원본 탭을 활성화한 뒤 다시 캡처하세요',
    );
    expect(TEXTURE_UNAVAILABLE_COPY['permission-expired'].nextAction).toBe(
      '원본 탭에서 확장 아이콘을 눌러 권한을 다시 부여하세요',
    );
    expect(TEXTURE_UNAVAILABLE_COPY['non-react'].nextAction).toBe(
      '스크린샷 크롭 또는 외곽선으로 표시합니다',
    );
  });

  it('clonedNodeIdsOf returns only planes with root when the bundle is usable (E-03)', () => {
    expect([...clonedNodeIdsOf(bundleOf())]).toEqual(['with-root']);
    expect(clonedNodeIdsOf(bundleOf({ fallbackReason: 'non-react' })).size).toBe(0);
    expect(
      clonedNodeIdsOf(
        bundleOf({ planes: [{ nodeId: 'a', width: 1, height: 1, skippedReason: 'collapsed' }] }),
      ).size,
    ).toBe(0);
    expect(clonedNodeIdsOf(undefined).size).toBe(0);
    expect(clonedNodeIdsOf(null).size).toBe(0);
  });

  it('textureSourceOf prefers clone > screenshot > outline', () => {
    const cloned = new Set(['a']);
    const croppedSet = new Set(['a', 'b']);
    const croppedMap = new Map<string, unknown>([['b', {}]]);
    expect(textureSourceOf('a', cloned, croppedSet)).toBe('clone');
    expect(textureSourceOf('b', cloned, croppedSet)).toBe('screenshot');
    expect(textureSourceOf('b', cloned, croppedMap)).toBe('screenshot');
    expect(textureSourceOf('c', cloned, croppedMap)).toBe('outline');
  });

  it('cloneStatusOf distinguishes usable, fallback reasons, empty and absent bundles', () => {
    expect(cloneStatusOf(bundleOf())).toBe('usable');
    expect(cloneStatusOf(bundleOf({ fallbackReason: 'clone-error' }))).toBe('clone-error');
    expect(cloneStatusOf(bundleOf({ planes: [] }))).toBe('clone-empty');
    expect(cloneStatusOf(undefined)).toBe('clone-absent');
    expect(cloneStatusOf(null)).toBe('clone-absent');
  });

  it('textureNoticeOf combines clone and capture codes and keeps the legacy capture-only case', () => {
    expect(textureNoticeOf({ cloneBundle: bundleOf() })).toBeNull();

    const captureOnly = textureNoticeOf({ baseScreenshotError: 'quota' });
    expect(captureOnly?.codes).toEqual(['quota']);
    expect(captureOnly?.text).toBe(
      '텍스처 없음 — 외곽선으로 표시 (호출 한도 초과) · 잠시 후 [스냅샷 갱신]으로 다시 캡처',
    );

    const both = textureNoticeOf({
      cloneBundle: bundleOf({ fallbackReason: 'non-react' }),
      baseScreenshotError: 'permission-expired',
    });
    expect(both?.codes).toEqual(['non-react', 'permission-expired']);
    expect(both?.text).toBe(
      '텍스처 없음 — 외곽선으로 표시 (React 페이지가 아님 · 캡처 권한 만료) · 원본 탭에서 확장 아이콘을 눌러 권한을 다시 부여하세요',
    );

    expect(textureNoticeOf({ cloneBundle: null, baseScreenshotError: 'quota' })?.codes).toEqual([
      'clone-absent',
      'quota',
    ]);
    expect(textureNoticeOf({ cloneBundle: bundleOf({ planes: [] }) })?.codes).toEqual([
      'clone-empty',
    ]);
    expect(textureNoticeOf({})?.codes).toEqual(['clone-absent']);
  });

  it('textureNoticeOf distinguishes partial outline from all-outline stages (FR-03·FR-06)', () => {
    const partial = textureNoticeOf({
      baseScreenshotError: 'quota',
      outlineCount: 2,
      totalCount: 5,
    });
    expect(partial?.codes).toEqual(['quota']);
    expect(partial?.text).toBe(
      '일부 레이어 텍스처 없음 — 외곽선으로 표시 (호출 한도 초과) · 잠시 후 [스냅샷 갱신]으로 다시 캡처',
    );
    const all = textureNoticeOf({ baseScreenshotError: 'quota', outlineCount: 5, totalCount: 5 });
    expect(all?.text.startsWith('텍스처 없음 — 외곽선으로 표시')).toBe(true);
  });

  it('textureNoticeOf flags plane-level budget-exceeded only for outlined nodes (FR-06)', () => {
    const root = { kind: 'element', tag: 'div', styleIdx: 0, children: [] } as const;
    const mixed = bundleOf({
      planes: [
        { nodeId: 'with-root', width: 10, height: 10, root },
        { nodeId: 'over', width: 10, height: 10, skippedReason: 'budget-exceeded' },
        { nodeId: 'wrap', width: 10, height: 10, skippedReason: 'transparent-wrapper' },
        { nodeId: 'flat', width: 10, height: 10, skippedReason: 'collapsed' },
      ],
    });

    // (a) usable + 외곽선 표시 노드 중 budget-exceeded 평면 → 배지 대상
    const flagged = textureNoticeOf({
      cloneBundle: mixed,
      outlineCount: 1,
      totalCount: 4,
      outlineNodeIds: new Set(['over']),
    });
    expect(flagged?.codes).toEqual(['budget-exceeded']);
    expect(flagged?.text).toContain('복제 예산 초과');
    expect(flagged?.text.startsWith('일부 레이어 텍스처 없음')).toBe(true);

    // (b) usable + transparent-wrapper·collapsed 만 외곽선 → 면제
    expect(
      textureNoticeOf({
        cloneBundle: mixed,
        outlineCount: 2,
        totalCount: 4,
        outlineNodeIds: new Set(['wrap', 'flat']),
      }),
    ).toBeNull();

    // (c) budget-exceeded 평면이 필터로 숨겨져 외곽선 표시 대상이 아니면 → null
    expect(
      textureNoticeOf({
        cloneBundle: mixed,
        outlineCount: 1,
        totalCount: 2,
        outlineNodeIds: new Set(['wrap']),
      }),
    ).toBeNull();
    expect(textureNoticeOf({ cloneBundle: mixed })).toBeNull();
  });
});
