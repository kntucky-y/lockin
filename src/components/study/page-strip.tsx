"use client";

import { useEffect, useRef, useState } from "react";
import { StripBars } from "@/components/strip-bars";
import { stripBars } from "@/lib/strip";
import type { PageMark } from "@/lib/types";

// By then the last bar has filled.
const ENTERED_MS = 1700;

type PageStripProps = { pageCount: number; marks: PageMark[]; page: number; onGo: (page: number) => void };

const words = { got_it: "got it", look_again: "look again" };

/** One slider over all the bars, so a long PDF isn't hundreds of stops for the keyboard. */
export function PageStrip({ pageCount, marks, page, onGo }: PageStripProps) {
  const track = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(track.current!);
    return () => observer.disconnect();
  }, []);

  // Once for each document opened, and not again for bars drawn anew at another width.
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setEntering(false), ENTERED_MS);
    return () => clearTimeout(timer);
  }, []);

  const state = marks.find((mark) => mark.page === page)?.state;
  return (
    <div ref={track} data-tour="strip" className="relative h-7 rounded-[5px] has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-text">
      {width > 0 && <StripBars className="h-full animate-arrive" bars={stripBars(pageCount, marks, width)} current={page} entering={entering} />}
      <input
        type="range"
        min={1}
        max={pageCount}
        value={page}
        aria-label="Go to page"
        aria-valuetext={`Page ${page}, ${state ? words[state] : "not marked"}`}
        onChange={(event) => onGo(Number(event.target.value))}
        // Taller than the bars, for a finger. The thumb has no width, so a press lands on the bar it touches.
        className="absolute inset-x-0 -inset-y-2 m-0 h-11 w-full cursor-pointer appearance-none opacity-0 [&::-moz-range-thumb]:w-0 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:h-11 [&::-webkit-slider-thumb]:w-px [&::-webkit-slider-thumb]:appearance-none"
      />
    </div>
  );
}
