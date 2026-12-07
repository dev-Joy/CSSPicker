import type { DebugSourceLike } from '../fiber/find-fiber';
import {
  attachFiber,
  createComponentFiber,
  createHostFiber,
  type MutableFiber,
} from './synthetic-fiber';

// 테스트 전용 `.map()` 반복 리스트 합성 Fiber 트리(AC-05).
// Row 컴포넌트 20개가 같은 _debugSource(호출부)를 공유하고, 각자 host button 1개를 렌더한다.

const LIST_SOURCE: DebugSourceLike = {
  fileName: '/repo/src/List.tsx',
  lineNumber: 12,
  columnNumber: 5,
};

export type SyntheticMountTreeOptions = {
  readonly rows?: number;
  readonly source?: DebugSourceLike;
};

export type SyntheticMountTree = {
  readonly hostRoot: MutableFiber;
  readonly app: MutableFiber;
  readonly list: MutableFiber;
  readonly rows: MutableFiber[];
  readonly targetRow: MutableFiber;
  readonly targetHostFiber: MutableFiber;
  readonly targetElement: HTMLButtonElement;
  readonly elements: HTMLButtonElement[];
};

const makeRow = (type: unknown, source: DebugSourceLike): MutableFiber => ({
  tag: 0,
  type,
  elementType: type,
  _debugSource: source,
});

export const createMountTree = (
  doc: Document,
  options: SyntheticMountTreeOptions = {},
): SyntheticMountTree => {
  const rowCount = options.rows ?? 20;
  const source = options.source ?? LIST_SOURCE;

  const hostRoot = createComponentFiber('HostRoot');
  hostRoot.tag = 3;
  const app = createComponentFiber('App', {
    source: { fileName: '/repo/src/main.tsx', lineNumber: 6, columnNumber: 3 },
  });
  const list = createComponentFiber('List', {
    source: { fileName: '/repo/src/App.tsx', lineNumber: 21, columnNumber: 7 },
  });
  app._debugOwner = null;
  app.return = hostRoot;
  hostRoot.child = app;
  list._debugOwner = app;
  list.return = app;
  app.child = list;

  const rows: MutableFiber[] = [];
  const hostFibers: MutableFiber[] = [];
  const elements: HTMLButtonElement[] = [];
  let firstRowType: unknown = null;

  for (let index = 0; index < rowCount; index += 1) {
    const button = doc.createElement('button');
    button.className = 'row-button';
    button.textContent = `Row ${index + 1}`;
    doc.body.append(button);

    const row =
      firstRowType === null
        ? createComponentFiber('Row', { source })
        : makeRow(firstRowType, source);
    firstRowType = row.type;
    row._debugOwner = list;
    row.return = list;

    const hostFiber = createHostFiber(button);
    hostFiber._debugOwner = row;
    hostFiber.return = row;
    row.child = hostFiber;

    attachFiber(button, hostFiber, '__reactFiber$');

    const previous = rows[rows.length - 1];
    if (previous !== undefined) {
      previous.sibling = row;
    } else {
      list.child = row;
    }

    rows.push(row);
    hostFibers.push(hostFiber);
    elements.push(button);
  }

  const targetRow = rows[0];
  const targetHostFiber = hostFibers[0];
  const targetElement = elements[0];
  if (targetRow === undefined || targetHostFiber === undefined || targetElement === undefined) {
    throw new Error('synthetic mount tree requires at least one row');
  }

  return {
    hostRoot,
    app,
    list,
    rows,
    targetRow,
    targetHostFiber,
    targetElement,
    elements,
  };
};

/** Fiber 키를 모두 제거해 비-React 상태로 되돌린다(테스트 정리용). */
export const detachMountTree = (tree: SyntheticMountTree): void => {
  for (const element of tree.elements) {
    for (const key of Object.keys(element)) {
      if (key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')) {
        delete (element as unknown as Record<string, unknown>)[key];
      }
    }
  }
};
