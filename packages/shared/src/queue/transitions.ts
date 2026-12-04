import type { ChangeStatus } from '../schemas/source-location.js';

// spec §6.3 큐 상태 머신
export const TERMINAL_STATUSES = ['applied', 'skipped'] as const;

export type TerminalStatus = (typeof TERMINAL_STATUSES)[number];

export const ALLOWED_TRANSITIONS: Readonly<Record<ChangeStatus, readonly ChangeStatus[]>> = {
  draft: ['pending'],
  pending: ['claimed', 'applied', 'skipped'],
  claimed: ['pending', 'applied', 'skipped'],
  applied: [],
  skipped: [],
};

/** §6.3 표에 있는 전이만 true. 종결 상태 재전이·역방향·자기 전이는 false. */
export const canTransition = (from: ChangeStatus, to: ChangeStatus): boolean =>
  ALLOWED_TRANSITIONS[from].includes(to);

/** DELETE /changes/:id 는 pending 만 허용(claimed 는 409). */
export const canDelete = (status: ChangeStatus): boolean => status === 'pending';

export const isTerminal = (status: ChangeStatus): status is TerminalStatus =>
  (TERMINAL_STATUSES as readonly ChangeStatus[]).includes(status);
