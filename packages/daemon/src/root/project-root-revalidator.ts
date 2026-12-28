import {
  normalizeOriginKey,
  type ChangeRevalidatedItem,
  type WsServerEvent,
} from '@csspicker/shared';
import type { AnchorResultCache } from '../cache/anchor-result-cache.js';
import {
  parentResolutionOf,
  type ChangeResolutionPatch,
  type ChangeStore,
} from '../change-store.js';
import type { Logger } from '../logger.js';
import type { ChangePipeline } from '../pipeline/change-pipeline.js';
import type { ManualBindingStore } from './manual-bindings.js';

// INT-20261217-182318 §6.6.1 — 수동 바인딩 변경 시 해당 Origin 의 pending/claimed 항목을
// 재등록·전송·에이전트 실행 없이 재검증하고 change:revalidated 로 알린다(D-03·FR-06·FR-07).

export type ProjectRootRevalidatorDeps = {
  readonly manual: Pick<ManualBindingStore, 'onChange'>;
  readonly store: Pick<ChangeStore, 'listPending' | 'updateResolution'>;
  readonly pipeline: Pick<ChangePipeline, 'revalidate'>;
  readonly emit: (event: WsServerEvent) => void;
  readonly anchors?: Pick<AnchorResultCache, 'clear'>;
  readonly logger?: Pick<Logger, 'warn'>;
};

export type ProjectRootRevalidator = {
  schedule(origin: string): void;
  idle(): Promise<void>;
  dispose(): void;
};

export const createProjectRootRevalidator = (
  deps: ProjectRootRevalidatorDeps,
): ProjectRootRevalidator => {
  const dirty = new Set<string>();
  const chains = new Map<string, Promise<void>>();
  let disposed = false;

  const runOnce = async (key: string): Promise<void> => {
    const changes = deps.store
      .listPending({ includeClaimed: true })
      .filter((change) => normalizeOriginKey(change.origin) === key);
    if (changes.length === 0) {
      return;
    }
    deps.anchors?.clear();
    const groups = new Map<number | undefined, ChangeRevalidatedItem[]>();
    for (const change of changes) {
      let result: Awaited<ReturnType<ChangePipeline['revalidate']>>;
      try {
        result = await deps.pipeline.revalidate(change);
      } catch (error) {
        deps.logger?.warn('project root revalidation failed', { error });
        continue;
      }
      if (result === null) {
        continue;
      }
      const warnings = result.warnings ?? [];
      const patch: ChangeResolutionPatch = {
        reactTarget: result.reactTarget,
        ...(result.verification === undefined ? {} : { verification: result.verification }),
        warnings,
        ...(result.mutation === undefined ? {} : { mutation: result.mutation }),
        ...(result.styleReference === undefined ? {} : { styleReference: result.styleReference }),
        ...parentResolutionOf(result.parentChange ?? result.structuredParent),
      };
      if (!deps.store.updateResolution(change.id, patch)) {
        continue;
      }
      const item: ChangeRevalidatedItem = {
        id: change.id,
        reactTarget: result.reactTarget,
        ...(result.verification === undefined ? {} : { verification: result.verification }),
        warnings,
        ...(result.mutation === undefined ? {} : { mutation: result.mutation }),
        ...parentResolutionOf(result.parentChange ?? result.structuredParent),
      };
      const group = groups.get(change.tabId) ?? [];
      group.push(item);
      groups.set(change.tabId, group);
    }
    for (const [tabId, updates] of groups) {
      if (updates.length === 0) {
        continue;
      }
      deps.emit({
        type: 'change:revalidated',
        payload: {
          ...(tabId === undefined ? {} : { tabId }),
          updates,
        },
      });
    }
  };

  const schedule = (origin: string): void => {
    if (disposed) {
      return;
    }
    const key = normalizeOriginKey(origin) ?? origin;
    dirty.add(key);
    if (chains.has(key)) {
      return;
    }
    const chain: Promise<void> = (async () => {
      while (dirty.delete(key)) {
        try {
          await runOnce(key);
        } catch (error) {
          deps.logger?.warn('project root revalidation failed', { error });
        }
      }
    })().finally(() => {
      if (chains.get(key) === chain) {
        chains.delete(key);
      }
    });
    chains.set(key, chain);
  };

  const idle = async (): Promise<void> => {
    while (chains.size > 0) {
      await Promise.all([...chains.values()]);
    }
  };

  const unsubscribe = deps.manual.onChange((originKey) => {
    schedule(originKey);
  });

  const dispose = (): void => {
    if (disposed) {
      return;
    }
    disposed = true;
    unsubscribe();
    dirty.clear();
  };

  return { schedule, idle, dispose };
};
