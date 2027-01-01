/** Lines of dots in place of a page that isn't drawn yet, which then settle into it. Place it over the page. */
export function Dots({ waiting, already = false }: { waiting: boolean; /** Whether they take over from dots on the screen before. */ already?: boolean }) {
  return <div aria-hidden="true" data-waiting={waiting} data-already={already} className="dots motion-reduce:hidden" />;
}
