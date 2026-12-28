import { AGENT_PREVIEW_KEY_PREFIX, PREVIEW_STYLE_ID } from '@csspicker/shared';
import { PREVIEW_STATES } from './rule';

// FR-06 — 탭당 단일 Unlayered `<style id="__csspicker_preview__">`.
// `Map<changeId, { cssRule, enabled }>` 를 삽입 순서대로 재직렬화하고(enabled 만), 페이지가 지우면
// MutationObserver 로 head 마지막 자식에 재삽입한다. id 는 ① PREVIEW_STYLE_ID import 만 쓴다.

export type PreviewEntry = {
  readonly changeId: string;
  readonly cssRule: string;
  readonly enabled: boolean;
};

export type PreviewEngine = {
  set(changeId: string, cssRule: string): void;
  toggle(changeId: string, enabled: boolean): void;
  delete(changeId: string): void;
  clear(): void;
  serialize(): string;
  entries(): PreviewEntry[];
  has(changeId: string): boolean;
  destroy(): void;
};

export type MutationObserverLike = {
  observe(target: Node, options: { readonly childList: true }): void;
  disconnect(): void;
};

export type MutationObserverFactory = (callback: () => void) => MutationObserverLike;

export type PreviewEngineOptions = {
  readonly doc: Document;
  /** 테스트 주입용. 미지정 시 문서 기본 MutationObserver 를 쓴다. */
  readonly observerFactory?: MutationObserverFactory;
};

const createDefaultObserverFactory = (doc: Document): MutationObserverFactory => {
  return (callback) => {
    const ctor = doc.defaultView?.MutationObserver;
    if (ctor === undefined) {
      return { observe: () => undefined, disconnect: () => undefined };
    }
    return new ctor(() => callback());
  };
};

// `[id=...]` 는 quirks 모드에서도 대소문자를 구분해 `element.id ===` 비교와 동일하다(`#id` 는 아님).
export const PREVIEW_STYLE_SELECTOR = `style[id="${PREVIEW_STYLE_ID}"]`;

/** 규칙이 걸리는 상태의 차례. 상태 규칙이 아니면 맨 앞이다. */
const stateRankOf = (cssRule: string): number =>
  PREVIEW_STATES.findIndex(
    (state) => state === /^\[data-cp-preview~="[^"]*"\]:(\w+)/.exec(cssRule)?.[1],
  );

type MutableEntry = {
  cssRule: string;
  enabled: boolean;
};

export const createPreviewEngine = (options: PreviewEngineOptions): PreviewEngine => {
  const { doc } = options;
  const entries = new Map<string, MutableEntry>();
  let styleEl: HTMLStyleElement | null = null;
  let observer: MutationObserverLike | null = null;

  const findPreviewStyles = (): HTMLStyleElement[] =>
    Array.from(doc.querySelectorAll<HTMLStyleElement>(PREVIEW_STYLE_SELECTOR));

  const ensureStyle = (): HTMLStyleElement => {
    const existing = findPreviewStyles();
    const primary = existing[0];
    for (let index = 1; index < existing.length; index += 1) {
      existing[index]?.remove();
    }
    if (primary !== undefined) {
      styleEl = primary;
    }
    if (styleEl === null) {
      const created = doc.createElement('style');
      created.id = PREVIEW_STYLE_ID;
      styleEl = created;
    }
    const parent = doc.head ?? doc.documentElement;
    if (styleEl.parentNode !== parent || parent.lastElementChild !== styleEl) {
      parent.append(styleEl);
    }
    return styleEl;
  };

  const serializeEntries = (): string => {
    // R-02 — 사용자 draft·HOVER_PIN_KEY 를 먼저 직렬화하고 에이전트 프리뷰 규칙을 뒤에 배치해
    // 동일 요소 충돌 시 활성 프리뷰가 시각적으로 우선 보이도록 일관성 있게 처리한다.
    const userRules: string[] = [];
    const agentRules: string[] = [];
    for (const [changeId, entry] of entries) {
      if (!entry.enabled || entry.cssRule.length === 0) {
        continue;
      }
      if (changeId.startsWith(AGENT_PREVIEW_KEY_PREFIX)) {
        agentRules.push(entry.cssRule);
      } else {
        userRules.push(entry.cssRule);
      }
    }
    // 같은 요소에서 누르는 동안의 값이 나중에 확정한 hover 값에 가려지지 않게 한다. 같은 상태는 넣은 순서대로다.
    userRules.sort((left, right) => stateRankOf(left) - stateRankOf(right));
    return [...userRules, ...agentRules].join('\n');
  };

  const apply = (): void => {
    const style = ensureStyle();
    const next = serializeEntries();
    if (style.textContent !== next) {
      style.textContent = next;
    }
  };

  apply();

  const factory = options.observerFactory ?? createDefaultObserverFactory(doc);
  observer = factory(() => {
    apply();
  });
  observer.observe(doc.head ?? doc.documentElement, { childList: true });

  return {
    set(changeId, cssRule) {
      const existing = entries.get(changeId);
      if (existing !== undefined) {
        existing.cssRule = cssRule;
      } else {
        entries.set(changeId, { cssRule, enabled: true });
      }
      apply();
    },
    toggle(changeId, enabled) {
      const existing = entries.get(changeId);
      if (existing === undefined) {
        return;
      }
      existing.enabled = enabled;
      apply();
    },
    delete(changeId) {
      if (entries.delete(changeId)) {
        apply();
      }
    },
    clear() {
      entries.clear();
      apply();
    },
    serialize() {
      return serializeEntries();
    },
    entries() {
      return Array.from(entries, ([changeId, entry]) => ({
        changeId,
        cssRule: entry.cssRule,
        enabled: entry.enabled,
      }));
    },
    has(changeId) {
      return entries.has(changeId);
    },
    destroy() {
      observer?.disconnect();
      observer = null;
      entries.clear();
      styleEl?.remove();
      styleEl = null;
    },
  };
};
