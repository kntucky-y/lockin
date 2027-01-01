export type ImportProblem = "not-pdf" | "too-big" | "locked" | "damaged" | "stopped";

// By the names PDF.js gives its errors.
export const problemFor = (error: { name: string }): ImportProblem => (error.name === "PasswordException" ? "locked" : "damaged");

export function messageFor(problem: ImportProblem, fileSize = 0): string {
  return {
    "not-pdf": "That file isn't a PDF. Export it as a PDF, then import it.",
    // Rounded up, so one just over the limit never reads as 50.
    "too-big": `This PDF is ${Math.ceil(fileSize / 1024 ** 2)} MB. The limit is 50 MB. Try compressing or splitting it.`,
    locked: "This PDF is locked. Save a copy without the password, then import it.",
    damaged: "This PDF couldn't be opened. Try downloading it again.",
    stopped: "Upload stopped. Try again.",
  }[problem];
}
