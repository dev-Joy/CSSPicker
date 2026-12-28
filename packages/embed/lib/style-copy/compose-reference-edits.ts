import type { CssDeclarationDiff, StyleReference, StyleReferenceGroup } from '@csspicker/shared';
import { covers } from '../diff/baseline';
import type { DraftPatch, EditItem } from '../edit-store/types';
import type { StyleReferenceSource, StyleReferenceValues } from './collect-style-diff';

// INT-20261225-011037 FR-7·FR-13 — 가져온 값과 이전 편집을 합치고 되돌린다(순수 함수).

/** 편집 항목이 들고 있는 기준 정보. groups 는 켜진 묶음에서 가져온 값이다. */
export type StyleReferenceDraft = {
  readonly source: StyleReferenceSource;
  readonly groups: StyleReferenceValues;
  /** 가져온 뒤 사용자가 직접 고친 속성(고친 순서). 값이 전과 같아도 남아야 해서 reducer 가 적는다. */
  readonly direct?: readonly string[];
};

type Edits = Pick<EditItem, 'edits' | 'units'>;

export type ComposeReferenceInput = {
  /** 가져오기 전 편집. */
  readonly base: Edits;
  readonly current: Edits;
  readonly groups: StyleReferenceValues;
  readonly direct: readonly string[];
  readonly enabled: readonly StyleReferenceGroup[];
};

export const composeReferenceEdits = (
  input: ComposeReferenceInput,
): Required<Pick<DraftPatch, 'edits' | 'units' | 'replaceEdits'>> => {
  const { base, current, groups, direct, enabled } = input;
  const copied: Record<string, string> = Object.assign({}, ...enabled.map((name) => groups[name]));

  const edits: Record<string, string> = { ...base.edits };
  // reducer 는 units 를 병합만 하므로 지울 단위는 undefined 로 덮는다(clearedUnitsOf 와 같은 방식).
  const units: Record<string, unknown> = {
    ...Object.fromEntries(Object.keys(current.units).map((property) => [property, undefined])),
    ...base.units,
  };
  // 뒤에 온 선언이 shorthand 와 겹칠 때 이기므로 이전 편집 → 가져온 값 → 직접 고친 값 순서로 둔다.
  const put = (property: string, value: string, unit?: string): void => {
    delete edits[property];
    edits[property] = value;
    units[property] = unit;
  };
  for (const [property, value] of Object.entries(copied)) {
    if (!direct.some((key) => covers(key, property))) {
      put(property, value);
    }
  }
  for (const property of direct) {
    // 가져온 뒤 적은 단축 속성이 덮는 이전 값은 취소해도 되살리지 않는다.
    if ((current.edits[property] ?? '').trim() !== '') {
      for (const key of Object.keys(edits)) {
        if (key !== property && covers(property, key) && !direct.includes(key)) {
          delete edits[key];
        }
      }
    }
    put(property, current.edits[property] ?? '', current.units[property]);
  }
  return { edits, units: units as EditItem['units'], replaceEdits: true };
};

export type CopiedReference = {
  readonly groups: StyleReferenceValues;
  readonly reference: StyleReferenceSource;
  /** 가져오기 직전 상태. 이미 가져온 항목이면 그 기준 정보도 들고 있다가 취소할 때 되돌린다. */
  readonly base: Pick<EditItem, 'edits' | 'units' | 'styleReference'>;
  /** 켜진 묶음. 아직 적용하지 않았으면 null. */
  readonly enabled: readonly StyleReferenceGroup[] | null;
};

/** 묶음을 켜고 끄거나 취소하는 patch. enabled 가 null 이면 가져오기를 취소한다. */
export const referencePatchOf = (
  copied: CopiedReference,
  current: EditItem,
  enabled: readonly StyleReferenceGroup[] | null,
): DraftPatch => {
  const { base, groups, reference } = copied;
  const kept = enabled ?? [];
  const direct = copied.enabled === null ? [] : (current.styleReference?.direct ?? []);
  const used = kept.flatMap((group) => (groups[group] ? [[group, groups[group]]] : []));
  const prior = base.styleReference;
  const cancelled = prior && {
    ...prior,
    direct: [...(prior.direct ?? []).filter((name) => !direct.includes(name)), ...direct],
  };
  return {
    ...composeReferenceEdits({ base, current, groups, direct, enabled: kept }),
    styleReference:
      enabled === null
        ? (cancelled ?? null)
        : {
            // 묶음을 모두 끄면 남는 값은 이전에 가져온 것이다.
            ...(used.length === 0 && prior !== undefined
              ? prior
              : { source: reference, groups: Object.fromEntries(used) }),
            direct,
          },
  };
};

/** 전송할 기준 정보와 아직 남아 있는 가져온 변경. 하나도 없으면 null 이다. */
export const styleReferenceOf = (
  item: Pick<EditItem, 'changes' | 'styleReference'>,
): {
  readonly reference: StyleReference;
  readonly changes: readonly CssDeclarationDiff[];
} | null => {
  if (item.styleReference === undefined) {
    return null;
  }
  const { source, groups } = item.styleReference;
  const keptOf = (values: Readonly<Record<string, string>>): readonly CssDeclarationDiff[] =>
    item.changes.filter(({ property, after }) => values[property] === after);
  const kept = (Object.keys(groups) as StyleReferenceGroup[]).filter(
    (group) => keptOf(groups[group] ?? {}).length > 0,
  );
  const changes = kept.flatMap((group) => keptOf(groups[group] ?? {}));
  return kept.length === 0
    ? null
    : {
        reference: {
          ...source,
          groups: kept,
          tokens: source.tokens.filter((token) =>
            changes.some(({ property }) => property === token.property),
          ),
        },
        changes,
      };
};
