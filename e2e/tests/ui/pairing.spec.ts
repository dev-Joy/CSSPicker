import { test, expect, startStack } from '../../fixtures/stack';
import { inspectorScriptUrl } from '../../support/inspector';
import { openSidePanel } from '../../support/ui';

// ③ FR-01 — script src 주입 모드: fixture 문서에 데몬 `/inspector.js` 가 주입되고
// 루프백 bootstrap 토큰으로 Shadow DOM 패널이 자동 연결된다.
test('script 모드 주입과 루프백 bootstrap 연결로 embed 패널이 connected 상태가 된다', async () => {
  const stack = await startStack({
    fixtureName: 'vite-react19-shadcn-tw4',
    label: 'script-bootstrap',
  });
  try {
    const scriptUrl = inspectorScriptUrl(stack.daemon.port);
    expect(await stack.page.content()).toContain(scriptUrl);
    await expect(stack.page.locator('#__csspicker_inspector_host__')).toHaveCount(1);

    const scriptRes = await fetch(scriptUrl, {
      headers: { Origin: stack.webOrigin, Referer: `${stack.webOrigin}/` },
    });
    expect(scriptRes.status).toBe(200);
    expect(scriptRes.headers.get('content-type')).toContain('application/javascript');
    expect((await scriptRes.text()).length).toBeGreaterThan(0);

    const nonLoopbackBootstrap = await fetch(
      `http://127.0.0.1:${stack.daemon.port}/auth/bootstrap`,
      {
        method: 'POST',
        headers: { Origin: 'https://evil.example' },
      },
    );
    expect(nonLoopbackBootstrap.status).toBe(403);

    const sidePanel = await openSidePanel(stack);
    await expect(sidePanel.locator('[data-connection="connected"]').first()).toBeVisible();
  } finally {
    await stack.stop();
  }
});
