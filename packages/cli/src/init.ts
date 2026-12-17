import { access, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { DEFAULT_PORT } from '@csspicker/shared';
import {
  requestApproval,
  type ApprovalPrompt,
  type ChangeSummary,
  type PlannedChange,
} from './approval.js';
import { writeFileAtomic } from './atomic-write.js';
import type { CliStream } from './dev-types.js';
import { formatMcpChangePath, planMcpUninstall, type McpPlannedFile } from './mcp-clients.js';

export const INIT_MARKER = 'csspicker:init' as const;
const VITE_CONFIG_NAMES = [
  'vite.config.ts',
  'vite.config.js',
  'vite.config.mts',
  'vite.config.mjs',
];
const PLUGIN_FN = '__csspickerDevInject';

export const directScriptUrl = (): string => `http://127.0.0.1:${DEFAULT_PORT}/inspector.js`;

export const manualScriptTag = (scriptUrl: string = directScriptUrl()): string =>
  `<script src="${scriptUrl}" defer></script>`;

export type InitPatchResult = {
  readonly changed: boolean;
  readonly source: string;
  readonly alreadyApplied: boolean;
  readonly unsupported: boolean;
};

const detectEol = (source: string): string => (source.includes('\r\n') ? '\r\n' : '\n');

const buildViteSnippet = (scriptUrl: string, eol: string): string => {
  const tagLiteral = JSON.stringify(`<script src="${scriptUrl}" defer></script>`);
  const lines = [
    '/* csspicker:init */',
    `const ${PLUGIN_FN} = () => ({`,
    "  name: 'csspicker:init',",
    "  apply: 'serve',",
    '  transformIndexHtml(html) {',
    "    if (html.includes('/inspector.js')) return html;",
    `    const tag = ${tagLiteral};`,
    '    const closeHead = /<\\/head>/i;',
    '    if (closeHead.test(html)) return html.replace(closeHead, `${tag}</head>`);',
    '    const closeBody = /<\\/body>/i;',
    '    if (closeBody.test(html)) return html.replace(closeBody, `${tag}</body>`);',
    '    return `${html}${tag}`;',
    '  },',
    '});',
  ];
  return `${lines.join(eol)}${eol}${eol}`;
};

/** Vite 설정 소스에 dev 전용 스크립트 주입 플러그인을 멱등 패치한다. */
export const patchViteConfigSource = (
  source: string,
  scriptUrl: string = directScriptUrl(),
): InitPatchResult => {
  if (source.includes(INIT_MARKER)) {
    return { changed: false, source, alreadyApplied: true, unsupported: false };
  }
  const eol = detectEol(source);
  let patched: string | null = null;

  const pluginsMatch = /(plugins\s*:\s*\[)/.exec(source);
  if (pluginsMatch !== null && pluginsMatch.index !== undefined) {
    const insertAt = pluginsMatch.index + pluginsMatch[0].length;
    patched = `${source.slice(0, insertAt)}${PLUGIN_FN}(), ${source.slice(insertAt)}`;
  } else {
    const defineConfigMatch = /(defineConfig\s*\(\s*\{)/.exec(source);
    if (defineConfigMatch !== null && defineConfigMatch.index !== undefined) {
      const insertAt = defineConfigMatch.index + defineConfigMatch[0].length;
      patched = `${source.slice(0, insertAt)} plugins: [${PLUGIN_FN}()],${source.slice(insertAt)}`;
    } else {
      const defaultObjectMatch = /(export\s+default\s*\{)/.exec(source);
      if (defaultObjectMatch !== null && defaultObjectMatch.index !== undefined) {
        const insertAt = defaultObjectMatch.index + defaultObjectMatch[0].length;
        patched = `${source.slice(0, insertAt)} plugins: [${PLUGIN_FN}()],${source.slice(insertAt)}`;
      }
    }
  }

  if (patched === null) {
    return { changed: false, source, alreadyApplied: false, unsupported: true };
  }
  return {
    changed: true,
    source: `${buildViteSnippet(scriptUrl, eol)}${patched}`,
    alreadyApplied: false,
    unsupported: false,
  };
};

/** index.html 소스에 수동 스크립트 스니펫을 멱등 삽입한다. */
export const patchHtmlIndexSource = (
  source: string,
  scriptUrl: string = directScriptUrl(),
): InitPatchResult => {
  if (
    source.includes(INIT_MARKER) ||
    source.includes(scriptUrl) ||
    source.includes('/inspector.js')
  ) {
    return { changed: false, source, alreadyApplied: true, unsupported: false };
  }
  const eol = detectEol(source);
  const block = `<!-- csspicker:init -->${eol}${manualScriptTag(scriptUrl)}${eol}`;
  const headMatch = /<\/head\s*>/i.exec(source);
  if (headMatch !== null) {
    const index = headMatch.index;
    return {
      changed: true,
      source: `${source.slice(0, index)}${block}${source.slice(index)}`,
      alreadyApplied: false,
      unsupported: false,
    };
  }
  const bodyMatch = /<\/body\s*>/i.exec(source);
  if (bodyMatch !== null) {
    const index = bodyMatch.index;
    return {
      changed: true,
      source: `${source.slice(0, index)}${block}${source.slice(index)}`,
      alreadyApplied: false,
      unsupported: false,
    };
  }
  return {
    changed: true,
    source: `${source}${eol}${block}`,
    alreadyApplied: false,
    unsupported: false,
  };
};

export type SourceRemovalResult = {
  readonly changed: boolean;
  readonly source: string;
  readonly unsupported: boolean;
};

/** Vite 설정 소스에서 csspicker:init 마커 블록과 플러그인 사용부만 제거한다. */
export const removeViteInitSource = (source: string): SourceRemovalResult => {
  if (!source.includes(INIT_MARKER)) {
    return { changed: false, source, unsupported: false };
  }
  const eol = detectEol(source);
  const commentMarker = `/* ${INIT_MARKER} */`;
  const markerIndex = source.indexOf(commentMarker);
  if (markerIndex === -1) {
    return { changed: false, source, unsupported: true };
  }
  const markerEnd = markerIndex + commentMarker.length;
  const afterMarker = source.startsWith(eol, markerEnd) ? markerEnd + eol.length : markerEnd;
  const constPrefix = `const ${PLUGIN_FN} = () => ({`;
  if (!source.startsWith(constPrefix, afterMarker)) {
    return { changed: false, source, unsupported: true };
  }
  const blockEndMarker = `${eol}});`;
  const blockEndIndex = source.indexOf(blockEndMarker, afterMarker + constPrefix.length);
  if (blockEndIndex === -1) {
    return { changed: false, source, unsupported: true };
  }
  let removeEnd = blockEndIndex + blockEndMarker.length;
  if (source.startsWith(eol, removeEnd)) {
    removeEnd += eol.length;
  }
  if (source.startsWith(eol, removeEnd)) {
    removeEnd += eol.length;
  }
  let next = `${source.slice(0, markerIndex)}${source.slice(removeEnd)}`;

  const standaloneInsert = ` plugins: [${PLUGIN_FN}()],`;
  if (next.includes(standaloneInsert)) {
    next = next.replace(standaloneInsert, '');
  } else if (next.includes(`${PLUGIN_FN}(), `)) {
    next = next.replace(`${PLUGIN_FN}(), `, '');
  } else if (next.includes(`plugins: [${PLUGIN_FN}()]`)) {
    next = next.replace(`plugins: [${PLUGIN_FN}()]`, '');
  }

  if (next.includes(PLUGIN_FN) || next.includes(INIT_MARKER)) {
    return { changed: false, source, unsupported: true };
  }
  return { changed: true, source: next, unsupported: false };
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** index.html 소스에서 csspicker:init 마커와 주입된 inspector 스크립트 2줄만 제거한다. */
export const removeHtmlInitSource = (source: string): SourceRemovalResult => {
  const marker = `<!-- ${INIT_MARKER} -->`;
  if (!source.includes(marker)) {
    return { changed: false, source, unsupported: false };
  }
  const eol = detectEol(source);
  const eolPattern = eol === '\r\n' ? '\\r\\n' : '\\n';
  const blockPattern = new RegExp(
    `${escapeRegExp(marker)}${eolPattern}<script src="[^"]*\\/inspector\\.js" defer><\\/script>${eolPattern}`,
  );
  let next = source;
  let changed = false;
  for (;;) {
    const match = blockPattern.exec(next);
    if (match === null) {
      break;
    }
    next = `${next.slice(0, match.index)}${next.slice(match.index + match[0].length)}`;
    changed = true;
  }
  if (!changed || next.includes(marker)) {
    return { changed: false, source, unsupported: true };
  }
  return { changed: true, source: next, unsupported: false };
};

const exists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

export const findViteConfig = async (cwd: string): Promise<string | null> => {
  for (const name of VITE_CONFIG_NAMES) {
    const candidate = join(cwd, name);
    if (await exists(candidate)) {
      return candidate;
    }
  }
  return null;
};

export type RunInitOptions = {
  readonly cwd: string;
  readonly dryRun: boolean;
  readonly mode?: 'vite' | 'html';
  readonly yes: boolean;
  readonly isTTY: boolean;
  readonly stdout: CliStream;
  readonly stderr: CliStream;
  readonly prompt?: ApprovalPrompt;
};

const writeManualGuidance = (stdout: CliStream): void => {
  stdout.write(
    `[csspicker] Could not detect a supported config file. Add this line to your HTML:\n${manualScriptTag()}\n`,
  );
};

const approveInitChange = (
  options: RunInitOptions,
  filePath: string,
  mode: 'vite' | 'html',
  alreadyApplied = false,
): Promise<{ proceed: boolean; exitCode: number }> => {
  const changes: readonly PlannedChange[] = alreadyApplied
    ? [
        {
          file: relative(options.cwd, filePath),
          action: 'none',
          detail: 'already initialized',
        },
      ]
    : [{ file: relative(options.cwd, filePath), action: 'patch' }];
  const summary: ChangeSummary = {
    targetDir: options.cwd,
    changes,
    environment: [{ label: 'mode', value: mode }],
    conditions: [],
  };
  return requestApproval({
    summary,
    yes: options.yes,
    dryRun: options.dryRun,
    isTTY: options.isTTY,
    stdout: options.stdout,
    stderr: options.stderr,
    ...(options.prompt === undefined ? {} : { prompt: options.prompt }),
  });
};

const runViteInit = async (configPath: string, options: RunInitOptions): Promise<number> => {
  const source = await readFile(configPath, 'utf8');
  const result = patchViteConfigSource(source, directScriptUrl());
  if (result.alreadyApplied) {
    await approveInitChange(options, configPath, 'vite', true);
    return 0;
  }
  if (result.unsupported) {
    options.stdout.write(`[csspicker] Could not safely patch ${configPath}.\n`);
    writeManualGuidance(options.stdout);
    return 0;
  }
  const approval = await approveInitChange(options, configPath, 'vite');
  if (!approval.proceed) {
    return approval.exitCode;
  }
  await writeFile(configPath, result.source, 'utf8');
  options.stdout.write(`[csspicker] patched ${configPath}\n`);
  return 0;
};

const runHtmlInit = async (htmlPath: string, options: RunInitOptions): Promise<number> => {
  const source = await readFile(htmlPath, 'utf8');
  const result = patchHtmlIndexSource(source, directScriptUrl());
  if (result.alreadyApplied) {
    await approveInitChange(options, htmlPath, 'html', true);
    return 0;
  }
  const approval = await approveInitChange(options, htmlPath, 'html');
  if (!approval.proceed) {
    return approval.exitCode;
  }
  await writeFile(htmlPath, result.source, 'utf8');
  options.stdout.write(`[csspicker] patched ${htmlPath}\n`);
  return 0;
};

export const runInit = async (options: RunInitOptions): Promise<number> => {
  const { cwd } = options;
  let mode = options.mode;
  if (mode === undefined) {
    const viteConfig = await findViteConfig(cwd);
    if (viteConfig !== null) {
      mode = 'vite';
    } else if (await exists(join(cwd, 'index.html'))) {
      mode = 'html';
    } else {
      writeManualGuidance(options.stdout);
      return 0;
    }
  }
  if (mode === 'vite') {
    const viteConfig = await findViteConfig(cwd);
    if (viteConfig === null) {
      writeManualGuidance(options.stdout);
      return 0;
    }
    return runViteInit(viteConfig, options);
  }
  const htmlPath = join(cwd, 'index.html');
  if (!(await exists(htmlPath))) {
    writeManualGuidance(options.stdout);
    return 0;
  }
  return runHtmlInit(htmlPath, options);
};

export type UninstallPlanFile = {
  readonly file: string;
  readonly kind: 'vite' | 'html';
  readonly source: string;
  readonly nextSource: string;
  readonly changed: boolean;
  readonly unsupported: boolean;
};

export type UninstallPlan = {
  readonly targetDir: string;
  readonly files: readonly UninstallPlanFile[];
  readonly mcpFiles: readonly McpPlannedFile[];
  readonly notices: readonly string[];
};

export const planUninstall = async (
  cwd: string,
  options?: { readonly homeDir?: string },
): Promise<UninstallPlan> => {
  const files: UninstallPlanFile[] = [];
  for (const name of VITE_CONFIG_NAMES) {
    const file = join(cwd, name);
    if (!(await exists(file))) {
      continue;
    }
    const source = await readFile(file, 'utf8');
    const result = removeViteInitSource(source);
    if (!result.changed && !result.unsupported) {
      continue;
    }
    files.push({
      file,
      kind: 'vite',
      source,
      nextSource: result.source,
      changed: result.changed,
      unsupported: result.unsupported,
    });
  }
  const htmlPath = join(cwd, 'index.html');
  if (await exists(htmlPath)) {
    const source = await readFile(htmlPath, 'utf8');
    const result = removeHtmlInitSource(source);
    if (result.changed || result.unsupported) {
      files.push({
        file: htmlPath,
        kind: 'html',
        source,
        nextSource: result.source,
        changed: result.changed,
        unsupported: result.unsupported,
      });
    }
  }
  const mcpPlan = await planMcpUninstall(
    options?.homeDir === undefined ? { cwd } : { cwd, homeDir: options.homeDir },
  );
  return {
    targetDir: cwd,
    files,
    mcpFiles: mcpPlan.files,
    notices: mcpPlan.notices,
  };
};

export const runUninstall = async (options: {
  readonly cwd: string;
  readonly homeDir?: string;
  readonly dryRun: boolean;
  readonly yes: boolean;
  readonly isTTY: boolean;
  readonly stdout: CliStream;
  readonly stderr?: CliStream;
  readonly prompt?: ApprovalPrompt;
}): Promise<number> => {
  const stderr = options.stderr ?? options.stdout;
  const plan = await planUninstall(
    options.cwd,
    options.homeDir === undefined ? undefined : { homeDir: options.homeDir },
  );
  const emittedNotices = new Set<string>();
  for (const notice of plan.notices) {
    if (emittedNotices.has(notice)) {
      continue;
    }
    emittedNotices.add(notice);
    stderr.write(notice.endsWith('\n') ? notice : `${notice}\n`);
  }
  const unsupported = plan.files.find((entry) => entry.unsupported);
  if (unsupported !== undefined) {
    stderr.write(
      `[csspicker] Could not safely remove csspicker:init from ${unsupported.file}. No files were changed.\n`,
    );
    return 1;
  }
  const changedFiles = plan.files.filter((entry) => entry.changed);
  const mcpFiles = plan.mcpFiles;
  if (changedFiles.length === 0 && mcpFiles.length === 0) {
    options.stdout.write(
      `[csspicker] Nothing to remove: no csspicker:init marker found in ${options.cwd}.\n`,
    );
    return 0;
  }
  const changes: PlannedChange[] = [
    ...changedFiles.map((entry) => ({
      file: relative(options.cwd, entry.file),
      action: 'remove' as const,
    })),
    ...mcpFiles.map((entry) => ({
      file: formatMcpChangePath(entry.file, options.cwd, options.homeDir),
      action: 'remove' as const,
      detail: entry.detail,
    })),
  ];
  const summary: ChangeSummary = {
    targetDir: options.cwd,
    ...(options.homeDir === undefined ? {} : { homeDir: options.homeDir }),
    changes,
    environment: [
      {
        label: 'markers',
        value: changedFiles.length > 0 ? changedFiles.map((entry) => entry.kind).join(', ') : 'mcp',
      },
    ],
    conditions: [],
  };
  const approval = await requestApproval({
    summary,
    yes: options.yes,
    dryRun: options.dryRun,
    isTTY: options.isTTY,
    stdout: options.stdout,
    stderr,
    ...(options.prompt === undefined ? {} : { prompt: options.prompt }),
  });
  if (!approval.proceed) {
    return approval.exitCode;
  }
  for (const entry of changedFiles) {
    await writeFile(entry.file, entry.nextSource, 'utf8');
    options.stdout.write(`[csspicker] removed csspicker:init from ${entry.file}\n`);
  }
  for (const entry of mcpFiles) {
    if (entry.nextSource === undefined) {
      continue;
    }
    const displayPath = formatMcpChangePath(entry.file, options.cwd, options.homeDir);
    try {
      await writeFileAtomic(entry.file, entry.nextSource, {
        backup: false,
        createParent: false,
      });
      options.stdout.write(`[csspicker] removed csspicker MCP server from ${displayPath}\n`);
    } catch {
      stderr.write(
        `[csspicker] Could not update MCP config ${displayPath}; leaving it unchanged.\n`,
      );
    }
  }
  return 0;
};
