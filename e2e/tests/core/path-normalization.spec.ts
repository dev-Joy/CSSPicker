import { expect, test } from '@playwright/test';
import {
  canonicalizeWslUnc,
  detectOS,
  isProtectedAreaForOs,
  isWindowsPlatform,
  normalizePathForOs,
  toWindowsPath,
  toWslPath,
} from '../../support/paths';

// FR-09 — WSL/Windows 경로 변환은 스택을 띄우지 않는 순수 단위 검증이다.
const distro = 'Ubuntu';

test('WSL ↔ Windows 드라이브·UNC 경로가 왕복한다', () => {
  expect(toWindowsPath('/mnt/c/Users/dev/app', distro)).toBe('C:\\Users\\dev\\app');
  expect(toWslPath('C:\\Users\\dev\\app', distro)).toBe('/mnt/c/Users/dev/app');
  expect(toWindowsPath('/home/dev/app', distro)).toBe('\\\\wsl$\\Ubuntu\\home\\dev\\app');
  expect(toWslPath('\\\\wsl$\\Ubuntu\\home\\dev\\app', distro)).toBe('/home/dev/app');
  expect(toWslPath('\\\\wsl.localhost\\Ubuntu\\home\\dev\\app', distro)).toBe('/home/dev/app');

  const previousPicker = process.env.CSSPICKER_E2E_WSL_DISTRO;
  const previousWsl = process.env.WSL_DISTRO_NAME;
  delete process.env.CSSPICKER_E2E_WSL_DISTRO;
  process.env.WSL_DISTRO_NAME = 'Debian';
  try {
    expect(toWindowsPath('/home/dev/app')).toBe('\\\\wsl$\\Debian\\home\\dev\\app');
  } finally {
    if (previousPicker === undefined) delete process.env.CSSPICKER_E2E_WSL_DISTRO;
    else process.env.CSSPICKER_E2E_WSL_DISTRO = previousPicker;
    if (previousWsl === undefined) delete process.env.WSL_DISTRO_NAME;
    else process.env.WSL_DISTRO_NAME = previousWsl;
  }

  const previousOs = process.env.CSSPICKER_E2E_OS;
  try {
    process.env.CSSPICKER_E2E_OS = 'windows';
    expect(detectOS()).toBe('windows');
    process.env.CSSPICKER_E2E_OS = 'wsl-hybrid';
    expect(detectOS()).toBe('wsl-hybrid');
    process.env.CSSPICKER_E2E_OS = 'macos';
    expect(detectOS()).toBe('macos');
    delete process.env.CSSPICKER_E2E_OS;
    expect(['macos', 'windows', 'wsl-hybrid']).toContain(detectOS());
  } finally {
    if (previousOs === undefined) delete process.env.CSSPICKER_E2E_OS;
    else process.env.CSSPICKER_E2E_OS = previousOs;
  }
});

test('WSL UNC 별칭을 canonical localhost 표기로 통일한다', () => {
  expect(canonicalizeWslUnc('\\\\wsl$\\Ubuntu\\home\\dev\\app', distro)).toBe(
    '//wsl.localhost/Ubuntu/home/dev/app',
  );
  expect(canonicalizeWslUnc('\\\\wsl.localhost\\Ubuntu\\home\\dev\\app', distro)).toBe(
    '//wsl.localhost/Ubuntu/home/dev/app',
  );
});

test('OS 별 정규화가 drive·UNC·POSIX를 올바르게 변환한다', () => {
  expect(normalizePathForOs('/mnt/c/app/src/Button.tsx', 'windows', distro)).toBe(
    'C:\\app\\src\\Button.tsx',
  );
  expect(normalizePathForOs('C:\\app\\src\\Button.tsx', 'wsl-hybrid', distro)).toBe(
    '/mnt/c/app/src/Button.tsx',
  );
  expect(normalizePathForOs('\\\\wsl$\\Ubuntu\\home\\dev\\app', 'windows', distro)).toBe(
    '\\\\wsl.localhost\\Ubuntu\\home\\dev\\app',
  );
  expect(normalizePathForOs('/Users/dev/app/src/a.ts', 'macos', distro)).toBe(
    '/Users/dev/app/src/a.ts',
  );
  expect(isWindowsPlatform('win32')).toBe(true);
  expect(isWindowsPlatform('darwin')).toBe(false);
  expect(isWindowsPlatform('linux')).toBe(false);
});

test('보호 영역 비교가 UNC 별칭·드라이브 표기를 동일 취급한다', () => {
  expect(
    isProtectedAreaForOs(
      '\\\\wsl$\\Ubuntu\\home\\dev\\app\\node_modules\\pkg\\x.js',
      '\\\\wsl.localhost\\Ubuntu\\home\\dev\\app',
      'windows',
      distro,
    ),
  ).toBe(true);
  expect(isProtectedAreaForOs('/home/dev/app/src/a.ts', '/home/dev/app', 'wsl-hybrid', distro)).toBe(
    false,
  );
  expect(isProtectedAreaForOs('C:\\app\\src\\a.ts', 'C:\\app', 'windows', distro)).toBe(false);
  expect(isProtectedAreaForOs('C:\\other\\a.ts', 'C:\\app', 'windows', distro)).toBe(true);
  expect(isProtectedAreaForOs('/mnt/c/app/node_modules/x.js', 'C:\\app', 'windows', distro)).toBe(
    true,
  );
});
