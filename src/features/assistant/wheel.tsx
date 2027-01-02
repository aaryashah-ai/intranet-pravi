const SPOKES = [0, 45, 90, 135, 180, 225, 270, 315];

/** The mark of Sarthi, which means charioteer: the wheel of the chariot. It turns while an answer is on its way. */
export function Wheel({ turning = false, size = 24 }: { turning?: boolean; size?: number }) {
  return (
    <svg aria-hidden className="pv-ask-wheel" data-turning={turning || undefined} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeLinecap="round">
      <g>
        <circle cx="12" cy="12" r="9.6" strokeWidth="1.9" />
        {SPOKES.map((angle) => (
          <path key={angle} d="M12 7.6V3.4" strokeWidth="1.5" transform={`rotate(${angle} 12 12)`} />
        ))}
      </g>
      <circle className="hub" cx="12" cy="12" r="3.1" stroke="none" />
    </svg>
  );
}
