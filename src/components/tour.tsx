"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { finishPart, isDue, skipTour, type Part } from "@/lib/tour";
import { place, RING } from "@/lib/tour-line";

// Long enough apart that anything still moving is seen to move.
const SETTLE_MS = 200;

/** The first target on the screen is the one pointed at: a phone hides some things behind a tab. */
type Step = { title: string; text: string; targets?: string[]; /** Ends the part by pressing the target. */ press?: string };

const steps: Record<Part, Step[]> = {
  welcome: [
    {
      title: "Welcome to Lockin",
      text: "Read your PDFs here, highlight what matters and write what you understood. It starts with one of your classes.",
      targets: ['[data-tour="new-subject"]'],
      press: "Add a subject",
    },
  ],
  library: [
    { title: "Your subjects", text: "One for each class, in a color you choose. Give it an exam date and it counts down the days.", targets: ['nav[aria-label="Subjects"]'] },
    { title: "Pick up where you stopped", text: "Your last page waits here. With an exam date, it also shares out the pages you have left, so you know how many to read today.", targets: ['[data-tour="today"]'] },
    { title: "Bring in a PDF", text: "Choose a file, or drop one anywhere on this screen. Its row then shows the pages you have marked, and it opens where you stopped reading.", targets: ['[data-tour="import"]'] },
    { title: "No PDF? Start a class note", text: "Type keywords while you listen, then explain them when you have time.", targets: ['[data-tour="class-note"]'] },
    { title: "Change things later", text: "Edit or delete a subject here. Every document has the same button, to rename it, move it or delete it.", targets: ['button[aria-label^="Options for"]'] },
    { title: "Find any note", text: "Search everything you have written. A result opens the note beside its page.", targets: ['input[type="search"]'] },
    { title: "Light or dark", text: "Lockin follows your device until you choose one here.", targets: ['button[aria-label^="Switch to"]'] },
  ],
  reading: [
    {
      title: "Highlight what matters",
      text: "Select some text, then pick yellow, blue or pink. Explain highlights it too, and takes you straight to writing what it means.",
      // A scanned page has no text to point at.
      targets: ['[data-current] .textLayer span[role="presentation"]', "[data-current] canvas"],
    },
    {
      title: "Look up a word",
      text: "Select a single word and its dictionary meaning appears. Use this puts that meaning in your note.",
      targets: ['[data-current] .textLayer span[role="presentation"]', "[data-current] canvas"],
    },
    { title: "Mark every page", text: "Under each page, press Got it or Look again, and once more to clear it. On a keyboard, G and L do the same. These bars fill in as you go, and pressing one takes you to its page.", targets: ['[data-tour="strip"]'] },
    { title: "Zoom in and out", text: "Press the percentage to fit the page to the width again.", targets: ['[role="group"][aria-label="Zoom"]'] },
    { title: "Box a diagram", text: "Press Box, then drag over a figure to keep it as a note. This works on scanned pages too.", targets: ['[data-tour="box"]'] },
    { title: "Your notes", text: "Every highlight lands here. Press one to see it in the PDF. You can change its color, words and meaning, or delete it and undo that. Esc takes you back to the page.", targets: ['section[aria-label="Notes"]', '[data-tour="notes-tab"]'] },
    { title: "Sum up each page", text: "Write what the page says in your own words. The field follows the page you are reading, and search finds what you wrote.", targets: ['[data-tour="summary"]', '[data-tour="notes-tab"]'] },
    {
      title: "Test yourself",
      text: "Once you have written some meanings, Hide meanings covers them. Say each one to yourself, then press it to check.",
      targets: ['[data-tour="hide"]', 'section[aria-label="Notes"]', '[data-tour="notes-tab"]'],
    },
    { title: "Take it on paper", text: "A study sheet puts your summaries, highlights and diagrams on one page, ready to print or save as a PDF.", targets: ['[data-tour="sheet"]', '[data-tour="notes-tab"]'] },
    { title: "Lock in for a while", text: "Choose 15, 25 or 50 minutes, and only your pages and notes stay. At the end it says what you finished.", targets: ['[data-tour="lock-in"]', '[data-tour="notes-tab"]'] },
    { title: "Keywords from class", text: "Type a keyword and press Enter. Explain it now, or come back to it.", targets: ['[data-tour="keyword"]', '[data-tour="notes-tab"]'] },
  ],
  profile: [
    { title: "A flame for every day", text: "It lights on each day you save a note or mark a page. The small flames are your last 12 weeks.", targets: ['section[aria-label="Streak"]'] },
    { title: "How far you are", text: "The notes you have explained, the pages you have got, and the ones to look at again.", targets: ['[data-tour="totals"]'] },
    { title: "Everything saves by itself", text: "Keep typing, even when the connection drops. Lockin says Saved when your work is safe." },
    { title: "Signing out", text: "If something isn't saved yet, Lockin asks you first.", targets: ["header form button"] },
    { title: "See this again", text: "This shows you around from the start, whenever you like.", targets: ['[data-tour="replay"]'] },
  ],
};

function find({ targets = [] }: Step): HTMLElement | undefined {
  return targets.map((selector) => document.querySelector<HTMLElement>(selector)).find((element) => element?.checkVisibility({ visibilityProperty: true })) ?? undefined;
}

/** Shows one part of the walkthrough to someone who hasn't seen it, once its first target is on the screen. */
export function Tour({ owner, part, days }: { owner: string; part: Part; days: number }) {
  const [at, setAt] = useState<number | null>(null);
  const [spot, setSpot] = useState<{ ring: DOMRect | null } & ReturnType<typeof place>>();
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isDue(owner, part, days)) return;
    let last = "";
    const timer = setInterval(() => {
      // Never over another dialog, or in the middle of someone's typing.
      if (document.querySelector("dialog[open]") || document.activeElement?.matches("input, textarea")) return;
      const now = JSON.stringify(find(steps[part][0]!)?.getBoundingClientRect());
      if (now && now === last) {
        clearInterval(timer);
        setAt(0);
      }
      last = now;
    }, SETTLE_MS);
    return () => clearInterval(timer);
  }, [owner, part, days]);

  useLayoutEffect(() => {
    if (at === null) return;
    const target = find(steps[part][at]!);
    const measure = () => {
      if (!card.current) return;
      const ring = target?.getBoundingClientRect() ?? null;
      const { offsetWidth: width, offsetHeight: height } = card.current;
      setSpot({ ring, ...place(ring, { width, height }, { width: document.documentElement.clientWidth, height: innerHeight }) });
    };
    if (!dialog.current?.open) dialog.current?.showModal();
    target?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    measure();
    // Also after Back leaves with the first step, which would lose the focus it had.
    next.current?.focus();
    addEventListener("resize", measure);
    addEventListener("scroll", measure, true);
    return () => {
      removeEventListener("resize", measure);
      removeEventListener("scroll", measure, true);
    };
  }, [at, part]);

  if (at === null) return null;
  const all = steps[part];
  const step = all[at]!;

  function forward() {
    if (at! < all.length - 1) return setAt(at! + 1);
    finishPart(owner, part);
    dialog.current?.close();
    if (step.press) find(step)?.click();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="tour-title"
      // Escape closes it natively.
      onCancel={() => skipTour(owner)}
      className="tour fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent text-text opacity-0 transition-[opacity,display,overlay] transition-discrete duration-200 ease-soft backdrop:bg-transparent open:opacity-100 starting:open:opacity-0"
    >
      {/* The shadow is a veil over all but the target, since nothing under it can be pressed for now. */}
      <div
        aria-hidden="true"
        className="absolute rounded-control shadow-[0_0_0_200vmax_color-mix(in_srgb,var(--bg)_60%,transparent)]"
        style={spot?.ring ? { left: spot.ring.x - RING, top: spot.ring.y - RING, width: spot.ring.width + 2 * RING, height: spot.ring.height + 2 * RING } : undefined}
      >
        {spot?.ring && <div key={at} className="size-full animate-arrive rounded-control outline-2 outline-fill" />}
      </div>
      <div ref={card} data-card className="absolute w-80 max-w-[calc(100%-24px)]" style={{ left: spot?.x, top: spot?.y }}>
        <div key={at} className="animate-row rounded-card border border-border bg-surface p-4 [animation-delay:200ms]">
          <h2 id="tour-title" className="text-[17px] leading-snug font-semibold">
            {step.title}
          </h2>
          <p id="tour-text" className="mt-1 text-muted">
            {step.text}
          </p>
          <div className="mt-4 flex items-center gap-2">
            {all.length > 1 && (
              <span className="text-sm text-muted tabular-nums">
                {at + 1} of {all.length}
              </span>
            )}
            <Button
              variant="plain"
              className="ml-auto text-muted"
              onClick={() => {
                skipTour(owner);
                dialog.current?.close();
              }}
            >
              Skip
            </Button>
            {at > 0 && (
              <Button variant="quiet" onClick={() => setAt(at - 1)}>
                Back
              </Button>
            )}
            {/* Focus comes here at each step, so this is what a screen reader reads the step from. */}
            <Button ref={next} aria-describedby="tour-title tour-text" onClick={forward}>
              {step.press ?? (at < all.length - 1 ? "Next" : "Done")}
            </Button>
          </div>
        </div>
      </div>
      {spot?.line && spot.dot && (
        <svg key={`line-${at}`} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full text-fill">
          <path d={spot.line} pathLength={1} fill="none" stroke="currentColor" strokeWidth={1.5} className="animate-draw [stroke-dasharray:1]" />
          <circle cx={spot.dot.x} cy={spot.dot.y} r={3.5} fill="currentColor" className="animate-arrive [animation-delay:360ms]" />
        </svg>
      )}
    </dialog>
  );
}
