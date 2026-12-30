// spec §6.4 — 수신 payload 검증. extension 은 zod 를 직접 resolve 하지 못하므로(의존성 없음)
// @csspicker/shared 의 zod 스키마를 재사용하고, 나머지 필드는 수기 타입가드로 검사한다.
// 검증 실패 payload 는 호출부에서 폐기하며 로그를 남기지 않는다(토큰 비노출).

export type { ParseResult } from './schemas/parse-result';
export {
  parseEditContextBridgeRequest,
  parseEditContextErrorResult,
  parseEditContextRequest,
  parseEditContextResult,
  parseOverlayPickMode,
  parsePickState,
} from './schemas/pick-schemas';
export {
  parseAgentPreviewClear,
  parseAgentPreviewResult,
  parseAgentPreviewSet,
  parsePreviewClear,
  parsePreviewRekey,
  parsePreviewRemoveItem,
  parsePreviewResetTab,
  parsePreviewSet,
  parsePreviewSetResult,
  parsePreviewToggleItem,
} from './schemas/preview-schemas';
export {
  parseInlineStylePreviewClear,
  parseInlineStylePreviewResult,
  parseInlineStylePreviewSet,
  parseLayoutStateRequest,
  parseLayoutStateResult,
  parseStylePreviewContextRequest,
  parseStylePreviewContextResult,
  parseStyleReferenceResult,
} from './schemas/inline-style-schemas';
export {
  MAX_COMPONENT_NAME_LENGTH,
  MAX_LAYER_STACK_ITEMS,
  parseHighlight2DNode,
  parseLayerStackRequest,
  parseLayerStackResult,
  parseSetHoverPin,
  parseSetHoverPinResult,
  parseSetPreviewEmulation,
} from './schemas/view-schemas';
export {
  parseDomMoveClearHistory,
  parseDomMoveCommitted,
  parseDomMoveHistoryUpdated,
  parseDomMoveModeSet,
  parseDomMoveModeState,
  parseDomMoveRedo,
  parseDomMoveResolveRequest,
  parseDomMoveResolveResult,
  parseDomMoveRevertItem,
  parseDomMoveUndo,
} from './schemas/dom-move-schemas';
