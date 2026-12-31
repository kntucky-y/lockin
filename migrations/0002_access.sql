-- The role the app connects as. No password here: the owner turns on login by hand.
create role lockin_app nologin nobypassrls;

revoke all on subjects, documents, notes, page_marks from public;
revoke create on schema public from public;
do $$ begin
  execute format('revoke temporary on database %I from public', current_database());
end $$;
-- New functions are otherwise runnable by every role.
alter default privileges revoke execute on functions from public;

grant usage on schema public to lockin_app;
grant select, insert, update, delete on subjects, documents, notes, page_marks to lockin_app;

alter table subjects enable row level security;
alter table documents enable row level security;
alter table notes enable row level security;
alter table page_marks enable row level security;

-- The setting reads as '' once a transaction that set it ends, so '' must never match.
create policy own_rows on subjects
  using (owner = current_setting('app.user_id', true) and owner <> '')
  with check (owner = current_setting('app.user_id', true) and owner <> '');
create policy own_rows on documents
  using (owner = current_setting('app.user_id', true) and owner <> '')
  with check (owner = current_setting('app.user_id', true) and owner <> '');
create policy own_rows on notes
  using (owner = current_setting('app.user_id', true) and owner <> '')
  with check (owner = current_setting('app.user_id', true) and owner <> '');
create policy own_rows on page_marks
  using (owner = current_setting('app.user_id', true) and owner <> '')
  with check (owner = current_setting('app.user_id', true) and owner <> '');
