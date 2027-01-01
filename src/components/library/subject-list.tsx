"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createSubject, deleteSubject, updateSubject } from "@/actions/subjects";
import { ColourPad, SubjectDot } from "@/components/library/colour-pad";
import { FormDialog, useFormDialog } from "@/components/library/form-dialog";
import { IconPicker } from "@/components/library/subject-icon";
import { useClearSearch } from "@/components/library/search-box";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { icon } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { examLabel } from "@/lib/dates";
import { deleteQuestion } from "@/lib/delete-question";
import { freshHue } from "@/lib/hue";
import { forgetPdf } from "@/lib/pdf-files";
import type { listDocuments } from "@/lib/queries";
import type { SubjectIcon } from "@/lib/subject-icons";
import type { Subject } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";
import { useToday } from "@/lib/use-today";

// The old subject stays on screen while the next one loads, so the link says it heard.
function Pending() {
  const { pending } = useLinkStatus();
  return pending && <span aria-hidden="true" className="size-3 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

type FieldsProps = { subject?: Subject; used?: number[]; errors: Partial<Record<string, string>> };

function SubjectFields({ subject, used = [], errors }: FieldsProps) {
  const [name, setName] = useState(subject?.name ?? "");
  return (
    <>
      <TextField label="Name" name="name" value={name} onChange={(event) => setName(event.target.value)} error={errors.name} autoComplete="off" />
      <ColourPad name={name} defaultColor={subject?.color ?? { hue: freshHue(used), strength: 50 }} error={errors.color} />
      <IconPicker name="icon" defaultIcon={subject?.icon ?? "book-open"} error={errors.icon} />
      <TextField label="Exam date" name="examOn" type="date" defaultValue={subject?.examOn ?? ""} hint="Leave it empty if there is none yet." error={errors.examOn} />
    </>
  );
}

const read = (form: FormData) => ({
  name: String(form.get("name")),
  color: { hue: Number(form.get("hue")), strength: Number(form.get("strength")) },
  // Checked by the server, like everything else here.
  icon: String(form.get("icon")) as SubjectIcon,
  examOn: String(form.get("examOn")) || null,
});

export function NewSubject({ variant, subjects = [] }: { variant: "primary" | "plain"; subjects?: Subject[] }) {
  const dialog = useFormDialog();
  const router = useRouter();
  const clearSearch = useClearSearch();
  return (
    <>
      <Button data-tour="new-subject" variant={variant} onClick={dialog.show} className="shrink-0 justify-start whitespace-nowrap">
        <Plus {...icon} />
        New subject
      </Button>
      <FormDialog
        dialog={dialog}
        title="New subject"
        submitLabel="Add subject"
        action={(form) => createSubject(read(form))}
        onSaved={(result) => {
          clearSearch();
          if ("id" in result) router.push(`/?s=${result.id}`);
        }}
      >
        {(errors) => <SubjectFields used={subjects.map((subject) => subject.color.hue)} errors={errors} />}
      </FormDialog>
    </>
  );
}

export function SubjectList({ subjects, selected }: { subjects: Subject[]; selected: string }) {
  const clearSearch = useClearSearch();
  const current = useRef<HTMLAnchorElement>(null);
  const previous = useRef<HTMLAnchorElement>(null);
  // The highlight starts where the last subject's was and slides over.
  useLayoutEffect(() => {
    const [from, to] = [previous.current, current.current];
    previous.current = to;
    const highlight = to?.querySelector("[data-highlight]");
    if (!from || !to || from === to || !highlight || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = `translate(${from.offsetLeft - to.offsetLeft}px, ${from.offsetTop - to.offsetTop}px) scale(${from.offsetWidth / to.offsetWidth}, ${from.offsetHeight / to.offsetHeight})`;
    highlight.animate([{ transform: start }, { transform: "none" }], { duration: 400, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }, [selected]);
  // Deleting a subject takes the button that did it, so focus goes on to the one shown instead.
  const shown = useRef(selected);
  useEffect(() => {
    const deleted = !subjects.some((subject) => subject.id === shown.current);
    shown.current = selected;
    if (deleted && document.activeElement === document.body) current.current?.focus();
  }, [subjects, selected]);
  // On a phone the chosen subject may be off to the side of the row.
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);

  return (
    <nav aria-label="Subjects" className="relative isolate flex animate-arrive gap-1 overflow-x-auto p-1 min-[900px]:flex-col min-[900px]:self-start min-[900px]:py-2">
      {subjects.map((subject) => (
        <Link
          key={subject.id}
          ref={subject.id === selected ? current : undefined}
          href={`/?s=${subject.id}`}
          onClick={clearSearch}
          aria-current={subject.id === selected ? "page" : undefined}
          className="relative flex min-h-11 max-w-60 shrink-0 items-center gap-2 rounded-control px-3 py-1.5 transition-colors duration-200 hover:bg-text/7 aria-[current]:font-medium min-[900px]:min-h-9 min-[900px]:max-w-none"
        >
          {subject.id === selected && <span aria-hidden="true" data-highlight className="absolute inset-0 -z-10 origin-top-left rounded-control bg-accent" />}
          <SubjectDot color={subject.color} />
          <span className="truncate">{subject.name}</span>
          <Pending />
        </Link>
      ))}
      <NewSubject variant="plain" subjects={subjects} />
    </nav>
  );
}

type SubjectHeadingProps = { owner: string; subject: Subject; documents: Awaited<ReturnType<typeof listDocuments>> };

export function SubjectHeading({ owner, subject, documents }: SubjectHeadingProps) {
  const { outbox } = useAutosave();
  const dialog = useFormDialog();
  const deletion = useFormDialog();
  // The server leaves the countdown's line empty.
  const today = useToday();

  return (
    <div className="animate-arrive">
      <div className="flex items-start justify-between gap-2">
        <h1 className="min-w-0 text-[28px] leading-tight font-semibold tracking-tight wrap-anywhere">{subject.name}</h1>
        <Menu
          label={`Options for ${subject.name}`}
          items={[
            { id: "edit", label: "Edit subject", icon: <Pencil {...icon} />, onSelect: dialog.show },
            { id: "delete", label: "Delete subject", icon: <Trash2 {...icon} />, onSelect: deletion.show },
          ]}
        />
      </div>
      <p className="min-h-[1lh] text-sm text-muted">{(today || !subject.examOn) && examLabel(subject.examOn, today ?? "")}</p>
      <FormDialog dialog={dialog} title="Edit subject" submitLabel="Save" action={(form) => updateSubject({ id: subject.id, ...read(form) })}>
        {(errors) => <SubjectFields subject={subject} errors={errors} />}
      </FormDialog>
      <FormDialog
        dialog={deletion}
        title={deleteQuestion(subject.name, { document: documents.length, note: documents.reduce((sum, item) => sum + item.noteCount, 0) })}
        submitLabel="Delete"
        danger
        action={async () => {
          const result = await deleteSubject(subject.id);
          // Here and not after, since this heading goes with its subject.
          if (result.ok) {
            for (const { id } of documents) {
              outbox?.dropDocument(id);
              void forgetPdf(id, owner);
            }
          }
          return result;
        }}
      >
        {() => <p className="text-muted">{"You can't undo this."}</p>}
      </FormDialog>
    </div>
  );
}
