"use client";

import { User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, ViewTransition } from "react";
import { Count } from "@/components/count";
import { Flame } from "@/components/flame";
import { icon } from "@/components/ui/icon";
import { block, line } from "@/components/ui/waiting";
import { cn } from "@/lib/cn";
import { signInMark } from "@/lib/sign-in-mark";
import { dayNumber, initial, streak } from "@/lib/streak";
import { useAutosave } from "@/lib/use-autosave";
import { useToday } from "@/lib/use-today";

const unit = (days: number) => (days === 1 ? "day" : "days");
const WEEKS = 12;

// What the last screen showed, so a loading screen can carry the same flame and initial across.
const seen: { days?: string[]; name?: string } = {};
// Once anyone has been at the sign-in page since this tab loaded, what it saw may be someone else's.
const opened = signInMark();
const recall = (): typeof seen => (opened !== null && signInMark() === opened ? seen : {});

function useSeen(days?: string[], name?: string) {
  useEffect(() => {
    if (days) seen.days = days;
    if (name !== undefined) seen.name = name;
  }, [days, name]);
  const past = recall();
  return { days: days ?? past.days, name: name ?? past.name };
}

// The flame and the initial move between the top bar and the profile.
const travel = { screen: "travel", default: "none" };

export function Initial({ name, large = false }: { name?: string; large?: boolean }) {
  const shown = name ?? recall().name;
  return (
    <ViewTransition name="profile-initial" share={travel} default="none">
      <span
        aria-hidden="true"
        className={cn(
          "grid shrink-0 place-items-center rounded-full font-medium",
          large ? "size-10" : "size-7 text-sm",
          shown === undefined && large ? "waiting bg-border" : "bg-accent",
        )}
      >
        {shown !== undefined && (initial(shown) || <User {...icon} size={large ? 18 : 16} />)}
      </span>
    </ViewTransition>
  );
}

// The top bar's way to the profile. The loading screen has no days or name, and takes the same space.
export function StreakLink({ days, name }: { days?: string[]; name?: string }) {
  const today = useToday();
  const { studied } = useAutosave();
  const seenDays = useSeen(days, name).days;
  // The day's first saved note counts at once, without asking the server again.
  const known = seenDays && studied ? [...seenDays, studied] : seenDays;
  const current = known && today ? streak(known, today).current : null;
  // A page loaded from the server learns the date after it appears, so it lights then.
  const [loaded] = useState(today === null);
  return (
    <Link
      href="/profile"
      transitionTypes={["screen"]}
      aria-label={current === null ? "Profile" : `Profile, ${current} day streak`}
      className="flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface py-1 pr-1.5 pl-3 transition duration-200 ease-soft hover:-translate-y-px hover:shadow-lift active:translate-y-0 active:scale-[0.98] min-[900px]:min-h-9"
    >
      {/* The key: learning the date isn't a flame turning lit. */}
      <ViewTransition name="streak-flame" share={travel} default="none">
        <Flame key={today ?? ""} lit={!!today && !!known?.includes(today)} size={18} delay={today && loaded ? 0 : undefined} />
      </ViewTransition>
      {/* Wide enough for three digits, so nothing shifts when the number arrives. */}
      <span className="min-w-[3ch] text-center font-medium tabular-nums">{current}</span>
      <Initial name={name} />
    </Link>
  );
}

// Without days it is the loading screen, in the same layout.
export function StreakCard({ days }: { days?: string[] }) {
  const today = useToday();
  const run = days && today ? streak(days, today) : null;
  const now = today ? dayNumber(today) : 0;
  // Day 0 was a Thursday, so this counts back to Monday.
  const start = now - ((now + 3) % 7) - (WEEKS - 1) * 7;
  const { days: known } = useSeen(days);
  const studied = new Set(days?.map(dayNumber));
  const cells = Array.from({ length: WEEKS * 7 }, (_, index) => {
    const day = start + index;
    return !run || day > now ? null : studied.has(day);
  });

  const [loaded] = useState(today === null);
  let order = 0;
  // 16 ms apart, closer when many are lit, so the last one is done within 1.5 s.
  const step = Math.min(16, 1040 / Math.max(1, cells.filter(Boolean).length - 1));

  return (
    <div className="flex flex-col gap-6 min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between">
      <div className="flex items-start gap-3">
        <span className="mt-1 flex">
          <ViewTransition name="streak-flame" share={travel} default="none">
            <Flame key={today ?? ""} lit={!!today && !!known?.includes(today)} size={28} delay={today && loaded ? 0 : undefined} />
          </ViewTransition>
        </span>
        {known?.length === 0 ? (
          <div>
            <p className="text-[22px] leading-snug font-semibold">No streak yet</p>
            <p className="max-w-[28ch] text-balance text-muted">Save a note or mark a page to start one.</p>
          </div>
        ) : (
          // Blank until the date is known, and already the height it will be.
          <div>
            <p className="min-h-[1lh] text-[28px] leading-tight font-semibold tracking-tight">
              {run ? (
                <span className="block animate-arrive">
                  <Count value={run.current} /> {unit(run.current)}
                </span>
              ) : (
                !days && <span className={`${line} w-28`} />
              )}
            </p>
            <p className="min-h-[1lh] text-muted">
              {run ? <span className="block animate-arrive">Longest: {run.longest} {unit(run.longest)}</span> : !days && <span className={`${line} w-24 [--wave:1]`} />}
            </p>
          </div>
        )}
      </div>
      <figure className="grid w-max gap-2">
        {!days ? (
          <div aria-hidden="true" className={cn(block, "h-[134px] w-[234px] [--wave:2] min-[640px]:h-[162px] min-[640px]:w-[282px]")} />
        ) : (
          /* Unnamed until the date is known, or it would claim a count nobody has made. */
          <div
            role={today ? "img" : undefined}
            aria-label={today ? `Studied on ${cells.filter(Boolean).length} of the last ${WEEKS} weeks' days` : undefined}
            className="grid grid-flow-col grid-rows-7 gap-1.5 [--flame-size:14px] min-[640px]:[--flame-size:18px]"
          >
            {cells.map((cell, index) => (
              <span key={index} data-studied={cell ?? undefined} className="flex size-3.5 min-[640px]:size-4.5">
                {cell !== null && <Flame lit={cell} size={14} delay={cell ? Math.round(order++ * step) : undefined} flicker={cell && start + index === now} />}
              </span>
            ))}
          </div>
        )}
        <figcaption className="text-sm text-muted">Last {WEEKS} weeks</figcaption>
      </figure>
    </div>
  );
}
