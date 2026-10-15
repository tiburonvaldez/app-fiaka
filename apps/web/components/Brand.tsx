/** Logo de Fiaka (la F sobre el cuadrado verde) + nombre. */
export function Brand({ size = 26 }: { size?: number }) {
  return (
    <>
      <svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true">
        <rect width="1024" height="1024" rx="220" style={{ fill: 'var(--logo)' }} />
        <rect x="409" y="352" width="76" height="320" rx="16" fill="#FAF7F2" />
        <rect x="409" y="352" width="207" height="75" rx="16" fill="#FAF7F2" />
        <rect x="409" y="474" width="150" height="75" rx="16" fill="#FAF7F2" />
      </svg>
      <span>Fiaka</span>
    </>
  );
}
