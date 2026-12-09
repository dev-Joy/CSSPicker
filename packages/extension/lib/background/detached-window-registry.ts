// INT-20261206-005147 FR-02·FR-03 — 별도 3D 창(popup) 레지스트리. 대상 탭당 창 1개를 보장한다.
// 인메모리 전용(storage 미사용 — NFR-02). SW 유휴 종료 후에는 recover() 로 열린 창을 재인식한다.

import { isInteger } from '../is-record';
import { parsePositiveIntString } from '../layer-3d/direct-transport';

export const DETACHED_WINDOW_PAGE_PATH = '/layer-3d-window.html' as const;

export type DetachedWindowEntry = {
  readonly targetTabId: number;
  /** tabs.onAttached 로 동적 갱신된다(E-01). */
  targetWindowId: number;
  readonly popupWindowId: number;
  readonly popupTabId?: number;
  /** 허용 로컬 origin 기준, 비노출 시 undefined. */
  targetOrigin?: string;
};

export type RecoverContext = {
  readonly documentUrl?: string;
  readonly windowId?: number;
  readonly tabId?: number;
};

export type RecoverWindow = {
  readonly id?: number;
  readonly tabs?: readonly { readonly id?: number; readonly url?: string }[];
};

export type RecoverSource = {
  /** `browser.runtime.getURL('/')` 등 확장 origin. */
  readonly extensionOrigin: string;
  /** 1순위 — `runtime.getContexts({ contextTypes: ['TAB'] })`. */
  readonly getContexts?: () => Promise<readonly RecoverContext[]>;
  /** 보조 — `windows.getAll({ populate: true, windowTypes: ['popup'] })`. */
  readonly getPopupWindows?: () => Promise<readonly RecoverWindow[]>;
};

export type DetachedWindowRegistry = {
  get(targetTabId: number): DetachedWindowEntry | undefined;
  findByPopupWindow(popupWindowId: number): DetachedWindowEntry | undefined;
  isPopupTab(tabId: number): boolean;
  set(entry: DetachedWindowEntry): void;
  removeByTarget(targetTabId: number): DetachedWindowEntry | undefined;
  removeByPopupWindow(popupWindowId: number): DetachedWindowEntry | undefined;
  updateTargetWindow(targetTabId: number, windowId: number): void;
  /** 멱등 — 이미 등록된 대상 탭은 덮어쓰지 않는다. */
  recover(source: RecoverSource): Promise<void>;
};

const parsePositiveIntParam = (value: string | null): number | undefined =>
  (value === null ? null : parsePositiveIntString(value)) ?? undefined;

/** chrome-extension: 은 비특수 스킴이라 URL.origin 이 'null' 이 되므로 protocol+host 로 비교한다. */
const originOf = (value: string): string | null => {
  try {
    const parsed = new URL(value);
    return parsed.host.length > 0 ? `${parsed.protocol}//${parsed.host}` : null;
  } catch {
    return null;
  }
};

/** 별도 창 쿼리(`?tabId=&windowId=`)에서 바인딩 tabId(양의 정수)와 선택 windowId 를 추출한다. */
export const parseDetachedWindowSearch = (
  search: string | URLSearchParams,
): { tabId: number; windowId?: number } | null => {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const tabId = parsePositiveIntParam(params.get('tabId'));
  if (tabId === undefined) {
    return null;
  }
  const windowId = parsePositiveIntParam(params.get('windowId'));
  return windowId === undefined ? { tabId } : { tabId, windowId };
};

/** 별도 창 URL(`/layer-3d-window.html?tabId=&windowId=`)에서 바인딩 tabId 를 추출한다. */
export const parseDetachedWindowUrl = (
  url: string,
  extensionOrigin: string,
): { tabId: number; windowId?: number } | null => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const expectedOrigin = originOf(extensionOrigin);
  if (expectedOrigin === null || originOf(url) !== expectedOrigin) {
    return null;
  }
  if (parsed.pathname !== DETACHED_WINDOW_PAGE_PATH) {
    return null;
  }
  return parseDetachedWindowSearch(parsed.searchParams);
};

export const createDetachedWindowRegistry = (): DetachedWindowRegistry => {
  const byTarget = new Map<number, DetachedWindowEntry>();

  const findByPopupWindow = (popupWindowId: number): DetachedWindowEntry | undefined => {
    for (const entry of byTarget.values()) {
      if (entry.popupWindowId === popupWindowId) {
        return entry;
      }
    }
    return undefined;
  };

  const registerRecovered = (
    url: string | undefined,
    popupWindowId: number | undefined,
    popupTabId: number | undefined,
    extensionOrigin: string,
  ): void => {
    if (typeof url !== 'string' || !isInteger(popupWindowId)) {
      return;
    }
    const binding = parseDetachedWindowUrl(url, extensionOrigin);
    if (binding === null || byTarget.has(binding.tabId)) {
      return;
    }
    byTarget.set(binding.tabId, {
      targetTabId: binding.tabId,
      targetWindowId: binding.windowId ?? -1,
      popupWindowId,
      ...(isInteger(popupTabId) ? { popupTabId } : {}),
    });
  };

  return {
    get: (targetTabId) => byTarget.get(targetTabId),
    findByPopupWindow,
    isPopupTab(tabId) {
      for (const entry of byTarget.values()) {
        if (entry.popupTabId === tabId) {
          return true;
        }
      }
      return false;
    },
    set(entry) {
      byTarget.set(entry.targetTabId, entry);
    },
    removeByTarget(targetTabId) {
      const entry = byTarget.get(targetTabId);
      byTarget.delete(targetTabId);
      return entry;
    },
    removeByPopupWindow(popupWindowId) {
      const entry = findByPopupWindow(popupWindowId);
      if (entry !== undefined) {
        byTarget.delete(entry.targetTabId);
      }
      return entry;
    },
    updateTargetWindow(targetTabId, windowId) {
      const entry = byTarget.get(targetTabId);
      if (entry !== undefined) {
        entry.targetWindowId = windowId;
      }
    },
    async recover(source) {
      if (source.getContexts !== undefined) {
        try {
          for (const context of await source.getContexts()) {
            registerRecovered(
              context.documentUrl,
              context.windowId,
              context.tabId,
              source.extensionOrigin,
            );
          }
        } catch {
          // getContexts 미지원·실패 시 보조 경로로 진행한다.
        }
      }
      if (source.getPopupWindows !== undefined) {
        try {
          for (const win of await source.getPopupWindows()) {
            for (const tab of win.tabs ?? []) {
              registerRecovered(tab.url, win.id, tab.id, source.extensionOrigin);
            }
          }
        } catch {
          // tabs 권한 부재로 url 이 비노출일 수 있다 — 복구 생략.
        }
      }
    },
  };
};
