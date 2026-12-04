#!/usr/bin/env node
import { homedir } from 'node:os';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createLogger } from './logger.js';
import { createCssPickerMcpServer } from './server.js';

// MCP stdio 진입점: node packages/mcp-server/dist/index.js (spec §6.5-6, 비밀값 env 불요)
// stdout 은 JSON-RPC 전용이며 로그는 logger(stderr)로만 쓴다.
const main = async (): Promise<void> => {
  const logger = createLogger();
  try {
    const server = createCssPickerMcpServer({ homeDir: homedir(), logger });
    await server.connect(new StdioServerTransport());
    logger.info('mcp server ready (stdio)');
  } catch (error) {
    logger.error('failed to start mcp server', { error });
    process.exitCode = 1;
  }
};

void main();
