import { beforeEach, describe, expect, it, vi } from "vitest";
import { messageFor, problemFor } from "@/lib/import-problems";
import { checkPdf, forgetPdf, forgetPdfs, keepPdf, keepPicture, loadPicture, titleFor } from "@/lib/pdf-files";
import { makePdf } from "../fixtures/make-pdf";

// The real one points at a worker file that only a browser build has.
vi.mock("@/lib/pdfjs", async () => ({ pdfjs: await import("pdfjs-dist/legacy/build/pdf.mjs"), pdfOptions: {} }));
vi.mock("@/actions/uploads", () => ({}));

const MB = 1024 * 1024;
const file = (parts: BlobPart[], name = "a.pdf") => new File(parts, name);

describe("what goes wrong, in words", () => {
  it("names PDF.js's errors", () => {
    expect(problemFor({ name: "PasswordException" })).toBe("locked");
    expect(problemFor({ name: "InvalidPDFException" })).toBe("damaged");
    expect(problemFor({ name: "SomethingNew" })).toBe("damaged");
  });

  it("uses the agreed sentences", () => {
    expect(messageFor("too-big", 72 * MB)).toBe("This PDF is 72 MB. The limit is 50 MB. Try compressing or splitting it.");
    expect(messageFor("not-pdf")).toBe("That file isn't a PDF. Export it as a PDF, then import it.");
    expect(messageFor("locked")).toBe("This PDF is locked. Save a copy without the password, then import it.");
    expect(messageFor("damaged")).toBe("This PDF couldn't be opened. Try downloading it again.");
    expect(messageFor("stopped")).toBe("Upload stopped. Try again.");
  });

  it("never says a file over the limit is 50 MB", () => {
    expect(messageFor("too-big", 50 * MB + 1)).toContain("This PDF is 51 MB.");
  });
});

describe("checkPdf", () => {
  it("counts the pages", async () => {
    const pdf = makePdf([["One"], ["Two (and more)"], ["Three"]]);
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    expect(await checkPdf(file([pdf]))).toMatchObject({ ok: true, pageCount: 3 });
  });

  it("refuses what isn't a PDF, whatever its name or size", async () => {
    expect(await checkPdf(file(["just text"]))).toEqual({ ok: false, problem: "not-pdf" });
    expect(await checkPdf(file([]))).toEqual({ ok: false, problem: "not-pdf" });
    expect(await checkPdf(file([new Uint8Array(51 * MB)]))).toEqual({ ok: false, problem: "not-pdf" });
  });

  it("refuses one over 50 MB, and one that won't open", async () => {
    expect(await checkPdf(file(["%PDF-1.4\n", new Uint8Array(50 * MB)]))).toEqual({ ok: false, problem: "too-big" });
    expect(await checkPdf(file(["%PDF-1.4\nnothing in here"]))).toEqual({ ok: false, problem: "damaged" });
  });
});

describe("titleFor", () => {
  it("is the file's name without .pdf", () => {
    expect(titleFor("CPU scheduling.pdf")).toBe("CPU scheduling");
    expect(titleFor("week 1.v2.PDF")).toBe("week 1.v2");
    expect(titleFor("no ending")).toBe("no ending");
  });

  it("is never empty and never too long", () => {
    expect(titleFor(".pdf")).toBe("Untitled PDF");
    expect(titleFor("  .pdf")).toBe("Untitled PDF");
    expect(titleFor(`${"a".repeat(130)}.pdf`)).toBe("a".repeat(120));
    // The cut must not leave half of a two-unit character.
    expect(titleFor(`${"a".repeat(119)}😀.pdf`)).toBe("a".repeat(119));
  });
});

describe("a page's picture", () => {
  const stores = new Map<string, Map<string, Response>>();
  const picture = (text: string) => Promise.resolve(new Blob([text], { type: "image/jpeg" }));
  const read = async () => {
    const kept = await loadPicture("doc", "me");
    return kept && `${kept.page} ${await kept.file.text()}`;
  };

  beforeEach(() => {
    stores.clear();
    vi.stubGlobal("caches", {
      open: async (name: string) => {
        const store = stores.get(name) ?? new Map<string, Response>();
        stores.set(name, store);
        return {
          put: async (key: string, value: Response) => void store.set(key, value),
          match: async (key: string) => store.get(key)?.clone(),
          delete: async (key: string) => store.delete(key),
        };
      },
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    });
    return () => vi.unstubAllGlobals();
  });

  it("is one for each document, with its page", async () => {
    expect(await read()).toBeNull();
    await keepPicture("doc", "me", 1, picture("first"));
    await keepPicture("doc", "me", 3, picture("third"));
    expect(await read()).toBe("3 third");
    expect(await loadPicture("doc", "someone")).toBeNull();
    expect(await loadPicture("other", "me")).toBeNull();
  });

  it("stays when there is no newer one", async () => {
    await keepPicture("doc", "me", 1, picture("first"));
    await keepPicture("doc", "me", 3, Promise.resolve(null));
    expect(await read()).toBe("1 first");
  });

  it("goes with its PDF", async () => {
    await keepPdf("doc", "me", new Blob(["pdf"]));
    await keepPicture("doc", "me", 1, picture("first"));
    await forgetPdf("doc", "me");
    expect([...stores.values()].flatMap((store) => [...store.keys()])).toEqual([]);
  });

  it("isn't kept once everything was forgotten meanwhile", async () => {
    let finish: (file: Blob) => void = () => {};
    const keeping = keepPicture("doc", "me", 1, new Promise((resolve) => (finish = resolve)));
    await forgetPdfs();
    finish(new Blob(["late"]));
    await keeping;
    expect(stores.size).toBe(0);
  });

  it("is only missing where the browser keeps nothing", async () => {
    vi.stubGlobal("caches", undefined);
    await keepPicture("doc", "me", 1, picture("first"));
    expect(await read()).toBeNull();
  });
});
