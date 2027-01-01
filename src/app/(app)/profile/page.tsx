import { Check, Eye, Lightbulb, LogOut } from "lucide-react";
import type { Metadata } from "next";
import { signOut } from "@/actions/auth";
import { Count } from "@/components/count";
import { ProfileFrame } from "@/components/profile-frame";
import { Initial, StreakCard } from "@/components/streak";
import { SubmitButton } from "@/components/submit-button";
import { icon } from "@/components/ui/icon";
import { getTotals, listStudyDays } from "@/lib/queries";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Profile" };

export default async function Profile() {
  const viewer = await requireViewer();
  const [days, totals] = await Promise.all([listStudyDays(viewer.id), getTotals(viewer.id)]);
  const name = viewer.name.trim();

  return (
    <ProfileFrame
      owner={viewer.id}
      person={
        <>
          <Initial name={name} large />
          <h1 className="min-w-0 animate-arrive text-[17px] leading-snug font-semibold wrap-anywhere">{name || "Your profile"}</h1>
          <form action={signOut} className="ml-auto shrink-0 animate-arrive">
            <SubmitButton variant="plain">
              <LogOut {...icon} />
              Sign out
            </SubmitButton>
          </form>
        </>
      }
      card={<StreakCard days={days} />}
      totals={[
        { label: "Notes explained", icon: <Lightbulb {...icon} />, value: <Count value={totals.explained} /> },
        { label: "Pages marked Got it", icon: <Check {...icon} />, value: <Count value={totals.gotIt} /> },
        { label: "Pages to look at again", icon: <Eye {...icon} />, value: <Count value={totals.lookAgain} /> },
      ]}
    />
  );
}
