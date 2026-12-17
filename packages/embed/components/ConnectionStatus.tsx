import type { DaemonConnectionState } from '../lib/daemon-client/connection';

// FR-01 — ① daemon-client 상태만 표시한다(프로브·백오프 직접 구현 금지).
// 우선순위: 재페어링 필요 > 연결됨 > 연결 중 > 데몬 미발견.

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
      label: '재페어링 필요',
      hint: 'pnpm --filter @csspicker/daemon pair 로 다시 연결하세요',
      dot: 'bg-amber-500',
      text: 'text-amber-700',
    };
  }
  if (state.ws === 'open') {
    return {
      key: 'connected',
      label: '연결됨',
      hint: '데몬과 동기화되었습니다',
      dot: 'bg-emerald-500',
      text: 'text-emerald-700',
    };
  }
  if (state.ws === 'connecting') {
    return {
      key: 'connecting',
      label: '연결 중',
      hint: '포트 프로브·재연결을 진행 중입니다',
      dot: 'bg-sky-500',
      text: 'text-sky-700',
    };
  }
  return {
    key: 'not-found',
    label: '데몬 미발견',
    hint: 'csspicker-daemon을 실행하세요',
    dot: 'bg-slate-400',
    text: 'text-slate-600',
  };
};

export function ConnectionStatus({ state }: ConnectionStatusProps) {
  const view = viewOf(state);
  return (
    <div className="flex items-center gap-2.5 text-[13px]" data-connection={view.key}>
      <span className={`h-2.5 w-2.5 rounded-full ${view.dot}`} aria-hidden="true" />
      <span className={`font-medium ${view.text}`}>{view.label}</span>
      <span className="text-slate-400">{view.hint}</span>
    </div>
  );
}
