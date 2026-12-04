import type { PreviewEngine } from './engine';
import {
  clearAllPreviewMarks,
  clearPreviewMarks,
  markPreviewElements,
  rekeyPreviewMarks,
  resolveTargetElements,
} from './targets';
import type { PreviewTargets } from '../messages/types';

// FR-06·FR-08 — 프리뷰 엔진과 문서 타깃 마킹을 묶는 창구.
// 마지막 Pick 의 mount 토큰을 기본값으로 두고, PREVIEW_SET payload 가 있으면 그것을 우선한다.
// 예약 키 `__hover-pin__` 은 A6 On/Off·Reset 대상이 아니다(토글 해제 시에만 delete).

export const HOVER_PIN_KEY = '__hover-pin__' as const;

export type PreviewContext = {
  mountTokens?: readonly string[];
  slotSelector?: string;
};

export type PreviewSetInput = {
  readonly changeId: string;
  readonly cssRule: string;
  readonly targets: PreviewTargets;
};

export type PreviewSetResult = {
  readonly marked: number;
  readonly detached: boolean;
};

export type PreviewController = {
  set(input: PreviewSetInput): PreviewSetResult;
  toggle(changeId: string, enabled: boolean): void;
  remove(changeId: string): void;
  resetTab(changeIds: readonly string[]): void;
  rekey(fromId: string, toId: string): void;
  clear(): void;
  setHoverPinRule(css: string | null): void;
  has(changeId: string): boolean;
};

export type PreviewControllerOptions = {
  readonly doc: Document;
  readonly engine: PreviewEngine;
  readonly lastContext: PreviewContext;
};

export const createPreviewController = (options: PreviewControllerOptions): PreviewController => {
  const { doc, engine } = options;

  const removeRule = (changeId: string): void => {
    if (changeId === HOVER_PIN_KEY) {
      return;
    }
    engine.delete(changeId);
    clearPreviewMarks(doc, changeId);
  };

  return {
    set(input) {
      clearPreviewMarks(doc, input.changeId);
      const mountTokens = input.targets.mountTokens ?? options.lastContext.mountTokens;
      const slotSelector = input.targets.slotSelector ?? options.lastContext.slotSelector;
      const elements = resolveTargetElements(doc, {
        scope: input.targets.scope,
        ...(mountTokens === undefined ? {} : { mountTokens }),
        ...(slotSelector === undefined ? {} : { slotSelector }),
      });
      const marked = markPreviewElements(elements, input.changeId);
      engine.set(input.changeId, input.cssRule);
      return { marked, detached: marked === 0 };
    },
    toggle(changeId, enabled) {
      engine.toggle(changeId, enabled);
    },
    remove(changeId) {
      removeRule(changeId);
    },
    resetTab(changeIds) {
      for (const changeId of changeIds) {
        removeRule(changeId);
      }
    },
    rekey(fromId, toId) {
      if (fromId === toId) {
        return;
      }
      const previous = engine.entries();
      if (!previous.some((entry) => entry.changeId === fromId)) {
        rekeyPreviewMarks(doc, fromId, toId);
        return;
      }
      engine.clear();
      for (const entry of previous) {
        if (entry.changeId === toId) {
          continue; // 재키잉 대상과 충돌하는 이전 규칙은 버린다.
        }
        const changeId = entry.changeId === fromId ? toId : entry.changeId;
        engine.set(changeId, entry.cssRule);
        engine.toggle(changeId, entry.enabled);
      }
      rekeyPreviewMarks(doc, fromId, toId);
    },
    clear() {
      const pinned = engine.entries().find((entry) => entry.changeId === HOVER_PIN_KEY);
      engine.clear();
      if (pinned !== undefined) {
        engine.set(HOVER_PIN_KEY, pinned.cssRule);
        engine.toggle(HOVER_PIN_KEY, pinned.enabled);
      }
      clearAllPreviewMarks(doc);
    },
    setHoverPinRule(css) {
      if (css === null) {
        engine.delete(HOVER_PIN_KEY);
        return;
      }
      engine.set(HOVER_PIN_KEY, css);
    },
    has(changeId) {
      return engine.has(changeId);
    },
  };
};
