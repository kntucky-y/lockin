-- Every child key includes owner, so a row can't hang under another person's row.

create table subjects (
  id uuid primary key default gen_random_uuid(),
  owner text not null check (owner <> ''),
  name text not null check (char_length(name) between 1 and 60),
  color text not null check (color in ('yellow', 'blue', 'pink')),
  exam_on date,
  created_at timestamptz not null default now(),
  unique (id, owner)
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  owner text not null check (owner <> ''),
  subject_id uuid not null,
  title text not null check (char_length(title) between 1 and 120),
  file_path text,
  page_count integer check (page_count between 1 and 5000),
  file_size integer check (file_size between 1 and 50 * 1024 * 1024),
  ready boolean not null default true,
  last_page integer not null default 1 check (last_page between 1 and 5000),
  created_at timestamptz not null default now(),
  unique (id, owner),
  foreign key (subject_id, owner) references subjects (id, owner) on delete cascade,
  check (num_nulls(file_path, page_count, file_size) in (0, 3)),
  -- File storage has no row security, so a row must never name another document's file.
  check (file_path = owner || '/' || id::text || '.pdf')
);
create index on documents (subject_id, owner);

create table notes (
  id uuid primary key,
  owner text not null check (owner <> ''),
  document_id uuid not null,
  term text not null check (char_length(term) between 1 and 1000),
  meaning text not null default '' check (char_length(meaning) <= 4000),
  color text not null check (color in ('yellow', 'blue', 'pink')),
  page integer check (page between 1 and 5000),
  rects jsonb,
  step integer not null default 0 check (step between 0 and 4),
  due_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (document_id, owner) references documents (id, owner) on delete cascade,
  check ((page is null) = (rects is null)),
  check (
    case
      when rects is null then true
      when jsonb_typeof(rects) <> 'array' then false
      else jsonb_array_length(rects) between 1 and 50
        -- Counting the boxes that pass also rejects one with a missing or non-number side.
        and jsonb_array_length(rects) = jsonb_array_length(jsonb_path_query_array(rects,
          'strict $[*] ? (@.x >= 0 && @.x <= 1 && @.y >= 0 && @.y <= 1 && @.w >= 0 && @.w <= 1 && @.h >= 0 && @.h <= 1)'))
    end
  )
);
create index on notes (document_id, owner);

create table page_marks (
  owner text not null check (owner <> ''),
  document_id uuid not null,
  page integer not null check (page between 1 and 5000),
  state text not null check (state in ('got_it', 'look_again')),
  primary key (document_id, page),
  foreign key (document_id, owner) references documents (id, owner) on delete cascade
);
create index on page_marks (document_id, owner);
