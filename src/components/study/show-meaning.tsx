import { cn } from "@/lib/cn";

/** Stands where a covered meaning would, one line tall, until it is pressed. */
export function ShowMeaning({ term, onPress, className }: { term: string; onPress: () => void; className?: string }) {
  return (
    <button
      type="button"
      data-meaning=""
      aria-label={`Show meaning of ${term}`}
      onClick={onPress}
      className={cn("block min-h-11 w-full animate-arrive rounded-control bg-text/5 text-left text-muted transition-colors duration-200 hover:bg-text/10 hover:text-text min-[900px]:min-h-9", className)}
    >
      Show meaning
    </button>
  );
}
