// INT-20261225-003528 — `csspicker dev` 프록시를 거치는 강제 해제·Host 차단·에이전트 설정.
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { request } from 'node:http';
import {
  GetAgentsResponseSchema,
  PutAgentConfigResponseSchema,
  TOKEN_HEADER,
  type PendingResponse,
} from '@csspicker/shared';
import WebSocket from 'ws';
import { startCliWrapper } from '../../fixtures/cli-wrapper';
import { fixtureRoot } from '../../fixtures/fixture-registry';
import { expect, test } from '../../fixtures/stack';
import { waitForInspectorReady } from '../../support/inspector';
import { domClickButton, pickFromSidePanel, sendPending, setTextValue } from '../../support/ui';

const requestWithHost = (
  port: number,
  path: string,
  host: string,
): Promise<{ status: number; body: string }> =>
  new Promise((resolve, reject) => {
    const req = request(
      { hostname: '127.0.0.1', port, path, method: 'GET', headers: { Host: host }, agent: false },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          body += chunk;
        });
        res.once('error', reject);
        res.once('end', () => {
          resolve({ status: res.statusCode ?? 0, body });
        });
      },
    );
    req.once('error', reject);
    req.end();
  });

/** 업그레이드가 거부되면 HTTP 상태를, 연결되면 101 을 돌려준다. */
const upgradeStatus = (port: number, host: string): Promise<number> =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/__csspicker/ws`, ['csspicker'], {
      headers: { Host: host },
      handshakeTimeout: 5_000,
    });
    socket.once('open', () => {
      socket.terminate();
      resolve(101);
    });
    socket.once('unexpected-response', (req, res) => {
      res.resume();
      req.destroy();
      resolve(res.statusCode ?? 0);
    });
    socket.once('error', reject);
  });

test('프록시를 거친 패널에서 강제 해제하면 대기로 돌아가고 재선점할 수 있다', async ({ stack }) => {
  const wrapper = await startCliWrapper(stack);
  try {
    const page = await stack.context.newPage();
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(wrapper.url);
    await waitForInspectorReady(page);

    await pickFromSidePanel(
      { ...stack, page },
      page,
      page.getByRole('button', { name: '구독하기' }),
    );
    await setTextValue(page, '#edit-style-request', '버튼을 조금 더 눈에 띄게 해줘');
    await sendPending(page);
    const rows = page.locator('[aria-label="변경 대기열"] [data-change-id]');
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('대기', { timeout: 15_000 });

    // 래퍼가 바인딩한 루트다. stack.workspaceRoot 는 다른 fixture 를 가리킨다.
    const workspaceRoot = realpathSync(fixtureRoot('single-html-static'));
    const claim = (): Promise<PendingResponse> =>
      stack.mcp.callTool<PendingResponse>('list_pending_changes', { workspaceRoot, claim: true });
    const claimed = await claim();
    assert.equal(claimed.changes.length, 1);
    const item = claimed.changes[0];
    assert.ok(item !== undefined);

    const rowSelector = `[data-change-id="${item.id}"]`;
    const row = page.locator(rowSelector);
    // 선점 알림은 프록시의 WebSocket 으로 온다.
    await expect(row).toContainText('에이전트 반영 중');

    await domClickButton(page, '강제 해제', rowSelector);
    await expect(row.getByRole('button', { name: '해제 확인' })).toHaveCount(1);
    const releaseResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/__csspicker/api/changes/release',
    );
    await domClickButton(page, '해제 확인', rowSelector);
    expect((await releaseResponse).status()).toBe(200);

    await stack.ws.waitFor('change:released', (event) => event.payload.ids.includes(item.id));
    await expect(row).toContainText('대기');
    await expect(row).not.toContainText('에이전트 반영 중');

    const reclaimed = await claim();
    expect(reclaimed.changes.map(({ id, status }) => [id, status])).toEqual([[item.id, 'claimed']]);
    expect(errors).toEqual([]);
  } finally {
    await wrapper.stop();
  }
});

test('프록시는 루프백이 아닌 Host 의 HTTP·WebSocket 요청을 403 으로 거부한다', async ({
  stack,
}) => {
  const wrapper = await startCliWrapper(stack);
  try {
    const { port } = wrapper;
    const evilHost = `evil.example:${port}`;
    for (const path of ['/__csspicker/api/health', '/__csspicker/inspector.js', '/']) {
      const response = await requestWithHost(port, path, evilHost);
      expect(response.status, path).toBe(403);
      expect(JSON.parse(response.body), path).toEqual({ error: 'forbidden' });
    }
    expect(await upgradeStatus(port, evilHost)).toBe(403);

    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`]) {
      expect((await requestWithHost(port, '/__csspicker/api/health', host)).status, host).toBe(200);
      expect(await upgradeStatus(port, host), host).toBe(101);
    }
  } finally {
    await wrapper.stop();
  }
});

test('프록시로 에이전트 설정을 조회하고 바꿀 수 있다', async ({ stack }) => {
  const wrapper = await startCliWrapper(stack);
  try {
    const api = `http://127.0.0.1:${wrapper.port}/__csspicker/api`;
    const origin = `http://127.0.0.1:${wrapper.port}`;
    // agents·activeAgentId 는 PC 에 설치된 CLI 에 따라 달라지므로 스키마만 확인한다.
    const readPreference = async (): Promise<string> => {
      const response = await fetch(`${api}/agents`, { headers: { Origin: origin } });
      expect(response.status).toBe(200);
      return GetAgentsResponseSchema.parse(await response.json()).preference;
    };
    const putPreference = (
      url: string,
      headers: Readonly<Record<string, string>>,
      preference: string,
    ): Promise<Response> =>
      fetch(url, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify({ preference }),
      });

    expect(await readPreference()).toBe('auto');

    // 대조군: Origin 없는 데몬 직접 요청은 거부된다. 프록시가 Origin 을 설정해야 통과한다.
    const direct = await putPreference(
      `http://127.0.0.1:${stack.daemon.port}/agents/config`,
      { [TOKEN_HEADER]: stack.daemon.token },
      'codex',
    );
    expect(direct.status).toBe(403);
    expect(await readPreference()).toBe('auto');

    const updated = await putPreference(`${api}/agents/config`, { Origin: origin }, 'codex');
    expect(updated.status).toBe(200);
    expect(PutAgentConfigResponseSchema.parse(await updated.json()).preference).toBe('codex');
    expect(await readPreference()).toBe('codex');

    const invalid = await putPreference(`${api}/agents/config`, { Origin: origin }, 'vim');
    expect(invalid.status).toBe(400);
    expect(await readPreference()).toBe('codex');
  } finally {
    await wrapper.stop();
  }
});
