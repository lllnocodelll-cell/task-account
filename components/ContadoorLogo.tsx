import React, { useId } from 'react';
import './ContadoorLogo.css';

interface ClockTick {
  x1: string;
  y1: string;
  x2: string;
  y2: string;
  isMajor: boolean;
  index: number;
}

const CLOCK_TICKS: ClockTick[] = (() => {
  const items: ClockTick[] = [];
  let index = 0;
  for (let angle = 150; angle <= 360; angle += 15) {
    const rad = (angle * Math.PI) / 180;
    const isMajor = angle % 90 === 0;
    const rIn = isMajor ? 35.5 : 37;
    const rOut = isMajor ? 43.5 : 43;
    items.push({
      x1: (50 + rIn * Math.sin(rad)).toFixed(2),
      y1: (50 - rIn * Math.cos(rad)).toFixed(2),
      x2: (50 + rOut * Math.sin(rad)).toFixed(2),
      y2: (50 - rOut * Math.cos(rad)).toFixed(2),
      isMajor,
      index: index++,
    });
  }
  return items;
})();

const RADAR_BLIPS = [
  { x: 29, y: 36, delay: '4.05s' },
  { x: 71, y: 65, delay: '1.08s' },
  { x: 35, y: 69, delay: '2.63s' },
] as const;

const WORDMARK_PREFIX = ['c', 'o', 'n', 't', 'a', 'd'] as const;

interface ContadoorIconProps {
  className?: string;
  animated?: boolean;
  forceDark?: boolean;
}

export const ContadoorIcon: React.FC<ContadoorIconProps> = ({
  className = 'w-11 h-11',
  animated = true,
  forceDark = false,
}) => {
  const rawId = useId();
  const sweepGradientId = `ct-sweep-${rawId.replace(/:/g, '')}`;

  return (
    <span
      className={`ct-logo-root ${forceDark ? 'ct-logo-dark' : ''} ${animated ? 'ct-play' : ''} inline-flex shrink-0`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 100 100"
        fill="none"
        className={`ct-logo-svg ct-ic ${className} shrink-0 drop-shadow-[0_0_10px_rgba(245,158,11,0.22)] dark:drop-shadow-[0_0_12px_rgba(250,204,21,0.28)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={sweepGradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: 'var(--ct-acc)', stopOpacity: 0 }} />
            <stop offset="1" style={{ stopColor: 'var(--ct-acc)', stopOpacity: 0.58 }} />
          </linearGradient>
        </defs>

        <circle className="ct-dash" cx="50" cy="50" r="24" />

        <g className="ct-sweep">
          <path d="M50 50 L50 17 A33 33 0 0 1 78.58 33.5 Z" fill={`url(#${sweepGradientId})`} />
        </g>

        {RADAR_BLIPS.map((b, idx) => (
          <circle
            key={idx}
            className="ct-blip"
            style={{ '--ct-t': b.delay } as React.CSSProperties}
            cx={b.x}
            cy={b.y}
            r="2.5"
          />
        ))}

        <g>
          {CLOCK_TICKS.map((t) => (
            <line
              key={t.index}
              className={`ct-tick${t.isMajor ? ' ct-tick-major' : ''}`}
              style={{ '--ct-i': t.index } as React.CSSProperties}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
            />
          ))}
        </g>

        <path className="ct-arc" d="M83.92 28.80 A40 40 0 0 1 78.77 77.79" />

        <circle className="ct-ping-ring" cx="73.51" cy="17.64" r="4.2" />
        <circle className="ct-ping" cx="73.51" cy="17.64" r="4.2" />

        <g className="ct-chk-wrap">
          <circle className="ct-chk-halo" cx="50" cy="50" r="19" />
          <path className="ct-chk-a" d="M36.5 51.5 L46 61" />
          <path className="ct-chk-b" d="M46 61 L65.5 39.5" />
        </g>
      </svg>
    </span>
  );
};

interface ContadoorLogoProps {
  className?: string;
  iconClassName?: string;
  textClassName?: string;
  subtitle?: string;
  showLiveDot?: boolean;
  showText?: boolean;
  showVersion?: boolean;
  animated?: boolean;
  forceDark?: boolean;
}

export const ContadoorLogo: React.FC<ContadoorLogoProps> = ({
  className = '',
  iconClassName = 'w-11 h-11',
  textClassName = 'text-[24px]',
  subtitle = 'Core v2.6',
  showLiveDot = false,
  showText = true,
  showVersion = true,
  animated = true,
  forceDark = false,
}) => (
  <div
    className={`ct-logo-root ${forceDark ? 'ct-logo-dark' : ''} ${animated ? 'ct-play' : ''} inline-flex items-center gap-2.5 select-none ${className}`}
  >
    <ContadoorIcon
      className={`${iconClassName} transition-transform group-hover/logo:scale-105`}
      animated={animated}
      forceDark={forceDark}
    />
    {showText && (
      <div className="flex flex-col leading-none text-left">
        <span
          className={`ct-wm ${textClassName} font-black lowercase`}
          aria-label="contadôôr"
        >
          {WORDMARK_PREFIX.map((ch, idx) => (
            <span
              key={idx}
              className="ct-ch"
              style={{ '--ct-i': idx } as React.CSSProperties}
              aria-hidden="true"
            >
              {ch}
            </span>
          ))}
          <span className="ct-oo-wrap" aria-hidden="true">
            <svg className="ct-logo-svg ct-oo" viewBox="0 0 120 100" fill="none">
              <g className="ct-brow" style={{ '--ct-d': 0 } as React.CSSProperties}>
                <polyline points="18,40 30,28 42,40" />
              </g>
              <g className="ct-eye-left">
                <circle className="ct-ring" cx="30" cy="73" r="20.5" />
              </g>

              <g className="ct-brow" style={{ '--ct-d': 1 } as React.CSSProperties}>
                <polyline points="76,40 88,28 100,40" />
              </g>
              <g className="ct-eye-right">
                <circle className="ct-ring" cx="88" cy="73" r="20.5" />
              </g>
            </svg>
          </span>
          <span
            className="ct-r"
            style={{ '--ct-i': 9 } as React.CSSProperties}
            aria-hidden="true"
          >
            r
          </span>
        </span>
        {showVersion && (
          <span className="inline-flex items-center gap-1 mt-1">
            {showLiveDot && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse inline-block shrink-0" />
            )}
            <span
              className={`text-[10px] font-mono tracking-[0.18em] uppercase ${
                forceDark ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {subtitle}
            </span>
          </span>
        )}
      </div>
    )}
  </div>
);
