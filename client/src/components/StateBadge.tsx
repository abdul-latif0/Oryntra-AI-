import { STATE_META, type StateCode } from '../lib/states';

interface StateBadgeProps {
  state: StateCode | string;
  showCode?: boolean;
}

export default function StateBadge({ state, showCode = true }: StateBadgeProps) {
  const meta = STATE_META[state as StateCode] || STATE_META.A;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      <span>{showCode ? `${meta.code} — ${meta.label}` : meta.label}</span>
    </span>
  );
}
