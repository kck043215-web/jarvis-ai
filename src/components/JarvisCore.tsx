import type { CoreMotion, CoreState } from '../types/jarvis';

interface JarvisCoreProps {
  state: CoreState;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  motion?: CoreMotion;
  onClick?: () => void;
  ariaLabel?: string;
}

const SIZE_MAP = {
  xs: 'w-11 h-11',
  sm: 'w-20 h-20',
  md: 'w-40 h-40',
  lg: 'w-56 h-56 lg:w-64 lg:h-64',
};

const STATE_LABELS: Record<CoreState, string> = {
  idle: 'Standby',
  listening: 'Listening',
  thinking: 'Processing',
  speaking: 'Speaking',
};

export function JarvisCore({
  state,
  size = 'lg',
  motion = 'standard',
  onClick,
  ariaLabel,
}: JarvisCoreProps) {
  const isEnergized = state === 'listening' || state === 'speaking' || state === 'thinking';
  const outerSpinClass = isEnergized ? 'core-spin-fast' : 'core-spin-slow';
  const innerSpinClass = isEnergized ? 'core-spin-reverse-fast' : 'core-spin-reverse';
  const pulseClass = state === 'speaking' ? 'core-speak' : 'core-breathe';

  const motionClass =
    motion === 'reduced'
      ? 'core-motion-reduced'
      : motion === 'subtle'
        ? 'core-motion-subtle'
        : '';

  const ringColor = state === 'listening' ? '#38bdf8' : state === 'speaking' ? '#7dd3fc' : '#00b8ff';
  const coreOpacity = state === 'idle' ? 0.88 : 1;

  const content = (
    <div
      className={`relative flex items-center justify-center ${SIZE_MAP[size]} ${motionClass}`}
      data-testid="jarvis-core"
      data-core-state={state}
    >
      {/* Ambient radial glow */}
      <div
        className="absolute inset-0 rounded-full transition-opacity duration-300 pointer-events-none"
        style={{
          background: `radial-gradient(circle, rgba(0, 184, 255, ${isEnergized ? 0.34 : 0.2}) 0%, rgba(2, 132, 199, 0.08) 48%, transparent 72%)`,
        }}
      />

      {/* Acoustic ripple when listening or speaking */}
      {(state === 'listening' || state === 'speaking') && (
        <div
          className="absolute inset-2 rounded-full border border-sky-400/50 core-ripple pointer-events-none"
          aria-hidden="true"
        />
      )}

      <svg
        viewBox="0 0 240 240"
        className="w-full h-full relative z-10 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="jarvisCoreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e0f7ff" stopOpacity="1" />
            <stop offset="28%" stopColor="#38bdf8" stopOpacity="0.92" />
            <stop offset="65%" stopColor="#0284c7" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#040812" stopOpacity="0" />
          </radialGradient>
          <filter id="arcSoftGlow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer calibrated degree ring */}
        <circle
          cx="120"
          cy="120"
          r="108"
          fill="none"
          stroke="rgba(56, 189, 248, 0.22)"
          strokeWidth="1.2"
        />

        {/* Rotating segmented outer arc ring */}
        <g className={outerSpinClass}>
          <circle
            cx="120"
            cy="120"
            r="99"
            fill="none"
            stroke={ringColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="68 24 22 24 94 28"
            opacity="0.78"
            filter="url(#arcSoftGlow)"
          />
          <circle
            cx="120"
            cy="120"
            r="88"
            fill="none"
            stroke="rgba(125, 211, 252, 0.4)"
            strokeWidth="1.2"
            strokeDasharray="3 11"
          />
        </g>

        {/* Inner counter-rotating arc reactor ring */}
        <g className={innerSpinClass}>
          <circle
            cx="120"
            cy="120"
            r="73"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="3.2"
            strokeDasharray="38 14"
            opacity="0.85"
          />
          <circle
            cx="120"
            cy="120"
            r="60"
            fill="none"
            stroke="rgba(224, 247, 255, 0.5)"
            strokeWidth="1.4"
            strokeDasharray="18 18"
          />
          {/* Subtle reactor spokes */}
          {[0, 60, 120, 180, 240, 300].map((angle) => {
            const rad = (angle * Math.PI) / 180;
            const x1 = 120 + Math.cos(rad) * 44;
            const y1 = 120 + Math.sin(rad) * 44;
            const x2 = 120 + Math.cos(rad) * 68;
            const y2 = 120 + Math.sin(rad) * 68;
            return (
              <line
                key={angle}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="rgba(125, 211, 252, 0.42)"
                strokeWidth="1.6"
              />
            );
          })}
        </g>

        {/* Core energy halo and iris */}
        <g className={pulseClass}>
          <circle cx="120" cy="120" r="46" fill="url(#jarvisCoreGlow)" opacity={coreOpacity} />
          <circle
            cx="120"
            cy="120"
            r="34"
            fill="#07152c"
            stroke={ringColor}
            strokeWidth="2.2"
            filter="url(#arcSoftGlow)"
          />
          <polygon
            points="120,97 140,132 100,132"
            fill="none"
            stroke="#e0f7ff"
            strokeWidth="2"
            strokeLinejoin="round"
            opacity="0.92"
          />
          <circle cx="120" cy="120" r="9" fill="#e0f7ff" filter="url(#arcSoftGlow)" />
        </g>
      </svg>

      {/* Accessible state readout label for large core */}
      {size !== 'sm' && (
        <span className="sr-only">{`JARVIS AI core state: ${STATE_LABELS[state]}`}</span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || `JARVIS core (${STATE_LABELS[state]}). Activate voice input.`}
        className="group rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-4 focus-visible:ring-offset-[#040812] transition-transform duration-150 active:scale-[0.97] cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
}
