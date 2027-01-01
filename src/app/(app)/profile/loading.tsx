import { Check, Eye, Lightbulb } from "lucide-react";
import { ProfileFrame } from "@/components/profile-frame";
import { StreakCard } from "@/components/streak";
import { icon } from "@/components/ui/icon";
import { block } from "@/components/ui/waiting";

export default function Loading() {
  return (
    <>
      <p role="status" className="sr-only">
        Loading your profile
      </p>
      {/* The heights are the profile's own, so nothing moves when it arrives. */}
      <ProfileFrame
        person={
          <>
            <div aria-hidden="true" className="waiting size-10 shrink-0 rounded-full bg-border" />
            <div aria-hidden="true" className={`${block} h-5 w-32`} />
          </>
        }
        card={<StreakCard />}
        totals={[
          { label: "Notes explained", icon: <Lightbulb {...icon} />, value: null },
          { label: "Pages marked Got it", icon: <Check {...icon} />, value: null },
          { label: "Pages to look at again", icon: <Eye {...icon} />, value: null },
        ]}
      />
    </>
  );
}
