type Size = { width: number; height: number };
type Point = { x: number; y: number };
type Target = Point & Size;

/** How far the ring stands off its target. */
export const RING = 4;
const LENGTH = 56;
// As far across as along, so the bend is 45 degrees.
const BEND = 32;
const EDGE = 12;

const within = (value: number, size: number, room: number) => Math.min(Math.max(value, EDGE), room - size - EDGE);

/** Where the tour's card goes, and the line to it from its target: straight off the edge, then one bend to a dot. */
export function place(target: Target | null, card: Size, screen: Size): Point & { line: string | null; dot: Point | null } {
  const middle = (screen.width - card.width) / 2;
  if (!target) return { x: middle, y: (screen.height - card.height) / 2, line: null, dot: null };

  const top = target.y - RING;
  const bottom = target.y + target.height + RING;
  const left = target.x - RING;
  const right = target.x + target.width + RING;
  const from = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
  // The bend leans towards the middle of the screen, where there is room.
  const across = from.x > screen.width / 2 ? -1 : 1;
  const along = from.y > screen.height / 2 ? -1 : 1;
  const to = { x: from.x + across * BEND, y: from.y + along * BEND };
  const x = within(across > 0 ? from.x : from.x - card.width, card.width, screen.width);
  const y = within(along > 0 ? from.y : from.y - card.height, card.height, screen.height);

  if (bottom + LENGTH + card.height + EDGE <= screen.height) {
    const end = bottom + LENGTH;
    return { x, y: end, line: `M${from.x} ${bottom}V${end - BEND}L${to.x} ${end}`, dot: { x: to.x, y: end } };
  }
  if (top - LENGTH - card.height >= EDGE) {
    const end = top - LENGTH;
    return { x, y: end - card.height, line: `M${from.x} ${top}V${end + BEND}L${to.x} ${end}`, dot: { x: to.x, y: end } };
  }
  if (right + LENGTH + card.width + EDGE <= screen.width) {
    const end = right + LENGTH;
    return { x: end, y, line: `M${right} ${from.y}H${end - BEND}L${end} ${to.y}`, dot: { x: end, y: to.y } };
  }
  if (left - LENGTH - card.width >= EDGE) {
    const end = left - LENGTH;
    return { x: end - card.width, y, line: `M${left} ${from.y}H${end + BEND}L${end} ${to.y}`, dot: { x: end, y: to.y } };
  }
  return { x: middle, y: screen.height - card.height - EDGE, line: null, dot: null };
}
