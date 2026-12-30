import { useLayoutEffect, useRef, useState } from 'react';
import { parseRawDeclarations, validateRawCss } from '../diff/raw-css';
import { selectPseudoState } from '../edit-store/selectors';
import type { EditItem } from '../edit-store/types';
import { resolveSingleTarget } from '../preview/inline-style';
import { resolveTargetElements } from '../preview/targets';
import {
  type ContrastEntry,
  type ContrastWarning,
  isContrastEntry,
  isHovered,
  measureContrast,
} from './measure-contrast';

// INT-20261225-011042 — 화면이 바뀔 때마다 지금 화면의 대비를 새로 잰다.
// 결과를 돌려주기만 하므로 초안·전송 내용에는 영향이 없다.

export type UseContrastWarningOptions = {
  readonly doc: Document;
  /** 편집 중인 항목. */
  readonly item: EditItem | null;
  /** 실제로 고른 요소. */
  readonly picked: Element | null;
  readonly isOpen: boolean;
  readonly getShown: (changeId: string) => readonly ContrastEntry[];
  /** 아래 넷은 화면이 바뀌었을 수 있을 때만 달라져야 한다. 렌더마다 새 객체면 끝없이 다시 잰다. */
  readonly previewState: unknown;
  readonly pageRevision: string;
  readonly hoverPinActive: boolean;
  readonly agentResults: unknown;
};

const entriesOf = (
  { changeId, previewEnabled, changes, rawCss }: EditItem,
  getShown: UseContrastWarningOptions['getShown'],
): readonly ContrastEntry[] => [
  ...(previewEnabled && validateRawCss(rawCss ?? '').ok
    ? [
        ...changes.map(({ property, after, afterTokenValue }) => ({
          property,
          value: after,
          tokenValue: afterTokenValue,
        })),
        ...parseRawDeclarations(rawCss ?? '').map(({ property, value }) => ({
          property: property.toLowerCase(),
          value,
        })),
      ]
    : []),
  ...getShown(changeId),
];

/** 여러 요소에 걸렸으면 고른 요소를 잰다. */
const targetOf = (
  doc: Document,
  { previewTargets, documentTarget }: EditItem,
  picked: Element | null,
): Element | undefined => {
  const single = resolveSingleTarget(doc, {
    target: previewTargets,
    ...(documentTarget === undefined ? {} : { documentTarget }),
  });
  if (typeof single !== 'string') {
    return single;
  }
  const elements = resolveTargetElements(doc, previewTargets);
  return elements.find((element) => element === picked) ?? elements[0];
};

/** 화면 색이 바뀌면 알린다. 재면서 바꾼 표식을 스스로 감지하지 않게 잰 뒤에 건다. */
const watchPage = (doc: Document, isDeferred: boolean, onChange: () => void): (() => void) => {
  const observer = new MutationObserver((records) => {
    // 인라인 스타일을 매 프레임 바꾸는 페이지가 있다.
    if (records.some(({ attributeName }) => attributeName !== 'style')) {
      onChange();
    }
  });
  observer.observe(doc.documentElement, { attributes: true });
  observer.observe(doc.body, { attributes: true });
  const dark = doc.defaultView?.matchMedia('(prefers-color-scheme: dark)');
  dark?.addEventListener('change', onChange);
  if (isDeferred) {
    doc.addEventListener('pointerover', onChange, true);
  }
  return () => {
    observer.disconnect();
    dark?.removeEventListener('change', onChange);
    doc.removeEventListener('pointerover', onChange, true);
  };
};

export const useContrastWarning = (options: UseContrastWarningOptions): ContrastWarning | null => {
  const { doc, item, picked, isOpen, previewState, pageRevision, hoverPinActive, agentResults } =
    options;
  const [result, setResult] = useState<{
    readonly inputs: readonly unknown[];
    readonly warning: ContrastWarning;
  } | null>(null);
  const [tick, setTick] = useState(0);
  const inputs = [
    item?.changeId,
    item?.rawCss,
    item?.previewTargets,
    item === null ? null : selectPseudoState(item),
    previewState,
    pageRevision,
    hoverPinActive,
    agentResults,
    picked,
    isOpen,
  ];
  const latestRef = useRef({ options, inputs });

  // 재는 효과보다 먼저 갱신해야 한 박자 늦은 값을 재지 않는다.
  useLayoutEffect(() => {
    latestRef.current = { options, inputs };
  });

  useLayoutEffect(() => {
    const latest = latestRef.current;
    const { item: current, getShown } = latest.options;
    const entries =
      current === null || !latest.options.isOpen || selectPseudoState(current) !== 'default'
        ? []
        : entriesOf(current, getShown);
    const element =
      current === null || !entries.some(isContrastEntry)
        ? undefined
        : targetOf(doc, current, latest.options.picked);
    if (element === undefined) {
      setResult(null);
      return;
    }
    const isDeferred = isHovered(element);
    const warning = isDeferred ? null : measureContrast(element, entries);
    setResult(warning === null ? null : { inputs: latest.inputs, warning });
    return watchPage(doc, isDeferred, () => setTick((count) => count + 1));
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- 배열의 값은 모두 다시 재는 계기다
  }, [doc, tick, ...inputs]);

  return result !== null && result.inputs.every((value, index) => value === inputs[index])
    ? result.warning
    : null;
};
