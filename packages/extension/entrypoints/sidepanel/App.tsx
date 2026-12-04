import { useEffect, useRef, useState } from 'react';
import type { ChangeScope, ReactTarget } from '@csspicker/shared';
import {
  createDaemonConnection,
  type DaemonConnection,
  type DaemonConnectionState,
} from '../../lib/daemon-client/connection';
import type { FetchLike } from '../../lib/daemon-client/daemon-fetch';
import { RUNTIME_MESSAGE_TYPES } from '../../lib/constants';
import { activeTabIdOf } from '../../lib/chrome/tabs-activity';
import { isPickResultPayload } from '../../lib/pick/run-pick';
import { FEATURE_MESSAGE_TYPES, type EditContextResult } from '../../lib/messages/types';
import { parseEditContextResult } from '../../lib/messages/schemas';
import { ConnectionStatus } from '../../components/ConnectionStatus';
import { PairingBanner, type PairingAutoStatus } from '../../components/PairingBanner';
import { PickToolbar } from '../../components/PickToolbar';
import { Breadcrumb } from '../../components/Breadcrumb';
import { ScopeSelector } from '../../components/ScopeSelector';

// T-02 화면 골격 — 연결 상태·페어링 안내·Pick·Breadcrumb·scope·편집 패널(간단).
// 선택 상태는 Batch 1 에서 로컬 useState 로 유지하고, 후속 배치의 edit-store 로 이관한다.
// 보안: 페어링 토큰 원문은 화면·console 어디에도 노출하지 않는다(NFR-05).

type Selection = {
  readonly pickId: string;
  readonly reactTarget: ReactTarget;
};

const resolveActiveTabId = async (): Promise<number | null> => {
  try {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    return activeTabIdOf(tabs);
  } catch {
    return null;
  }
};

export function App() {
  const [daemon, setDaemon] = useState<DaemonConnectionState>({ ws: 'closed', pairing: 'ok' });
  const [pickActive, setPickActive] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [editContext, setEditContext] = useState<EditContextResult | null>(null);
  const [scope, setScope] = useState<ChangeScope>('instance');
  const [activeChainIndex, setActiveChainIndex] = useState<number | null>(null);
  const [pairingAuto, setPairingAuto] = useState<PairingAutoStatus>('waiting');
  const [notice, setNotice] = useState<string | null>(null);
  const connectionRef = useRef<DaemonConnection | null>(null);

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
      onStateChange: setDaemon,
    });
    connectionRef.current = connection;
    void connection.start();
    return () => {
      connectionRef.current = null;
      connection.stop();
    };
  }, []);

  useEffect(() => {
    const requestEditContext = async (pickId: string): Promise<void> => {
      const tabId = await resolveActiveTabId();
      if (tabId === null) {
        setNotice('활성 탭을 찾지 못했습니다.');
        return;
      }
      try {
        await browser.runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
          tabId,
          payload: { pickId },
        });
      } catch {
        setNotice('편집 컨텍스트를 요청하지 못했습니다.');
      }
    };

    const listener = (message: unknown): boolean => {
      if (typeof message !== 'object' || message === null) {
        return false;
      }
      const record = message as { readonly type?: unknown; readonly payload?: unknown };
      if (record.type === RUNTIME_MESSAGE_TYPES.PICK_RESULT) {
        if (!isPickResultPayload(record.payload) || !record.payload.ok) {
          return false;
        }
        const payload = record.payload;
        setSelection({ pickId: payload.requestId, reactTarget: payload.reactTarget });
        setEditContext(null);
        setActiveChainIndex(0);
        void requestEditContext(payload.requestId);
        return false;
      }
      if (record.type === FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT) {
        const parsed = parseEditContextResult(record.payload);
        if (parsed.ok) {
          setEditContext(parsed.value);
        }
        return false;
      }
      if (record.type === RUNTIME_MESSAGE_TYPES.PAIRING_UPDATED) {
        setPairingAuto('success');
        void connectionRef.current?.start();
        return false;
      }
      return false;
    };

    browser.runtime.onMessage.addListener(listener);
    return () => browser.runtime.onMessage.removeListener(listener);
  }, []);

  const togglePick = async (): Promise<void> => {
    const tabId = await resolveActiveTabId();
    if (tabId === null) {
      setNotice('활성 탭을 찾지 못했습니다.');
      return;
    }
    const next = !pickActive;
    setPickActive(next);
    setNotice(null);
    try {
      await browser.runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE,
        payload: { tabId, enabled: next },
      });
    } catch {
      setPickActive(!next);
      setNotice('Pick 모드를 전환하지 못했습니다.');
    }
  };

  return (
    <main className="space-y-3 p-3 text-sm">
      <header className="flex items-center justify-between">
        <h1 className="font-semibold">CSSPicker</h1>
        <ConnectionStatus state={daemon} />
      </header>

      {daemon.pairing === 'required' ? (
        <PairingBanner
          autoStatus={pairingAuto}
          onCopyFallback={() => setNotice('페이지에서 복사한 토큰을 연결 입력에 붙여넣어 주세요.')}
        />
      ) : null}

      <PickToolbar active={pickActive} onToggle={() => void togglePick()} />

      {selection === null ? (
        <p className="text-xs text-slate-400">Pick을 시작해 페이지에서 수정할 요소를 선택하세요.</p>
      ) : (
        <section className="space-y-2" aria-label="선택한 요소">
          <Breadcrumb
            chain={selection.reactTarget.componentChain}
            {...(editContext === null
              ? {}
              : { portalBoundaryIndexes: editContext.portalBoundaryIndexes })}
            activeIndex={activeChainIndex}
            onSelect={setActiveChainIndex}
          />
          <ScopeSelector
            value={scope}
            onChange={setScope}
            slotSelector={selection.reactTarget.slotSelector}
            instanceCount={editContext?.instanceCount ?? null}
            instanceCountTruncated={editContext?.instanceCountTruncated ?? false}
          />
          <section
            className="space-y-1 rounded border border-slate-200 p-2 text-xs"
            aria-label="편집 패널"
          >
            <h2 className="text-[11px] font-semibold text-slate-600">편집</h2>
            {editContext === null ? (
              <p className="text-slate-400">편집 컨텍스트를 수집하는 중입니다.</p>
            ) : (
              <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-slate-600">
                <dt className="text-slate-400">viewport</dt>
                <dd>{editContext.viewportWidth}px</dd>
                <dt className="text-slate-400">colorScheme</dt>
                <dd>{editContext.colorScheme}</dd>
                <dt className="text-slate-400">CSS 변수</dt>
                <dd>{editContext.cssVariables.length}개</dd>
                <dt className="text-slate-400">authored</dt>
                <dd>{editContext.authored.length}개 속성</dd>
              </dl>
            )}
            <p className="text-slate-400">
              속성 Diff·단위·Raw CSS 편집은 다음 단계에서 이 패널에 연결됩니다.
            </p>
          </section>
        </section>
      )}

      {notice === null ? null : (
        <p className="rounded bg-slate-100 p-2 text-xs text-slate-600" role="status">
          {notice}
        </p>
      )}
    </main>
  );
}
