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
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#0284C7" />
      <path
        d="M14 35V16.5C14 14.567 15.567 13 17.5 13C18.67 13 19.76 13.59 20.41 14.56L28.5 26.8L23.5 31.2L18.5 23.6V35C18.5 36.24 17.49 37.25 16.25 37.25C15.01 37.25 14 36.24 14 35Z"
        fill="#FFFFFF"
      />
      <path
        d="M34 13V31.5C34 33.433 32.433 35 30.5 35C29.33 35 28.24 34.41 27.59 33.44L19.5 21.2L24.5 16.8L29.5 24.4V13C29.5 11.76 30.51 10.75 31.75 10.75C32.99 10.75 34 11.76 34 13Z"
        fill="#BAE6FD"
      />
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
      <rect x="2" y="2" width="36" height="36" rx="10" fill="#E0F2FE" />
      <path
        d="M11 30L15.4 10H24.6C28.4 10 30.9 12.2 30.9 15.8C30.9 19.2 28.7 21.4 25.1 22.1L29.2 30H24L20.3 22.6H17.4L15.8 30H11ZM18.2 18.6H23.2C25 18.6 26 17.6 26 16.1C26 14.8 25.1 14 23.4 14H19.3L18.2 18.6Z"
        fill="#0284C7"
      />
    </svg>
  );
}
