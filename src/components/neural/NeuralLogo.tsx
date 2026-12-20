export function NeuralLogoMark({
  size = 34,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-label="STUDYFORGE Logo"
    >
      <defs>
        <linearGradient id="neural-n-a" x1="6" y1="40" x2="26" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7657D9" />
          <stop offset="55%" stopColor="#8E72F5" />
          <stop offset="100%" stopColor="#7397E8" />
        </linearGradient>
        <linearGradient id="neural-n-b" x1="18" y1="8" x2="42" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7397E8" />
          <stop offset="50%" stopColor="#6B8EF0" />
          <stop offset="100%" stopColor="#7657D9" />
        </linearGradient>
        <filter id="neural-glow" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter="url(#neural-glow)">
        <path
          d="M11 38V14.5C11 11.4624 13.4624 9 16.5 9C18.3522 9 20.0802 9.93216 21.0977 11.4796L28.5 22.73L22.5 31.5L16.5 21.8V38C16.5 39.6569 15.1569 41 13.5 41C12.1193 41 11 39.6569 11 38Z"
          fill="url(#neural-n-a)"
        />
        <path
          d="M37 10V33.5C37 36.5376 34.5376 39 31.5 39C29.6478 39 27.9198 38.0678 26.9023 36.5204L17.6 22.3C16.5 20.6 17.1 18.2 18.8 17.2C20.5 16.2 22.6 16.7 23.7 18.3L31.5 30.2V10C31.5 8.34315 32.8431 7 34.5 7C35.8807 7 37 8.34315 37 10Z"
          fill="url(#neural-n-b)"
        />
      </g>
    </svg>
  );
}

export function RexifyLogoMark({
  size = 28,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-label="Rexify Studio Logo"
    >
      <defs>
        <linearGradient id="rexify-grad" x1="4" y1="36" x2="36" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7657D9" />
          <stop offset="100%" stopColor="#7397E8" />
        </linearGradient>
      </defs>
      <path
        d="M9 33L14.5 9H25.2C29.8 9 32.8 11.7 32.8 16C32.8 20.1 30.1 22.8 25.8 23.6L30.8 33H24.6L20.1 24.2H16.6L14.7 33H9ZM17.7 19.3H23.7C25.8 19.3 27 18.1 27 16.3C27 14.7 25.9 13.8 23.9 13.8H18.9L17.7 19.3Z"
        fill="url(#rexify-grad)"
      />
    </svg>
  );
}
