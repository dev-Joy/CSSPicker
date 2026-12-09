import { z } from 'zod';
import { ReactTargetSchema } from './react-target.js';

// spec §6.1.7
export const LayerRectSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});
export const Layer3DModeSchema = z.enum(['subtree-focus', 'full-page']);
export const CameraPresetSchema = z.enum(['isometric-45', 'top-down-2d', 'side-explode']);
export const ViewerContainerModeSchema = z.enum(['sidepanel', 'overlay', 'window']);

export const Layer3DNodeSchema = z.object({
  nodeId: z.string(),
  componentName: z.string(),
  depth: z.number().int().min(0),
  rect: LayerRectSchema, // getBoundingClientRect() viewport 좌표
  isOffscreen: z.boolean(),
  isLibrary: z.boolean(),
  isLibrarySource: z.enum(['heuristic', 'realpath-verified']),
  isHost: z.boolean(),
  portalGroupId: z.string().optional(),
  isPortalRoot: z.boolean().optional(),
  slotSelector: z.string().optional(),
  sourceHint: z.string().optional(), // "src/components/Button.tsx:42:5" (file:line:column)
  reactTarget: ReactTargetSchema.optional(),
  parentId: z.string().nullable(),
  childIds: z.array(z.string()),
});
export const WrapperClusterSchema = z.object({
  clusterId: z.string(),
  nodeIds: z.array(z.string()).min(2), // 동일 rect(±2px) 연속 라이브러리 층
  rect: LayerRectSchema,
  expanded: z.boolean(),
});
export const Layer3DSnapshotSchema = z.object({
  mode: Layer3DModeSchema,
  nodes: z.array(Layer3DNodeSchema),
  wrapperClusters: z.array(WrapperClusterSchema),
  portalGroupIds: z.array(z.string()),
  viewport: z.object({ width: z.number(), height: z.number(), devicePixelRatio: z.number() }),
  baseScreenshotDataUrl: z.string().optional(), // SW가 captureVisibleTab 결과 주입
  viewportOnlyBase: z.literal(true),
  truncated: z.boolean(), // maxNodes = 250 · maxDepth = 40 절단 여부
  snapshotDirty: z.boolean(),
  dirtyReason: z.enum(['css-edit-rect-changed', 'scroll', 'resize']).optional(),
});
export const Layer3DViewStateSchema = z.object({
  containerMode: ViewerContainerModeSchema,
  cameraPreset: CameraPresetSchema,
  selectedNodeId: z.string().nullable(),
  explodeGap: z.number().min(0).max(60), // px
  depthRange: z.tuple([z.number().int(), z.number().int()]),
  wrapperFilter: z.enum(['collapsed', 'expanded']),
  autoRecaptureOnEdit: z.boolean(),
  showOffscreenNodes: z.boolean(),
});

export type LayerRect = z.infer<typeof LayerRectSchema>;
export type Layer3DMode = z.infer<typeof Layer3DModeSchema>;
export type CameraPreset = z.infer<typeof CameraPresetSchema>;
export type ViewerContainerMode = z.infer<typeof ViewerContainerModeSchema>;
export type Layer3DNode = z.infer<typeof Layer3DNodeSchema>;
export type WrapperCluster = z.infer<typeof WrapperClusterSchema>;
export type Layer3DSnapshot = z.infer<typeof Layer3DSnapshotSchema>;
export type Layer3DViewState = z.infer<typeof Layer3DViewStateSchema>;
