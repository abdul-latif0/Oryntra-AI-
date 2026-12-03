import { Handle, Position, type NodeProps } from '@xyflow/react';

export type NodeVisualStatus =
  | 'default'
  | 'current'
  | 'frontier'
  | 'visited'
  | 'path'
  | 'selected';

export interface StateNodeData extends Record<string, unknown> {
  code: string;
  label: string;
  heuristic: number;
  isInitial: boolean;
  isGoal: boolean;
  visualStatus: NodeVisualStatus;
  isRejectionNode?: boolean;
}

export default function StateGraphNode({ data }: NodeProps) {
  const nodeData = data as StateNodeData;
  const { code, label, heuristic, isInitial, isGoal, visualStatus, isRejectionNode } = nodeData;

  let containerStyle = 'border-slate-300 bg-white text-slate-900 shadow-sm';
  let badgeStyle = 'bg-slate-800 text-white';

  switch (visualStatus) {
    case 'current':
      containerStyle =
        'border-amber-500 bg-amber-50 text-amber-950 ring-4 ring-amber-300/60 shadow-lg scale-[1.03]';
      badgeStyle = 'bg-amber-600 text-white';
      break;
    case 'frontier':
      containerStyle =
        'border-sky-500 bg-sky-50 text-sky-950 ring-2 ring-sky-200 shadow-md';
      badgeStyle = 'bg-sky-600 text-white';
      break;
    case 'visited':
      containerStyle = 'border-teal-400 bg-teal-50/90 text-teal-950 shadow-sm';
      badgeStyle = 'bg-teal-600 text-white';
      break;
    case 'path':
      containerStyle =
        'border-emerald-600 bg-emerald-50 text-emerald-950 ring-4 ring-emerald-300/70 shadow-lg';
      badgeStyle = 'bg-emerald-600 text-white';
      break;
    case 'selected':
      containerStyle =
        'border-indigo-600 bg-indigo-50 text-indigo-950 ring-4 ring-indigo-200 shadow-md';
      badgeStyle = 'bg-indigo-600 text-white';
      break;
    default:
      if (isRejectionNode) {
        containerStyle = 'border-rose-300 bg-rose-50/70 text-rose-950 shadow-sm';
        badgeStyle = 'bg-rose-600 text-white';
      }
      break;
  }

  return (
    <div
      className={`relative min-w-[148px] max-w-[170px] cursor-pointer rounded-2xl border-2 px-3 py-2.5 transition-all duration-200 ${containerStyle} ${
        isGoal ? 'outline-2 outline-offset-2 outline-emerald-500' : ''
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-slate-400" />
      <Handle
        type="target"
        position={Position.Top}
        id="top-target"
        className="!h-2 !w-2 !bg-slate-400"
      />
      <Handle
        type="target"
        position={Position.Bottom}
        id="bottom-target"
        className="!h-2 !w-2 !bg-slate-400"
      />

      {isInitial && (
        <span className="absolute -top-3 left-3 rounded-full bg-indigo-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow">
          START
        </span>
      )}
      {isGoal && (
        <span className="absolute -top-3 right-3 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow">
          GOAL
        </span>
      )}

      <div className="flex items-center justify-between gap-2">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${badgeStyle}`}
        >
          {code}
        </span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
          h={heuristic}
        </span>
      </div>
      <div className="mt-1.5 text-xs font-semibold leading-snug">
        {code} — {label}
      </div>

      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-slate-400" />
      <Handle
        type="source"
        position={Position.Top}
        id="top-source"
        className="!h-2 !w-2 !bg-slate-400"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-source"
        className="!h-2 !w-2 !bg-slate-400"
      />
    </div>
  );
}
