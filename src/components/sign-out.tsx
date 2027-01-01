"use client";

import { LogOut } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { signOut } from "@/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { icon } from "@/components/ui/icon";
import { Toast } from "@/components/ui/toast";
import { endSession } from "@/lib/focus-session";
import { forgetPdfs } from "@/lib/pdf-files";
import { useAutosave } from "@/lib/use-autosave";

const WAIT_MS = 10_000;
const FAILED = "Couldn't sign out. Your changes are still here. Check your connection and try again.";

/** Without an owner, as on a page that didn't load, whoever is signed in is signed out. */
export function SignOut({ owner, className }: { owner?: string; className?: string }) {
  const { outbox } = useAutosave();
  const [busy, setBusy] = useState(false);
  // The queued changes the dialog says would be deleted.
  const [agreed, setAgreed] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const titleId = useId();
  const form = useRef<HTMLFormElement>(null);
  // Someone who has left the screen no longer means to sign out.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const queued = () => outbox?.keys() ?? [];

  // Only what the person agreed to lose is deleted. Anything added since stays, for their next sign-in.
  async function leave(deleting: string[]) {
    setBusy(true);
    setFailed(false);
    try {
      await signOut(new FormData(form.current!));
    } catch (error) {
      // A server action's redirect arrives as a thrown error, "NEXT_REDIRECT;push;/sign-in;307;".
      const [kind, , to] = String((error as { digest?: unknown }).digest).split(";");
      if (kind !== "NEXT_REDIRECT") {
        setFailed(true);
        setBusy(false);
      } else if (to === "/sign-in") {
        outbox?.drop(deleting);
      } else {
        // Someone else is signed in, so nothing was signed out and nothing is deleted.
        setOpen(false);
        setBusy(false);
      }
    }
  }

  async function submit(event: FormEvent) {
    // First, while this is surely still their page. Staying after all only means downloading again.
    void forgetPdfs();
    if (owner) endSession(owner);
    // With nothing queued, the form posts as it would without this.
    if (!queued().length) return;
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    let limit: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([outbox?.flush(), new Promise((resolve) => (limit = setTimeout(resolve, WAIT_MS)))]);
    clearTimeout(limit);
    if (!here.current) return;
    const left = queued();
    if (!left.length) return leave([]);
    setBusy(false);
    setAgreed(left);
    setOpen(true);
  }

  // The failure was about this visit to the dialog, so it doesn't follow the person out as a message.
  function stay() {
    setOpen(false);
    setFailed(false);
  }

  function anyway() {
    // Another tab may have queued more since the person was asked.
    const now = queued();
    if (now.some((key) => !agreed.includes(key))) return setAgreed(now);
    void leave(agreed);
  }

  const unsaved = agreed.length;
  const one = unsaved === 1;
  return (
    <form ref={form} action={signOut} onSubmit={submit} className={className}>
      <input type="hidden" name="owner" value={owner ?? ""} />
      <SubmitButton variant="plain" busy={busy && !open}>
        <LogOut {...icon} />
        Sign out
      </SubmitButton>
      {/* The button was disabled while it was busy, so the dialog has no opener to give focus back to. */}
      <Dialog open={open} titleId={titleId} busy={busy} onClose={stay} onClosed={() => form.current?.querySelector("button")?.focus()}>
        <div className="grid gap-4">
          <h2 id={titleId} className="text-[22px] leading-snug font-semibold">
            {unsaved} {one ? "change isn't" : "changes aren't"} saved yet
          </h2>
          <p className="text-muted">Signing out deletes {one ? "it" : "them"} from this browser.</p>
          {failed && (
            <p role="alert" className="text-danger">
              {FAILED}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="danger" busy={busy} onClick={anyway}>
              Sign out anyway
            </Button>
            <Button autoFocus disabled={busy} onClick={stay}>
              Stay
            </Button>
          </div>
        </div>
      </Dialog>
      <Toast message={failed && !open ? FAILED : null} onClose={() => setFailed(false)} />
    </form>
  );
}
