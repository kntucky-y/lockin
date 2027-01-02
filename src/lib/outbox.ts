import { localToday } from "@/lib/dates";
import type { Change } from "@/lib/schemas";

export type SendResult = "ok" | "retry" | "refused" | "signed-out";
export type SaveStatus = { kind: "saved" | "saving" | "retrying" | "signed-out"; refused: number };
export type Outbox = ReturnType<typeof createOutbox>;

type Entry = { key: string; raw: string; change: Change; refused: boolean };

const RETRY_MS = [2000, 5000, 15_000];

export async function sendChange(owner: string, change: Change): Promise<SendResult> {
  try {
    const { status } = await fetch("/api/changes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      // Read now, not when queued, so an old change isn't refused for its date.
      body: JSON.stringify({ owner, change, today: localToday() }),
      signal: AbortSignal.timeout(10_000),
    });
    if (status === 204) return "ok";
    if (status === 401) return "signed-out";
    return status === 400 || status === 403 || status === 409 ? "refused" : "retry";
  } catch {
    return "retry";
  }
}

const documentOf = (change: Change) => (change.type === "saveNote" ? change.note.documentId : change.documentId);

function targetOf(change: Change) {
  if (change.type === "markPage") return `page:${change.documentId}:${change.page}`;
  if (change.type === "saveSummary") return `summary:${change.documentId}:${change.page}`;
  return `note:${change.type === "saveNote" ? change.note.id : change.id}`;
}

function parse(key: string, raw: string): Entry | null {
  try {
    const { change, refused } = JSON.parse(raw);
    const strings =
      change.type === "saveNote"
        ? [change.note.id, change.note.documentId]
        : change.type === "deleteNote"
          ? [change.id, change.documentId]
          : (change.type === "markPage" || (change.type === "saveSummary" && typeof change.body === "string")) && typeof change.page === "number"
            ? [change.documentId]
            : [null];
    return strings.every((value) => typeof value === "string") ? { key, raw, change, refused: refused === true } : null;
  } catch {
    return null;
  }
}

// Whether closing the tab would lose something. A key that storage also holds only has its refused mark in memory.
export function unstored(storage: Storage, memory: Map<string, string>): boolean {
  return [...memory.keys()].some((key) => {
    try {
      return storage.getItem(key) === null;
    } catch {
      return true;
    }
  });
}

// For a page whose person isn't the one being sent for: queued as theirs, and left for their own outbox.
export function queueFor({ userId, storage, memory }: { userId: string; storage: Storage; memory: Map<string, string> }, change: Change) {
  const outbox = createOutbox({ userId, storage, memory, send: async () => "retry", onStatus: () => {} });
  // Stopped in the same step, so nothing already queued is sent from here either.
  outbox.stop();
  outbox.push(change);
}

export function createOutbox({
  userId,
  storage,
  send,
  onStatus,
  memory = new Map(),
}: {
  userId: string;
  storage: Storage;
  send: (change: Change) => Promise<SendResult>;
  onStatus: (status: SaveStatus) => void;
  /** Holds only what storage refused to take. Pass the same one again to pick those changes up. */
  memory?: Map<string, string>;
}) {
  const prefix = `lockin:${userId}:`;
  // Entries that are done with but that storage wouldn't delete.
  const unremovable = new Set<string>();
  let running: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  // Something asked for a send while one was already out.
  let asked = false;
  let signedOut = false;
  let stopped = false;

  function read(key: string) {
    try {
      return memory.get(key) ?? storage.getItem(key);
    } catch {
      return null;
    }
  }

  // Read fresh every time, because other tabs write here too.
  function entries(): Entry[] {
    const keys = new Set(memory.keys());
    try {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix) && /^\d{15}-[a-z0-9]*$/.test(key.slice(prefix.length))) keys.add(key);
      }
    } catch {
      // Blocked storage: memory is all there is.
    }
    for (const key of unremovable) keys.delete(key);
    return [...keys].sort().flatMap((key) => {
      const raw = read(key);
      return (raw && parse(key, raw)) || [];
    });
  }

  // Returns false when the change is only held in memory.
  function write(key: string, raw: string) {
    try {
      storage.setItem(key, raw);
      memory.delete(key);
      return true;
    } catch {
      memory.set(key, raw);
      return false;
    }
  }

  function remove(key: string) {
    memory.delete(key);
    try {
      storage.removeItem(key);
    } catch {
      unremovable.add(key);
    }
  }

  function report() {
    const all = entries();
    const refused = all.filter((entry) => entry.refused).length;
    const waiting = all.length - refused;
    // With nothing left, as when another tab has sent it all, no earlier failure still holds.
    if (!waiting) {
      failures = 0;
      signedOut = false;
    }
    const kind = signedOut ? "signed-out" : failures ? "retrying" : waiting ? "saving" : "saved";
    onStatus({ kind, refused });
  }

  function schedule(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(() => void drain(), ms);
  }

  async function sendAll() {
    while (!stopped) {
      asked = false;
      const next = entries().find((entry) => !entry.refused);
      if (!next) return;
      const result = await send(next.change).catch((): SendResult => "retry");
      if (stopped) return;
      signedOut = result === "signed-out";
      if (signedOut) {
        asked = false;
        return clearTimeout(timer);
      }
      if (result === "retry") {
        if (asked) continue;
        const wait = RETRY_MS[failures++];
        if (wait) schedule(wait);
        return;
      }
      failures = 0;
      // A newer change may have replaced it, or clear() removed it, while it was being sent.
      const unchanged = read(next.key) === next.raw;
      if (result === "refused") {
        if (unchanged) write(next.key, JSON.stringify({ change: next.change, refused: true }));
      } else {
        const target = targetOf(next.change);
        for (const entry of entries()) {
          if (entry.key < next.key && targetOf(entry.change) === target) remove(entry.key);
        }
        if (unchanged) remove(next.key);
      }
      report();
    }
  }

  function drain(): Promise<void> {
    clearTimeout(timer);
    if (running) asked = true;
    const run = async () => {
      try {
        // Checked again in the same step that clears `running`, so a late request isn't lost.
        do {
          await sendAll();
        } while (asked && !stopped);
      } finally {
        running = undefined;
        if (!stopped) report();
      }
    };
    const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
    running ??= (locks ? locks.request("lockin-send", run) : Promise.resolve().then(run)).catch(() => {
      running = undefined;
      if (stopped) return;
      // With nothing to send, trying again would only rescan storage for ever.
      if (!entries().some((entry) => !entry.refused)) return report();
      const wait = RETRY_MS[failures++];
      if (wait) schedule(wait);
      report();
    });
    return running;
  }

  // Signed out stops automatic sending; only flush() asks again.
  function retryNow() {
    if (!signedOut) void drain();
  }
  const onShown = () => {
    if (document.visibilityState === "visible") retryNow();
  };
  if (typeof window !== "undefined") window.addEventListener("online", retryNow);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onShown);
  if (entries().some((entry) => !entry.refused)) void drain();
  // A refused change starts no send, but still has to be shown.
  report();

  return {
    push(change: Change, delayMs = 0) {
      const all = entries();
      // Another tab may have sent the queue since the last report, so ask again.
      if (!all.some((entry) => !entry.refused)) signedOut = false;
      const target = targetOf(change);
      const older = all.filter((entry) => targetOf(entry.change) === target);
      // An undo that hasn't been sent yet must not lose its step and due date to a later edit.
      const last = older.at(-1)?.change;
      if (change.type === "saveNote" && !change.restore && last?.type === "saveNote" && last.restore) {
        change = { ...change, restore: last.restore };
      }
      // Always after every existing entry, even within one millisecond or with a clock set back.
      const newest = Number(all.at(-1)?.key.slice(prefix.length, prefix.length + 15) ?? 0);
      const sequence = String(Math.max(Date.now(), newest + 1)).padStart(15, "0");
      const written = write(`${prefix}${sequence}-${Math.random().toString(36).slice(2, 10)}`, JSON.stringify({ change }));
      for (const entry of older) {
        // A stored copy stays until the newer one is safely stored too.
        if (written) remove(entry.key);
        else memory.delete(entry.key);
      }
      report();
      if (stopped || signedOut) return;
      if (delayMs > 0) schedule(delayMs);
      else void drain();
    },
    pending(documentId?: string): Change[] {
      return entries()
        .filter((entry) => !entry.refused && (documentId === undefined || documentOf(entry.change) === documentId))
        .map((entry) => entry.change);
    },
    refused(): Change[] {
      return entries()
        .filter((entry) => entry.refused)
        .map((entry) => entry.change);
    },
    flush: drain,
    // Each entry's own key, so a later change to the same note is never taken for one already seen.
    keys: () => entries().map((entry) => entry.key),
    drop(keys: string[]) {
      for (const key of keys) remove(key);
      report();
    },
    held: () => unstored(storage, memory),
    // Only these, so a change refused since they were read stays on screen.
    dismiss(changes: Change[]) {
      const gone = new Set(changes.map((change) => JSON.stringify(change)));
      for (const entry of entries()) {
        if (entry.refused && gone.has(JSON.stringify(entry.change))) remove(entry.key);
      }
      report();
    },
    dropDocument(documentId: string) {
      for (const entry of entries()) {
        if (documentOf(entry.change) === documentId) remove(entry.key);
      }
      report();
    },
    clear() {
      for (const entry of entries()) remove(entry.key);
      report();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      if (typeof window !== "undefined") window.removeEventListener("online", retryNow);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onShown);
    },
  };
}
