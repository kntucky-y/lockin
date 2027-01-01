const parts = ["welcome", "library", "reading", "profile"] as const;
export type Part = (typeof parts)[number];

type Memory = { seen: readonly string[]; replay: boolean };

// Someone with this many study days knows their way around, even in a browser that has never seen them.
const KNOWS_DAYS = 3;
const keyFor = (owner: string) => `lockin-tour:${owner}`;

/** Null where the browser keeps nothing, which would otherwise show the tour on every visit. */
function recall(owner: string): Memory | null {
  let saved: string | null;
  try {
    saved = localStorage.getItem(keyFor(owner));
  } catch {
    return null;
  }
  try {
    const { seen, replay } = JSON.parse(saved ?? "{}") as Partial<Record<string, unknown>>;
    return { seen: Array.isArray(seen) ? seen.map(String) : [], replay: replay === true };
  } catch {
    return { seen: [], replay: false };
  }
}

function save(owner: string, memory: Memory) {
  try {
    localStorage.setItem(keyFor(owner), JSON.stringify(memory));
  } catch {
    // Nothing is shown where this can't be read back.
  }
}

export function isDue(owner: string, part: Part, studiedDays: number): boolean {
  const memory = recall(owner);
  return !!memory && !memory.seen.includes(part) && (memory.replay || studiedDays < KNOWS_DAYS);
}

export function finishPart(owner: string, part: Part) {
  const memory = recall(owner);
  if (memory) save(owner, { ...memory, seen: [...memory.seen, part] });
}

export const skipTour = (owner: string) => save(owner, { seen: parts, replay: false });
export const replay = (owner: string) => save(owner, { seen: [], replay: true });
