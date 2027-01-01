"use client";

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { createSubject, updateSubject } from "@/actions/subjects";
import { FormDialog, useFormDialog } from "@/components/library/form-dialog";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { examLabel, localToday } from "@/lib/dates";
import type { Color, Subject } from "@/lib/types";

const colors: { value: Color; name: string; dot: string }[] = [
  { value: "yellow", name: "Yellow", dot: "bg-note-yellow" },
  { value: "blue", name: "Blue", dot: "bg-note-blue" },
  { value: "pink", name: "Pink", dot: "bg-note-pink" },
];

function Dot({ color }: { color: Color }) {
  const dot = colors.find((c) => c.value === color)?.dot;
  return <span aria-hidden="true" className={cn("size-3 shrink-0 rounded-sm ring-1 ring-text/30 ring-inset", dot)} />;
}

// The old subject stays on screen while the next one loads, so the link says it heard.
function Pending() {
  const { pending } = useLinkStatus();
  return pending && <span aria-hidden="true" className="size-3 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

function SubjectFields({ subject, errors }: { subject?: Subject; errors: Partial<Record<string, string>> }) {
  return (
    <>
      <TextField label="Name" name="name" defaultValue={subject?.name} error={errors.name} autoComplete="off" />
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-medium">Colour</legend>
        <div className="grid grid-cols-3 gap-2">
          {colors.map(({ value, name }) => (
            <label
              key={value}
              className="relative flex min-h-11 items-center justify-center gap-2 rounded-control border border-border has-checked:border-text has-checked:bg-accent has-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-text"
            >
              <input
                type="radio"
                name="color"
                value={value}
                defaultChecked={value === (subject?.color ?? "blue")}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <Dot color={value} />
              {name}
            </label>
          ))}
        </div>
        {errors.color && <p className="text-sm text-danger">{errors.color}</p>}
      </fieldset>
      <TextField label="Exam date" name="examOn" type="date" defaultValue={subject?.examOn ?? ""} hint="Leave it empty if there is none yet." error={errors.examOn} />
    </>
  );
}

const read = (form: FormData) => ({
  name: String(form.get("name")),
  color: String(form.get("color")) as Color,
  examOn: String(form.get("examOn")) || null,
});

export function NewSubject({ variant }: { variant: "primary" | "plain" }) {
  const dialog = useFormDialog();
  const router = useRouter();
  return (
    <>
      <Button variant={variant} onClick={dialog.show} className="shrink-0 justify-start whitespace-nowrap">
        New subject
      </Button>
      <FormDialog
        dialog={dialog}
        title="New subject"
        submitLabel="Add subject"
        action={(form) => createSubject(read(form))}
        onSaved={(result) => {
          if ("id" in result) router.push(`/?s=${result.id}`);
        }}
      >
        {(errors) => <SubjectFields errors={errors} />}
      </FormDialog>
    </>
  );
}

export function SubjectList({ subjects, selected }: { subjects: Subject[]; selected: string }) {
  const current = useRef<HTMLAnchorElement>(null);
  // On a phone the chosen subject may be off to the side of the row.
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);

  return (
    <nav aria-label="Subjects" className="flex animate-rise gap-1 overflow-x-auto p-1 min-[900px]:flex-col min-[900px]:self-start min-[900px]:py-2">
      {subjects.map((subject) => (
        <Link
          key={subject.id}
          ref={subject.id === selected ? current : undefined}
          href={`/?s=${subject.id}`}
          aria-current={subject.id === selected ? "page" : undefined}
          className="flex min-h-11 max-w-60 shrink-0 items-center gap-2 rounded-control px-3 py-1.5 transition-colors duration-200 hover:bg-text/7 aria-[current]:bg-accent aria-[current]:font-medium min-[900px]:min-h-9 min-[900px]:max-w-none"
        >
          <Dot color={subject.color} />
          <span className="truncate">{subject.name}</span>
          <Pending />
        </Link>
      ))}
      <NewSubject variant="plain" />
    </nav>
  );
}

const never = () => () => {};

export function SubjectHeading({ subject }: { subject: Subject }) {
  const dialog = useFormDialog();
  // Only the browser knows what day it is here, so the server leaves the countdown's line empty.
  const today = useSyncExternalStore(never, localToday, () => null);

  return (
    <div className="animate-rise">
      <div className="flex items-start justify-between gap-2">
        <h1 className="min-w-0 text-[28px] leading-tight font-semibold tracking-tight wrap-anywhere">{subject.name}</h1>
        <Menu label={`Options for ${subject.name}`} items={[{ id: "edit", label: "Edit subject", onSelect: dialog.show }]} />
      </div>
      <p className="min-h-[1lh] text-sm text-muted">{(today || !subject.examOn) && examLabel(subject.examOn, today ?? "")}</p>
      <FormDialog dialog={dialog} title="Edit subject" submitLabel="Save" action={(form) => updateSubject({ id: subject.id, ...read(form) })}>
        {(errors) => <SubjectFields subject={subject} errors={errors} />}
      </FormDialog>
    </div>
  );
}
