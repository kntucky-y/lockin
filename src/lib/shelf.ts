// How far a throw carries on, in milliseconds of its speed.
const CARRY_MS = 160;

/** The notebook in the middle once the shelf has scrolled this far. */
export function nearest(scrollLeft: number, slot: number, count: number): number {
  if (!slot) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(scrollLeft / slot)));
}

/** Where a drag lands, from its speed in pixels a millisecond. */
export const thrown = (scrollLeft: number, speed: number, slot: number, count: number): number => nearest(scrollLeft - speed * CARRY_MS, slot, count);

/** How a notebook stands, from how many places it is off the middle. Its neighbours turn towards it, and the rest stand closer together. */
export function pose(distance: number, slot: number): { x: number; turn: number; scale: number; layer: number } {
  const near = Math.max(-1, Math.min(1, distance));
  return {
    x: near * 10 - (distance - near) * slot * 0.3,
    turn: 0 - near * 34,
    scale: 1.14 - 0.14 * Math.abs(near),
    layer: 200 - Math.round(Math.abs(distance) * 10),
  };
}
