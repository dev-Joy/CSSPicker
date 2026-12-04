import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const manifestPath = fileURLToPath(new URL('../.output/chrome-mv3/manifest.json', import.meta.url));

const failures = [];

if (existsSync(new URL('../manifest.json', import.meta.url))) {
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
  for (const permission of ['sidePanel', 'activeTab', 'debugger', 'storage']) {
    if (!permissions.includes(permission)) {
      failures.push(`permissions must include ${permission}`);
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

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`[verify-manifest] ${failure}`);
  }
  process.exit(1);
}

console.log('[verify-manifest] ok');
