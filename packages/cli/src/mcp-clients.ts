import { access, readFile, stat } from 'node:fs/promises';
import { join, posix, win32 } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { CliEnv } from './dev-types.js';
import {
  buildNewJsonConfig,
  buildNewTomlConfig,
  hasJsonPath,
  hasTomlMcpServer,
  removeJsonPath,
  removeTomlMcpServer,
  upsertJsonPath,
  upsertTomlMcpServer,
  type EditResult,
  type JsonValue,
} from './mcp-config.js';

export const MCP_CLIENT_IDS = ['opencode', 'claude-code', 'codex', 'antigravity'] as const;
export type McpClientId = (typeof MCP_CLIENT_IDS)[number];
export type McpScope = 'project' | 'home';
export type McpCommandSpec = { readonly command: string; readonly args: readonly string[] };
export type McpDetectionSource = 'env' | 'project-file' | 'none';
export type McpPlannedFile = {
  readonly client: McpClientId;
  readonly scope: McpScope;
  readonly file: string;
  readonly action: 'create' | 'update' | 'remove' | 'none';
  readonly nextSource?: string;
  readonly backup: boolean;
  readonly detail: string;
};
export type McpPlan = {
  readonly source: McpDetectionSource;
  readonly clients: readonly McpClientId[];
  readonly files: readonly McpPlannedFile[];
  readonly notices: readonly string[];
  readonly manualGuidance: boolean;
};

const OPENCODE_SCHEMA = 'https://opencode.ai/config.json';

const PUBLISHED_MCP_COMMAND: McpCommandSpec = {
  command: 'npx',
  args: ['csspicker', 'mcp'],
};

const LOCAL_CHECKOUT_BIN_PATTERN = /(?:^|[\\/])packages[\\/]cli[\\/]dist[\\/]bin\.js$/;

export const resolveMcpCommand = (options: { readonly execUrl?: string } = {}): McpCommandSpec => {
  const execUrl = options.execUrl ?? import.meta.url;
  try {
    const url = execUrl.startsWith('file:') ? new URL(execUrl) : pathToFileURL(execUrl);
    const binPath = fileURLToPath(url);
    if (LOCAL_CHECKOUT_BIN_PATTERN.test(binPath)) {
      return { command: 'node', args: [binPath, 'mcp'] };
    }
  } catch {
    return PUBLISHED_MCP_COMMAND;
  }
  return PUBLISHED_MCP_COMMAND;
};

const ENV_CLIENT_DETECTION: readonly {
  readonly id: McpClientId;
  readonly keys: readonly string[];
}[] = [
  { id: 'opencode', keys: ['OPENCODE'] },
  { id: 'claude-code', keys: ['CLAUDECODE'] },
  { id: 'codex', keys: ['CODEX', 'CODEX_HOME'] },
  { id: 'antigravity', keys: ['ANTIGRAVITY', 'ANTIGRAVITY_AGENT'] },
];

const isTruthyEnv = (value: string | undefined): boolean =>
  value !== undefined && value !== '' && value !== '0';

const detectEnvClient = (env: CliEnv): McpClientId | null => {
  for (const entry of ENV_CLIENT_DETECTION) {
    if (entry.keys.some((key) => isTruthyEnv(env[key]))) {
      return entry.id;
    }
  }
  return null;
};

const pathExists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

const isDirectory = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
};

const readExisting = async (
  file: string,
): Promise<{ readonly exists: boolean; readonly source: string } | null> => {
  try {
    const source = await readFile(file, 'utf8');
    return { exists: true, source };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { exists: false, source: '' };
    }
    return null;
  }
};

type ClientLocation = { readonly scope: McpScope; readonly file: string };

const opencodeProjectFile = async (
  cwd: string,
): Promise<{ readonly exists: boolean; readonly file: string }> => {
  const jsonFile = join(cwd, 'opencode.json');
  if (await pathExists(jsonFile)) {
    return { exists: true, file: jsonFile };
  }
  const jsoncFile = join(cwd, 'opencode.jsonc');
  if (await pathExists(jsoncFile)) {
    return { exists: true, file: jsoncFile };
  }
  return { exists: false, file: jsonFile };
};

const resolveEnvLocation = async (
  client: McpClientId,
  cwd: string,
  homeDir: string,
): Promise<ClientLocation> => {
  switch (client) {
    case 'opencode': {
      const resolved = await opencodeProjectFile(cwd);
      return { scope: 'project', file: resolved.file };
    }
    case 'claude-code':
      return { scope: 'project', file: join(cwd, '.mcp.json') };
    case 'codex':
      return { scope: 'project', file: join(cwd, '.codex', 'config.toml') };
    case 'antigravity':
      return { scope: 'home', file: join(homeDir, '.gemini', 'config', 'mcp_config.json') };
  }
};

const detectProjectTargets = async (
  cwd: string,
): Promise<{
  readonly clients: readonly McpClientId[];
  readonly locations: ReadonlyMap<McpClientId, ClientLocation>;
}> => {
  const clients: McpClientId[] = [];
  const locations = new Map<McpClientId, ClientLocation>();

  const opencode = await opencodeProjectFile(cwd);
  if (opencode.exists) {
    clients.push('opencode');
    locations.set('opencode', { scope: 'project', file: opencode.file });
  }

  const claudeFile = join(cwd, '.mcp.json');
  if (await pathExists(claudeFile)) {
    clients.push('claude-code');
    locations.set('claude-code', { scope: 'project', file: claudeFile });
  }

  const codexConfig = join(cwd, '.codex', 'config.toml');
  const codexDir = join(cwd, '.codex');
  if ((await pathExists(codexConfig)) || (await isDirectory(codexDir))) {
    clients.push('codex');
    locations.set('codex', { scope: 'project', file: codexConfig });
  }

  return { clients, locations };
};

const parseErrorNotice = (file: string, error: string): string =>
  `[csspicker] Could not update MCP config ${file}: ${error}. Left unchanged.`;

const createDetail = (client: McpClientId, scope: McpScope): string =>
  `${client} (${scope}) add csspicker MCP server`;
const updateDetail = (client: McpClientId, scope: McpScope): string =>
  `${client} (${scope}) update csspicker MCP server`;
const removeDetail = (client: McpClientId, scope: McpScope): string =>
  `${client} (${scope}) remove csspicker MCP server`;
const unchangedDetail = (client: McpClientId, scope: McpScope): string =>
  `${client} (${scope}) already configured`;

const buildNewSource = (client: McpClientId, command: McpCommandSpec): string => {
  switch (client) {
    case 'opencode':
      return buildNewJsonConfig(
        'mcp',
        { type: 'local', command: [command.command, ...command.args] },
        OPENCODE_SCHEMA,
      );
    case 'claude-code':
    case 'antigravity':
      return buildNewJsonConfig('mcpServers', {
        command: command.command,
        args: [...command.args],
      });
    case 'codex':
      return buildNewTomlConfig('csspicker', {
        command: command.command,
        args: [...command.args],
      });
  }
};

const planJsonClientEdit = (
  source: string,
  client: 'opencode' | 'claude-code' | 'antigravity',
  command: McpCommandSpec,
): EditResult => {
  if (client === 'opencode') {
    const value: JsonValue = {
      type: 'local',
      command: [command.command, ...command.args],
    };
    const flatHas = hasJsonPath(source, ['mcp', 'csspicker']);
    if (flatHas === 'parse-error') {
      return { ok: false, error: 'invalid JSON' };
    }
    if (flatHas) {
      return upsertJsonPath(source, ['mcp', 'csspicker'], value);
    }
    const serversHas = hasJsonPath(source, ['mcp', 'servers']);
    if (serversHas === 'parse-error') {
      return { ok: false, error: 'invalid JSON' };
    }
    const path = serversHas ? ['mcp', 'servers', 'csspicker'] : ['mcp', 'csspicker'];
    return upsertJsonPath(source, path, value);
  }
  const value: JsonValue = { command: command.command, args: [...command.args] };
  const has = hasJsonPath(source, ['mcpServers', 'csspicker']);
  if (has === 'parse-error') {
    return { ok: false, error: 'invalid JSON' };
  }
  return upsertJsonPath(source, ['mcpServers', 'csspicker'], value);
};

export const planMcpAutoSetup = async (options: {
  readonly cwd: string;
  readonly homeDir: string;
  readonly env: CliEnv;
  readonly execUrl?: string;
}): Promise<McpPlan> => {
  const envClient = detectEnvClient(options.env);
  let source: McpDetectionSource;
  let clients: McpClientId[];
  const locations = new Map<McpClientId, ClientLocation>();

  if (envClient !== null) {
    source = 'env';
    clients = [envClient];
    locations.set(envClient, await resolveEnvLocation(envClient, options.cwd, options.homeDir));
  } else {
    const detected = await detectProjectTargets(options.cwd);
    if (detected.clients.length === 0) {
      return {
        source: 'none',
        clients: [],
        files: [],
        notices: [],
        manualGuidance: true,
      };
    }
    source = 'project-file';
    clients = [...detected.clients];
    for (const [client, location] of detected.locations) {
      locations.set(client, location);
    }
  }

  const command = resolveMcpCommand(
    options.execUrl === undefined ? {} : { execUrl: options.execUrl },
  );
  const files: McpPlannedFile[] = [];
  const notices: string[] = [];

  for (const client of clients) {
    const location = locations.get(client);
    if (location === undefined) {
      continue;
    }
    const existing = await readExisting(location.file);
    if (existing === null) {
      notices.push(`[csspicker] Could not read MCP config ${location.file}; skipped.`);
      continue;
    }
    if (!existing.exists) {
      files.push({
        client,
        scope: location.scope,
        file: location.file,
        action: 'create',
        nextSource: buildNewSource(client, command),
        backup: false,
        detail: createDetail(client, location.scope),
      });
      continue;
    }

    let result: EditResult;
    if (client === 'codex') {
      const has = hasTomlMcpServer(existing.source, 'csspicker');
      if (has === 'parse-error') {
        notices.push(parseErrorNotice(location.file, 'invalid TOML'));
        continue;
      }
      result = upsertTomlMcpServer(existing.source, 'csspicker', {
        command: command.command,
        args: [...command.args],
      });
    } else {
      result = planJsonClientEdit(existing.source, client, command);
    }

    if (!result.ok) {
      notices.push(parseErrorNotice(location.file, result.error));
      continue;
    }
    if (!result.changed) {
      files.push({
        client,
        scope: location.scope,
        file: location.file,
        action: 'none',
        backup: false,
        detail: unchangedDetail(client, location.scope),
      });
      continue;
    }
    files.push({
      client,
      scope: location.scope,
      file: location.file,
      action: 'update',
      nextSource: result.source,
      backup: location.scope === 'home',
      detail: updateDetail(client, location.scope),
    });
  }

  return {
    source,
    clients,
    files,
    notices,
    manualGuidance: files.length === 0,
  };
};

const removeOpencodeConfig = (source: string): EditResult => {
  let current = source;
  let changed = false;
  for (const path of [
    ['mcp', 'csspicker'],
    ['mcp', 'servers', 'csspicker'],
  ]) {
    const has = hasJsonPath(current, path);
    if (has === 'parse-error') {
      return { ok: false, error: 'invalid JSON' };
    }
    if (!has) {
      continue;
    }
    const result = removeJsonPath(current, path);
    if (!result.ok) {
      return result;
    }
    if (result.changed) {
      current = result.source;
      changed = true;
    }
  }
  return changed
    ? { ok: true, changed: true, source: current }
    : { ok: true, changed: false, source };
};

const removeJsonClientConfig = (source: string): EditResult => {
  const has = hasJsonPath(source, ['mcpServers', 'csspicker']);
  if (has === 'parse-error') {
    return { ok: false, error: 'invalid JSON' };
  }
  if (!has) {
    return { ok: true, changed: false, source };
  }
  return removeJsonPath(source, ['mcpServers', 'csspicker']);
};

export const planMcpUninstall = async (options: {
  readonly cwd: string;
  readonly homeDir?: string;
}): Promise<McpPlan> => {
  const files: McpPlannedFile[] = [];
  const notices: string[] = [];

  const removeTarget = async (
    client: McpClientId,
    file: string,
    edit: (source: string) => EditResult,
  ): Promise<void> => {
    if (!(await pathExists(file))) {
      return;
    }
    const existing = await readExisting(file);
    if (existing === null) {
      notices.push(`[csspicker] Could not read MCP config ${file}; skipped.`);
      return;
    }
    const result = edit(existing.source);
    if (!result.ok) {
      notices.push(parseErrorNotice(file, result.error));
      return;
    }
    if (!result.changed) {
      return;
    }
    files.push({
      client,
      scope: 'project',
      file,
      action: 'remove',
      nextSource: result.source,
      backup: false,
      detail: removeDetail(client, 'project'),
    });
  };

  const opencodeJson = join(options.cwd, 'opencode.json');
  const opencodeJsonc = join(options.cwd, 'opencode.jsonc');
  if (await pathExists(opencodeJson)) {
    await removeTarget('opencode', opencodeJson, removeOpencodeConfig);
  }
  if (await pathExists(opencodeJsonc)) {
    await removeTarget('opencode', opencodeJsonc, removeOpencodeConfig);
  }
  await removeTarget('claude-code', join(options.cwd, '.mcp.json'), removeJsonClientConfig);
  await removeTarget('codex', join(options.cwd, '.codex', 'config.toml'), (source) => {
    const has = hasTomlMcpServer(source, 'csspicker');
    if (has === 'parse-error') {
      return { ok: false, error: 'invalid TOML' };
    }
    if (!has) {
      return { ok: true, changed: false, source };
    }
    return removeTomlMcpServer(source, 'csspicker');
  });

  if (options.homeDir !== undefined) {
    const homePaths = [
      join(options.homeDir, '.config', 'opencode', 'opencode.json'),
      join(options.homeDir, '.config', 'opencode', 'opencode.jsonc'),
      join(options.homeDir, '.claude.json'),
      join(options.homeDir, '.codex', 'config.toml'),
      join(options.homeDir, '.gemini', 'config', 'mcp_config.json'),
    ];
    for (const homeFile of homePaths) {
      if (await pathExists(homeFile)) {
        notices.push(
          `[csspicker] 홈 전역 설정은 자동 제거하지 않습니다. 수동으로 제거하세요: ${homeFile}`,
        );
      }
    }
  }

  const detectedClients = [...new Set(files.map((entry) => entry.client))];
  return {
    source: files.length > 0 ? 'project-file' : 'none',
    clients: detectedClients,
    files,
    notices,
    manualGuidance: false,
  };
};

export const formatMcpManualGuidance = (command: McpCommandSpec): string =>
  [
    '[csspicker] Add the csspicker MCP server to your MCP client config manually (see README.md §5.3):',
    `  command: ${command.command}`,
    `  args: ${JSON.stringify(command.args)}`,
    '[csspicker] Use --no-mcp to skip automatic MCP setup.',
    '',
  ].join('\n');

const isWindowsStylePath = (path: string): boolean =>
  /^[A-Za-z]:[\\/]/.test(path) || path.startsWith('\\\\');

const relativeInsideDir = (
  pathModule: typeof posix | typeof win32,
  dir: string,
  file: string,
): string | null => {
  const rel = pathModule.relative(dir, file);
  if (rel === '') {
    return '';
  }
  if (rel === '..' || rel.startsWith(`..${pathModule.sep}`) || pathModule.isAbsolute(rel)) {
    return null;
  }
  return rel;
};

export const formatMcpChangePath = (file: string, targetDir: string, homeDir?: string): string => {
  const pathModule =
    isWindowsStylePath(file) ||
    isWindowsStylePath(targetDir) ||
    (homeDir !== undefined && isWindowsStylePath(homeDir))
      ? win32
      : posix;
  if (!pathModule.isAbsolute(file)) {
    return file;
  }
  const relativeTarget = relativeInsideDir(pathModule, targetDir, file);
  if (relativeTarget !== null) {
    return relativeTarget;
  }
  if (homeDir !== undefined) {
    const relativeHome = relativeInsideDir(pathModule, homeDir, file);
    if (relativeHome !== null) {
      const posixRelative = relativeHome.split(pathModule.sep).join('/');
      return posixRelative.length === 0 ? '~' : `~/${posixRelative}`;
    }
  }
  return file;
};
