import type { SourceLocation } from '@csspicker/shared';

// INT-20261225-011042 §6.3 — 편집 정보 요청에서 정한 요소를 문서당 마지막 1건만 기억한다.
// 패널과 페이지가 같은 문서이므로 메시지에 요소를 싣지 않고 pickId 로 바로 읽는다.

export type PickedElement = {
  readonly pickId: string;
  readonly element: Element;
  /** 층을 골랐을 때만 있다. */
  readonly location?: SourceLocation | null;
};

const lastPickedByDoc = new WeakMap<Document, PickedElement>();

export const rememberPickedElement = (doc: Document, picked: PickedElement): void => {
  lastPickedByDoc.set(doc, picked);
};

export const pickedElementOf = (doc: Document, pickId: string): PickedElement | undefined => {
  const picked = lastPickedByDoc.get(doc);
  return picked?.pickId === pickId ? picked : undefined;
};
