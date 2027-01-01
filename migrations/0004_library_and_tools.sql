-- Only adds, so the version of the app that is running keeps working on these tables.
alter table subjects add column icon text not null default 'book-open' check (icon ~ '^[a-z-]{1,30}$');

-- When the reader last stayed on a page of it.
alter table documents add column read_at timestamptz;

-- The date in the browser when the mark became what it is. Marks from before this have none.
alter table page_marks add column marked_on date;

-- A box drawn around part of a page. Coalesced, since a check that comes out null passes.
alter table notes
  add column boxed boolean not null default false,
  add check (not boxed or coalesce(jsonb_array_length(rects), 0) = 1);

create table page_summaries (
  owner text not null check (owner <> ''),
  document_id uuid not null,
  page integer not null check (page between 1 and 5000),
  body text not null check (char_length(body) between 1 and 500),
  primary key (document_id, page),
  foreign key (document_id, owner) references documents (id, owner) on delete cascade
);
create index on page_summaries (document_id, owner);

revoke all on page_summaries from public;
grant select, insert, update, delete on page_summaries to lockin_app;
alter table page_summaries enable row level security;
create policy own_rows on page_summaries
  using (owner = current_setting('app.user_id', true) and owner <> '')
  with check (owner = current_setting('app.user_id', true) and owner <> '');
