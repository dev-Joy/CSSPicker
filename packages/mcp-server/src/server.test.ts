import { afterEach, describe, expect, it } from 'vitest';
import { MCP_SERVER_NAME, createCssPickerMcpServer, readMcpServerVersion } from './server.js';
import {
  connectClient,
  createTempHome,
  removeTempHome,
  type ConnectedClient,
} from './testing/mcp-test-utils.js';
import { TOOL_NAMES } from './tools.js';

describe('createCssPickerMcpServer', () => {
  let home: string | undefined;
  let mcp: ConnectedClient | undefined;
  afterEach(async () => {
    await mcp?.close();
    mcp = undefined;
    if (home !== undefined) {
      removeTempHome(home);
      home = undefined;
    }
  });

  it('exposes server info and the 4 tools', async () => {
    home = createTempHome();
    mcp = await connectClient(createCssPickerMcpServer({ homeDir: home }));
    expect(mcp.client.getServerVersion()).toEqual({
      name: MCP_SERVER_NAME,
      version: readMcpServerVersion(),
    });
    expect(readMcpServerVersion()).toBe('0.1.0');
    const { tools } = await mcp.client.listTools();
    expect(tools).toHaveLength(TOOL_NAMES.length);
  });

  it('uses an explicit version override when provided', async () => {
    home = createTempHome();
    mcp = await connectClient(createCssPickerMcpServer({ homeDir: home, version: '9.9.9' }));
    expect(mcp.client.getServerVersion()).toEqual({
      name: MCP_SERVER_NAME,
      version: '9.9.9',
    });
  });
});
