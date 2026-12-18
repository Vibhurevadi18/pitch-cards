create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  save jsonb,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "own row select" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "own row insert" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "own row update" on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);
