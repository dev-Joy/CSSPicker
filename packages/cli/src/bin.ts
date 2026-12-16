#!/usr/bin/env node
import { homedir } from 'node:os';
import { runCli } from './cli.js';

const main = async (): Promise<void> => {
  try {
    const exitCode = await runCli({
      argv: process.argv.slice(2),
      cwd: process.cwd(),
      homeDir: homedir(),
      env: process.env,
      stdout: process.stdout,
      stderr: process.stderr,
      isTTY: process.stdin.isTTY === true && process.stdout.isTTY === true,
    });
    process.exitCode = exitCode;
  } catch {
    process.stderr.write('CSSPicker CLI: unexpected error\n');
    process.exitCode = 1;
  }
};

void main();
