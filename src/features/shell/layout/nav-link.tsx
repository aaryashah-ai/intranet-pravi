import Link from "next/link";
import type { NavItem } from "@/shared/lib/navigation";

/** Link in the top bar or the phone tab bar. */
export function NavLink({ item, current, showIcon = false }: { item: NavItem; current: boolean; showIcon?: boolean }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} aria-current={current ? "page" : undefined}>
      {showIcon ? <Icon className="size-4 shrink-0" strokeWidth={1.8} /> : null}
      {showIcon && item.short ? <span aria-label={item.label}>{item.short}</span> : <span>{item.label}</span>}
    </Link>
  );
}
