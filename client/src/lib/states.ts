export type StateCode = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export interface StateMeta {
  code: StateCode;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
}

export const STATE_META: Record<StateCode, StateMeta> = {
  A: {
    code: 'A',
    label: 'Task Received',
    shortLabel: 'Received',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-500',
  },
  B: {
    code: 'B',
    label: 'Agent Assigned',
    shortLabel: 'Assigned',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  C: {
    code: 'C',
    label: 'Draft Prepared',
    shortLabel: 'Draft Ready',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  D: {
    code: 'D',
    label: 'Waiting for Human Approval',
    shortLabel: 'Needs Approval',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
  },
  E: {
    code: 'E',
    label: 'Approved',
    shortLabel: 'Approved',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    dotClass: 'bg-teal-500',
  },
  F: {
    code: 'F',
    label: 'Action Executed',
    shortLabel: 'Executed',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    dotClass: 'bg-cyan-500',
  },
  G: {
    code: 'G',
    label: 'Rejected / Needs Revision',
    shortLabel: 'Revision Needed',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  H: {
    code: 'H',
    label: 'Audit Logged',
    shortLabel: 'Completed',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
};

export const ALL_STATES: StateCode[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
