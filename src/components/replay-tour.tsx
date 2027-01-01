"use client";

import { Compass } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { replay } from "@/lib/tour";

// Without an owner it is the loading screen, in the same layout.
export function ReplayTour({ owner }: { owner?: string }) {
  const router = useRouter();
  return (
    <Button
      data-tour="replay"
      variant="quiet"
      className="justify-self-start"
      disabled={!owner}
      onClick={() => {
        replay(owner!);
        router.push("/", { transitionTypes: ["screen"] });
      }}
    >
      <Compass {...icon} />
      Show me around
    </Button>
  );
}
