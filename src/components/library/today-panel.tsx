"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PagePicture, sizeOf, useSheet } from "@/components/library/page-picture";
import { HighlightLayer } from "@/components/study/highlight-layer";
import { Button, buttonLook } from "@/components/ui/button";
import { countdown, examDay } from "@/lib/dates";
import { pickUp, progress, tally } from "@/lib/notebooks";
import { studyPlan } from "@/lib/study-plan";
import type { LibraryDoc, Rect, Subject } from "@/lib/types";
import { useToday } from "@/lib/use-today";

// More boxes than this say less than the number does.
const MOST_BOXES = 7;

const soft = "text-text/80";

/** What to go on with in the chosen subject, and how much of it today. */
export function TodayPanel({ owner, subject, docs, onAddDate }: { owner: string; subject: Subject; docs: LibraryDoc[]; onAddDate: () => void }) {
  const doc = pickUp(docs);
  return (
    // As tall either way, or the shelf under it would jump while someone goes along it.
    // On a phone the walkthrough scrolls to it with room underneath for its card.
    <div data-tour="today" className="mt-2 h-[312px] scroll-mb-[300px] overflow-hidden rounded-dialog bg-(--cover) transition-colors duration-600 ease-soft min-[760px]:h-[264px] min-[760px]:scroll-mb-0">
      {doc ? (
        <section key={doc.id} aria-label="Today" className={inside}>
          <PickUp owner={owner} doc={doc} />
          <Exam subject={subject} docs={docs} onAddDate={onAddDate} />
        </section>
      ) : (
        <div className={inside}>
          <div className="min-w-0 flex-1">
            <p className="text-2xl leading-tight font-semibold min-[760px]:text-[32px]">{docs.length ? "Nothing to read yet." : "Nothing here yet."}</p>
            <p className={`mt-2 max-w-[44ch] ${soft}`}>{docs.length ? "Your PDF shows up here once it has uploaded." : "Import a PDF, or start a class note and type keywords as you listen."}</p>
          </div>
          <Stack>
            <PagePicture sheet={null} isPdf={false} width={WIDE} height={TALL} />
          </Stack>
        </div>
      )}
    </div>
  );
}

const inside =
  "relative h-full animate-arrive p-5 max-[759px]:grid max-[759px]:grid-cols-[minmax(0,1fr)_auto] max-[759px]:grid-rows-[minmax(0,1fr)_auto] max-[759px]:gap-4 min-[760px]:flex min-[760px]:items-center min-[760px]:gap-10 min-[760px]:px-9 min-[760px]:py-0";

// The pile of pages, in pixels: it is as tall as the panel, and its front page is at most this big, in the middle of it.
const TALL = 203;
const WIDE = 176;
const PILE = { width: 200, height: 264, x: 90, y: 130 };
const TURN = -3;
// Where the line ends, level with the note's first words.
const END = PILE.width + 26;

function Stack({ size = sizeOf(null, WIDE, TALL), children }: { size?: { width: number; height: number }; children: ReactNode }) {
  const at = { width: size.width, height: size.height, left: PILE.x - size.width / 2, top: PILE.y - size.height / 2 };
  const behind = "absolute rounded-[4px] border border-(--sheet-edge) bg-(--sheet) transition-transform duration-600 ease-soft";
  return (
    // The narrowest phones have room for the words only.
    <div aria-hidden="true" className="group/pile relative w-[124px] shrink-0 max-[359px]:hidden min-[760px]:h-full min-[760px]:w-[200px]">
      <div className="absolute top-0 left-0 h-[264px] w-[200px] origin-top-left max-[759px]:-top-4 max-[759px]:scale-[0.64]">
        <div style={at} className={`${behind} translate-x-[22px] translate-y-3 rotate-7 opacity-55 group-hover/pile:rotate-10`} />
        <div style={at} className={`${behind} translate-x-3 translate-y-1.5 rotate-2 opacity-80 group-hover/pile:rotate-4`} />
        <div style={{ ...at, rotate: `${TURN}deg` }} className="absolute">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Where the end of a highlight is in the pile, and the edge of the page level with it. */
function endOf({ x, y, w, h }: Rect, { width, height }: { width: number; height: number }) {
  const [cos, sin] = [Math.cos((TURN * Math.PI) / 180), Math.sin((TURN * Math.PI) / 180)];
  const turned = (across: number, down: number) => ({ x: PILE.x + across * cos - down * sin, y: PILE.y + across * sin + down * cos });
  const down = (y + h / 2 - 0.5) * height;
  return { from: turned((x + w - 0.5) * width, down), edge: turned(width / 2, down).x };
}

function PickUp({ owner, doc }: { owner: string; doc: LibraryDoc }) {
  const sheet = useSheet(owner, doc);
  const size = sizeOf(sheet, WIDE, TALL);
  const { isPdf, lastNote: note } = doc;
  const last = (sheet && note?.page === sheet.page && note.rects?.at(-1)) || null;
  const end = last && endOf(last, size);
  // The note is level with its words as far as it fits, and the line makes up the rest with one bend.
  const level = end ? Math.min(160, Math.max(48, end.from.y - 26)) : 0;
  const drop = end ? level - end.from.y : 0;
  const bend = end ? Math.max(end.from.x, END - 8 - Math.abs(drop)) : 0;
  const { state, left } = progress(doc);

  return (
    <>
      <div className="min-w-0 flex-1">
        <p className={`max-[759px]:text-sm ${soft}`}>{doc.readAt ? "Pick up where you stopped" : isPdf ? "Ready to read" : "Your newest class note"}</p>
        <h2 className="mt-1 mb-0.5 line-clamp-2 text-2xl leading-tight font-semibold tracking-tight wrap-anywhere min-[760px]:text-[32px]">{doc.title}</h2>
        <p className={soft}>{isPdf ? `Page ${doc.lastPage} of ${doc.pageCount}` : left || state}</p>
        <Link href={`/d/${doc.id}`} transitionTypes={["screen"]} className={buttonLook("primary", "mt-3 px-4 min-[760px]:mt-5 min-[900px]:min-h-10")}>
          {!isPdf ? "Open notes" : doc.readAt ? "Keep reading" : "Start reading"}
        </Link>
      </div>
      <div className="relative h-full">
        <Stack size={size}>
          <PagePicture sheet={sheet} isPdf={isPdf} width={WIDE} height={TALL} />
          {last && note && <HighlightLayer notes={[{ ...note, id: doc.id }]} shown={null} />}
        </Stack>
        {end && (
          <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0 overflow-visible max-[1059px]:hidden" width="1" height="1">
            <g data-wire="">
              <path
                d={`M${end.from.x} ${end.from.y}H${bend}L${bend + Math.abs(drop)} ${level}H${END}`}
                pathLength={1}
                className="animate-draw fill-none stroke-text stroke-[1.5] [animation-delay:500ms] [stroke-dasharray:1]"
              />
              {/* The page is white in both themes, so the part over it is dark in both. */}
              <path d={`M${end.from.x} ${end.from.y}H${Math.min(end.edge, bend)}`} className="animate-arrive fill-none stroke-(--sheet-ink) stroke-[1.5] [animation-delay:500ms]" />
              <circle cx={END} cy={level} r={3.5} className="animate-arrive fill-text [animation-delay:860ms]" />
            </g>
          </svg>
        )}
      </div>
      {note && (
        <div
          data-note=""
          style={end ? { alignSelf: "flex-start", marginTop: level - 12 } : undefined}
          className={`w-[172px] shrink-0 animate-arrive leading-6 max-[1059px]:hidden ${end ? "[animation-delay:900ms]" : ""}`}
        >
          <p className="truncate font-semibold">{note.term}</p>
          <p className="line-clamp-2 wrap-anywhere">{note.meaning || "Not explained yet"}</p>
          <p className={`mt-1.5 text-sm ${soft}`}>{note.page && !end ? `Your last note, page ${note.page}` : "Your last note"}</p>
        </div>
      )}
    </>
  );
}

function Exam({ subject: { examOn }, docs, onAddDate }: { subject: Subject; docs: LibraryDoc[]; onAddDate: () => void }) {
  // Only the browser knows what day it is here. The panel keeps its height until then.
  const today = useToday();
  if (!today) return null;
  const { total, left, doneToday } = tally(docs, today);
  const plan = studyPlan({ examOn, today, total, left, doneToday });
  const exam = examOn ? examDay(examOn) : null;
  const ahead = examOn !== null && examOn > today;
  const pages = `${left} ${left === 1 ? "page" : "pages"} left`;

  return (
    <div className="flex shrink-0 animate-arrive gap-4 max-[759px]:col-span-2 max-[759px]:items-center max-[759px]:justify-between min-[760px]:max-w-[270px] min-[760px]:flex-col">
      <div className="flex items-center gap-3.5">
        {exam && (
          <div aria-hidden="true" className="w-[46px] shrink-0 overflow-hidden rounded-[9px] bg-surface text-center min-[760px]:w-[58px]">
            <span className="block bg-(--spine) text-xs leading-[18px] font-medium text-(--sheet-ink) min-[760px]:leading-5">{exam.month}</span>
            <b className="block text-[19px] leading-[30px] font-semibold min-[760px]:text-2xl min-[760px]:leading-10">{exam.day}</b>
          </div>
        )}
        <div>
          <p className="text-xl leading-tight font-semibold min-[760px]:text-2xl">
            {ahead ? countdown(examOn, today).replace("Tomorrow", "1 day") : !exam ? "No exam date yet" : examOn === today ? "Exam today" : `Exam was ${exam.short}`}
          </p>
          {ahead ? <p className={soft}>until the exam</p> : total > 0 && left > 0 && <p className={soft}>{pages}</p>}
        </div>
      </div>
      {!exam && (
        <Button variant="quiet" className="self-start max-[759px]:self-center" onClick={onAddDate}>
          Add a date
        </Button>
      )}
      {plan.kind === "done" && <p>Every page is Got it.</p>}
      {plan.kind === "ahead" && <Goal goal={plan.goal} done={plan.doneToday} />}
    </div>
  );
}

function Goal({ goal, done }: { goal: number; done: number }) {
  const boxes = goal <= MOST_BOXES;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {boxes && (
        <span aria-hidden="true" className="flex gap-1.5">
          {Array.from({ length: goal }, (_, page) => (
            <span
              key={page}
              data-goal={page < done ? "done" : "left"}
              className="grid h-[27px] w-5 place-items-center rounded-[4px] border-[1.5px] border-text text-surface transition-colors duration-200 data-[goal=done]:bg-text"
            >
              {page < done && <Check size={14} strokeWidth={3} className="animate-arrive" />}
            </span>
          ))}
        </span>
      )}
      <p className={boxes ? "text-sm max-[759px]:sr-only" : "text-sm"}>
        {done} of {goal} {goal === 1 ? "page" : "pages"} today{done >= goal && ". Done for today."}
      </p>
    </div>
  );
}
