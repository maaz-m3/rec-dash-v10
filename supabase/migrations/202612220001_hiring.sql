create table public.tl_hiring (
 workspace text primary key,
 revision integer not null default 0,
 payload jsonb not null default '{"jobs":[],"people":[],"applications":[],"events":[]}'::jsonb
);
alter table public.tl_hiring enable row level security;
revoke all on public.tl_hiring from public,anon,authenticated;
grant select,insert,update on public.tl_hiring to service_role;
