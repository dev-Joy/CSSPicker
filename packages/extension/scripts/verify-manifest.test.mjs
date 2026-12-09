// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  extractSidepanelCssHrefs,
  runCli,
  verifyExtensionBuild,
  verifySidepanelCssContent,
} from './verify-manifest.mjs';

const VALID_MANIFEST = {
  manifest_version: 3,
  permissions: ['sidePanel', 'activeTab', 'debugger', 'storage'],
  optional_permissions: [],
  side_panel: { default_path: 'sidepanel.html' },
  content_scripts: [
    { matches: ['<all_urls>'], world: 'MAIN', all_frames: true },
    { matches: ['<all_urls>'], all_frames: true },
    { matches: ['http://127.0.0.1/pair*'], all_frames: false },
  ],
};

const VALID_HTML = `<!DOCTYPE html>
<html lang="ko">
  <head>
    <link rel="stylesheet" crossorigin href="/assets/sidepanel-ABC123.css">
  </head>
  <body></body>
</html>
`;

const VALID_CSS = '.min-w-0{min-width:0}.\\[overflow-wrap\\:anywhere\\]{overflow-wrap:anywhere}';

const tempDirs = [];

function createTempPackageRoot(options = {}) {
  const {
    manifest = VALID_MANIFEST,
    html = VALID_HTML,
    cssFileName = 'sidepanel-ABC123.css',
    cssContent = VALID_CSS,
  } = options;

  const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'csspicker-verify-'));
  tempDirs.push(tmpRoot);

  const outputDir = path.join(tmpRoot, 'output', 'chrome-mv3');
  mkdirSync(outputDir, { recursive: true });

  if (manifest !== null) {
    writeFileSync(path.join(outputDir, 'manifest.json'), JSON.stringify(manifest), 'utf8');
  }

  if (html !== null) {
    writeFileSync(path.join(outputDir, 'sidepanel.html'), html, 'utf8');
  }

  if (cssFileName !== null && cssContent !== null) {
    const assetsDir = path.join(outputDir, 'assets');
    mkdirSync(assetsDir, { recursive: true });
    writeFileSync(path.join(assetsDir, cssFileName), cssContent, 'utf8');
  }

  return tmpRoot;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, { recursive: true, force: true });
  }
  vi.restoreAllMocks();
});

describe('extractSidepanelCssHrefs', () => {
  it('extracts sidepanel CSS hrefs across attribute order, quotes, slashes, crossorigin, and query/hash', () => {
    const html = [
      '<link rel="stylesheet" crossorigin href="/assets/sidepanel-DB-S0Tj6.css">',
      "<link href='assets/sidepanel.css?v=123#top' rel='stylesheet'>",
      '<link crossorigin href="/assets/sidepanel-Hash99.css#hash" rel="stylesheet" />',
      '<link rel="modulepreload" href="/assets/sidepanel-ignored.css">',
      '<link rel="stylesheet" href="/assets/other-123.css">',
    ].join('\n');

    expect(extractSidepanelCssHrefs(html)).toEqual([
      'assets/sidepanel-DB-S0Tj6.css',
      'assets/sidepanel.css',
      'assets/sidepanel-Hash99.css',
    ]);
  });
});

describe('verifySidepanelCssContent', () => {
  it('returns empty array when all required Tailwind utilities exist', () => {
    expect(verifySidepanelCssContent(VALID_CSS, '/tmp/sidepanel.css')).toEqual([]);
  });

  it('reports missing .min-w-0 when only overflow-wrap exists', () => {
    const failures = verifySidepanelCssContent(
      '.\\[overflow-wrap\\:anywhere\\]{overflow-wrap:anywhere}',
      '/tmp/sidepanel.css',
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('.min-w-0 { min-width: 0 }');
  });

  it('reports missing overflow-wrap when only .min-w-0 exists', () => {
    const failures = verifySidepanelCssContent('.min-w-0{min-width:0}', '/tmp/sidepanel.css');
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('.[overflow-wrap:anywhere] { overflow-wrap: anywhere }');
  });
});

describe('verifyExtensionBuild', () => {
  it('passes for a valid build', () => {
    const tmpRoot = createTempPackageRoot();
    expect(verifyExtensionBuild(tmpRoot)).toEqual([]);
  });

  it('fails when permissions include anything beyond the four required (NFR-01)', () => {
    for (const extra of ['tabs', 'windows']) {
      const tmpRoot = createTempPackageRoot({
        manifest: { ...VALID_MANIFEST, permissions: [...VALID_MANIFEST.permissions, extra] },
      });
      expect(verifyExtensionBuild(tmpRoot)).toEqual([`permissions must not include ${extra}`]);
    }
  });

  it('fails when a required permission is missing', () => {
    const tmpRoot = createTempPackageRoot({
      manifest: { ...VALID_MANIFEST, permissions: ['sidePanel', 'activeTab', 'debugger'] },
    });
    expect(verifyExtensionBuild(tmpRoot)).toEqual(['permissions must include storage']);
  });

  it('fails when built sidepanel.html is missing', () => {
    const tmpRoot = createTempPackageRoot({ html: null });
    const failures = verifyExtensionBuild(tmpRoot);
    expect(failures.some((msg) => msg.includes('built sidepanel.html not found'))).toBe(true);
  });

  it('fails when sidepanel.html does not reference a sidepanel stylesheet', () => {
    const tmpRoot = createTempPackageRoot({
      html: '<!DOCTYPE html><html><head><title>No CSS</title></head><body></body></html>',
    });
    const failures = verifyExtensionBuild(tmpRoot);
    expect(
      failures.some((msg) =>
        msg.includes('sidepanel.html must reference a built sidepanel CSS stylesheet'),
      ),
    ).toBe(true);
  });

  it('fails when referenced sidepanel CSS file does not exist', () => {
    const tmpRoot = createTempPackageRoot({ cssFileName: null, cssContent: null });
    const failures = verifyExtensionBuild(tmpRoot);
    expect(failures.some((msg) => msg.includes('built sidepanel CSS not found'))).toBe(true);
  });

  it('fails when referenced sidepanel CSS file is empty', () => {
    const tmpRoot = createTempPackageRoot({ cssContent: '   \n\t ' });
    const failures = verifyExtensionBuild(tmpRoot);
    expect(failures.some((msg) => msg.includes('built sidepanel CSS is empty'))).toBe(true);
  });

  it('fails when required Tailwind utility is missing from built sidepanel CSS', () => {
    const tmpRoot = createTempPackageRoot({ cssContent: '.min-w-0{min-width:0}' });
    const failures = verifyExtensionBuild(tmpRoot);
    expect(
      failures.some((msg) =>
        msg.includes('missing required Tailwind utility .[overflow-wrap:anywhere]'),
      ),
    ).toBe(true);
  });
});

describe('runCli', () => {
  it('logs ok and returns 0 for a valid package root', () => {
    const tmpRoot = createTempPackageRoot();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(runCli(tmpRoot)).toBe(0);
    expect(logSpy).toHaveBeenCalledWith('[verify-manifest] ok');
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('logs prefixed errors and returns 1 for an invalid package root', () => {
    const tmpRoot = createTempPackageRoot({ manifest: null, html: null });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(runCli(tmpRoot)).toBe(1);
    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('[verify-manifest] built manifest not found:'),
    );
  });
});
