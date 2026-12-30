-- ============================================================================
-- Rain Manga — Supabase Postgres Schema (Bolt / Lovable / Supabase Ready)
-- Paste into your Supabase SQL Editor and click Run.
-- ============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
create policy "Users manage own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create table if not exists public.library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  manga_id text not null,
  title text not null,
  cover_url text,
  status text not null default 'reading'
    check (status in ('reading', 'plan', 'completed')),
  original_lang text,
  year integer,
  updated_at timestamptz not null default now(),
  unique (user_id, manga_id)
);

create index if not exists idx_library_user on public.library (user_id, updated_at desc);
alter table public.library enable row level security;
create policy "Users manage own library" on public.library
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.reading_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  manga_id text not null,
  manga_title text not null,
  cover_url text,
  chapter_id text not null,
  chapter_number text,
  chapter_title text,
  page_index integer not null default 0,
  total_pages integer not null default 1,
  last_read_at timestamptz not null default now(),
  unique (user_id, manga_id)
);

create index if not exists idx_progress_user on public.reading_progress (user_id, last_read_at desc);
alter table public.reading_progress enable row level security;
create policy "Users manage own reading progress" on public.reading_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.reader_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  mode text not null default 'vertical' check (mode in ('vertical', 'page')),
  theme text not null default 'oled' check (theme in ('oled', 'dark', 'sepia', 'light')),
  width text not null default 'comfortable' check (width in ('compact', 'comfortable', 'full')),
  data_saver boolean not null default false,
  preferred_lang text not null default 'en',
  updated_at timestamptz not null default now()
);

alter table public.reader_settings enable row level security;
create policy "Users manage own reader settings" on public.reader_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
