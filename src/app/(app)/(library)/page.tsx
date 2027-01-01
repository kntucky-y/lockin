import { LibraryFrame } from "@/components/library/frame";
import { Library } from "@/components/library/library";
import { NewSubject } from "@/components/library/subject-list";
import { Tour } from "@/components/tour";
import { subjectToOpen } from "@/lib/notebooks";
import { listLibrary, listStudyDays, listSubjects } from "@/lib/queries";
import { requireViewer } from "@/lib/viewer";

export default async function LibraryPage({ searchParams }: PageProps<"/">) {
  const viewer = await requireViewer();
  const [{ s }, subjects, docs, days] = await Promise.all([searchParams, listSubjects(viewer.id), listLibrary(viewer.id), listStudyDays(viewer.id)]);
  // Anything but one of this person's own ids opens as no id would, and says nothing about it.
  const initial = subjects.find((each) => each.id === s)?.id ?? subjectToOpen(subjects, docs);

  if (!initial) {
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
      <Library owner={viewer.id} name={viewer.name} days={days} subjects={subjects} docs={docs} initial={initial} />
      <Tour key="library" owner={viewer.id} part="library" days={days.length} />
    </>
  );
}
