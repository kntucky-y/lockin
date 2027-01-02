"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createSubject, deleteSubject, updateSubject } from "@/actions/subjects";
import { ColourPad } from "@/components/library/colour-pad";
import { FormDialog, useFormDialog } from "@/components/library/form-dialog";
import { IconPicker, SubjectGlyph } from "@/components/library/subject-icon";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { icon } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { examDay } from "@/lib/dates";
import { contents } from "@/lib/notebooks";
import { deleteQuestion } from "@/lib/delete-question";
import { freshHue } from "@/lib/hue";
import { forgetPdf } from "@/lib/pdf-files";
import type { SubjectIcon } from "@/lib/subject-icons";
import { showSubject } from "@/lib/show-subject";
import type { LibraryDoc, Subject } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";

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
        onSaved={(result) => "id" in result && result.id && showSubject(result.id)}
      >
        {(errors) => <SubjectFields used={subjects.map((subject) => subject.color.hue)} errors={errors} />}
      </FormDialog>
    </>
  );
}

type SubjectHeadingProps = { owner: string; subject: Subject; documents: LibraryDoc[]; edit: ReturnType<typeof useFormDialog>; onDeleted: () => void };

export function SubjectHeading({ owner, subject, documents, edit, onDeleted }: SubjectHeadingProps) {
  const { outbox } = useAutosave();
  const deletion = useFormDialog();
  const heading = useRef<HTMLDivElement>(null);
  const holds = contents(documents);

  // "Add a date" opens the form too, and is gone once there is one: before the form has closed, or after.
  const keepPlace = () => void (document.activeElement === document.body && heading.current?.querySelector("button")?.focus());
  const examOn = useRef(subject.examOn);
  useEffect(() => {
    if (examOn.current === subject.examOn) return;
    examOn.current = subject.examOn;
    keepPlace();
  }, [subject.examOn]);

  return (
    <>
      <div ref={heading} className="flex min-w-0 flex-1 basis-full animate-arrive items-center gap-3 min-[760px]:basis-0">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-card bg-(--cover)">
          <SubjectGlyph icon={subject.icon} size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] leading-snug font-semibold tracking-tight wrap-anywhere">{subject.name}</h1>
          <p className="text-sm text-muted">
            {holds && `${holds}. `}
            {subject.examOn ? `Exam on ${examDay(subject.examOn).long}.` : "No exam date yet."}
          </p>
        </div>
        <Menu
          label={`Options for ${subject.name}`}
          items={[
            { id: "edit", label: "Edit subject", icon: <Pencil {...icon} />, onSelect: edit.show },
            { id: "delete", label: "Delete subject", icon: <Trash2 {...icon} />, onSelect: deletion.show },
          ]}
        />
      </div>
      <FormDialog
        dialog={edit}
        title="Edit subject"
        submitLabel="Save"
        action={(form) => updateSubject({ id: subject.id, ...read(form) })}
        onClosed={keepPlace}
      >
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
            onDeleted();
          }
          return result;
        }}
      >
        {() => <p className="text-muted">{"You can't undo this."}</p>}
      </FormDialog>
    </>
  );
}
