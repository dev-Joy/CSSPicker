import { useEffect, useState } from 'react';
import {
  createDaemonConnection,
  type DaemonConnectionState,
} from '../../lib/daemon-client/connection';
import type { FetchLike } from '../../lib/daemon-client/daemon-fetch';

// 최소 셸(① 소유: 연결·페어링 상태만). 화면·배너·sync:resolved 소비는 ②(INT-20261204-014557) 소유.
export function App() {
  const [state, setState] = useState<DaemonConnectionState>({ ws: 'closed', pairing: 'ok' });

  useEffect(() => {
    // 외부 시스템(데몬 WS) 동기화 — SidePanel 이 장수명 WS 호스트다(§6.4.1).
    const connection = createDaemonConnection({
      wsFactory: (url, protocols) => new WebSocket(url, protocols),
      fetchFn: ((url, init) => fetch(url, init)) as FetchLike,
      storage: {
        get: (key) => browser.storage.local.get(key),
        set: (items) => browser.storage.local.set(items),
        remove: (key) => browser.storage.local.remove(key),
      },
      timers: {
        setTimeout: (callback, ms) => window.setTimeout(callback, ms),
        clearTimeout: (handle) => window.clearTimeout(handle as number),
      },
      getLocalUnresolvedIds: () => [],
      onEvent: () => undefined,
      onSyncResolved: () => undefined,
      onStateChange: setState,
    });
    void connection.start();
    return () => connection.stop();
  }, []);

  return (
    <main className="p-3 text-sm">
      <h1 className="font-semibold">CSSPicker</h1>
      <p>daemon: {state.ws}</p>
      <p>pairing: {state.pairing}</p>
    </main>
  );
}
