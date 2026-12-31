import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { ListPendingChangesArgs, McpWorkflowHint, PendingChange } from '@csspicker/shared';

// INT-20261231-155156 — zLoom 프로젝트 읽기 전용 자동 감지(.zloom/config.json 일반 파일 존재 여부)
export const ZLOOM_WORKFLOW_HINT: McpWorkflowHint = {
  confirmBeforeApply: true,
  detectedWorkflow: 'zloom',
  suggestedSkill: 'z-intent-create',
  skipReasonPrefix: 'intent:',
} as const;

export type ZloomDetectorDeps = {
  readonly realpath: (targetPath: string) => Promise<string>;
  readonly stat: (targetPath: string) => Promise<{ isFile: () => boolean }>;
};

export const isSafeAbsoluteRoot = (rootPath: string): boolean => {
  const trimmed = rootPath.trim();
  if (trimmed.length === 0 || trimmed.includes('\0') || !path.isAbsolute(trimmed)) {
    return false;
  }
  return !trimmed.split(/[/\\]+/).includes('..');
};

export const hasZloomConfig = async (
  rootPath: string,
  deps?: Partial<ZloomDetectorDeps>,
): Promise<boolean> => {
  if (!isSafeAbsoluteRoot(rootPath)) {
    return false;
  }
  const realpathFn = deps?.realpath ?? realpath;
  const statFn = deps?.stat ?? stat;
  try {
    const realRoot = await realpathFn(rootPath.trim());
    const configPath = path.join(realRoot, '.zloom', 'config.json');
    const realConfig = await realpathFn(configPath);
    const rel = path.relative(realRoot, realConfig);
    if (rel === '' || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      return false;
    }
    return (await statFn(realConfig)).isFile();
  } catch {
    return false;
  }
};

const collectProjectRoots = (changes: readonly PendingChange[]): string[] => {
  const unique = new Set<string>();
  for (const change of changes) {
    const root = change.verification?.projectRoot?.trim();
    if (root) {
      unique.add(root);
    }
  }
  return [...unique];
};

export const detectZloomWorkflowHint = async (
  args: Pick<ListPendingChangesArgs, 'workspaceRoot'>,
  changes: readonly PendingChange[],
  deps?: Partial<ZloomDetectorDeps>,
): Promise<McpWorkflowHint | undefined> => {
  if (changes.length === 0) {
    return undefined;
  }
  const explicitRoot = args.workspaceRoot?.trim();
  const candidates = explicitRoot ? [explicitRoot] : collectProjectRoots(changes);
  for (const candidate of candidates) {
    if (await hasZloomConfig(candidate, deps)) {
      return ZLOOM_WORKFLOW_HINT;
    }
  }
  return undefined;
};
