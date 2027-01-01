-- Subject colours become a spot on a palette. Highlights keep their three names.
alter table subjects add column hue smallint, add column strength smallint;

update subjects set
  hue = case color when 'yellow' then 95 when 'blue' then 247 else 12 end,
  strength = case color when 'yellow' then 86 when 'blue' then 30 else 34 end;

alter table subjects
  alter column hue set not null,
  alter column strength set not null,
  add check (hue between 0 and 359),
  add check (strength between 0 and 100),
  drop column color;

-- One row for each day someone studied. The day is the date in their browser.
create table study_days (
  owner text not null check (owner <> ''),
  day date not null,
  primary key (owner, day)
);

revoke all on study_days from public;
grant select, insert on study_days to lockin_app;
alter table study_days enable row level security;
create policy own_rows on study_days
  using (owner = current_setting('app.user_id', true) and owner <> '')
  with check (owner = current_setting('app.user_id', true) and owner <> '');
