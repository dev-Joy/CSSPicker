import { AGENT_PREVIEW_KEY_PREFIX } from '@csspicker/shared';
import type { PreviewEngine } from './engine';
import {
  clearAgentPreviewMarks,
  clearPreviewMarks,
  clearUserPreviewMarks,
  markPreviewElements,
  rekeyPreviewMarks,
  resolveSafeSelectorElements,
  resolveTargetElements,
} from './targets';
import type { AgentPreviewPatch, PreviewTargets } from '../messages/types';
import { PREVIEW_ATTR, buildAgentPreviewRule, parentPreviewKey, rekeyPreviewRule } from './rule';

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
  readonly parentCssRule?: string;
  readonly targets: PreviewTargets;
};

export type PreviewSetResult = {
  readonly marked: number;
  readonly detached: boolean;
};

export type AgentPreviewApplyInput = {
  readonly previewId: string;
  readonly variantId: string;
  readonly patches: readonly AgentPreviewPatch[];
};

export type AgentPreviewApplyResult = {
  readonly matchedCount: number;
  readonly unmatchedTargets: string[];
  readonly truncatedCount: number;
};

export type PreviewController = {
  set(input: PreviewSetInput): PreviewSetResult;
  toggle(changeId: string, enabled: boolean): void;
  remove(changeId: string): void;
  resetTab(changeIds: readonly string[]): void;
  rekey(fromId: string, toId: string): void;
  clear(): void;
  applyAgentPreview(input: AgentPreviewApplyInput): AgentPreviewApplyResult;
  clearAgentPreview(previewId?: string): void;
  setHoverPinRule(css: string | null): void;
  has(changeId: string): boolean;
};

export type PreviewControllerOptions = {
  readonly doc: Document;
  readonly engine: PreviewEngine;
  readonly lastContext: PreviewContext;
};

const escapeAttributeSelectorToken = (value: string): string => {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
};

export const createPreviewController = (options: PreviewControllerOptions): PreviewController => {
  const { doc, engine } = options;

  const removeRule = (changeId: string): void => {
    if (changeId === HOVER_PIN_KEY || changeId.startsWith(AGENT_PREVIEW_KEY_PREFIX)) {
      return;
    }
    for (const key of [changeId, parentPreviewKey(changeId)]) {
      engine.delete(key);
      clearPreviewMarks(doc, key);
    }
  };

  const rekeyOne = (fromId: string, toId: string): void => {
    const previous = engine.entries();
    if (!previous.some((entry) => entry.changeId === fromId)) {
      rekeyPreviewMarks(doc, fromId, toId);
      return;
    }
    // 규칙 문자열의 셀렉터도 새 changeId 로 맞춰야 DOM 마크와 프리뷰가 일치한다(FR-06).
    engine.clear();
    for (const entry of previous) {
      if (entry.changeId === toId) {
        continue; // 재키잉 대상과 충돌하는 이전 규칙은 버린다.
      }
      if (entry.changeId === fromId) {
        engine.set(toId, rekeyPreviewRule(entry.cssRule, fromId, toId));
        engine.toggle(toId, entry.enabled);
        continue;
      }
      engine.set(entry.changeId, entry.cssRule);
      engine.toggle(entry.changeId, entry.enabled);
    }
    rekeyPreviewMarks(doc, fromId, toId);
  };

  const clearAgentPreview = (previewId?: string): void => {
    const prefix =
      previewId === undefined
        ? AGENT_PREVIEW_KEY_PREFIX
        : `${AGENT_PREVIEW_KEY_PREFIX}${previewId}:`;
    for (const entry of engine.entries()) {
      if (entry.changeId.startsWith(prefix)) {
        engine.delete(entry.changeId);
      }
    }
    clearAgentPreviewMarks(doc, prefix);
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
      if (input.cssRule === '') {
        engine.delete(input.changeId);
      } else {
        engine.set(input.changeId, input.cssRule);
      }
      const parentKey = parentPreviewKey(input.changeId);
      clearPreviewMarks(doc, parentKey);
      if (input.parentCssRule === undefined) {
        engine.delete(parentKey);
      } else {
        const parents = elements.flatMap(({ parentElement: parent }) =>
          parent === null || parent === doc.body || parent === doc.documentElement ? [] : [parent],
        );
        markPreviewElements([...new Set(parents)], parentKey);
        engine.set(parentKey, input.parentCssRule);
      }
      return { marked, detached: marked === 0 };
    },
    toggle(changeId, enabled) {
      engine.toggle(changeId, enabled);
      engine.toggle(parentPreviewKey(changeId), enabled);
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
      rekeyOne(fromId, toId);
      rekeyOne(parentPreviewKey(fromId), parentPreviewKey(toId));
    },
    clear() {
      const preserved = engine
        .entries()
        .filter(
          (entry) =>
            entry.changeId === HOVER_PIN_KEY || entry.changeId.startsWith(AGENT_PREVIEW_KEY_PREFIX),
        );
      engine.clear();
      for (const entry of preserved) {
        engine.set(entry.changeId, entry.cssRule);
        engine.toggle(entry.changeId, entry.enabled);
      }
      clearUserPreviewMarks(doc);
    },
    applyAgentPreview(input) {
      clearAgentPreview(input.previewId);
      let matchedCount = 0;
      const unmatchedTargets: string[] = [];
      let truncatedCount = 0;

      for (let index = 0; index < input.patches.length; index += 1) {
        const patch = input.patches[index];
        if (patch === undefined) {
          continue;
        }
        const key = `${AGENT_PREVIEW_KEY_PREFIX}${input.previewId}:${index}`;
        let elements: Element[];
        if (patch.target.kind === 'change') {
          const { changeId } = patch.target;
          if (patch.resolvedTargets !== undefined) {
            elements = resolveTargetElements(doc, patch.resolvedTargets);
          } else {
            const escaped = escapeAttributeSelectorToken(changeId);
            elements = Array.from(doc.querySelectorAll(`[${PREVIEW_ATTR}~="${escaped}"]`));
          }
          if (elements.length === 0) {
            unmatchedTargets.push(`change:${changeId}`);
            continue;
          }
        } else {
          const { cssSelector } = patch.target;
          const resolved = resolveSafeSelectorElements(doc, cssSelector);
          truncatedCount += resolved.truncatedCount;
          if (resolved.invalid || resolved.blockedRoot || resolved.elements.length === 0) {
            unmatchedTargets.push(cssSelector);
            continue;
          }
          elements = resolved.elements;
        }

        const cssRule = buildAgentPreviewRule({
          key,
          declarations: patch.declarations,
          ...(patch.rawCss === undefined ? {} : { rawCss: patch.rawCss }),
          ...(patch.pseudo === undefined ? {} : { pseudo: patch.pseudo }),
        });
        if (cssRule.length > 0 && elements.length > 0) {
          matchedCount += markPreviewElements(elements, key);
          engine.set(key, cssRule);
        }
      }

      return { matchedCount, unmatchedTargets, truncatedCount };
    },
    clearAgentPreview,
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
