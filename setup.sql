-- Book Log setup. Run this once in Supabase: SQL Editor > New query > paste > Run.

create table if not exists public.books (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  author text not null default '',
  rating int not null default 0,
  cover_id text not null default '',
  format text not null default 'listen',
  narrator text not null default '',
  finished text not null default '',
  "current" boolean not null default false,
  notes text not null default '',
  sample boolean not null default false,
  added bigint,
  updated bigint
);

alter table public.books enable row level security;
grant select, insert, update, delete on public.books to authenticated;

create policy "Books are private to their owner" on public.books
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Cover pictures
insert into storage.buckets (id, name, public) values ('covers', 'covers', true)
  on conflict (id) do nothing;

create policy "Owners see their covers" on storage.objects for select to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Owners upload covers" on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Owners delete covers" on storage.objects for delete to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- Make one account the owner, who can add people from the app (also needs the "people" edge function
-- in supabase/functions/people). Put the owner's email in, run it once, then reload the app.
-- update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}') || '{"role":"owner"}'
--   where email = 'owner@example.com';
