/**
 * The mark of Sarthi, which means charioteer: the arrow of the Pravi logo, and two that follow it.
 * It rides on and on while an answer is on its way, and comes to rest when the answer is there.
 */
export function SarthiMark({ working = false, size = 24 }: { working?: boolean; size?: number }) {
  return (
    <svg aria-hidden className="pv-ask-mark" data-working={working || undefined} viewBox="0 0 24 24" width={size} height={size} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path className="last" d="M5.6 8.8 8.8 12l-3.2 3.2" strokeWidth="1.4" />
      <path className="second" d="M7.8 7.4l4.6 4.6-4.6 4.6" strokeWidth="1.9" />
      <path className="first" d="M12 6l6 6-6 6" strokeWidth="3.9" />
    </svg>
  );
}
