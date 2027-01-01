import { isLookupWord, parseDefinition } from "@/lib/define";
import { sameOrigin } from "@/lib/same-origin";
import { getViewer } from "@/lib/viewer";

const DICTIONARY = "https://api.dictionaryapi.dev/api/v2/entries/en/";
const THIRTY_DAYS = 30 * 24 * 60 * 60;

const headers = { "cache-control": "no-store" };
const answer = (status: number) => new Response(null, { status, headers });

async function readWord(request: Request): Promise<string | null> {
  try {
    const { word } = await request.json();
    return typeof word === "string" && isLookupWord(word) ? word : null;
  } catch {
    return null;
  }
}

// Asked from here and not from the browser, so the dictionary sees a word and not who looked it up.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return answer(403);
  const viewer = await getViewer();
  if (!viewer) return answer(401);
  if (viewer === "unreadable") return answer(503);
  const word = await readWord(request);
  if (!word) return answer(404);
  try {
    const response = await fetch(DICTIONARY + encodeURIComponent(word.toLowerCase().replaceAll("’", "'")), {
      signal: AbortSignal.timeout(3000),
      redirect: "error",
      next: { revalidate: THIRTY_DAYS },
    });
    const found = response.ok ? parseDefinition(await response.json()) : null;
    return found ? Response.json({ word, ...found }, { headers }) : answer(404);
  } catch {
    // Nothing of the error, which can hold the word.
    console.error("define failed");
    return answer(404);
  }
}
