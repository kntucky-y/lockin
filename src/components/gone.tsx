import Link from "next/link";

/** The same for a document that was never this person's, so nothing is said about it. */
export function Gone() {
  return (
    <div className="grid animate-row justify-items-center gap-2 py-12 text-center">
      <h1 className="text-[22px] leading-snug font-semibold">This document was deleted.</h1>
      <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
        Go to your Library
      </Link>
    </div>
  );
}
