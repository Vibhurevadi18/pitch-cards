create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  save jsonb,
  rev bigint not null default 1, -- server-side revision: decides which save is newer, not client clocks
  updated_at timestamptz not null default now(),
  check (save is null or pg_column_size(save) < 200000)
);

create function public.profiles_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.rev := case when tg_op = 'INSERT' then 1 else old.rev + 1 end;
  return new;
end $$;

create trigger profiles_touch before insert or update on public.profiles
  for each row execute function public.profiles_touch();

alter table public.profiles enable row level security;

create policy "own row select" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "own row insert" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "own row update" on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);
