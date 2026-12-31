import { motion } from "motion/react";
import type { MouseEvent, ReactNode } from "react";
import type { Category } from "./todo-categories";

/** Parts of the whole ring. A small category stays wide enough to see and to click. */
const GAP = 0.009;
const SMALLEST = 0.04;

interface Slice extends Category {
  start: number;
  share: number;
}

function slicesOf(categories: Category[]): Slice[] {
  const total = categories.reduce((sum, c) => sum + c.count, 0);
  const sizes = categories.map((c) => Math.max(c.count / total, SMALLEST));
  const all = sizes.reduce((sum, size) => sum + size, 0);
  let start = 0;
  return categories.map((category, i) => {
    const slice = { ...category, start, share: sizes[i] / all };
    start += slice.share;
    return slice;
  });
}

interface TodoRingProps {
  categories: Category[];
  open?: string;
  hovered?: string;
  onHover: (id: string | null) => void;
  /** null goes back to all categories. */
  onPick: (id: string | null) => void;
  /** In the middle. */
  children: ReactNode;
}

/**
 * The categories as slices of a ring. The open one grows until it is the whole ring.
 * The list under it has the same names, numbers and actions, so the drawing itself is only for the pointer.
 */
export function TodoRing({ categories, open, hovered, onHover, onPick, children }: TodoRingProps) {
  const slices = slicesOf(categories);
  const alone = slices.length === 1;

  /** By angle, so the gaps and the thin edge are easy to hit too. The hole in the middle is not a slice. */
  const sliceAt = ({ currentTarget, clientX, clientY }: MouseEvent<SVGSVGElement>) => {
    const box = currentTarget.getBoundingClientRect();
    const x = (clientX - box.left) / box.width - 0.5;
    const y = (clientY - box.top) / box.height - 0.5;
    const distance = Math.hypot(x, y);
    if (distance < 0.3 || distance > 0.5) return null;
    const turn = (Math.atan2(y, x) / (2 * Math.PI) + 1.25) % 1;
    return slices.find((s) => turn >= s.start && turn < s.start + s.share)?.id ?? null;
  };

  return (
    <div className="pie">
      <svg
        viewBox="0 0 100 100"
        aria-hidden
        data-pointed={hovered ? "" : undefined}
        onMouseMove={(event) => !open && onHover(sliceAt(event))}
        onMouseLeave={() => !open && onHover(null)}
        onClick={(event) => {
          const id = sliceAt(event);
          if (open) onPick(null);
          else if (id) onPick(id);
        }}
      >
        <g transform="rotate(-90 50 50)">
          {slices.map((slice) => {
            const isOpen = slice.id === open;
            const whole = isOpen || alone;
            return (
              <motion.circle
                key={slice.id}
                cx="50"
                cy="50"
                r="41"
                fill="none"
                stroke={slice.color}
                initial={{ pathLength: 0, pathOffset: slice.start, opacity: 0, strokeWidth: 13 }}
                animate={{
                  pathLength: whole ? 1 : slice.share - GAP,
                  pathOffset: whole ? 0 : slice.start + GAP / 2,
                  opacity: open && !isOpen ? 0 : hovered && slice.id !== hovered ? 0.35 : 1,
                  strokeWidth: slice.id === hovered ? 17 : 13,
                }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], opacity: { duration: 0.2 }, strokeWidth: { duration: 0.2 } }}
              />
            );
          })}
        </g>
      </svg>
      <div>{children}</div>
    </div>
  );
}
