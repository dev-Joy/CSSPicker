// INT-20261215-140847 — script embed 인스턴스 상수. Chrome Extension ID 체계와 분리된 고정 식별자.
export const EMBED_PANEL_HOST_ID = '__csspicker_inspector_host__' as const;
export const EMBED_MOUNTED_GUARD = '__csspicker_inspector_mounted__' as const;
export const EMBED_TAB_ID = 1 as const;
export const EMBED_FRAME_ID = 0 as const;
export const EMBED_DAEMON_UNREACHABLE_LOG =
  "[CSSPicker] daemon is not reachable — run `pnpm daemon` in the CSSPicker checkout." as const;
