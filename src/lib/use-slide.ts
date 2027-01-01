import { useLayoutEffect, useRef, type RefObject } from "react";

// Rows that stayed slide from where they were: into a gap once it has faded, or down for a new one.
export function useSlide(list: RefObject<HTMLUListElement | null>) {
  const tops = useRef(new Map<HTMLElement, number>());
  useLayoutEffect(() => {
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const added = rows.length - tops.current.size;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map(rows.map((row) => [row, row.offsetTop]));
    for (const [row, top] of next) {
      const was = tops.current.get(row);
      // With no row added or gone, it moved because one above grew, as a meaning does while it is typed.
      if (still || !added || was === undefined || was === top) continue;
      row.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], {
        duration: 250,
        delay: added < 0 ? 150 : 0,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      });
    }
    tops.current = next;
  });
}
