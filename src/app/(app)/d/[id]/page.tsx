import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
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
        // The same for one that was never this person's, so nothing is said about it.
        <div className="grid animate-row justify-items-center gap-2 py-12 text-center">
          <h1 className="text-[22px] leading-snug font-semibold">This document was deleted.</h1>
          <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
            Go to your Library
          </Link>
        </div>
      )}
    </LibraryFrame>
  );
}
