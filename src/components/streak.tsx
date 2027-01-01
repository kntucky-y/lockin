"use client";

import { Flame, User } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { localToday } from "@/lib/dates";
import { dayNumber, initial, streak } from "@/lib/streak";

const never = () => () => {};
// Only the browser knows what day it is here, so the server renders without one.
const useToday = () => useSyncExternalStore(never, localToday, () => null);

const count = (days: number) => `${days} ${days === 1 ? "day" : "days"}`;
const WEEKS = 12;

// The top bar's way to the profile. The loading screen has no days or name, and takes the same space.
export function StreakLink({ days, name }: { days?: string[]; name?: string }) {
  const today = useToday();
  const current = days && today ? streak(days, today).current : null;
  return (
    <Link
      href="/profile"
      aria-label={current === null ? "Profile" : `Profile, ${current} day streak`}
      className="flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface py-1 pr-1.5 pl-3 transition duration-200 ease-soft hover:-translate-y-px hover:shadow-lift active:translate-y-0 active:scale-[0.98] min-[900px]:min-h-9"
    >
      <Flame {...icon} />
      {/* Wide enough for three digits, so nothing shifts when the number arrives. */}
      <span className="min-w-[3ch] text-center font-medium tabular-nums">{current}</span>
      <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-accent text-sm font-medium">
        {name !== undefined && (initial(name) || <User {...icon} size={16} />)}
      </span>
    </Link>
  );
}

export function StreakCard({ days }: { days: string[] }) {
  const today = useToday();
  const run = today ? streak(days, today) : null;
  const now = today ? dayNumber(today) : 0;
  // Day 0 was a Thursday, so this counts back to Monday.
  const start = now - ((now + 3) % 7) - (WEEKS - 1) * 7;
  const studied = new Set(days.map(dayNumber));
  const cells = Array.from({ length: WEEKS * 7 }, (_, index) => {
    const day = start + index;
    return !today || day > now ? null : studied.has(day);
  });

  return (
    <div className="flex flex-col gap-6 min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between">
      <div className="flex items-start gap-3">
        <Flame {...icon} size={28} className="mt-1 shrink-0" />
        {days.length === 0 ? (
          <div>
            <p className="text-[22px] leading-snug font-semibold">No streak yet</p>
            <p className="max-w-[28ch] text-balance text-muted">Save a note or mark a page to start one.</p>
          </div>
        ) : (
          // Blank until the date is known, and already the height it will be.
          <div>
            <p className="min-h-[1lh] text-[28px] leading-tight font-semibold tracking-tight">{run && count(run.current)}</p>
            <p className="min-h-[1lh] text-muted">{run && `Longest: ${count(run.longest)}`}</p>
          </div>
        )}
      </div>
      <figure className="grid w-max gap-2">
        {/* Unnamed until the date is known, or it would claim a count nobody has made. */}
        <div
          role={today ? "img" : undefined}
          aria-label={today ? `Studied on ${cells.filter(Boolean).length} of the last ${WEEKS} weeks' days` : undefined}
          className="grid grid-flow-col grid-rows-7 gap-1.5"
        >
          {cells.map((cell, index) => (
            <span
              key={index}
              data-studied={cell ?? undefined}
              className={cn("size-3 rounded-full", cell === true && "bg-fill", cell === false && "border border-muted/50")}
            />
          ))}
        </div>
        <figcaption className="text-sm text-muted">Last {WEEKS} weeks</figcaption>
      </figure>
    </div>
  );
}
