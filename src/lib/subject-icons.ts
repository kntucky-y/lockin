// The names the database keeps. What each looks like is in components/library/subject-icon.tsx.
export const SUBJECT_ICONS = [
  "book-open",
  "calculator",
  "sigma",
  "flask-conical",
  "atom",
  "dna",
  "leaf",
  "heart-pulse",
  "brain",
  "code",
  "cpu",
  "globe",
  "landmark",
  "scale",
  "languages",
  "music",
  "palette",
  "briefcase",
] as const;

export type SubjectIcon = (typeof SUBJECT_ICONS)[number];
