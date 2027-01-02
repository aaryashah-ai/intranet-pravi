import { useState, type KeyboardEvent, type PointerEvent } from "react";

const SAVED_AS = "pravi.assistant-size";
const NORMAL = { width: 480, height: 740 };
const SMALLEST = { width: 360, height: 440 };
/** Space that stays free around the panel. */
const MARGIN = 40;
const STEP = 24;

type Size = typeof NORMAL;
type Edge = "left" | "top" | "corner";

const fit = ({ width, height }: Size): Size => ({
  width: Math.round(Math.max(SMALLEST.width, Math.min(width, window.innerWidth - MARGIN))),
  height: Math.round(Math.max(SMALLEST.height, Math.min(height, window.innerHeight - MARGIN))),
});

function saved(): Size {
  try {
    const { width, height } = JSON.parse(window.localStorage.getItem(SAVED_AS) ?? "");
    return Number(width) && Number(height) ? { width, height } : NORMAL;
  } catch {
    return NORMAL;
  }
}

/** The size of the panel. Its bottom right corner stays where it is; the left edge, the top edge and the corner between them are dragged. */
export function useResize() {
  const [size, setSize] = useState(saved);
  const [dragging, setDragging] = useState<Edge | null>(null);
  const change = (next: Size) => {
    const fitted = fit(next);
    setSize(fitted);
    try {
      window.localStorage.setItem(SAVED_AS, JSON.stringify(fitted));
    } catch {
      // the browser blocks storage, so the size only lasts until the page is loaded again
    }
  };

  const edge = (name: Edge) => ({
    className: `edge ${name}`,
    title: "Drag to resize",
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(name);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!dragging) return;
      const box = event.currentTarget.parentElement!.getBoundingClientRect();
      change({
        width: name === "top" ? size.width : box.right - event.clientX,
        height: name === "left" ? size.height : box.bottom - event.clientY,
      });
    },
    onLostPointerCapture: () => setDragging(null),
    onDoubleClick: () => change(NORMAL),
  });
  /** The two edges also work with the arrow keys. */
  const line = (name: "left" | "top") => ({
    ...edge(name),
    role: "separator",
    tabIndex: 0,
    "aria-orientation": name === "left" ? ("vertical" as const) : ("horizontal" as const),
    "aria-label": name === "left" ? "Panel width" : "Panel height",
    "aria-valuenow": name === "left" ? size.width : size.height,
    onKeyDown: (event: KeyboardEvent) => {
      const by = { ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] }[event.key];
      if (!by || !by[name === "left" ? 0 : 1]) return;
      event.preventDefault();
      change({ width: size.width + by[0], height: size.height + by[1] });
    },
  });
  return { size, dragging, edge, line };
}
