import { useId } from 'react';

interface OryntraLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
};

export default function OryntraLogo({
  size = 'md',
  showText = true,
  subtitle = 'Personal AI Employee',
}: OryntraLogoProps) {
  const uid = useId();
  const bgId = `oryntra-bg-${uid}`;
  const ringId = `oryntra-ring-${uid}`;

  return (
    <div className="flex items-center gap-3">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${SIZE_CLASSES[size]} shrink-0 drop-shadow-sm`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="60%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
          <linearGradient id={ringId} x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E0E7FF" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#${bgId})`} />
        <circle
          cx="32"
          cy="32"
          r="15.5"
          stroke={`url(#${ringId})`}
          strokeWidth="3.5"
          strokeOpacity="0.92"
        />
        <path
          d="M22 36L31 24L42 32"
          stroke="#FFFFFF"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="22" cy="36" r="3.2" fill="#34D399" stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="31" cy="24" r="3.2" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="42" cy="32" r="3.5" fill="#FFFFFF" />
      </svg>

      {showText && (
        <div>
          <div
            className={`${
              size === 'lg' ? 'text-xl' : 'text-base'
            } font-bold tracking-tight text-white leading-tight`}
          >
            Oryntra
          </div>
          {subtitle && (
            <div className={`${size === 'lg' ? 'text-xs' : 'text-[11px]'} font-medium text-slate-400`}>
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
