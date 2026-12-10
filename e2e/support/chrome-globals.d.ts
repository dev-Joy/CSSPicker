// E2E evaluate 콜백에서 사용하는 최소 chrome.* 표면(제품 코드 아님, 테스트 전용 선언).
// @types/chrome 를 추가로 의존하지 않기 위해 실제 사용하는 API 만 좁게 선언한다.

export type ChromeTabLike = {
  readonly id?: number;
  readonly url?: string;
  readonly windowId?: number;
  readonly active?: boolean;
};

/** INT-20261209-165953 — 진단 E2E 의 창 포커스 기록용 최소 창 표면. */
export type ChromeWindowLike = {
  readonly id?: number;
  readonly type?: string;
  readonly focused?: boolean;
};

export type ChromeRuntimeMessageSender = {
  readonly tab?: ChromeTabLike;
  readonly frameId?: number;
};

export type ChromeStorageAreaLike = {
  get(keys: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
};

export type ChromeLike = {
  readonly storage: {
    readonly local: ChromeStorageAreaLike;
    readonly session: ChromeStorageAreaLike;
  };
  readonly tabs: {
    query(info: Record<string, unknown>): Promise<ChromeTabLike[]>;
    sendMessage(
      tabId: number,
      message: unknown,
      options?: { readonly frameId?: number },
    ): Promise<unknown>;
    update(tabId: number, props: Record<string, unknown>): Promise<unknown>;
    get(tabId: number): Promise<ChromeTabLike>;
    captureVisibleTab(
      windowId: number | undefined,
      options?: { readonly format?: 'png' | 'jpeg' },
    ): Promise<string>;
  };
  readonly windows: {
    update(windowId: number, props: Record<string, unknown>): Promise<unknown>;
    getAll(filter?: { readonly windowTypes?: readonly string[] }): Promise<ChromeWindowLike[]>;
    getLastFocused(): Promise<ChromeWindowLike>;
  };
  readonly runtime: {
    readonly onMessage: {
      addListener(
        callback: (message: unknown, sender: ChromeRuntimeMessageSender) => void,
      ): void;
    };
  };
};

declare global {
  // eslint-disable-next-line no-var
  var chrome: ChromeLike;

  type CsspickerE2ECapture = {
    pick: Record<string, unknown>;
    edit: Record<string, unknown>;
    installed?: boolean;
  };

  interface Window {
    __csspickerE2E?: CsspickerE2ECapture;
  }
}
