"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { DocumentList } from "@/components/library/document-list";
import { LibraryFrame } from "@/components/library/frame";
import { useFormDialog } from "@/components/library/form-dialog";
import { Shelf } from "@/components/library/shelf";
import { NewSubject, SubjectHeading } from "@/components/library/subject-list";
import { TodayPanel } from "@/components/library/today-panel";
import { latestFirst } from "@/lib/notebooks";
import { putDown, settled, useCarried, withCarried } from "@/lib/opening";
import { showSubject } from "@/lib/show-subject";
import type { LibraryDoc, Subject } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";

/** What the server sent, with what this tab read and marked since. */
function useNewest(docs: LibraryDoc[]): LibraryDoc[] {
  const carried = useCarried();
  const { status } = useAutosave();
  const router = useRouter();
  const older = useRef<LibraryDoc[] | null>(null);
  const waiting = carried.size > 0;
  useEffect(() => {
    // With no connection, asking would swap the app for the browser's offline page.
    if (!waiting || status.kind !== "saved" || !navigator.onLine) return;
    let live = true;
    void settled().then(() => {
      if (!live) return;
      older.current = docs;
      router.refresh();
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each time everything is saved, not for each answer.
  }, [waiting, status, router]);
  useEffect(() => {
    if (!older.current || older.current === docs) return;
    older.current = null;
    putDown();
  }, [docs]);
  return useMemo(() => withCarried(docs, carried), [docs, carried]);
}

type LibraryProps = { owner: string; name: string; days: string[]; subjects: Subject[]; docs: LibraryDoc[]; /** The subject to open on, when the address names none. */ initial: string };

export function Library({ owner, name, days, subjects, docs, initial }: LibraryProps) {
  const wanted = useSearchParams().get("s");
  // What was read last can change while someone is here, and mustn't take them along.
  const [first] = useState(initial);
  const subject = [wanted, first, initial].map((id) => subjects.find((each) => each.id === id)).find(Boolean) ?? subjects[0]!;
  const all = useNewest(docs);
  const documents = useMemo(() => latestFirst(all.filter((doc) => doc.subjectId === subject.id)), [all, subject.id]);
  const again = useMemo(() => {
    const pages = new Map<string, number>();
    for (const { subjectId, marks } of all) pages.set(subjectId, (pages.get(subjectId) ?? 0) + marks.filter((mark) => mark.state === "look_again").length);
    return pages;
  }, [all]);

  const edit = useFormDialog();

  // Deleting a subject takes the button that did it, so focus goes on to the one shown instead.
  const deleted = useRef<string | null>(null);
  useEffect(() => {
    if (!deleted.current || deleted.current === subject.id) return;
    deleted.current = null;
    if (document.activeElement === document.body) document.querySelector<HTMLElement>('nav[aria-label="Subjects"] [aria-current]')?.focus({ preventScroll: true });
  }, [subject.id]);
  function onDeleted() {
    deleted.current = subject.id;
    const at = subjects.indexOf(subject);
    const neighbour = subjects[at + 1] ?? subjects[at - 1];
    if (neighbour) showSubject(neighbour.id);
  }

  return (
    <LibraryFrame search="ready" color={subject.color} days={days} name={name} owner={owner}>
      <TodayPanel owner={owner} subject={subject} docs={documents} onAddDate={edit.show} />
      <div className="mt-3 flex justify-end min-[760px]:mt-5">
        <NewSubject variant="plain" subjects={subjects} />
      </div>
      <Shelf subjects={subjects} selected={subject.id} again={again} onChoose={showSubject} />
      <section aria-label={subject.name} className="mt-6">
        <DocumentList
          key={subject.id}
          owner={owner}
          subject={subject}
          subjects={subjects}
          documents={documents}
          heading={<SubjectHeading owner={owner} subject={subject} documents={documents} edit={edit} onDeleted={onDeleted} />}
        />
      </section>
    </LibraryFrame>
  );
}
