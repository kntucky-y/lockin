"use client";

import { Timer } from "lucide-react";
import { useEffect, useEffectEvent, useId, useImperativeHandle, useRef, useState, type FormEvent, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { icon } from "@/components/ui/icon";
import { clock, currentSession, endSession, finished, LENGTHS, startSession, summary, type FocusSession, type Length } from "@/lib/focus-session";

const MINUTE = 60_000;

/** Beside the notes' title: how long, then start. */
export function LockInButton({ onStart, onClosed }: { onStart: (minutes: Length) => void; onClosed: () => void }) {
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // The browser would give it to the first one.
  useEffect(() => {
    if (open) form.current?.querySelector<HTMLElement>(":checked")?.focus();
  }, [open]);
  const titleId = useId();

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onStart(Number(new FormData(event.currentTarget).get("minutes")) as Length);
    setOpen(false);
  }

  return (
    <>
      <Button data-tour="lock-in" data-quiet="" variant="plain" className="-my-1.5 -mr-3 shrink-0" onClick={() => setOpen(true)}>
        <Timer {...icon} />
        Lock in
      </Button>
      <Dialog open={open} titleId={titleId} onClose={() => setOpen(false)} onClosed={onClosed}>
        {/* Made afresh each time, so it always starts on 25. */}
        {open && (
          <form ref={form} onSubmit={start} className="grid gap-4">
            <div>
              <h2 id={titleId} className="text-[22px] leading-snug font-semibold">
                Lock in
              </h2>
              <p className="mt-1 text-muted">Only your pages and notes stay until the time is up.</p>
            </div>
            <fieldset className="grid grid-cols-3 gap-2">
              <legend className="sr-only">How long</legend>
              {LENGTHS.map((minutes) => (
                <label
                  key={minutes}
                  className="relative grid cursor-pointer justify-items-center rounded-control border border-border py-2 transition-colors duration-200 hover:bg-text/7 has-checked:border-transparent has-checked:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-text"
                >
                  <input type="radio" name="minutes" value={minutes} defaultChecked={minutes === 25} className="sr-only" />
                  <span className="text-[22px] leading-snug font-semibold tabular-nums">{minutes}</span>{" "}
                  <span className="text-sm">minutes</span>
                </label>
              ))}
            </fieldset>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="quiet" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Start</Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}

export type LockInHandle = { start: (minutes: Length) => void; /** On Stop, once there is one. */ focus: () => void };

type LockInProps = {
  handle: Ref<LockInHandle>;
  owner: string;
  documentId: string;
  /** The pages that are Got it, and the notes that are explained. */
  got: number[];
  explained: string[];
  /** When it closes with nothing left to give focus back to. */
  onLost: () => void;
};

/** The time left, over the header, and the result at the end. Only in a browser, which is what keeps the session. */
export function LockIn({ handle, owner, documentId, got, explained, onLost }: LockInProps) {
  const [now, setNow] = useState(() => Date.now());
  const [session, setSession] = useState<FocusSession | null>(() => currentSession(owner, documentId, Date.now()));
  // Kept while the dialog fades out.
  const [result, setResult] = useState<{ title: string; words: string; minutes: Length } | null>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const stop = useRef<HTMLButtonElement>(null);

  function start(minutes: Length) {
    const from = Date.now();
    setNow(from);
    setSession({ documentId, minutes, endsAt: from + minutes * MINUTE, got, explained });
  }
  useImperativeHandle(handle, () => ({ start, focus: () => stop.current?.focus() }));

  // Kept for a reload, which runs no cleanup. Leaving the document does, and ends it.
  useEffect(() => {
    if (!session) return;
    startSession(owner, session);
    return () => endSession(owner);
  }, [owner, session]);

  function finish(title: string, at: number) {
    if (!session) return;
    const spent = Math.floor((at - (session.endsAt - session.minutes * MINUTE)) / MINUTE);
    setResult({ title, words: summary(spent, finished(session, got, explained)), minutes: session.minutes });
    setSession(null);
    setOpen(true);
  }

  // From the end time and not by counting, since a tab out of sight hardly ticks.
  const tick = useEffectEvent(() => {
    if (session && Date.now() >= session.endsAt) finish("Time is up", session.endsAt);
    else setNow(Date.now());
  });
  const running = session !== null;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);

  // Not a button: it can come up in the middle of a word, and the next Enter or Space would press it.
  useEffect(() => {
    if (open) title.current?.focus();
  }, [open]);

  return (
    <>
      {session && (
        <div data-locked="" className="fixed top-2 right-4 z-10 flex min-h-11 animate-arrive items-center gap-1 rounded-control border border-border bg-surface pl-3">
          <span role="timer" aria-label="Time left" className="min-w-[5ch] font-medium tabular-nums">
            {clock(session.endsAt - now)}
          </span>
          <Button ref={stop} variant="plain" className="min-[900px]:min-h-11" onClick={() => finish("Stopped early", Math.min(Date.now(), session.endsAt))}>
            Stop
          </Button>
        </div>
      )}
      <Dialog open={open} titleId={titleId} onClose={() => setOpen(false)} onClosed={() => document.activeElement === document.body && (stop.current ? stop.current.focus() : onLost())}>
        <div className="grid gap-4">
          <div>
            <h2 ref={title} id={titleId} tabIndex={-1} className="text-[22px] leading-snug font-semibold outline-none">
              {result?.title}
            </h2>
            <p className="mt-1">{result?.words}</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="quiet"
              onClick={() => {
                start(result!.minutes);
                setOpen(false);
              }}
            >
              Go again
            </Button>
            <Button onClick={() => setOpen(false)}>Done</Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
