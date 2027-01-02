"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { localToday } from "@/lib/dates";
import { createOutbox, queueFor, sendChange, unstored, type Outbox, type SaveStatus } from "@/lib/outbox";
import type { Change } from "@/lib/schemas";

// Blocked storage throws on being read at all. One that refuses writes keeps the outbox's changes in memory.
function storage(): Storage {
  try {
    return window.localStorage;
  } catch {
    const refuse = (): never => {
      throw new Error("Storage is blocked");
    };
    return { length: 0, key: () => null, getItem: () => null, setItem: refuse, removeItem: () => {}, clear: () => {} };
  }
}

// Outside React, so a change storage refused outlives the outbox and the layout until its owner is back.
// Keyed by owner, and an outbox is only ever handed its own.
const kept = new Map<string, Map<string, string>>();

function keptFor(owner: string) {
  const memory = kept.get(owner) ?? new Map<string, string>();
  kept.set(owner, memory);
  return memory;
}

// Registered once for the tab, so it still asks on the sign-in page.
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (event) => {
    if ([...kept.values()].some((memory) => unstored(storage(), memory))) event.preventDefault();
  });
}

export function problemOf({ kind, refused }: SaveStatus): string {
  if (kind === "signed-out") return "Signed out. Sign in to save";
  if (refused) return `${refused} ${refused === 1 ? "change" : "changes"} couldn't be saved`;
  return kind === "retrying" ? "Not saved yet. Retrying" : "";
}

// As the server counts it: an undo, a cleared mark or a cleared summary isn't new work.
function isStudy(change: Change) {
  if (change.type === "saveNote") return !change.restore;
  if (change.type === "saveSummary") return change.body.trim() !== "";
  return change.type === "markPage" && change.state !== null;
}

type Autosave = {
  /** `owner` is the person whose page made the change, which need not be who the tab is on now. */
  push: (owner: string, change: Change, delayMs?: number) => void;
  status: SaveStatus;
  // Nothing is shown until something has waited to be saved.
  waited: boolean;
  /** The day something was last saved from this tab, which the page's own list of days may not have yet. */
  studied: string | null;
  /** Null until a page has said whose data it shows. */
  outbox: Outbox | null;
  /** Gives refused changes up. */
  dismiss: (changes: Change[]) => void;
  claim: (owner: string) => void;
};

const Context = createContext<Autosave | null>(null);

const IDLE: SaveStatus = { kind: "saved", refused: 0 };

export function AutosaveProvider({ children }: { children: ReactNode }) {
  const current = useRef<{ owner: string; outbox: Outbox } | null>(null);
  const [outbox, setOutbox] = useState<Outbox | null>(null);
  const [status, setStatus] = useState(IDLE);
  const [waited, setWaited] = useState(false);
  const [studied, setStudied] = useState<string | null>(null);
  // What screen readers hear: each problem, and the recovery from it.
  const [said, setSaid] = useState("");

  const claim = useCallback((owner: string) => {
    if (current.current?.owner === owner) {
      // The server has just shown this person their page, so they are signed in again.
      void current.current.outbox.flush();
      return;
    }
    current.current?.outbox.stop();
    setWaited(false);
    setStudied(null);
    setSaid("");
    setStatus(IDLE);
    const next = createOutbox({
      userId: owner,
      storage: storage(),
      memory: keptFor(owner),
      async send(change) {
        const result = await sendChange(owner, change);
        // The answer can come after the tab has moved to someone else.
        if (result === "ok" && isStudy(change) && current.current?.owner === owner) setStudied(localToday());
        return result;
      },
      onStatus(status) {
        setStatus(status);
        if (status.kind !== "saved" || status.refused) setWaited(true);
        const problem = problemOf(status);
        setSaid((said) => problem || (status.kind === "saved" && said ? "Saved" : said));
      },
    });
    current.current = { owner, outbox: next };
    setOutbox(next);
  }, []);

  // A layout effect, so that in Strict Mode this runs before a page's own claim, not after it.
  useLayoutEffect(
    () => () => {
      current.current?.outbox.stop();
      current.current = null;
    },
    [],
  );

  // Pages Next kept, or read while a change was still on its way, don't have it. So the next screen asks again,
  // once it is saved: with no connection, asking would swap the app for the browser's offline page.
  const router = useRouter();
  const pathname = usePathname();
  const wroteOn = useRef<string | null>(null);
  useEffect(() => {
    if (wroteOn.current === null || wroteOn.current === pathname || status.kind !== "saved" || !navigator.onLine) return;
    wroteOn.current = null;
    router.refresh();
  }, [pathname, status, router]);

  const push = useCallback((owner: string, change: Change, delayMs?: number) => {
    wroteOn.current = window.location.pathname;
    // A delayed save can run after the tab has moved to someone else, or after this screen has gone.
    if (current.current?.owner === owner) current.current.outbox.push(change, delayMs);
    else queueFor({ userId: owner, storage: storage(), memory: keptFor(owner) }, change);
  }, []);

  const dismiss = useCallback((changes: Change[]) => {
    // Back to saying nothing first, or what is left would read as "Saved" for a change that never was.
    setWaited(false);
    setSaid("");
    current.current?.outbox.dismiss(changes);
  }, []);

  const value = useMemo(
    () => ({ push, status, waited, studied, outbox, dismiss, claim }),
    [push, status, waited, studied, outbox, dismiss, claim],
  );

  return (
    <Context value={value}>
      {children}
      <p role="status" className="sr-only">
        {said}
      </p>
    </Context>
  );
}

export function useAutosave(): Autosave {
  const value = useContext(Context);
  if (!value) throw new Error("useAutosave needs AutosaveProvider.");
  return value;
}
