import {
  attachFiber,
  createComponentFiber,
  createHostFiber,
  type MutableFiber,
} from './synthetic-fiber';

// 테스트 전용 FR-03 Breadcrumb 재선택 합성 Fiber.
// target(button) ← CustomButton ← MuiPaper ← Page, 각 owner 는 서로 다른 호스트 요소를 렌더한다.

export type LayerChainScenario = {
  readonly outermost: HTMLElement;
  readonly inner: HTMLElement;
  readonly target: HTMLButtonElement;
  readonly page: MutableFiber;
  readonly paper: MutableFiber;
  readonly custom: MutableFiber;
  readonly targetHostFiber: MutableFiber;
};

export const createLayerChainScenario = (doc: Document): LayerChainScenario => {
  const root = doc.createElement('div');
  root.className = 'page';
  root.innerHTML = '<div class="card"><button class="action">Save</button></div>';
  doc.body.append(root);

  const target = root.querySelector<HTMLButtonElement>('button');
  const inner = target?.parentElement ?? null;
  const outermost = inner?.parentElement ?? null;
  if (target === null || inner === null || outermost === null) {
    throw new Error('fixture target not found: layer chain');
  }

  const page = createComponentFiber('Page', {
    source: { fileName: '/repo/src/Page.tsx', lineNumber: 3, columnNumber: 1 },
  });
  const paper = createComponentFiber('MuiPaper', {
    source: { fileName: '/repo/src/Page.tsx', lineNumber: 8, columnNumber: 5 },
  });
  const custom = createComponentFiber('CustomButton', {
    source: { fileName: '/repo/src/CustomButton.tsx', lineNumber: 12, columnNumber: 7 },
  });

  const pageHost = createHostFiber(outermost);
  const cardHost = createHostFiber(inner);
  const buttonHost = createHostFiber(target);

  buttonHost.child = null;
  buttonHost.return = custom;
  buttonHost._debugOwner = custom;
  custom.child = buttonHost;
  custom.return = paper;
  custom._debugOwner = paper;
  paper.child = cardHost;
  paper.return = page;
  paper._debugOwner = page;
  page.child = pageHost;
  page.return = null;
  page._debugOwner = null;
  cardHost.return = paper;
  cardHost._debugOwner = paper;
  pageHost.return = page;
  pageHost._debugOwner = page;

  attachFiber(target, buttonHost, '__reactFiber$');
  attachFiber(inner, cardHost, '__reactFiber$');
  attachFiber(outermost, pageHost, '__reactFiber$');

  return { outermost, inner, target, page, paper, custom, targetHostFiber: buttonHost };
};
