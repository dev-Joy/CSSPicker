import { useCallback, useEffect, useRef, useState } from 'react';
import { STYLE_REFERENCE_GROUPS, type StyleReferenceGroup } from '@csspicker/shared';
import { EMBED_FRAME_ID, EMBED_TAB_ID } from '../../embed/constants';
import { covers } from '../diff/baseline';
import { parseRawDeclarations } from '../diff/raw-css';
import type { DraftPatch, EditItem } from '../edit-store/types';
import { isRecord } from '../is-record';
import { fireAndForget } from '../messages/runtime';
import { parsePickState, parseStyleReferenceResult } from '../messages/schemas';
import {
  FEATURE_MESSAGE_TYPES,
  type StyleReferenceFailure,
  type StyleReferenceResultPayload,
} from '../messages/types';
import { composeReferenceEdits } from './compose-reference-edits';

// INT-20261225-011037 — 다른 요소 스타일 가져오기 상태(시작·결과·묶음 켜고 끄기·취소).

const MESSAGES: Readonly<Record<StyleReferenceFailure, string>> = {
  'same-element': '같은 요소입니다',
  'not-found': '요소를 찾지 못했습니다',
  'hover-wait': '마우스를 기준 요소에서 떼어 주세요',
};

const RAW_CSS_MESSAGE = 'Raw CSS에 적은 속성은 Raw CSS 값이 적용됩니다';

/** 켜진 묶음에서 가져온 속성을 Raw CSS 가 덮는지. Raw CSS 는 언제나 마지막에 적용된다. */
const isCoveredByRawCss = ({ rawCss, styleReference }: EditItem): boolean => {
  const copied = Object.values(styleReference?.groups ?? {}).flatMap(Object.keys);
  return parseRawDeclarations(rawCss ?? '').some(({ property }) => {
    const raw = property.toLowerCase();
    return copied.some((name) => covers(raw, name) || covers(name, raw));
  });
};

type Copied = Extract<StyleReferenceResultPayload, { readonly ok: true }> & {
  /** 가져오기 직전 상태. 이미 가져온 항목이면 그 기준 정보도 들고 있다가 취소할 때 되돌린다. */
  readonly base: Pick<EditItem, 'edits' | 'units' | 'styleReference'>;
  /** 켜진 묶음. 아직 적용하지 않았으면 null. */
  readonly enabled: readonly StyleReferenceGroup[] | null;
};

type State = {
  readonly changeId: string;
  readonly picking?: boolean;
  readonly messages: readonly string[];
  readonly copied?: Copied;
};

export type UseStyleReferenceOptions = {
  readonly item: EditItem | null;
  readonly sendMessage: (message: unknown) => unknown;
  readonly subscribe: (listener: (message: unknown) => void) => () => void;
  readonly updateDraft: (changeId: string, patch: DraftPatch) => void;
  readonly onStart: () => void;
};

export type StyleReferenceController = {
  readonly picking: boolean;
  readonly messages: readonly string[];
  /** 가져온 스타일이 있을 때 켜진 묶음. */
  readonly enabled: readonly StyleReferenceGroup[] | null;
  start(): void;
  /** 고르는 중이면 그만둔다. 이미 가져온 스타일은 그대로다. */
  reset(): void;
  toggleGroup(group: StyleReferenceGroup): void;
  cancel(): void;
};

export const useStyleReference = (options: UseStyleReferenceOptions): StyleReferenceController => {
  const [state, setState] = useState<State | null>(null);
  const optionsRef = useRef(options);
  /** 결과를 기다리는 항목. */
  const pendingRef = useRef<string | null>(null);
  const { item, subscribe } = options;
  const changeId = item?.changeId ?? null;
  const active = state?.changeId === changeId ? state : null;

  useEffect(() => {
    optionsRef.current = options;
  });

  const setPickMode = useCallback((payload: Record<string, unknown>): void => {
    fireAndForget(() =>
      optionsRef.current.sendMessage({
        type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE,
        tabId: EMBED_TAB_ID,
        frameId: EMBED_FRAME_ID,
        payload: { tabId: EMBED_TAB_ID, ...payload },
      }),
    );
  }, []);

  const reset = useCallback((): void => {
    if (pendingRef.current !== null) {
      pendingRef.current = null;
      setPickMode({ enabled: false });
      setState(null);
    }
  }, [setPickMode]);

  /** enabled 가 null 이면 가져오기를 취소한다. */
  const apply = (copied: Copied, enabled: readonly StyleReferenceGroup[] | null): void => {
    const current = optionsRef.current.item;
    if (current === null) {
      return;
    }
    const { base, groups, reference } = copied;
    const kept = STYLE_REFERENCE_GROUPS.filter((group) => enabled?.includes(group));
    const direct = copied.enabled === null ? [] : (current.styleReference?.direct ?? []);
    const used = kept.flatMap((group) => (groups[group] ? [[group, groups[group]]] : []));
    const prior = base.styleReference;
    const cancelled = prior && {
      ...prior,
      direct: [...(prior.direct ?? []).filter((name) => !direct.includes(name)), ...direct],
    };
    optionsRef.current.updateDraft(current.changeId, {
      ...composeReferenceEdits({
        base,
        current,
        groups,
        direct,
        enabled: kept,
      }),
      styleReference:
        enabled === null
          ? (cancelled ?? null)
          : {
              // 묶음을 모두 끄면 남는 값은 이전에 가져온 것이다.
              ...(used.length === 0 && prior !== undefined
                ? prior
                : {
                    source: reference,
                    groups: Object.fromEntries(used),
                  }),
              direct,
            },
    });
    setState((previous) => previous && { ...previous, copied: { ...copied, enabled: kept } });
  };
  const applyRef = useRef(apply);

  useEffect(
    () =>
      subscribe((message) => {
        const pending = pendingRef.current;
        if (pending === null || !isRecord(message)) {
          return;
        }
        const { type, payload } = message;
        if (type === FEATURE_MESSAGE_TYPES.PICK_STATE) {
          const parsed = parsePickState(payload);
          if (parsed.ok && !parsed.value.enabled) {
            pendingRef.current = null;
            setState(null);
          }
          return;
        }
        const parsed = parseStyleReferenceResult(payload);
        const current = optionsRef.current.item;
        if (
          type !== FEATURE_MESSAGE_TYPES.STYLE_REFERENCE_RESULT ||
          !parsed.ok ||
          parsed.value.changeId !== pending ||
          current?.changeId !== pending
        ) {
          return;
        }
        const result = parsed.value;
        if (!result.ok) {
          const picking = result.reason === 'hover-wait';
          pendingRef.current = picking ? pending : null;
          setState({ changeId: pending, picking, messages: [MESSAGES[result.reason]] });
          return;
        }
        pendingRef.current = null;
        if (Object.keys(result.groups).length === 0) {
          setState({ changeId: pending, messages: ['이미 같은 모양입니다'] });
          return;
        }
        setState({
          changeId: pending,
          messages: [
            ...(result.reference.previewed ? ['아직 반영되지 않은 미리보기 값입니다'] : []),
            ...(result.differentKind ? ['종류가 다른 요소입니다. 필요 없는 묶음은 끄세요'] : []),
          ],
        });
        const { edits, units, styleReference } = current;
        applyRef.current(
          { ...result, base: { edits, units, styleReference }, enabled: null },
          STYLE_REFERENCE_GROUPS,
        );
      }),
    [subscribe],
  );

  useEffect(() => {
    if (pendingRef.current !== changeId) {
      reset();
    }
  }, [changeId, reset]);

  return {
    picking: active?.picking === true,
    messages: [
      ...(active?.messages ?? []),
      ...(item !== null && active?.copied !== undefined && isCoveredByRawCss(item)
        ? [RAW_CSS_MESSAGE]
        : []),
    ],
    enabled: active?.copied?.enabled ?? null,
    start() {
      if (item === null) {
        return;
      }
      options.onStart();
      pendingRef.current = item.changeId;
      setState({
        changeId: item.changeId,
        picking: true,
        messages: ['기준이 될 요소를 고르세요. Esc로 취소'],
      });
      setPickMode({
        enabled: true,
        purpose: 'reference',
        changeId: item.changeId,
        targets: item.previewTargets,
        edited: item.changes.map(({ property }) => property),
        ...(item.documentTarget === undefined ? {} : { documentTarget: item.documentTarget }),
      });
    },
    reset,
    toggleGroup(group) {
      const copied = active?.copied;
      if (copied !== undefined) {
        const enabled = copied.enabled ?? [];
        apply(
          copied,
          enabled.includes(group)
            ? enabled.filter((other) => other !== group)
            : [...enabled, group],
        );
      }
    },
    cancel() {
      if (active?.copied !== undefined) {
        apply(active.copied, null);
        setState(null);
      }
    },
  };
};
