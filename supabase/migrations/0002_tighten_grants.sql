-- Defence in depth: RLS already blocks these, but guests and deletes never need table access.
revoke all on public.profiles from anon;
revoke delete on public.profiles from authenticated;
