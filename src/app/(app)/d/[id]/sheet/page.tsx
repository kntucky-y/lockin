import type { Metadata } from "next";
import { cache } from "react";
import { Gone } from "@/components/gone";
import { LibraryFrame } from "@/components/library/frame";
import { StudySheet } from "@/components/sheet/sheet";
import { getStudy, listStudyDays } from "@/lib/queries";
import { requireViewer } from "@/lib/viewer";

// The title and the page ask for the same document.
const readStudy = cache(getStudy);

// Browsers offer it as the name of the saved file.
export async function generateMetadata({ params }: PageProps<"/d/[id]/sheet">): Promise<Metadata> {
  const [viewer, { id }] = await Promise.all([requireViewer(), params]);
  const data = await readStudy(viewer.id, id);
  return { title: data ? `${data.doc.title} study sheet` : "Deleted" };
}

export default async function Sheet({ params }: PageProps<"/d/[id]/sheet">) {
  const viewer = await requireViewer();
  const { id } = await params;
  const [data, days] = await Promise.all([readStudy(viewer.id, id), listStudyDays(viewer.id)]);
  return (
    <LibraryFrame back={data ? `/d/${data.doc.id}` : "/"} backTo={data ? "Back to notes" : undefined} days={days} name={viewer.name} owner={viewer.id} paper={data !== null}>
      {data ? <StudySheet owner={viewer.id} data={data} /> : <Gone />}
    </LibraryFrame>
  );
}
