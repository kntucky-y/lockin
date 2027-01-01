import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/define/route";

const getViewer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/viewer", () => ({ getViewer }));
const fetched = vi.fn<typeof fetch>();

const url = "https://en.wiktionary.org/wiki/blorp";
const body = [{ meanings: [{ definitions: [{ definition: "A made-up sound." }] }], sourceUrls: [url] }];

beforeEach(() => {
  getViewer.mockReset().mockResolvedValue({ id: "a" });
  fetched.mockReset().mockResolvedValue(Response.json(body));
  vi.stubGlobal("fetch", fetched);
});
afterEach(() => vi.unstubAllGlobals());

const post = (input: unknown, origin = "http://lockin.test") =>
  POST(new Request("http://lockin.test/api/define", { method: "POST", headers: { host: "lockin.test", origin }, body: typeof input === "string" ? input : JSON.stringify(input) }));

it("answers with the meaning, and sends nothing but the word", async () => {
  const response = await post({ word: "Blorp" });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ word: "Blorp", meaning: "A made-up sound.", url });
  const [address, init] = fetched.mock.calls[0]!;
  expect(address).toBe("https://api.dictionaryapi.dev/api/v2/entries/en/blorp");
  expect(init).toMatchObject({ next: { revalidate: 30 * 24 * 60 * 60 } });
  expect(init?.headers).toBeUndefined();
});

it("writes a word into the address safely", async () => {
  await post({ word: "naïve" });
  await post({ word: "don’t" });
  expect(fetched.mock.calls.map(([address]) => address)).toEqual([
    "https://api.dictionaryapi.dev/api/v2/entries/en/na%C3%AFve",
    "https://api.dictionaryapi.dev/api/v2/entries/en/don't",
  ]);
});

it.each([[{ word: "two words" }], [{ word: "../../x" }], [{ word: "x".repeat(41) }], [{ word: "h2o" }], [{ word: 7 }], [{}], [null], ["not json"]])(
  "refuses %j before asking anyone",
  async (input) => {
    expect((await post(input)).status).toBe(404);
    expect(fetched).not.toHaveBeenCalled();
  },
);

it("is only for this site, and for someone signed in", async () => {
  expect((await post({ word: "blorp" }, "http://elsewhere.test")).status).toBe(403);
  getViewer.mockResolvedValue(null);
  expect((await post({ word: "blorp" })).status).toBe(401);
  getViewer.mockResolvedValue("unreadable");
  expect((await post({ word: "blorp" })).status).toBe(503);
  expect(fetched).not.toHaveBeenCalled();
});

it("has no meaning to give when the dictionary doesn't, and never logs the word", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  fetched.mockResolvedValueOnce(new Response("{}", { status: 404 }));
  expect((await post({ word: "blorp" })).status).toBe(404);
  fetched.mockResolvedValueOnce(Response.json([{ unexpected: true }]));
  expect((await post({ word: "blorp" })).status).toBe(404);
  fetched.mockResolvedValueOnce(new Response("<html>"));
  expect((await post({ word: "blorp" })).status).toBe(404);
  fetched.mockRejectedValueOnce(new Error("no blorp today"));
  expect((await post({ word: "blorp" })).status).toBe(404);
  expect(logged.mock.calls.flat().join(" ")).not.toContain("blorp");
  logged.mockRestore();
});
