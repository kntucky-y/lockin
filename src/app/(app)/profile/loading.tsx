import { Check, Eye, Lightbulb } from "lucide-react";
import { ProfileFrame } from "@/components/profile-frame";
import { icon } from "@/components/ui/icon";

const block = "rounded-control bg-border";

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
            <div aria-hidden="true" className="size-10 shrink-0 rounded-full bg-border" />
            <div aria-hidden="true" className={`${block} h-5 w-32`} />
          </>
        }
        card={
          <div aria-hidden="true" className="flex flex-col gap-6 min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between">
            <div className={`${block} h-14 w-40`} />
            <div className="grid gap-2">
              <div className={`${block} h-[120px] w-[210px]`} />
              <div className={`${block} h-[1lh] w-24 text-sm`} />
            </div>
          </div>
        }
        totals={[
          { label: "Notes explained", icon: <Lightbulb {...icon} />, value: null },
          { label: "Pages marked Got it", icon: <Check {...icon} />, value: null },
          { label: "Pages to look at again", icon: <Eye {...icon} />, value: null },
        ]}
      />
    </>
  );
}
