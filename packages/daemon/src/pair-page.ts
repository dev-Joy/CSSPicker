import { randomBytes } from 'node:crypto';

// spec §6.4.3 — GET /pair: 토큰·포트 원클릭 복사 페이지(1차 Host 검증만). 인라인 스크립트는 이 페이지에만 nonce 로 허용.
export type PairPage = {
  readonly html: string;
  readonly headers: Readonly<Record<string, string>>;
};

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export const renderPairPage = (
  { port, token }: { readonly port: number; readonly token: string },
  nonce: string = randomBytes(16).toString('base64'),
): PairPage => {
  const safeToken = escapeHtml(token);
  const safePort = escapeHtml(String(port));
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<title>CSSPicker pairing</title>
<style>
body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem; }
input { width: 100%; font-family: ui-monospace, monospace; padding: 0.5rem; box-sizing: border-box; }
button { margin-top: 0.5rem; padding: 0.5rem 1rem; }
</style>
</head>
<body>
<h1>CSSPicker pairing</h1>
<p>Daemon port: <strong id="port">${safePort}</strong></p>
<label for="token">Pairing token</label>
<input id="token" type="text" readonly value="${safeToken}">
<button id="copy" type="button">Copy token</button>
<p id="status" role="status"></p>
<script nonce="${escapeHtml(nonce)}">
(function () {
  var input = document.getElementById('token');
  var status = document.getElementById('status');
  document.getElementById('copy').addEventListener('click', function () {
    var done = function () { status.textContent = 'Copied. Paste it into the CSSPicker side panel.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(input.value).then(done, function () {
        input.select();
        status.textContent = 'Select the token and copy it manually.';
      });
    } else {
      input.select();
      status.textContent = 'Select the token and copy it manually.';
    }
  });
})();
</script>
</body>
</html>
`;
  return {
    html,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  };
};
