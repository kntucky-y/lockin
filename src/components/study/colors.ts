import type { Color } from "@/lib/types";

export const colors: Color[] = ["yellow", "blue", "pink"];
// On the page, which stays white, and in the notes, which follow the theme.
export const markColor: Record<Color, string> = { yellow: "bg-mark-yellow", blue: "bg-mark-blue", pink: "bg-mark-pink" };
export const noteColor: Record<Color, string> = { yellow: "bg-note-yellow", blue: "bg-note-blue", pink: "bg-note-pink" };
