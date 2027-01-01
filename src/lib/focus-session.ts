export const LENGTHS = [15, 25, 50] as const;
export type Length = (typeof LENGTHS)[number];

/** got and explained are what was done already at the start, so that only what is new counts. */
export type FocusSession = { documentId: string; minutes: Length; endsAt: number; got: number[]; explained: string[] };

const keyFor = (owner: string) => `lockin-focus:${owner}`;

export function startSession(owner: string, session: FocusSession): void {
  try {
    localStorage.setItem(keyFor(owner), JSON.stringify(session));
  } catch {
    // It still runs here. Only a reload would end it.
  }
}

export function endSession(owner: string): void {
  try {
    localStorage.removeItem(keyFor(owner));
  } catch {
    // Nothing was kept, either.
  }
}

// It may have been written by an older version of Lockin, or changed by hand.
const isSession = (value: Partial<Record<keyof FocusSession, unknown>> | null): value is FocusSession =>
  typeof value?.documentId === "string" && LENGTHS.some((each) => each === value.minutes) && typeof value.endsAt === "number" && Array.isArray(value.got) && Array.isArray(value.explained);

/** What a reload goes on with. */
export function currentSession(owner: string, documentId: string, now: number): FocusSession | null {
  try {
    const session = JSON.parse(localStorage.getItem(keyFor(owner)) ?? "null");
    if (!isSession(session) || session.documentId !== documentId) return null;
    if (now < session.endsAt) return session;
    endSession(owner);
  } catch {
    // Nothing that can be read.
  }
  return null;
}

/** Rounded up, so it reaches 0:00 as the time runs out. */
export function clock(msLeft: number): string {
  const seconds = Math.max(0, Math.ceil(msLeft / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export const finished = (session: FocusSession, got: number[], explained: string[]) => ({
  pages: got.filter((page) => !session.got.includes(page)).length,
  notes: explained.filter((id) => !session.explained.includes(id)).length,
});

const some = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

export function summary(minutes: number, { pages, notes }: { pages: number; notes: number }): string {
  const done = [pages && `${some(pages, "page")} got it`, notes && `${some(notes, "note")} explained`].filter(Boolean).join(", ");
  return `${minutes ? some(minutes, "minute") : "Less than a minute"}. ${done || "No pages marked this time"}.`;
}
