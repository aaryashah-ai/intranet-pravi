"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore, type RefObject } from "react";

const subscribeNever = () => () => {};

/** false while the server renders, true in the browser. Needed before using a portal. */
export const useIsClient = () =>
  useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

type Ref = RefObject<HTMLElement | null>;

interface AnchorOptions {
  minWidth: number;
  /** Match the width of the button it opens from. */
  matchAnchor?: boolean;
  /** Line up with the right edge of the button instead of the left. */
  alignEnd?: boolean;
}

/** Keeps a fixed pop-up next to the button that opened it and inside the window. */
export function useAnchoredPosition(
  open: boolean,
  anchor: Ref,
  panel: Ref,
  { minWidth, matchAnchor = false, alignEnd = false }: AnchorOptions,
  /** Position again when this changes, e.g. the number of rows. */
  size?: number,
) {
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!anchor.current || !panel.current) return;
      const box = anchor.current.getBoundingClientRect();
      const el = panel.current;
      if (matchAnchor) el.style.setProperty("width", `${Math.round(Math.max(box.width, minWidth))}px`);
      else el.style.setProperty("min-width", `${minWidth}px`);
      const height = el.offsetHeight;
      const below = window.innerHeight - box.bottom - 8;
      const top = below >= height || below >= box.top ? box.bottom + 6 : box.top - 6 - height;
      const left = alignEnd ? box.right - el.offsetWidth : box.left;
      el.style.setProperty("left", `${Math.round(Math.min(Math.max(8, left), window.innerWidth - el.offsetWidth - 8))}px`);
      el.style.setProperty("top", `${Math.round(Math.max(8, top))}px`);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchor, panel, minWidth, matchAnchor, alignEnd, size]);
}

/** Calls onOutside when the user presses anywhere outside the given elements. */
export function useOutsidePress(open: boolean, refs: Ref[], onOutside: () => void) {
  useEffect(() => {
    if (!open) return;
    const onPress = (event: PointerEvent) => {
      if (!refs.some((ref) => ref.current?.contains(event.target as Node))) onOutside();
    };
    document.addEventListener("pointerdown", onPress);
    return () => document.removeEventListener("pointerdown", onPress);
  });
}

/** Arrow-key movement between the items of an open menu. Returns true when it used the key. */
export function moveMenuFocus(event: React.KeyboardEvent<HTMLElement>) {
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[role^=menuitem]"));
  if (!items.length) return false;
  const at = items.indexOf(document.activeElement as HTMLElement);
  const target = {
    ArrowDown: (at + 1) % items.length,
    ArrowUp: (at - 1 + items.length) % items.length,
    Home: 0,
    End: items.length - 1,
  }[event.key];
  if (target === undefined) return false;
  event.preventDefault();
  items[target].focus();
  return true;
}
