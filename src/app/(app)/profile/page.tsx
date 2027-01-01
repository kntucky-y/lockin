import { Check, Eye, Lightbulb, LogOut, User } from "lucide-react";
import type { Metadata } from "next";
import { signOut } from "@/actions/auth";
import { ProfileFrame } from "@/components/profile-frame";
import { StreakCard } from "@/components/streak";
import { SubmitButton } from "@/components/submit-button";
import { icon } from "@/components/ui/icon";
import { getTotals, listStudyDays } from "@/lib/queries";
import { initial } from "@/lib/streak";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Profile" };

export default async function Profile() {
  const viewer = await requireViewer();
  const [days, totals] = await Promise.all([listStudyDays(viewer.id), getTotals(viewer.id)]);
  const name = viewer.name.trim();

  return (
    <ProfileFrame
      person={
        <>
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-medium">
            {initial(name) || <User {...icon} />}
          </span>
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
        { label: "Notes explained", icon: <Lightbulb {...icon} />, value: totals.explained },
        { label: "Pages marked Got it", icon: <Check {...icon} />, value: totals.gotIt },
        { label: "Pages to look at again", icon: <Eye {...icon} />, value: totals.lookAgain },
      ]}
    />
  );
}
