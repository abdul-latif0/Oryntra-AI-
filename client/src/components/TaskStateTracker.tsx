import { Check, RotateCcw } from 'lucide-react';
import { STATE_META, type StateCode } from '../lib/states';
import type { AuditLogItem } from '../types';

interface TaskStateTrackerProps {
  currentState: StateCode;
  isSensitive: boolean;
  auditLogs?: AuditLogItem[];
}

const ORDERED_NODES: StateCode[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export default function TaskStateTracker({
  currentState,
  isSensitive,
  auditLogs = [],
}: TaskStateTrackerProps) {
  const visitedStates = new Set<string>(auditLogs.map((l) => l.toState));
  visitedStates.add(currentState);

  const hadRejection = auditLogs.some((l) => l.toState === 'G');

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          State-Space Progress (A–H)
        </span>
        <div className="flex items-center gap-2 text-xs">
          {hadRejection && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 font-medium text-rose-700">
              <RotateCcw className="h-3 w-3" />
              Revision Loop (D → G → C)
            </span>
          )}
          <span className="text-slate-500">
            Path mode: {isSensitive ? 'Sensitive (via D/E)' : 'Normal (C → F → H)'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {ORDERED_NODES.map((code) => {
          const meta = STATE_META[code];
          const isCurrent = currentState === code;
          const wasVisited = visitedStates.has(code) && !isCurrent;
          const isSkippedNormal = !isSensitive && (code === 'D' || code === 'E' || code === 'G') && !wasVisited && !isCurrent;

          let cardClass = 'border-slate-200 bg-white text-slate-400';
          let circleClass = 'bg-slate-100 text-slate-500';

          if (isCurrent) {
            cardClass =
              code === 'H'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200'
                : code === 'D'
                  ? 'border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-200'
                  : code === 'G'
                    ? 'border-rose-500 bg-rose-50 text-rose-900 ring-2 ring-rose-200'
                    : 'border-indigo-500 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-200';
            circleClass =
              code === 'H'
                ? 'bg-emerald-600 text-white'
                : code === 'D'
                  ? 'bg-amber-600 text-white'
                  : code === 'G'
                    ? 'bg-rose-600 text-white'
                    : 'bg-indigo-600 text-white';
          } else if (wasVisited) {
            cardClass =
              code === 'G'
                ? 'border-rose-200 bg-rose-50/60 text-rose-800'
                : 'border-emerald-200 bg-emerald-50/50 text-emerald-900';
            circleClass =
              code === 'G' ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-white';
          } else if (isSkippedNormal) {
            cardClass = 'border-dashed border-slate-200 bg-slate-50 text-slate-300';
            circleClass = 'bg-slate-100 text-slate-300';
          }

          return (
            <div
              key={code}
              className={`flex flex-col items-start gap-1.5 rounded-lg border p-2.5 transition-all ${cardClass}`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${circleClass}`}
                >
                  {wasVisited && code !== 'G' ? <Check className="h-3.5 w-3.5" /> : code}
                </span>
                {isCurrent && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide">Now</span>
                )}
              </div>
              <div className="text-[11px] font-medium leading-tight">{meta.shortLabel}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
