import type { Layer3DCloneBundle, SanitizedCloneNode } from './dom-clone-types';
import { sanitizeCssDeclarations, sanitizeImageSrc, validateTargetOrigin } from './dom-sanitizer';

// INT-20261206-005146 FR-04·NFR-02·D-10·D-12 — 단일 sandbox="" iframe Stage srcdoc 빌더.
// srcdoc HTML 문자열 직렬화의 유일 진입점이며, 비안전 DOM HTML 주입 API를 사용하지 않는다.

export type StagePlaneLayout = {
  readonly nodeId: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly z: number;
  readonly opacity: number;
  readonly selected?: boolean;
};

export type BuildStageSrcdocInput = {
  readonly bundle: Layer3DCloneBundle;
  readonly planes: readonly StagePlaneLayout[];
  readonly viewport: { readonly width: number; readonly height: number };
  readonly sceneTransform: string;
  readonly baseScreenshotDataUrl?: string;
};

const VOID_TAGS = new Set<string>(['img', 'input', 'hr', 'br']);
const SAFE_TRANSFORM_CHARS_RE = /[^a-zA-Z0-9().,%+\-\s]/g;

const stripControlChars = (value: string): string => {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      out += value[i];
    }
  }
  return out;
};

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const safeFinite = (value: number, fallback = 0): number =>
  Number.isFinite(value) ? value : fallback;

const sanitizeTransformValue = (raw: string): string =>
  stripControlChars(raw).replace(SAFE_TRANSFORM_CHARS_RE, '').trim();

/** 단일 targetOrigin 또는 data: 전용 엄격 CSP 메타 태그를 생성한다. */
export const buildStageCspMeta = (targetOrigin: string): string => {
  const validOrigin = validateTargetOrigin(targetOrigin);
  const imgSrc = validOrigin === null ? 'data:' : `${validOrigin} data:`;
  return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src ${imgSrc}; font-src 'none'">`;
};

const renderCloneNode = (node: SanitizedCloneNode): string => {
  if (node.kind === 'text') {
    return escapeHtml(node.text);
  }
  const tag = escapeHtml(node.tag);
  const attrParts: string[] = [`class="s${node.styleIdx}"`];
  if (node.attrs !== undefined) {
    for (const [key, value] of Object.entries(node.attrs)) {
      attrParts.push(`${escapeHtml(key)}="${escapeHtml(value)}"`);
    }
  }
  const attrStr = attrParts.join(' ');
  if (VOID_TAGS.has(node.tag)) {
    return `<${tag} ${attrStr} />`;
  }
  const childrenHtml =
    node.children === undefined
      ? ''
      : node.children.map((child) => renderCloneNode(child)).join('');
  return `<${tag} ${attrStr}>${childrenHtml}</${tag}>`;
};

/** 정제된 복제 번들과 평면 레이아웃을 단일 sandbox="" iframe용 srcdoc HTML로 직렬화한다. */
export const buildStageSrcdoc = (input: BuildStageSrcdocInput): string => {
  const { bundle, planes, viewport, sceneTransform, baseScreenshotDataUrl } = input;
  const cspMeta = buildStageCspMeta(bundle.targetOrigin);
  const vw = Math.max(1, safeFinite(viewport.width, 1));
  const vh = Math.max(1, safeFinite(viewport.height, 1));
  const safeTransform = sanitizeTransformValue(sceneTransform);

  const styleRules: string[] = [
    '*{box-sizing:border-box;}',
    'html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:transparent;pointer-events:none;}',
  ];
  for (let i = 0; i < bundle.styleTable.length; i += 1) {
    const entry = sanitizeCssDeclarations(bundle.styleTable[i] ?? '');
    styleRules.push(`.s${i}{${entry}}`);
  }

  const planeById = new Map<string, (typeof bundle.planes)[number]>();
  for (const plane of bundle.planes) {
    planeById.set(plane.nodeId, plane);
  }

  let backdropHtml = '';
  if (baseScreenshotDataUrl !== undefined && baseScreenshotDataUrl.length > 0) {
    const safeScreenshot = sanitizeImageSrc(
      baseScreenshotDataUrl,
      validateTargetOrigin(bundle.targetOrigin) ?? 'http://localhost',
    );
    if (safeScreenshot !== null && /^data:image\//i.test(safeScreenshot)) {
      backdropHtml = [
        `<div data-srcdoc-backdrop="" style="position:absolute;left:0;top:0;width:${vw}px;height:${vh}px;transform:translateZ(0px);pointer-events:none;overflow:hidden;">`,
        `<img src="${escapeHtml(safeScreenshot)}" alt="" referrerpolicy="no-referrer" crossorigin="anonymous" style="display:block;width:100%;height:100%;object-fit:cover;opacity:0.45;" />`,
        '</div>',
      ].join('');
    }
  }

  const planeHtmlParts: string[] = [];
  for (const layout of planes) {
    const payload = planeById.get(layout.nodeId);
    if (
      payload === undefined ||
      payload.skippedReason !== undefined ||
      payload.root === undefined
    ) {
      continue;
    }
    const x = safeFinite(layout.x);
    const y = safeFinite(layout.y);
    const w = Math.max(1, safeFinite(layout.width, 1));
    const h = Math.max(1, safeFinite(layout.height, 1));
    const z = safeFinite(layout.z);
    const opacity = Math.min(1, Math.max(0, safeFinite(layout.opacity, 1)));
    const selectedAttr = layout.selected === true ? ' data-selected="true"' : '';
    const innerHtml = renderCloneNode(payload.root);
    planeHtmlParts.push(
      `<div data-plane-id="${escapeHtml(layout.nodeId)}"${selectedAttr} style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:translateZ(${z}px);contain:paint;overflow:hidden;box-sizing:border-box;opacity:${opacity};">${innerHtml}</div>`,
    );
  }

  return [
    '<!DOCTYPE html>',
    '<html>',
    '<head>',
    '<meta charset="utf-8">',
    cspMeta,
    `<style>${styleRules.join('\n')}</style>`,
    '</head>',
    '<body>',
    // INT-20261209-165953 R-B1 — 바깥 [data-scene-root] 와 동일 기하(스테이지 중심 배치 + 50% 원점)여야 판이 겹친다.
    `<div data-srcdoc-stage="" style="position:relative;width:100%;height:100%;overflow:hidden;perspective:1200px;perspective-origin:50% 50%;pointer-events:none;">`,
    `<div data-srcdoc-scene="" style="position:absolute;left:50%;top:50%;width:${vw}px;height:${vh}px;margin:${-vh / 2}px 0 0 ${-vw / 2}px;transform:${safeTransform};transform-origin:center center;transform-style:preserve-3d;pointer-events:none;">`,
    backdropHtml,
    planeHtmlParts.join(''),
    '</div>',
    '</div>',
    '</body>',
    '</html>',
  ].join('');
};
