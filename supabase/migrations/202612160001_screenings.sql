-- Only the authenticated Pages backend should access this table.
create table if not exists public.talentlens_screenings (
  recruiter text primary key,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  saved_at timestamptz not null default now()
);
alter table public.talentlens_screenings enable row level security;
revoke all on public.talentlens_screenings from public, anon, authenticated;
grant select, insert, update, delete on public.talentlens_screenings to service_role;
