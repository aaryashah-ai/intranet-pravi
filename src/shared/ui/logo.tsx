/* eslint-disable @next/next/no-img-element */

/** Pravi logo. To change it, replace public/pravi-logo.png. */
export function Logo({ className, alt = "Pravi" }: { className?: string; alt?: string }) {
  return <img src="/pravi-logo.png" alt={alt} width={208} height={69} className={className} draggable={false} />;
}
