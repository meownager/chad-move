-- chad-move v1 schema: orgs, profiles, entries, private photo storage, row-level security.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  role text not null check (role in ('electrician','controls_tech','service_tech','other')),
  org_id uuid references public.orgs on delete set null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete restrict,
  created_at timestamptz not null,
  synced_at timestamptz not null default now(),
  project_no text check (char_length(project_no) <= 40),
  task_category text,
  site text check (char_length(site) <= 120),
  mode text not null check (mode in ('verbatim','summary')),
  transcript text not null check (char_length(transcript) between 1 and 20000),
  summary jsonb,
  grounding smallint,
  photo_path text,
  photo_ok boolean,
  photo_issues text[],
  asr_model text,
  asr_ms integer
);
create index if not exists entries_user_time on public.entries (user_id, created_at desc);
create index if not exists entries_project on public.entries (project_no);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select is_admin from public.profiles where id = auth.uid()), false) $$;

create or replace function public.my_org() returns uuid
language sql stable security definer set search_path = '' as
$$ select org_id from public.profiles where id = auth.uid() $$;

alter table public.orgs enable row level security;
alter table public.profiles enable row level security;
alter table public.entries enable row level security;

-- Column-level privileges: users can never grant themselves admin or change org.
revoke all on public.orgs, public.profiles, public.entries from anon;
revoke insert, update, delete on public.orgs, public.profiles, public.entries from authenticated;
grant select on public.orgs, public.profiles, public.entries to authenticated;
grant insert (id, full_name, role) on public.profiles to authenticated;
grant update (full_name, role) on public.profiles to authenticated;
grant insert on public.entries to authenticated;
grant delete on public.entries to authenticated;

create policy "orgs: members and admins read" on public.orgs for select to authenticated
  using (id = public.my_org() or public.is_admin());

create policy "profiles: read own or admin" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "profiles: create own" on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy "profiles: edit own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Entries are append-only for workers (audit trail); only admins delete.
create policy "entries: read own or admin" on public.entries for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "entries: create own" on public.entries for insert to authenticated
  with check (user_id = auth.uid());
create policy "entries: admin delete" on public.entries for delete to authenticated
  using (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', false, 5242880, array['image/jpeg']),
  ('branding', 'branding', false, 2097152, array['image/png','image/jpeg','image/svg+xml'])
on conflict (id) do nothing;

create policy "photos: upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: read own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "photos: admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_admin());
create policy "branding: org members read" on storage.objects for select to authenticated
  using (bucket_id = 'branding' and ((storage.foldername(name))[1] = public.my_org()::text or public.is_admin()));
