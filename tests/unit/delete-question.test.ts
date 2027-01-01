import { expect, it } from "vitest";
import { deleteQuestion } from "@/lib/delete-question";

it("names what goes", () => {
  expect(deleteQuestion("Operating systems", { document: 4, note: 61 })).toBe("Delete Operating systems, with 4 documents and 61 notes?");
  expect(deleteQuestion("History", { document: 1, note: 0 })).toBe("Delete History, with 1 document?");
  expect(deleteQuestion("History", { document: 0, note: 0 })).toBe("Delete History?");
});
