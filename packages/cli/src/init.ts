import { access, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_PORT } from '@csspicker/shared';
import type { CliStream } from './dev-types.js';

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
  readonly stdout: CliStream;
};

const writeManualGuidance = (stdout: CliStream): void => {
  stdout.write(
    `[csspicker] Could not detect a supported config file. Add this line to your HTML:\n${manualScriptTag()}\n`,
  );
};

const runViteInit = async (
  configPath: string,
  dryRun: boolean,
  stdout: CliStream,
): Promise<number> => {
  const source = await readFile(configPath, 'utf8');
  const result = patchViteConfigSource(source, directScriptUrl());
  if (result.alreadyApplied) {
    stdout.write(`[csspicker] already initialized: ${configPath}\n`);
    return 0;
  }
  if (result.unsupported) {
    stdout.write(`[csspicker] Could not safely patch ${configPath}.\n`);
    writeManualGuidance(stdout);
    return 0;
  }
  if (dryRun) {
    stdout.write(`[csspicker] dry-run: would patch ${configPath}\n`);
    return 0;
  }
  await writeFile(configPath, result.source, 'utf8');
  stdout.write(`[csspicker] patched ${configPath}\n`);
  return 0;
};

const runHtmlInit = async (
  htmlPath: string,
  dryRun: boolean,
  stdout: CliStream,
): Promise<number> => {
  const source = await readFile(htmlPath, 'utf8');
  const result = patchHtmlIndexSource(source, directScriptUrl());
  if (result.alreadyApplied) {
    stdout.write(`[csspicker] already initialized: ${htmlPath}\n`);
    return 0;
  }
  if (dryRun) {
    stdout.write(`[csspicker] dry-run: would patch ${htmlPath}\n`);
    return 0;
  }
  await writeFile(htmlPath, result.source, 'utf8');
  stdout.write(`[csspicker] patched ${htmlPath}\n`);
  return 0;
};

export const runInit = async (options: RunInitOptions): Promise<number> => {
  const { cwd, dryRun, stdout } = options;
  let mode = options.mode;
  if (mode === undefined) {
    const viteConfig = await findViteConfig(cwd);
    if (viteConfig !== null) {
      mode = 'vite';
    } else if (await exists(join(cwd, 'index.html'))) {
      mode = 'html';
    } else {
      writeManualGuidance(stdout);
      return 0;
    }
  }
  if (mode === 'vite') {
    const viteConfig = await findViteConfig(cwd);
    if (viteConfig === null) {
      writeManualGuidance(stdout);
      return 0;
    }
    return runViteInit(viteConfig, dryRun, stdout);
  }
  const htmlPath = join(cwd, 'index.html');
  if (!(await exists(htmlPath))) {
    writeManualGuidance(stdout);
    return 0;
  }
  return runHtmlInit(htmlPath, dryRun, stdout);
};
