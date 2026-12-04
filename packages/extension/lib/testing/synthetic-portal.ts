import { createComponentFiber, createHostFiber, type MutableFiber } from './synthetic-fiber';

// 테스트 전용 Portal 합성 Fiber(AC-07).
// MUI Dialog 처럼 DOM parentElement 가 body 끝단에서 단절되는 구조를 Fiber return/owner 로 재현한다.
// - 비중첩: Button → DeleteModal → [HostPortal] → OrdersPage
// - 중첩:   Button → Popover → [HostPortal] → DeleteModal → [HostPortal] → OrdersPage

export type SyntheticPortalTreeOptions = {
  readonly nested?: boolean;
};

export type SyntheticPortalTree = {
  readonly targetFiber: MutableFiber;
  /** leaf → ancestor 순 컴포넌트 이름(portal Fiber 는 이름이 없어 제외). */
  readonly componentNames: string[];
  readonly portalCount: number;
};

const createPortalFiber = (): MutableFiber => ({ tag: 4 });

export const createPortalTree = (
  doc: Document,
  options: SyntheticPortalTreeOptions = {},
): SyntheticPortalTree => {
  const button = doc.createElement('button');
  button.className = 'MuiButtonBase-root';
  doc.body.append(button);

  const host = createHostFiber(button);
  const buttonComponent = createComponentFiber('MuiButtonBase', {
    source: {
      fileName: '/repo/node_modules/@mui/material/ButtonBase/ButtonBase.js',
      lineNumber: 120,
      columnNumber: 3,
    },
  });
  const popover = createComponentFiber('Popover', {
    source: { fileName: '/repo/src/DeleteModal.tsx', lineNumber: 24, columnNumber: 9 },
  });
  const deleteModal = createComponentFiber('DeleteModal', {
    source: { fileName: '/repo/src/OrdersPage.tsx', lineNumber: 18, columnNumber: 7 },
  });
  const ordersPage = createComponentFiber('OrdersPage', {
    source: { fileName: '/repo/src/App.tsx', lineNumber: 30, columnNumber: 5 },
  });
  const app = createComponentFiber('App', {
    source: { fileName: '/repo/src/main.tsx', lineNumber: 6, columnNumber: 3 },
  });
  const hostRoot = createComponentFiber('HostRoot');
  hostRoot.tag = 3;

  const outerPortal = createPortalFiber();
  const innerPortal = createPortalFiber();

  host.return = buttonComponent;
  buttonComponent.return = options.nested === true ? popover : deleteModal;
  deleteModal.return = outerPortal;
  outerPortal.return = ordersPage;
  ordersPage.return = app;
  app.return = hostRoot;
  hostRoot.child = app;

  host._debugOwner = buttonComponent;
  buttonComponent._debugOwner = options.nested === true ? popover : deleteModal;
  popover._debugOwner = deleteModal;
  deleteModal._debugOwner = ordersPage;
  ordersPage._debugOwner = app;
  app._debugOwner = null;

  if (options.nested === true) {
    popover.return = innerPortal;
    innerPortal.return = deleteModal;
  } else {
    popover.return = null;
  }

  const componentNames =
    options.nested === true
      ? ['MuiButtonBase', 'Popover', 'DeleteModal', 'OrdersPage', 'App']
      : ['MuiButtonBase', 'DeleteModal', 'OrdersPage', 'App'];

  return {
    targetFiber: host,
    componentNames,
    portalCount: options.nested === true ? 2 : 1,
  };
};
