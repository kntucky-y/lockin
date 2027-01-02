import type { Metadata } from "next";
import { cache } from "react";
import { Gone } from "@/components/gone";
import { LibraryFrame } from "@/components/library/frame";
import { Study } from "@/components/study/study";
import { Tour } from "@/components/tour";
import { getStudy, listStudyDays } from "@/lib/queries";
import { requireViewer } from "@/lib/viewer";

// The title and the page ask for the same document.
const readStudy = cache(getStudy);

export async function generateMetadata({ params }: PageProps<"/d/[id]">): Promise<Metadata> {
  const [viewer, { id }] = await Promise.all([requireViewer(), params]);
  return { title: (await readStudy(viewer.id, id))?.doc.title ?? "Deleted" };
}

export default async function Document({ params }: PageProps<"/d/[id]">) {
  const viewer = await requireViewer();
  const { id } = await params;
  const [data, days] = await Promise.all([readStudy(viewer.id, id), listStudyDays(viewer.id)]);

  return (
    <LibraryFrame back={data ? `/?s=${data.subject.id}` : "/"} days={days} name={viewer.name} owner={viewer.id} panes={data?.doc.isPdf}>
      {data ? (
        <>
          <Study key={data.doc.id} owner={viewer.id} data={data} />
          {/* Out of the study screen, whose keys would hear those pressed in it. */}
          {data.doc.isPdf && <Tour owner={viewer.id} part="reading" days={days.length} />}
        </>
      ) : (
        <Gone />
      )}
    </LibraryFrame>
  );
}
