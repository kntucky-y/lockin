"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { searchNotes, type Hit } from "@/actions/search";
import { icon } from "@/components/ui/icon";
import { line } from "@/components/ui/waiting";
import { MAX_QUERY } from "@/lib/limits";

const TYPING_MS = 250;

type Found = { query: string; hits: Hit[] | "failed" };
type SearchState = { query: string; setQuery: (query: string) => void; found: Found | null };
const SearchContext = createContext<SearchState | null>(null);

/** Holds what is typed in the header, for the results under it. */
export function SearchProvider({ children }: { children: ReactNode }) {
  const [query, setTyped] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    const wanted = query.trim();
    if (!wanted) return;
    let live = true;
    const timer = setTimeout(() => {
      searchNotes(wanted).then(
        // An answer to what was typed before must not replace this one's.
        (hits) => live && setFound({ query: wanted, hits }),
        () => live && setFound({ query: wanted, hits: "failed" }),
      );
    }, TYPING_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);
  const setQuery = useCallback((query: string) => {
    setTyped(query);
    // The next search starts without this one's results.
    if (!query.trim()) setFound(null);
  }, []);
  const value = useMemo(() => ({ query, setQuery, found }), [query, setQuery, found]);
  return <SearchContext value={value}>{children}</SearchContext>;
}

/** Puts the Library back, as choosing a subject should. */
export function useClearSearch() {
  const setQuery = useContext(SearchContext)?.setQuery;
  return useCallback(() => setQuery?.(""), [setQuery]);
}

export function SearchField({ className }: { className?: string }) {
  const search = useContext(SearchContext);
  return (
    <search className={className}>
      <label className="relative block">
        <span className="sr-only">Search your notes</span>
        <Search {...icon} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          type="search"
          placeholder="Search your notes"
          maxLength={MAX_QUERY}
          autoComplete="off"
          // The waiting screen has no one to hear it, and would lose what is typed.
          disabled={!search}
          value={search?.query ?? ""}
          onChange={(event) => search?.setQuery(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && search?.setQuery("")}
          className="h-11 w-full rounded-control border border-muted bg-surface pr-3 pl-10 text-[1rem] transition-colors duration-200 placeholder:text-muted hover:border-text min-[900px]:h-9 min-[900px]:text-base"
        />
      </label>
    </search>
  );
}

function heading(found: Found | null) {
  if (!found) return "Searching";
  if (found.hits === "failed") return "Search didn't work";
  const { length } = found.hits;
  // The server stops counting there.
  return length === 50 ? "The 50 newest notes" : `${length} ${length === 1 ? "note" : "notes"} found`;
}

/** The Library, until something is typed. */
export function SearchResults({ children }: { children: ReactNode }) {
  const search = useContext(SearchContext);
  if (!search?.query.trim()) return children;
  // The last answer stays while the next one comes, so the list doesn't blink at every letter.
  const { found } = search;
  return (
    <div className="animate-arrive">
      <div role="status">
        <h1 className="mb-4 text-[28px] leading-tight font-semibold tracking-tight">{heading(found)}</h1>
      </div>
      {!found && (
        <div aria-hidden="true" className="px-3">
          <div className={`${line} w-1/2`} />
          <div className={`${line} mt-2 w-2/3 [--wave:1]`} />
        </div>
      )}
      {found?.hits === "failed" && <p className="text-muted">Check your connection, then change a letter to try again.</p>}
      {Array.isArray(found?.hits) && found.hits.length === 0 && <p className="text-muted">No note has that word. Try a shorter one.</p>}
      {Array.isArray(found?.hits) && found.hits.length > 0 && (
        <ul aria-label="Notes found" className="divide-y divide-border">
          {found.hits.map((hit) => (
            <li key={hit.noteId} className="animate-arrive py-1">
              <Link
                href={`/d/${hit.documentId}#note-${hit.noteId}`}
                transitionTypes={["screen"]}
                className="grid gap-0.5 rounded-control px-3 py-3 transition-colors duration-200 hover:bg-text/4"
              >
                <strong className="line-clamp-2 font-medium wrap-anywhere">{hit.term}</strong>
                <span className="line-clamp-2 wrap-anywhere">{hit.meaning || <span className="text-muted">Not explained yet</span>}</span>
                <small className="truncate text-sm text-muted">{hit.documentTitle}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
