import { useEffect, useState } from "react";

export type Definition = { word: string; meaning: string; url: string };

/** A dictionary's meaning for one word, or null while there is none to show. */
export function useDefinition(word: string | null): Definition | null {
  const [found, setFound] = useState<Definition | null>(null);
  useEffect(() => {
    if (!word) return;
    const stop = new AbortController();
    fetch("/api/define", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ word }), signal: stop.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((found: Definition | null) => !stop.signal.aborted && setFound(found))
      // Only an extra, so without it the bar is simply shorter.
      .catch(() => {});
    return () => stop.abort();
  }, [word]);
  // The last word's answer isn't this one's.
  return found?.word === word ? found : null;
}
