import { applyChange } from "@/lib/changes";
import { sameOrigin } from "@/lib/same-origin";
import { requestSchema } from "@/lib/schemas";
import { getViewer } from "@/lib/viewer";

// Well above the largest change, 5000 characters of text that each take 6 bytes as JSON plus 50 rects.
const MAX_BODY = 100_000;

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

function parse(body: string) {
  try {
    return requestSchema.safeParse(JSON.parse(body)).data;
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return answer(403);
    const viewer = await getViewer();
    if (!viewer) return answer(401);
    // Nobody can be told apart just now, so the queue keeps the change and tries again.
    if (viewer === "unreadable") return answer(503);
    // shortcut: read whole before the check, stream it with a cap if strangers can ever sign in.
    const body = await request.text();
    const input = body.length > MAX_BODY ? undefined : parse(body);
    if (!input) return answer(400);
    // One person's queue must not be saved, or dropped, under whoever signed in next.
    if (input.owner !== viewer.id) return answer(401);
    return answer((await applyChange(viewer.id, input.change, input.today)) === "ok" ? 204 : 409);
  } catch (error) {
    // The error's message can quote a note, so only its SQLSTATE is logged.
    const code = String((error as { code?: unknown } | null)?.code ?? "");
    const sqlstate = /^[0-9A-Z]{5}$/.test(code) ? code : "";
    console.error(`changes failed ${sqlstate}`.trim());
    // Data and constraint errors fail the same way every time, so a retry would block the queue for ever.
    return answer(/^2[23]/.test(sqlstate) ? 400 : 500);
  }
}
