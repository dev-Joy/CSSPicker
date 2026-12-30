import type { RefObject } from 'react';
import { MAX_ITEMS_PER_REQUEST } from '@csspicker/shared';
import type { HoverPinMode, LayerRect, ReactTarget, SourceLocation } from '@csspicker/shared';
import type { TimersLike } from '../../lib/daemon-client/connection';
import type { SendDraftsResult } from '../../lib/edit-store/batch';
import { AUTH_FAILED_MESSAGE, CHECK_CONNECTION } from '../../lib/error-messages';
import type { HoverPinFallbackReason } from '../../lib/hover-pin/chrome-debugger';
import type { EmbedDock } from '../config';

export type HoverPinState = {
  readonly active: boolean;
  readonly mode: HoverPinMode;
  readonly fallbackReason?: HoverPinFallbackReason;
};

export const windowTimers: TimersLike = {
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
};

export const DOCKS: readonly { readonly dock: EmbedDock; readonly label: string }[] = [
  { dock: 'floating', label: '띄우기' },
  { dock: 'right', label: '우측' },
  { dock: 'bottom', label: '하단' },
];

export const noticeOfSend = (result: SendDraftsResult): string => {
  switch (result.kind) {
    case 'ok':
      return result.pairs.length === 0
        ? '전송할 초안이 없습니다.'
        : `${result.pairs.length}건을 전송했습니다.`;
    case 'partial':
      return `${result.pairs.length}건을 전송했습니다. ${result.missingIds.length}건은 전송 여부를 확인하지 못했습니다. 대기열에 초안으로 남은 항목을 다시 전송하세요.`;
    case 'pairing-required':
      return AUTH_FAILED_MESSAGE;
    case 'invalid':
      return result.issues.some((issue) => issue.startsWith('items:'))
        ? `한 번에 ${MAX_ITEMS_PER_REQUEST}건까지 전송할 수 있습니다. 대기열에서 초안을 줄인 뒤 다시 전송하세요.`
        : '데몬이 초안을 받지 않아 전송하지 못했습니다. 긴 메모나 CSS를 줄이거나 최근 초안을 되돌린 뒤 다시 전송하세요. 자세한 원인은 브라우저 콘솔에 있습니다.';
    case 'rate_limited':
      return result.reason === 'queue-full'
        ? '대기열이 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요.'
        : '데몬이 바쁩니다. 잠시 후 다시 시도하세요.';
    default:
      return `로컬 서버(데몬)와 통신하지 못해 전송하지 못했습니다. ${CHECK_CONNECTION} 다시 전송하세요. 초안은 그대로 있습니다.`;
  }
};

export type Notice = { readonly role: 'alert' | 'status'; readonly text: string };
export const errorNotice = (text: string): Notice => ({ role: 'alert', text });

export const chainIndexOf = (
  chain: ReactTarget['componentChain'],
  target: ReactTarget['componentChain'][number],
): number =>
  chain.findIndex(
    (node) =>
      node.name === target.name &&
      node.location?.file === target.location?.file &&
      node.location?.line === target.location?.line &&
      node.location?.column === target.location?.column,
  );

export const isVisibleInViewport = (
  rect: LayerRect,
  viewportWidth: number,
  viewportHeight?: number,
): boolean =>
  rect.width > 0 &&
  rect.height > 0 &&
  rect.x + rect.width > 0 &&
  rect.y + rect.height > 0 &&
  rect.x < viewportWidth &&
  (viewportHeight === undefined || rect.y < viewportHeight);

export const isSameLocation = (
  one: SourceLocation | null | undefined,
  other: SourceLocation | null | undefined,
): boolean =>
  one != null &&
  other != null &&
  one.file === other.file &&
  one.line === other.line &&
  one.column === other.column &&
  one.source === other.source;

export const applyHoverPin = (
  hoverPinRef: RefObject<HoverPinState>,
  setHoverPin: (next: HoverPinState) => void,
  next: HoverPinState,
): void => {
  hoverPinRef.current = next;
  setHoverPin(next);
};
