import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOutbox, queueFor, sendChange, type SaveStatus, type SendResult } from "@/lib/outbox";
import type { Change } from "@/lib/schemas";

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    map,
    full: false,
    get length() { return map.size; },
    key(i: number) { return [...map.keys()][i] ?? null; },
    getItem(k: string) { return map.get(k) ?? null; },
    setItem(k: string, v: string) {
      if (this.full) throw new Error("QuotaExceededError");
      map.set(k, v);
    },
    removeItem(k: string) { map.delete(k); },
    clear() { map.clear(); },
  };
}

const save = (id: string, term = id, documentId = "d1"): Extract<Change, { type: "saveNote" }> => ({
  type: "saveNote",
  note: { id, documentId, term, meaning: "", color: "yellow", page: null, rects: null, createdAt: "2027-01-18T08:00:00.000Z", boxed: false },
});
const terms = (changes: Change[]) => changes.map((c) => (c.type === "saveNote" ? c.note.term : c.type));
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

let storage: ReturnType<typeof fakeStorage>;
let win: EventTarget;
let doc: EventTarget & { visibilityState: string };

function setup(userId = "a", answer: SendResult = "ok") {
  const sent: Change[] = [];
  const statuses: SaveStatus[] = [];
  const state = { answer };
  const send = vi.fn(async (change: Change) => {
    sent.push(change);
    return state.answer;
  });
  const outbox = createOutbox({ userId, storage, send, onStatus: (s) => statuses.push(s) });
  return { outbox, send, sent, state, status: () => statuses.at(-1) };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-18T12:00:00Z") });
  storage = fakeStorage();
  win = new EventTarget();
  doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("navigator", {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("createOutbox", () => {
  it("stores before sending and removes only after ok", async () => {
    let answer: (r: SendResult) => void = () => {};
    const send = vi.fn(() => {
      expect(storage.map.size).toBe(1);
      return new Promise<SendResult>((resolve) => (answer = resolve));
    });
    const outbox = createOutbox({ userId: "a", storage, send, onStatus: () => {} });
    outbox.push(save("n1"));
    await tick();
    expect(send).toHaveBeenCalledOnce();
    expect(storage.map.size).toBe(1);
    answer("ok");
    await tick();
    expect(storage.map.size).toBe(0);
  });

  it("sends in the order made, even in the same millisecond", async () => {
    const t = setup();
    for (const id of ["1", "2", "3", "4", "5", "6"]) t.outbox.push(save(id), 100);
    await tick(100);
    expect(terms(t.sent)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(t.status()).toEqual({ kind: "saved", refused: 0 });
  });

  it("sends five quick saves of one note once, with the last text", async () => {
    const t = setup();
    for (const term of ["o", "os", "osm", "osmo", "osmos"]) {
      t.outbox.push(save("n1", term), 600);
      await tick(100);
    }
    expect(t.send).not.toHaveBeenCalled();
    expect(t.status()?.kind).toBe("saving");
    await tick(600);
    expect(terms(t.sent)).toEqual(["osmos"]);
  });

  it("sends an edit made while the same note is being sent", async () => {
    const answers: ((r: SendResult) => void)[] = [];
    const sent: Change[] = [];
    const send = (c: Change) => new Promise<SendResult>((resolve) => { sent.push(c); answers.push(resolve); });
    const outbox = createOutbox({ userId: "a", storage, send, onStatus: () => {} });
    outbox.push(save("n1", "old"));
    await tick();
    outbox.push(save("n1", "new"));
    answers[0]!("ok");
    await tick();
    expect(terms(sent)).toEqual(["old", "new"]);
    expect(terms(outbox.pending())).toEqual(["new"]);
  });

  it("retries after 2, 5 and 15 seconds, then on online, a new change or the tab being shown", async () => {
    const t = setup("a", "retry");
    t.outbox.push(save("n1"));
    await tick();
    expect(t.status()?.kind).toBe("retrying");
    for (const [wait, calls] of [[1999, 1], [1, 2], [4999, 2], [1, 3], [14999, 3], [1, 4], [600_000, 4]] as const) {
      await tick(wait);
      expect(t.send).toHaveBeenCalledTimes(calls);
    }
    win.dispatchEvent(new Event("online"));
    await tick();
    expect(t.send).toHaveBeenCalledTimes(5);
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    await tick();
    expect(t.send).toHaveBeenCalledTimes(5);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    await tick();
    expect(t.send).toHaveBeenCalledTimes(6);
    t.state.answer = "ok";
    t.outbox.push(save("n2"));
    await tick();
    expect(t.outbox.pending()).toEqual([]);
    expect(t.status()?.kind).toBe("saved");
  });

  it("tries again for a change made while a failing send was out", async () => {
    const answers: ((r: SendResult) => void)[] = [];
    const send = vi.fn(() => new Promise<SendResult>((resolve) => answers.push(resolve)));
    const outbox = createOutbox({ userId: "a", storage, send, onStatus: () => {} });
    outbox.push(save("n1"));
    await tick();
    outbox.push(save("n2"));
    answers[0]!("retry");
    await tick();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("stops the typing timer too when the send in flight finds you signed out", async () => {
    const answers: ((r: SendResult) => void)[] = [];
    const send = vi.fn(() => new Promise<SendResult>((resolve) => answers.push(resolve)));
    const outbox = createOutbox({ userId: "a", storage, send, onStatus: () => {} });
    outbox.push(save("n1"));
    await tick();
    outbox.push(save("n2"), 600);
    answers[0]!("signed-out");
    await tick(600);
    expect(send).toHaveBeenCalledOnce();
  });

  it("reports a refused change straight after a reload", async () => {
    const first = setup("a", "refused");
    first.outbox.push(save("n1"));
    await tick();
    first.outbox.stop();
    expect(setup().status()).toEqual({ kind: "saved", refused: 1 });
  });

  it("sends a change once even if it can't be removed from storage", async () => {
    storage.removeItem = () => {
      throw new Error("SecurityError");
    };
    let calls = 0;
    // Gives up after a few, so the bug can't hang the test.
    const send = async (): Promise<SendResult> => (++calls < 5 ? "ok" : "retry");
    const outbox = createOutbox({ userId: "a", storage, send, onStatus: () => {} });
    outbox.push(save("n1"));
    await tick();
    expect(calls).toBe(1);
    expect(outbox.pending()).toEqual([]);
  });

  it.each(["ok", "retry"] as const)("sends a change pushed just as a %s send is finishing", async (first) => {
    for (let gap = 0; gap < 10; gap++) {
      storage.map.clear();
      let answer: (r: SendResult) => void = () => {};
      let calls = 0;
      const send = () => (++calls === 1 ? new Promise<SendResult>((resolve) => (answer = resolve)) : Promise.resolve<SendResult>("ok"));
      const outbox = createOutbox({ userId: "a", storage, send, onStatus: () => {} });
      outbox.push(save("n1"));
      await tick();
      answer(first);
      for (let i = 0; i < gap; i++) await null;
      outbox.push(save("n2"));
      await tick();
      expect(outbox.pending(), `after ${gap} microtasks`).toEqual([]);
      outbox.stop();
    }
  });

  it("retries when the lock is refused", async () => {
    let locked = true;
    const request = async (_name: string, run: () => Promise<void>) => {
      if (locked) throw new Error("InvalidStateError");
      return run();
    };
    vi.stubGlobal("navigator", { locks: { request } });
    const t = setup();
    t.outbox.push(save("n1"));
    await tick();
    expect(t.status()?.kind).toBe("retrying");
    locked = false;
    await tick(2000);
    expect(t.sent).toHaveLength(1);
  });

  it("reports and stops when nothing waits and the lock keeps being refused", async () => {
    const request = vi.fn(async () => {
      throw new Error("InvalidStateError");
    });
    vi.stubGlobal("navigator", { locks: { request } });
    const t = setup();
    win.dispatchEvent(new Event("online"));
    await tick(60_000);
    expect(request).toHaveBeenCalledOnce();
    expect(t.status()).toEqual({ kind: "saved", refused: 0 });
  });

  it("drops only the refused changes it is given", async () => {
    const t = setup("a", "refused");
    t.outbox.push(save("n1", "copied"));
    await tick();
    const copied = t.outbox.refused();
    t.outbox.push(save("n2", "refused later"));
    await tick();
    t.outbox.push(save("n3", "waiting"), 600);
    t.outbox.dismiss([...copied, save("n3", "waiting")]);
    expect(terms(t.outbox.refused())).toEqual(["refused later"]);
    expect(terms(t.outbox.pending())).toEqual(["waiting"]);
    expect(t.status()?.refused).toBe(1);
  });

  it("says when a change is held only in memory", async () => {
    const t = setup("a", "signed-out");
    t.outbox.push(save("n1"));
    expect(t.outbox.held()).toBe(false);
    storage.full = true;
    t.outbox.push(save("n2"));
    expect(t.outbox.held()).toBe(true);
    t.outbox.clear();
    expect(t.outbox.held()).toBe(false);
  });

  it("stops saying signed out once another tab has sent the queue", async () => {
    const t = setup("a", "signed-out");
    t.outbox.push(save("n1"));
    await tick();
    storage.map.clear();
    await t.outbox.flush();
    expect(t.status()).toEqual({ kind: "saved", refused: 0 });
    t.state.answer = "ok";
    t.outbox.push(save("n2"));
    await tick();
    expect(terms(t.sent)).toEqual(["n1", "n2"]);
  });

  it("sends a new change when another tab emptied the queue and nothing has reported since", async () => {
    const t = setup("a", "signed-out");
    t.outbox.push(save("n1"));
    await tick();
    storage.map.clear();
    t.state.answer = "ok";
    t.outbox.push(save("n2"));
    await tick();
    expect(terms(t.sent)).toEqual(["n1", "n2"]);
  });

  it("doesn't count a change as held when only its refused mark is in memory", async () => {
    const t = setup("a", "refused");
    t.outbox.push(save("n1"), 10);
    storage.full = true;
    await tick(10);
    expect(t.outbox.refused()).toHaveLength(1);
    expect(t.outbox.held()).toBe(false);
  });

  it("drops only the entries whose keys it is given", () => {
    const t = setup("a", "signed-out");
    t.outbox.push(save("n1", "agreed"), 600);
    const agreed = t.outbox.keys();
    t.outbox.push(save("n2", "added later"), 600);
    t.outbox.drop(agreed);
    expect(terms(t.outbox.pending())).toEqual(["added later"]);
    expect(t.outbox.keys()).toHaveLength(1);
  });

  it("sends what only memory holds from the next outbox given the same memory", async () => {
    storage.full = true;
    const memory = new Map<string, string>();
    const first = createOutbox({ userId: "a", storage, memory, send: async () => "signed-out", onStatus: () => {} });
    first.push(save("n1", "kept"));
    await tick();
    first.stop();
    const sent: Change[] = [];
    createOutbox({ userId: "a", storage, memory, send: async (c) => (sent.push(c), "ok"), onStatus: () => {} });
    await tick();
    expect(terms(sent)).toEqual(["kept"]);
    expect(memory.size).toBe(0);
  });

  it("queues for another person without sending", async () => {
    const memory = new Map<string, string>();
    queueFor({ userId: "b", storage, memory }, save("n1", "theirs"));
    await tick(60_000);
    const b = setup("b", "signed-out");
    await tick();
    expect(terms(b.outbox.pending())).toEqual(["theirs"]);
    expect([...storage.map.keys()].every((key) => key.startsWith("lockin:b:"))).toBe(true);
  });

  it("treats a send that throws as retry", async () => {
    const send = vi.fn(async (): Promise<SendResult> => { throw new Error("boom"); });
    const outbox = createOutbox({ userId: "a", storage, send, onStatus: () => {} });
    outbox.push(save("n1"));
    await tick(2000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(outbox.pending()).toHaveLength(1);
  });

  it("sets a refused change aside, sends the next, and keeps it across a reload", async () => {
    const sent: Change[] = [];
    let status: SaveStatus | undefined;
    const send = async (c: Change): Promise<SendResult> => {
      sent.push(c);
      return terms([c])[0] === "bad" ? "refused" : "ok";
    };
    const options = { userId: "a", storage, send, onStatus: (s: SaveStatus) => (status = s) };
    const outbox = createOutbox(options);
    outbox.push(save("n1", "bad"), 10);
    outbox.push(save("n2", "good"), 10);
    await tick(10);
    expect(terms(sent)).toEqual(["bad", "good"]);
    expect(status).toEqual({ kind: "saved", refused: 1 });
    expect(outbox.pending()).toEqual([]);
    outbox.stop();
    const reloaded = createOutbox(options);
    await tick();
    expect(terms(reloaded.refused())).toEqual(["bad"]);
    expect(sent).toHaveLength(2);
    reloaded.push(save("n1", "fixed"));
    expect(reloaded.refused()).toEqual([]);
  });

  it("keeps a refused change aside when storage is too full to mark it", async () => {
    const t = setup("a", "refused");
    t.outbox.push(save("n1"), 10);
    storage.full = true;
    await tick(10);
    expect(t.send).toHaveBeenCalledOnce();
    expect(t.outbox.refused()).toHaveLength(1);
  });

  it("keeps everything and stops trying when signed out", async () => {
    const t = setup("a", "signed-out");
    t.outbox.push(save("n1"));
    await tick();
    t.outbox.push(save("n2"));
    win.dispatchEvent(new Event("online"));
    await tick(60_000);
    expect(t.send).toHaveBeenCalledOnce();
    expect(t.outbox.pending()).toHaveLength(2);
    expect(t.status()?.kind).toBe("signed-out");
  });

  it("flush ignores the typing delay and resolves when empty or paused", async () => {
    const t = setup();
    t.outbox.push(save("n1"), 600);
    await t.outbox.flush();
    expect(t.sent).toHaveLength(1);
    t.state.answer = "retry";
    t.outbox.push(save("n2"), 600);
    await t.outbox.flush();
    expect(t.outbox.pending()).toHaveLength(1);
  });

  it("sends what is already stored without a new push", async () => {
    const first = setup();
    first.outbox.push(save("n1"), 600);
    first.outbox.stop();
    await tick(600);
    expect(first.send).not.toHaveBeenCalled();
    const second = setup();
    await tick();
    expect(terms(second.sent)).toEqual(["n1"]);
  });

  it("after stop, leaves storage untouched", async () => {
    let answer: (r: SendResult) => void = () => {};
    const send = () => new Promise<SendResult>((resolve) => (answer = resolve));
    const outbox = createOutbox({ userId: "a", storage, send, onStatus: () => {} });
    outbox.push(save("n1"));
    await tick();
    outbox.stop();
    answer("ok");
    await tick();
    expect(storage.map.size).toBe(1);
  });

  it("never lists, sends or clears another user's entries", async () => {
    const a = setup("a", "signed-out");
    a.outbox.push(save("n1", "private"));
    await tick();
    a.outbox.stop();
    const b = setup("b");
    await tick();
    expect(b.outbox.pending()).toEqual([]);
    expect(b.outbox.refused()).toEqual([]);
    expect(b.send).not.toHaveBeenCalled();
    b.outbox.clear();
    expect(storage.map.size).toBe(1);
  });

  it("sends from memory when storage throws", async () => {
    storage.full = true;
    const t = setup("a", "retry");
    t.outbox.push(save("n1"));
    await tick();
    expect(terms(t.outbox.pending())).toEqual(["n1"]);
    t.state.answer = "ok";
    await tick(2000);
    expect(t.outbox.pending()).toEqual([]);
    expect(t.send).toHaveBeenCalledTimes(2);
  });

  it("skips malformed entries and sorts after entries from a faster clock", async () => {
    const future = "lockin:a:999999000000000-x";
    storage.map.set("lockin:a:000000000000001-x", "{oops");
    storage.map.set("lockin:a:000000000000002-x", "null");
    storage.map.set("lockin:a:000000000000003-x", '{"change":{"type":"saveNote"}}');
    storage.map.set("lockin:a:theme", "dark");
    storage.map.set(future, JSON.stringify({ change: save("n1", "earlier") }));
    const t = setup("a", "signed-out");
    t.outbox.push(save("n2", "later"));
    await tick();
    expect(terms(t.outbox.pending())).toEqual(["earlier", "later"]);
    t.outbox.clear();
    expect(storage.map.has("lockin:a:theme")).toBe(true);
  });

  it("keeps an undo's restore when the note is edited before it is sent", () => {
    const t = setup("a", "signed-out");
    t.outbox.push({ ...save("n1", "back"), restore: { step: 3, dueOn: "2027-01-20" } }, 600);
    t.outbox.push(save("n1", "edited"), 600);
    expect(t.outbox.pending()).toEqual([{ ...save("n1", "edited"), restore: { step: 3, dueOn: "2027-01-20" } }]);
  });

  it("keeps one entry per note and per page", () => {
    const t = setup();
    t.outbox.push({ type: "markPage", documentId: "d1", page: 1, state: "got_it" }, 600);
    t.outbox.push({ type: "markPage", documentId: "d1", page: 2, state: "got_it" }, 600);
    t.outbox.push({ type: "markPage", documentId: "d1", page: 1, state: null }, 600);
    t.outbox.push(save("n1"), 600);
    t.outbox.push({ type: "deleteNote", id: "n1", documentId: "d1" }, 600);
    expect(t.outbox.pending()).toEqual([
      { type: "markPage", documentId: "d1", page: 2, state: "got_it" },
      { type: "markPage", documentId: "d1", page: 1, state: null },
      { type: "deleteNote", id: "n1", documentId: "d1" },
    ]);
  });

  it("keeps only the newest words for a page's summary, apart from its mark, across a reload", async () => {
    const t = setup("a", "retry");
    const words = (page: number, body: string): Change => ({ type: "saveSummary", documentId: "d1", page, body });
    t.outbox.push(words(1, "Short jobs"), 600);
    t.outbox.push({ type: "markPage", documentId: "d1", page: 1, state: "got_it" }, 600);
    t.outbox.push(words(2, "Queues"), 600);
    t.outbox.push(words(1, "Short jobs first"), 600);
    const kept = [{ type: "markPage", documentId: "d1", page: 1, state: "got_it" }, words(2, "Queues"), words(1, "Short jobs first")];
    expect(t.outbox.pending("d1")).toEqual(kept);
    t.outbox.stop();
    expect(setup("a", "retry").outbox.pending("d1")).toEqual(kept);
  });

  it("filters and drops by document", () => {
    const t = setup();
    t.outbox.push(save("n1", "one", "d1"), 600);
    t.outbox.push(save("n2", "two", "d2"), 600);
    expect(terms(t.outbox.pending("d2"))).toEqual(["two"]);
    t.outbox.dropDocument("d2");
    expect(terms(t.outbox.pending())).toEqual(["one"]);
  });

  it("sends while holding the lockin-send lock", async () => {
    const request = vi.fn(async (_name: string, run: () => Promise<void>) => run());
    vi.stubGlobal("navigator", { locks: { request } });
    const t = setup();
    t.outbox.push(save("n1"));
    await tick();
    expect(request).toHaveBeenCalledWith("lockin-send", expect.any(Function));
    expect(t.sent).toHaveLength(1);
  });

  it("works without window or document", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);
    const t = setup();
    t.outbox.push(save("n1"));
    await tick();
    t.outbox.stop();
    expect(t.sent).toHaveLength(1);
  });
});

describe("sendChange", () => {
  it.each([
    [204, "ok"], [401, "signed-out"], [400, "refused"], [403, "refused"], [409, "refused"], [200, "retry"], [500, "retry"],
  ])("maps %i to %s", async (status, result) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status })));
    expect(await sendChange("a", save("n1"))).toBe(result);
  });

  it("posts the change with today's date and a time limit", async () => {
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    await sendChange("a", save("n1"));
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("/api/changes");
    expect(init.method).toBe("POST");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init.body))).toEqual({ owner: "a", change: save("n1"), today: "2027-01-18" });
  });

  it("retries when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await sendChange("a", save("n1"))).toBe("retry");
  });
});
