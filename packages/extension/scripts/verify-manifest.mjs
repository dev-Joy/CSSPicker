import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const defaultPackageRoot = fileURLToPath(new URL('..', import.meta.url));

export const REQUIRED_PERMISSIONS = ['sidePanel', 'activeTab', 'debugger', 'storage'];

export const REQUIRED_SIDEPANEL_CSS_RULES = [
  {
    name: '.min-w-0 { min-width: 0 }',
    pattern: /\.min-w-0\s*\{\s*min-width:\s*0\b/,
  },
  {
    name: '.[overflow-wrap:anywhere] { overflow-wrap: anywhere }',
    pattern: /\.\\\[overflow-wrap\\:anywhere\\\]\s*\{\s*overflow-wrap:\s*anywhere\b/,
  },
];

export function extractSidepanelCssHrefs(html) {
  const hrefs = [];
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];

  for (const tag of linkTags) {
    if (!/\brel\s*=\s*(?:"stylesheet"|'stylesheet')/i.test(tag)) {
      continue;
    }
    const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2];
    if (!rawHref) {
      continue;
    }
    const cleanHref = rawHref.split(/[?#]/)[0].replace(/^\/+/, '');
    if (/(?:^|\/)assets\/sidepanel(?:-[^/]+)?\.css$/i.test(cleanHref)) {
      hrefs.push(cleanHref);
    }
  }

  return hrefs;
}

export function verifySidepanelCssContent(cssText, cssPath) {
  const failures = [];

  for (const rule of REQUIRED_SIDEPANEL_CSS_RULES) {
    if (!rule.pattern.test(cssText)) {
      failures.push(`missing required Tailwind utility ${rule.name} in ${cssPath}`);
    }
  }

  return failures;
}

export function verifyExtensionBuild(packageRoot = defaultPackageRoot) {
  const outputDir = path.join(packageRoot, 'output', 'chrome-mv3');
  const manifestPath = path.join(outputDir, 'manifest.json');
  const sidepanelHtmlPath = path.join(outputDir, 'sidepanel.html');

  const failures = [];

  if (existsSync(path.join(packageRoot, 'manifest.json'))) {
    failures.push(`hand-written manifest.json must not exist in ${packageRoot}`);
  }

  if (!existsSync(manifestPath)) {
    failures.push(`built manifest not found: ${manifestPath}`);
  } else {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const permissions = manifest.permissions ?? [];
    const optionalPermissions = manifest.optional_permissions ?? [];

    if (manifest.manifest_version !== 3) {
      failures.push('manifest_version must be 3');
    }
    // spec §6.7·AC-11·A-11·A-12: debugger(optional 선언 불가)·storage(페어링 저장)는 필수 permissions.
    for (const permission of REQUIRED_PERMISSIONS) {
      if (!permissions.includes(permission)) {
        failures.push(`permissions must include ${permission}`);
      }
    }
    // INT-20261206-005147 NFR-01·AC-07 — 권한 최소화: 정확히 4개만 허용(tabs·windows 등 추가 금지).
    for (const permission of permissions) {
      if (!REQUIRED_PERMISSIONS.includes(permission)) {
        failures.push(`permissions must not include ${permission}`);
      }
    }
    if (optionalPermissions.includes('debugger')) {
      failures.push('optional_permissions must not include debugger');
    }
    if (
      typeof manifest.side_panel?.default_path !== 'string' ||
      manifest.side_panel.default_path === ''
    ) {
      failures.push('side_panel.default_path must be set');
    }
    const contentScripts = manifest.content_scripts ?? [];
    const mainWorld = contentScripts.filter(
      (script) => script.world === 'MAIN' && script.all_frames === true,
    );
    if (mainWorld.length === 0) {
      failures.push("content_scripts must include a world: 'MAIN' + all_frames: true entry");
    }
    if (!contentScripts.some((script) => script.world !== 'MAIN' && script.all_frames === true)) {
      failures.push('content_scripts must include an ISOLATED world + all_frames: true entry');
    }
    // spec §6.4.3-2·§6.7 (D-23) — 데몬 `/pair` 전용 content script(비프레임·ISOLATED).
    const pairScript = contentScripts.find(
      (script) =>
        Array.isArray(script.matches) &&
        script.matches.includes('http://127.0.0.1/pair*') &&
        script.all_frames !== true,
    );
    if (pairScript === undefined) {
      failures.push(
        "content_scripts must include the /pair token script (matches: 'http://127.0.0.1/pair*', all_frames !== true)",
      );
    }
  }

  if (!existsSync(sidepanelHtmlPath)) {
    failures.push(`built sidepanel.html not found: ${sidepanelHtmlPath}`);
  } else {
    const html = readFileSync(sidepanelHtmlPath, 'utf8');
    const hrefs = extractSidepanelCssHrefs(html);
    if (hrefs.length === 0) {
      failures.push(
        `sidepanel.html must reference a built sidepanel CSS stylesheet: ${sidepanelHtmlPath}`,
      );
    } else {
      for (const relHref of hrefs) {
        const cssPath = path.resolve(outputDir, relHref);
        if (!existsSync(cssPath)) {
          failures.push(`built sidepanel CSS not found: ${cssPath}`);
          continue;
        }
        const cssText = readFileSync(cssPath, 'utf8');
        if (cssText.trim().length === 0) {
          failures.push(`built sidepanel CSS is empty: ${cssPath}`);
          continue;
        }
        failures.push(...verifySidepanelCssContent(cssText, cssPath));
      }
    }
  }

  return failures;
}

export function runCli(packageRoot = defaultPackageRoot) {
  const failures = verifyExtensionBuild(packageRoot);

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(`[verify-manifest] ${failure}`);
    }
    return 1;
  }

  console.log('[verify-manifest] ok');
  return 0;
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const exitCode = runCli();
  if (exitCode !== 0) {
    process.exit(exitCode);
  }
}
