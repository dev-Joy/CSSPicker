import { newChangeId } from '../ids/uuid';
import type { EditItem } from './types';

// E-04 · INT-20261225-011038 FR-26 — unknownAfterSync 항목을 새 draft 로 복제한다(textPhrase 는 복사하지 않음).

export const resendOf = (item: EditItem): EditItem => ({
  changeId: newChangeId(),
  tabId: item.tabId,
  frameId: item.frameId,
  origin: item.origin,
  pageUrl: item.pageUrl,
  status: 'draft',
  reactTarget: item.reactTarget,
  ...(item.pickedPlace === undefined ? {} : { pickedPlace: item.pickedPlace }),
  ...(item.documentTarget === undefined ? {} : { documentTarget: item.documentTarget }),
  ...(item.styleProps === undefined ? {} : { styleProps: item.styleProps }),
  styleContext: item.styleContext,
  baseline: item.baseline,
  ...(item.layoutBaseline === undefined ? {} : { layoutBaseline: item.layoutBaseline }),
  edits: item.edits,
  ...(item.layoutEdits === undefined ? {} : { layoutEdits: item.layoutEdits }),
  ...(item.placed === undefined ? {} : { placed: item.placed }),
  ...(item.tokenValues === undefined ? {} : { tokenValues: item.tokenValues }),
  units: item.units,
  changes: item.changes,
  ...(item.rawCss === undefined ? {} : { rawCss: item.rawCss }),
  ...(item.note === undefined ? {} : { note: item.note }),
  ...(item.styleRequest === undefined ? {} : { styleRequest: item.styleRequest }),
  ...(item.styleReference === undefined ? {} : { styleReference: item.styleReference }),
  ...(item.parentTarget === undefined ? {} : { parentTarget: item.parentTarget }),
  ...(item.parentChange === undefined ? {} : { parentChange: item.parentChange }),
  ...(item.structuredRequests === undefined ? {} : { structuredRequests: item.structuredRequests }),
  ...(item.structuredParent === undefined ? {} : { structuredParent: item.structuredParent }),
  instanceCount: item.instanceCount,
  ...(item.instanceCountTruncated === undefined
    ? {}
    : { instanceCountTruncated: item.instanceCountTruncated }),
  ...(item.rootFontSizePx === undefined ? {} : { rootFontSizePx: item.rootFontSizePx }),
  instanceConfirmed: item.instanceCount === null || item.instanceCount < 2,
  previewEnabled: item.kind !== 'text_change',
  previewTargets: item.previewTargets,
  ...(item.definitionLocationText === undefined
    ? {}
    : { definitionLocationText: item.definitionLocationText }),
  ...(item.warnings === undefined ? {} : { warnings: item.warnings }),
  ...(item.kind === undefined ? {} : { kind: item.kind }),
  ...(item.domMove === undefined ? {} : { domMove: item.domMove }),
  ...(item.textChange === undefined ? {} : { textChange: item.textChange }),
});
