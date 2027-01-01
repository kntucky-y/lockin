import { DocumentList } from "@/components/library/document-list";
import { LibraryFrame } from "@/components/library/frame";
import { NewSubject, SubjectHeading, SubjectList } from "@/components/library/subject-list";
import { Tour } from "@/components/tour";
import { listDocuments, listStudyDays, listSubjects } from "@/lib/queries";
import { requireViewer } from "@/lib/viewer";

export default async function Library({ searchParams }: PageProps<"/">) {
  const viewer = await requireViewer();
  const { s } = await searchParams;
  const [subjects, days] = await Promise.all([listSubjects(viewer.id), listStudyDays(viewer.id)]);
  // Anything but one of this person's own ids shows the first subject, and says nothing about the id.
  const subject = subjects.find((each) => each.id === s) ?? subjects[0];
  const documents = subject ? await listDocuments(viewer.id, subject.id) : [];

  if (!subject) {
    return (
      <>
        <LibraryFrame days={days} name={viewer.name} owner={viewer.id}>
          <div className="grid animate-row justify-items-center gap-4 py-12 text-center">
            <h1 className="text-[28px] leading-tight font-semibold tracking-tight">Add your first subject</h1>
            <p className="max-w-[34ch] text-balance text-muted">A subject holds the notes for one of your classes.</p>
            <NewSubject variant="primary" />
          </div>
        </LibraryFrame>
        <Tour key="welcome" owner={viewer.id} part="welcome" days={days.length} />
      </>
    );
  }

  return (
    <>
      <LibraryFrame nav={<SubjectList subjects={subjects} selected={subject.id} />} search="ready" days={days} name={viewer.name} owner={viewer.id}>
        <SubjectHeading key={subject.id} owner={viewer.id} subject={subject} documents={documents} />
        <DocumentList key={`documents-${subject.id}`} owner={viewer.id} subject={subject} subjects={subjects} documents={documents} />
      </LibraryFrame>
      <Tour key="library" owner={viewer.id} part="library" days={days.length} />
    </>
  );
}
