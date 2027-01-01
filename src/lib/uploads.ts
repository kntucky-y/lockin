// Uploads belong to the tab, not to a screen, so they carry on while the person looks at something else.
import { useSyncExternalStore } from "react";
import { deleteDocument } from "@/actions/documents";
import { finishUpload, startUpload } from "@/actions/uploads";
import { notDeleted, type ActionResult } from "@/lib/action-result";
import { messageFor } from "@/lib/import-problems";
import { keepPdf, keepPicture, uploadPdf } from "@/lib/pdf-files";
import type { UploadLink } from "@/lib/types";

export type Upload = { state: "sending" | "cancelling" | "stopped" | "done"; share: number; message?: string };
type Input = Parameters<typeof startUpload>[0];
type Job = { owner: string; input: Input; file: File; picture: Blob | null; cancelled?: boolean; abort?: () => void };

const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();
const finished = new Set<(input: Input) => void>();
const none: ReadonlyMap<string, Upload> = new Map();
let uploads = none;

function show(id: string, upload: Upload | null) {
  const next = new Map(uploads);
  if (upload) next.set(id, upload);
  else next.delete(id);
  uploads = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** This tab's uploads, by document. */
export const useUploads = () => useSyncExternalStore(subscribe, () => uploads, () => none);

/** Calls back only for an upload that finishes meanwhile. */
export function onFinished(listener: (input: Input) => void) {
  finished.add(listener);
  return () => void finished.delete(listener);
}

const stop = (id: string, message = messageFor("stopped")) => show(id, { state: "stopped", share: 0, message });

async function send(job: Job, link: UploadLink | undefined) {
  const { id } = job.input;
  try {
    if (link && !job.cancelled) {
      const sending = uploadPdf(job.file, link, (share) => {
        if (!job.cancelled) show(id, { state: "sending", share });
      });
      job.abort = sending.cancel;
      await sending.done;
    }
    if (job.cancelled) return;
    const result = await finishUpload(id);
    if (job.cancelled) return;
    if (!result.ok) return stop(id, result.message);
    // So opening it now downloads nothing.
    await keepPdf(id, job.owner, job.file);
    await keepPicture(id, job.owner, 1, Promise.resolve(job.picture));
    jobs.delete(id);
    show(id, { state: "done", share: 1 });
    for (const listener of finished) listener(job.input);
  } catch {
    if (!job.cancelled) stop(id);
  }
}

/** Answers once the upload has started. What happens after that shows on the document's row. */
export async function beginUpload(owner: string, input: Input, file: File, picture: Blob | null): Promise<ActionResult> {
  const result = await startUpload(input);
  if (!result.ok) return result;
  const job: Job = { owner, input, file, picture };
  jobs.set(input.id, job);
  show(input.id, { state: "sending", share: 0 });
  void send(job, result.link);
  return result;
}

/** False when this tab no longer has the file, so it has to be chosen again. */
export function sendAgain(id: string): boolean {
  const job = jobs.get(id);
  if (!job) return false;
  show(id, { state: "sending", share: 0 });
  startUpload(job.input).then(
    (result) => (result.ok ? void send(job, result.link) : stop(id, result.message ?? Object.values(result.fields ?? {})[0])),
    () => stop(id),
  );
  return true;
}

export async function cancelUpload(id: string) {
  const job = jobs.get(id);
  if (job) job.cancelled = true;
  job?.abort?.();
  show(id, { state: "cancelling", share: uploads.get(id)?.share ?? 0 });
  const result = await deleteDocument(id).catch(() => notDeleted);
  if (job) job.cancelled = false;
  if (!result.ok) return stop(id, result.message);
  jobs.delete(id);
  show(id, null);
}
