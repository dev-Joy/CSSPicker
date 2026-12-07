// INT-20261206-005146 §6.2 — extension 내부 복제 DOM 스냅샷 계약 타입(packages/shared 무변경).

export const CLONE_NODE_KINDS = ['element', 'text'] as const;
export type CloneNodeKind = (typeof CLONE_NODE_KINDS)[number];

export const CLONE_SKIPPED_REASONS = [
  'transparent-wrapper',
  'offscreen',
  'collapsed',
  'budget-exceeded',
] as const;
export type CloneSkippedReason = (typeof CLONE_SKIPPED_REASONS)[number];

export const CLONE_FALLBACK_REASONS = [
  'react-version-below-18.2',
  'non-react',
  'budget-exceeded',
  'clone-error',
] as const;
export type CloneFallbackReason = (typeof CLONE_FALLBACK_REASONS)[number];

export const CLONE_LIMITS = {
  MAX_STYLE_TABLE: 2000,
  MAX_STYLE_ENTRY_LEN: 4096,
  MAX_PLANES: 250,
  MAX_PLANE_NODES: 120,
  MAX_PLANE_DEPTH: 16,
  MAX_TEXT_LEN: 2048,
  MAX_ATTR_LEN: 2048,
  MAX_ATTRS_PER_NODE: 16,
  MAX_BUNDLE_BYTES: 2 * 1024 * 1024,
} as const;

export type SanitizedCloneNode =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'element';
      readonly tag: string;
      readonly styleIdx: number;
      readonly attrs?: Readonly<Record<string, string>>;
      readonly children?: readonly SanitizedCloneNode[];
    };

export interface Layer3DPlaneClonePayload {
  readonly nodeId: string;
  readonly width: number;
  readonly height: number;
  readonly skippedReason?: CloneSkippedReason;
  readonly root?: SanitizedCloneNode;
}

export interface Layer3DCloneBundle {
  readonly schemaVersion: 1;
  readonly targetOrigin: string;
  readonly styleTable: readonly string[];
  readonly planes: readonly Layer3DPlaneClonePayload[];
  readonly byteLength: number;
  readonly captureMs: number;
  readonly fallbackReason?: CloneFallbackReason;
}
