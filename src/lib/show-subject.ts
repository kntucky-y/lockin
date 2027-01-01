/** Turns the Library to a subject. In place of the address before, so that Back leaves the Library. */
export const showSubject = (id: string) => window.history.replaceState(null, "", `/?s=${id}`);
