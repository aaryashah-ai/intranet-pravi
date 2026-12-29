import { cn } from "@/shared/lib/cn";
import { initials, toneOf } from "@/shared/lib/format";

interface AvatarProps {
  name: string;
  size?: number;
  className?: string;
}

/** A person's initials, coloured by role. */
export function Avatar({ name, size = 32, className }: AvatarProps) {
  return (
    <span
      aria-hidden
      data-tone={toneOf(name)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      className={cn("pv-initials", className)}
    >
      {initials(name)}
    </span>
  );
}
