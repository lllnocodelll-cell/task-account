import React from 'react';

interface ContadoorIconProps {
  className?: string;
}

export const ContadoorIcon: React.FC<ContadoorIconProps> = ({ className = 'w-11 h-11' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="19 19 87 84"
    fill="none"
    className={`${className} shrink-0 drop-shadow-[0_0_10px_rgba(245,158,11,0.28)] dark:drop-shadow-[0_0_12px_rgba(250,204,21,0.35)]`}
    aria-hidden="true"
  >
    <path
      d="M72 27.1A35 35 0 1 0 92.9 48"
      className="stroke-slate-900 dark:stroke-white transition-colors"
      strokeWidth="6.8"
      strokeLinecap="round"
    />
    <circle
      cx="48"
      cy="60"
      r="8.5"
      className="stroke-amber-500 dark:stroke-yellow-400 transition-colors"
      strokeWidth="5.8"
    />
    <circle
      cx="72"
      cy="60"
      r="8.5"
      className="stroke-slate-900 dark:stroke-white transition-colors"
      strokeWidth="5.8"
    />
    <path
      d="M56.5 60C58.2 57.5 61.8 57.5 63.5 60"
      className="stroke-amber-500 dark:stroke-yellow-400 transition-colors"
      strokeWidth="5.4"
      strokeLinecap="round"
    />
    <path
      d="M80.5 51.5L97 35"
      className="stroke-amber-500 dark:stroke-yellow-400 transition-colors"
      strokeWidth="6.6"
      strokeLinecap="round"
    />
    <path
      d="M87 32L102 30L100 45Z"
      className="fill-amber-500 stroke-amber-500 dark:fill-yellow-400 dark:stroke-yellow-400 transition-colors"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
  </svg>
);

interface ContadoorLogoProps {
  className?: string;
  showText?: boolean;
  showVersion?: boolean;
}

export const ContadoorLogo: React.FC<ContadoorLogoProps> = ({
  className = '',
  showText = true,
  showVersion = true,
}) => (
  <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
    <ContadoorIcon className="w-11 h-11 transition-transform group-hover/logo:scale-105" />
    {showText && (
      <div className="flex flex-col leading-none text-left">
        <span className="text-[24px] font-black tracking-tight text-slate-900 dark:text-white leading-none lowercase">
          contad<span className="text-amber-500 dark:text-yellow-400">ôôr</span>
        </span>
        {showVersion && (
          <span className="text-[10px] font-mono tracking-[0.18em] text-slate-500 dark:text-slate-400 uppercase mt-1">
            Core v2.6
          </span>
        )}
      </div>
    )}
  </div>
);
