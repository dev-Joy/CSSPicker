import type { DaemonConnectionState } from '../lib/daemon-client/connection';

// FR-01 — ① daemon-client 상태만 표시한다(프로브·백오프 직접 구현 금지).
// 우선순위: 인증 필요 > 연결됨 > 연결 중 > 연결 안 됨.

export type ConnectionStatusProps = {
  readonly state: DaemonConnectionState;
};

type StatusView = {
  readonly key: 'connected' | 'connecting' | 'not-found' | 'repair-required';
  readonly label: string;
  readonly hint: string;
  readonly dot: string;
  readonly text: string;
};

const viewOf = (state: DaemonConnectionState): StatusView => {
  if (state.pairing === 'required') {
    return {
      key: 'repair-required',
      label: '인증 필요',
      hint: '페이지를 새로고침하세요. 그래도 같으면 CSSPicker를 다시 실행하세요',
      dot: 'bg-amber-500',
      text: 'text-amber-700',
    };
  }
  if (state.ws === 'open') {
    return {
      key: 'connected',
      label: '연결됨',
      hint: '로컬 서버(데몬)와 동기화되었습니다',
      dot: 'bg-emerald-500',
      text: 'text-emerald-700',
    };
  }
  if (state.ws === 'connecting') {
    return {
      key: 'connecting',
      label: '연결 중',
      hint: '로컬 서버(데몬)에 연결하고 있습니다',
      dot: 'bg-sky-500',
      text: 'text-sky-700',
    };
  }
  return {
    key: 'not-found',
    label: '연결 안 됨',
    hint: '자동으로 다시 연결합니다',
    dot: 'bg-slate-400',
    text: 'text-slate-600',
  };
};

export function ConnectionStatus({ state }: ConnectionStatusProps) {
  const view = viewOf(state);
  return (
    <div className="flex items-center gap-2.5 text-[13px]" data-connection={view.key}>
      <span className={`shrink-0 h-2.5 w-2.5 rounded-full ${view.dot}`} aria-hidden="true" />
      <span className={`shrink-0 font-medium ${view.text}`}>{view.label}</span>
      <span className="text-slate-600">{view.hint}</span>
    </div>
  );
}
