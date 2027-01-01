/** "Delete Operating systems, with 4 documents and 61 notes?" */
export function deleteQuestion(name: string, holds: Record<string, number>): string {
  const parts = Object.entries(holds)
    .filter(([, count]) => count)
    .map(([what, count]) => `${count} ${what}${count === 1 ? "" : "s"}`);
  return `Delete ${name}${parts.length ? `, with ${parts.join(" and ")}` : ""}?`;
}
