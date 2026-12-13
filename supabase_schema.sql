-- =====================================================================
-- HafidzQu — Supabase PostgreSQL Schema, Admin Approval & RLS
-- Jalankan skrip ini di Supabase Dashboard > SQL Editor
-- Aman dijalankan ulang (idempotent) pada database baru maupun lama.
-- =====================================================================

-- 1. PROFILES (Data pribadi pengguna + peran & status persetujuan Admin)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null default 'Aisyah',
  role text not null default 'member' check (role in ('member', 'admin')),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  avatar_preset_id text default 'ikhwan_peci',
  avatar_photo_url text,
  age_mode text not null default 'dewasa' check (age_mode in ('anak', 'remaja', 'dewasa')),
  qari text not null default 'ar.husary' check (qari in ('ar.husary', 'ar.alafasy')),
  arabic_font_family text not null default 'amiri' check (arabic_font_family in ('amiri', 'scheherazade')),
  arabic_font_size integer not null default 32 check (arabic_font_size between 24 and 44),
  all_juz_unlocked boolean not null default false,
  sound_enabled boolean not null default true,
  streak_days integer not null default 1 check (streak_days >= 0),
  last_active_date text,
  xp integer not null default 0 check (xp >= 0),
  stars integer not null default 0 check (stars >= 0),
  words_mastered integer not null default 0 check (words_mastered >= 0),
  total_attempts integer not null default 0 check (total_attempts >= 0),
  correct_attempts integer not null default 0 check (correct_attempts >= 0),
  daily_stats jsonb not null default '{}'::jsonb,
  solved_mutasyabihat text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migrasi aman jika tabel profiles sudah dibuat sebelumnya (menambahkan kolom yang kurang)
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists display_name text not null default 'Aisyah';
alter table public.profiles add column if not exists role text not null default 'member';
alter table public.profiles add column if not exists approval_status text not null default 'pending';
alter table public.profiles add column if not exists avatar_preset_id text default 'ikhwan_peci';
alter table public.profiles add column if not exists avatar_photo_url text;
alter table public.profiles add column if not exists age_mode text not null default 'dewasa';
alter table public.profiles add column if not exists qari text not null default 'ar.husary';
alter table public.profiles add column if not exists arabic_font_family text not null default 'amiri';
alter table public.profiles add column if not exists arabic_font_size integer not null default 32;
alter table public.profiles add column if not exists all_juz_unlocked boolean not null default false;
alter table public.profiles add column if not exists sound_enabled boolean not null default true;
alter table public.profiles add column if not exists streak_days integer not null default 1;
alter table public.profiles add column if not exists last_active_date text;
alter table public.profiles add column if not exists xp integer not null default 0;
alter table public.profiles add column if not exists stars integer not null default 0;
alter table public.profiles add column if not exists words_mastered integer not null default 0;
alter table public.profiles add column if not exists total_attempts integer not null default 0;
alter table public.profiles add column if not exists correct_attempts integer not null default 0;
alter table public.profiles add column if not exists daily_stats jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists solved_mutasyabihat text[] not null default '{}';
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Bersihkan check constraint lama & kolom NOT NULL lama yang tidak dipakai pada tabel profiles
do $$
declare
  c record;
  col record;
  expected_cols text[] := array[
    'id', 'email', 'display_name', 'role', 'approval_status',
    'avatar_preset_id', 'avatar_photo_url', 'age_mode', 'qari',
    'arabic_font_family', 'arabic_font_size', 'all_juz_unlocked',
    'sound_enabled', 'streak_days', 'last_active_date', 'xp', 'stars',
    'words_mastered', 'total_attempts', 'correct_attempts',
    'daily_stats', 'solved_mutasyabihat', 'created_at', 'updated_at'
  ];
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', c.conname);
  end loop;

  for col in
    select a.attname
    from pg_attribute a
    where a.attrelid = 'public.profiles'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attnotnull
      and a.attidentity = ''
      and a.attgenerated = ''
      and not (a.attname = any(expected_cols))
      and not exists (
        select 1
        from pg_constraint con
        where con.conrelid = a.attrelid
          and con.contype = 'p'
          and a.attnum = any(con.conkey)
      )
  loop
    execute format('alter table public.profiles alter column %I drop not null', col.attname);
  end loop;
end $$;

-- Selaraskan nilai default & data lama agar sesuai skema terbaru
alter table public.profiles alter column age_mode set default 'dewasa';
update public.profiles
set age_mode = 'dewasa'
where age_mode is null or age_mode not in ('anak', 'remaja', 'dewasa');

update public.profiles
set qari = 'ar.husary'
where qari is null or qari not in ('ar.husary', 'ar.alafasy');

update public.profiles
set arabic_font_family = 'amiri'
where arabic_font_family is null or arabic_font_family not in ('amiri', 'scheherazade');

update public.profiles
set arabic_font_size = least(44, greatest(24, coalesce(arabic_font_size, 32)));

update public.profiles
set role = 'member'
where role is null or role not in ('member', 'admin');

update public.profiles
set approval_status = 'pending'
where approval_status is null or approval_status not in ('pending', 'approved', 'rejected');

alter table public.profiles
  add constraint profiles_role_check check (role in ('member', 'admin')),
  add constraint profiles_approval_status_check check (approval_status in ('pending', 'approved', 'rejected')),
  add constraint profiles_age_mode_check check (age_mode in ('anak', 'remaja', 'dewasa')),
  add constraint profiles_qari_check check (qari in ('ar.husary', 'ar.alafasy')),
  add constraint profiles_arabic_font_family_check check (arabic_font_family in ('amiri', 'scheherazade')),
  add constraint profiles_arabic_font_size_check check (arabic_font_size between 24 and 44);

-- Helper SECURITY DEFINER untuk cek admin & status disetujui tanpa rekursi RLS
create or replace function public.is_admin_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and approval_status = 'approved'
  );
$$;

create or replace function public.is_approved_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and approval_status = 'approved'
  );
$$;

-- Trigger pengaman: cegah pengguna non-admin menaikkan role atau menyetujui diri sendiri
create or replace function public.enforce_profile_approval_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  resolved_email text;
  owner_admin_emails text[] := array[
    'kkgpaikablumajang@gmail.com',
    'ridwan@hafidzqu.app'
  ];
begin
  select lower(coalesce(
    nullif(auth.jwt() ->> 'email', ''),
    (select u.email from auth.users u where u.id = new.id),
    new.email,
    ''
  )) into resolved_email;

  -- Pastikan kolom email selalu selaras dengan token/auth.users
  if resolved_email <> '' and (tg_op = 'INSERT' or auth.uid() = new.id) then
    new.email := resolved_email;
  end if;

  if tg_op = 'INSERT' then
    if resolved_email = any(owner_admin_emails) then
      new.role := 'admin';
      new.approval_status := 'approved';
    else
      new.role := 'member';
      new.approval_status := 'pending';
    end if;
    return new;
  end if;

  -- Pada UPDATE via klien/API: hanya admin yang boleh mengubah role atau approval_status
  if auth.uid() is not null and not public.is_admin_user() then
    if resolved_email = any(owner_admin_emails) and auth.uid() = new.id then
      new.role := 'admin';
      new.approval_status := 'approved';
    else
      new.role := old.role;
      new.approval_status := old.approval_status;
    end if;
  end if;

  -- Cegah admin mencabut hak admin miliknya sendiri secara tidak sengaja
  if auth.uid() = new.id and old.role = 'admin' then
    new.role := 'admin';
    new.approval_status := 'approved';
  end if;

  return new;
end;
$$;

-- RPC aman: memastikan akun pemilik/admin utama langsung aktif sebagai admin
-- (hanya membaca email resmi dari auth.users untuk auth.uid() yang sedang login)
create or replace function public.ensure_owner_admin_profile()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  auth_email text;
  fallback_name text;
  owner_admin_emails text[] := array[
    'kkgpaikablumajang@gmail.com',
    'ridwan@hafidzqu.app'
  ];
begin
  if uid is null then
    return false;
  end if;

  select lower(coalesce(u.email, '')),
         coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(u.email, 'Admin'), '@', 1))
  into auth_email, fallback_name
  from auth.users u
  where u.id = uid;

  if auth_email = any(owner_admin_emails) then
    insert into public.profiles (id, email, display_name, role, approval_status)
    values (uid, auth_email, left(fallback_name, 40), 'admin', 'approved')
    on conflict (id) do update
      set email = excluded.email,
          role = 'admin',
          approval_status = 'approved',
          updated_at = now();
    return true;
  end if;

  return false;
end;
$$;

grant execute on function public.ensure_owner_admin_profile() to authenticated;

drop trigger if exists trg_enforce_profile_approval_guard on public.profiles;
create trigger trg_enforce_profile_approval_guard
  before insert or update on public.profiles
  for each row
  execute function public.enforce_profile_approval_guard();

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin_user());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_update_approved_or_admin" on public.profiles;
create policy "profiles_update_approved_or_admin"
  on public.profiles for update
  using ((auth.uid() = id and approval_status = 'approved') or public.is_admin_user())
  with check ((auth.uid() = id and approval_status = 'approved') or public.is_admin_user());

-- 2. LEADERBOARD PUBLIC (Data publik Liga Safir — hanya akun disetujui yang bisa menulis)
create table if not exists public.leaderboard_entries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Hafidz',
  avatar_preset_id text default 'ikhwan_peci',
  avatar_photo_url text,
  xp integer not null default 0 check (xp >= 0),
  streak_days integer not null default 1 check (streak_days >= 0),
  words_mastered integer not null default 0 check (words_mastered >= 0),
  updated_at timestamptz not null default now()
);

alter table public.leaderboard_entries add column if not exists display_name text not null default 'Hafidz';
alter table public.leaderboard_entries add column if not exists avatar_preset_id text default 'ikhwan_peci';
alter table public.leaderboard_entries add column if not exists avatar_photo_url text;
alter table public.leaderboard_entries add column if not exists xp integer not null default 0;
alter table public.leaderboard_entries add column if not exists streak_days integer not null default 1;
alter table public.leaderboard_entries add column if not exists words_mastered integer not null default 0;
alter table public.leaderboard_entries add column if not exists updated_at timestamptz not null default now();

do $$
declare
  c record;
  col record;
  expected_cols text[] := array[
    'user_id', 'display_name', 'avatar_preset_id', 'avatar_photo_url',
    'xp', 'streak_days', 'words_mastered', 'updated_at'
  ];
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.leaderboard_entries'::regclass
      and contype = 'c'
  loop
    execute format('alter table public.leaderboard_entries drop constraint if exists %I', c.conname);
  end loop;

  for col in
    select a.attname
    from pg_attribute a
    where a.attrelid = 'public.leaderboard_entries'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attnotnull
      and a.attidentity = ''
      and a.attgenerated = ''
      and not (a.attname = any(expected_cols))
      and not exists (
        select 1
        from pg_constraint con
        where con.conrelid = a.attrelid
          and con.contype = 'p'
          and a.attnum = any(con.conkey)
      )
  loop
    execute format('alter table public.leaderboard_entries alter column %I drop not null', col.attname);
  end loop;
end $$;

create unique index if not exists idx_leaderboard_user_id_unique on public.leaderboard_entries (user_id);
create index if not exists idx_leaderboard_xp on public.leaderboard_entries (xp desc);

alter table public.leaderboard_entries enable row level security;

drop policy if exists "leaderboard_public_read" on public.leaderboard_entries;
create policy "leaderboard_public_read"
  on public.leaderboard_entries for select
  using (true);

drop policy if exists "leaderboard_insert_own" on public.leaderboard_entries;
create policy "leaderboard_insert_own"
  on public.leaderboard_entries for insert
  with check (auth.uid() = user_id and public.is_approved_user());

drop policy if exists "leaderboard_update_own" on public.leaderboard_entries;
create policy "leaderboard_update_own"
  on public.leaderboard_entries for update
  using (auth.uid() = user_id and public.is_approved_user())
  with check (auth.uid() = user_id and public.is_approved_user());

-- 3. LEVEL PROGRESS (Progres per surah — khusus akun disetujui)
create table if not exists public.level_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  surah_number integer not null check (surah_number between 1 and 114),
  mode text not null check (mode in ('susun_ayat', 'sambung_ayat', 'tadabbur')),
  difficulty integer not null default 1 check (difficulty between 1 and 3),
  completed boolean not null default false,
  best_accuracy integer not null default 0 check (best_accuracy between 0 and 100),
  stars_earned integer not null default 0 check (stars_earned between 0 and 3),
  completed_ayahs integer not null default 0 check (completed_ayahs >= 0),
  completed_ayah_numbers integer[] not null default '{}',
  total_ayahs integer not null default 1 check (total_ayahs >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, surah_number, mode, difficulty)
);

alter table public.level_progress add column if not exists surah_number integer not null default 1;
alter table public.level_progress add column if not exists mode text not null default 'susun_ayat';
alter table public.level_progress add column if not exists difficulty integer not null default 1;
alter table public.level_progress add column if not exists completed boolean not null default false;
alter table public.level_progress add column if not exists best_accuracy integer not null default 0;
alter table public.level_progress add column if not exists stars_earned integer not null default 0;
alter table public.level_progress add column if not exists completed_ayahs integer not null default 0;
alter table public.level_progress add column if not exists completed_ayah_numbers integer[] not null default '{}';
alter table public.level_progress add column if not exists total_ayahs integer not null default 1;
alter table public.level_progress add column if not exists updated_at timestamptz not null default now();

do $$
declare
  c record;
  col record;
  expected_cols text[] := array[
    'user_id', 'surah_number', 'mode', 'difficulty', 'completed',
    'best_accuracy', 'stars_earned', 'completed_ayahs',
    'completed_ayah_numbers', 'total_ayahs', 'updated_at'
  ];
begin
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.level_progress'::regclass
      and con.contype = 'c'
  loop
    execute format('alter table public.level_progress drop constraint if exists %I', c.conname);
  end loop;

  -- Lepas PRIMARY KEY lama jika menyertakan kolom lama (mis. juz_num / surah_num)
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.level_progress'::regclass
      and con.contype = 'p'
      and exists (
        select 1
        from unnest(con.conkey) as k(attnum)
        join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum
        where not (a.attname = any(expected_cols))
      )
  loop
    execute format('alter table public.level_progress drop constraint if exists %I', c.conname);
  end loop;

  -- Hapus NOT NULL pada seluruh kolom lama yang tidak dipakai (mis. juz_num)
  for col in
    select a.attname
    from pg_attribute a
    where a.attrelid = 'public.level_progress'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attnotnull
      and a.attidentity = ''
      and a.attgenerated = ''
      and not (a.attname = any(expected_cols))
  loop
    execute format('alter table public.level_progress alter column %I drop not null', col.attname);
  end loop;
end $$;

delete from public.level_progress a
using public.level_progress b
where a.ctid < b.ctid
  and a.user_id = b.user_id
  and a.surah_number = b.surah_number
  and a.mode = b.mode
  and a.difficulty = b.difficulty;

create unique index if not exists idx_level_progress_conflict
  on public.level_progress (user_id, surah_number, mode, difficulty);

alter table public.level_progress enable row level security;

drop policy if exists "level_progress_own_all" on public.level_progress;
create policy "level_progress_own_all"
  on public.level_progress for all
  using (auth.uid() = user_id and public.is_approved_user())
  with check (auth.uid() = user_id and public.is_approved_user());

-- 4. SRS MURAJAAH (Antrean penguatan ayat — khusus akun disetujui)
create table if not exists public.srs_murajaah (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null,
  surah_number integer not null check (surah_number between 1 and 114),
  surah_name_latin text not null,
  ayah_number integer not null check (ayah_number >= 1),
  arabic text not null,
  translation_id text not null default '',
  audio_url text not null default '',
  interval_days integer not null default 1 check (interval_days in (1, 3, 7, 14)),
  next_review_at timestamptz not null default now(),
  mistake_count integer not null default 1 check (mistake_count >= 1),
  consecutive_correct integer not null default 0 check (consecutive_correct >= 0),
  last_reviewed_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.srs_murajaah add column if not exists item_id text not null default '';
alter table public.srs_murajaah add column if not exists surah_number integer not null default 1;
alter table public.srs_murajaah add column if not exists surah_name_latin text not null default '';
alter table public.srs_murajaah add column if not exists ayah_number integer not null default 1;
alter table public.srs_murajaah add column if not exists arabic text not null default '';
alter table public.srs_murajaah add column if not exists translation_id text not null default '';
alter table public.srs_murajaah add column if not exists audio_url text not null default '';
alter table public.srs_murajaah add column if not exists interval_days integer not null default 1;
alter table public.srs_murajaah add column if not exists next_review_at timestamptz not null default now();
alter table public.srs_murajaah add column if not exists mistake_count integer not null default 1;
alter table public.srs_murajaah add column if not exists consecutive_correct integer not null default 0;
alter table public.srs_murajaah add column if not exists last_reviewed_at timestamptz not null default now();

do $$
declare
  c record;
  col record;
  expected_cols text[] := array[
    'user_id', 'item_id', 'surah_number', 'surah_name_latin', 'ayah_number',
    'arabic', 'translation_id', 'audio_url', 'interval_days',
    'next_review_at', 'mistake_count', 'consecutive_correct', 'last_reviewed_at'
  ];
begin
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.srs_murajaah'::regclass
      and con.contype = 'c'
  loop
    execute format('alter table public.srs_murajaah drop constraint if exists %I', c.conname);
  end loop;

  -- Lepas PRIMARY KEY lama jika menyertakan kolom lama (mis. surah_num / ayah_num)
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.srs_murajaah'::regclass
      and con.contype = 'p'
      and exists (
        select 1
        from unnest(con.conkey) as k(attnum)
        join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum
        where not (a.attname = any(expected_cols))
      )
  loop
    execute format('alter table public.srs_murajaah drop constraint if exists %I', c.conname);
  end loop;

  -- Hapus NOT NULL pada seluruh kolom lama yang tidak dipakai (mis. surah_num / ayah_num)
  for col in
    select a.attname
    from pg_attribute a
    where a.attrelid = 'public.srs_murajaah'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attnotnull
      and a.attidentity = ''
      and a.attgenerated = ''
      and not (a.attname = any(expected_cols))
  loop
    execute format('alter table public.srs_murajaah alter column %I drop not null', col.attname);
  end loop;
end $$;

delete from public.srs_murajaah a
using public.srs_murajaah b
where a.ctid < b.ctid
  and a.user_id = b.user_id
  and a.item_id = b.item_id;

create unique index if not exists idx_srs_murajaah_conflict
  on public.srs_murajaah (user_id, item_id);

alter table public.srs_murajaah enable row level security;

drop policy if exists "srs_murajaah_own_all" on public.srs_murajaah;
create policy "srs_murajaah_own_all"
  on public.srs_murajaah for all
  using (auth.uid() = user_id and public.is_approved_user())
  with check (auth.uid() = user_id and public.is_approved_user());

-- 5. MABAR CHALLENGES (Ruang Tantangan Bareng Teman / Kelas Tahfidz)
create table if not exists public.mabar_challenges (
  code text primary key check (char_length(code) between 4 and 12),
  creator_id uuid not null references auth.users(id) on delete cascade,
  creator_name text not null,
  title text not null check (char_length(title) between 2 and 80),
  surah_number integer not null check (surah_number between 1 and 114),
  surah_name_latin text not null,
  mode text not null check (mode in ('susun_ayat', 'sambung_ayat', 'tadabbur')),
  difficulty integer not null default 1 check (difficulty between 1 and 3),
  range_start integer not null default 1 check (range_start >= 1),
  range_end integer not null default 5 check (range_end >= range_start),
  created_at timestamptz not null default now()
);

alter table public.mabar_challenges enable row level security;

drop policy if exists "mabar_challenges_public_read" on public.mabar_challenges;
create policy "mabar_challenges_public_read"
  on public.mabar_challenges for select
  using (true);

drop policy if exists "mabar_challenges_creator_insert" on public.mabar_challenges;
create policy "mabar_challenges_creator_insert"
  on public.mabar_challenges for insert
  with check (auth.uid() = creator_id and public.is_approved_user());

drop policy if exists "mabar_challenges_creator_delete" on public.mabar_challenges;
create policy "mabar_challenges_creator_delete"
  on public.mabar_challenges for delete
  using (auth.uid() = creator_id and public.is_approved_user());

-- 6. MABAR ENTRIES (Skor & waktu peserta per Ruang Tantangan)
create table if not exists public.mabar_entries (
  challenge_code text not null references public.mabar_challenges(code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_preset_id text default 'ikhwan_peci',
  accuracy integer not null default 0 check (accuracy between 0 and 100),
  duration_sec integer not null default 0 check (duration_sec >= 0),
  xp_earned integer not null default 0 check (xp_earned >= 0),
  stars_earned integer not null default 0 check (stars_earned between 0 and 3),
  completed_at timestamptz not null default now(),
  primary key (challenge_code, user_id)
);

create index if not exists idx_mabar_entries_rank
  on public.mabar_entries (challenge_code, accuracy desc, duration_sec asc);

alter table public.mabar_entries enable row level security;

drop policy if exists "mabar_entries_public_read" on public.mabar_entries;
create policy "mabar_entries_public_read"
  on public.mabar_entries for select
  using (true);

drop policy if exists "mabar_entries_own_insert" on public.mabar_entries;
create policy "mabar_entries_own_insert"
  on public.mabar_entries for insert
  with check (auth.uid() = user_id and public.is_approved_user());

drop policy if exists "mabar_entries_own_update" on public.mabar_entries;
create policy "mabar_entries_own_update"
  on public.mabar_entries for update
  using (auth.uid() = user_id and public.is_approved_user())
  with check (auth.uid() = user_id and public.is_approved_user());

-- Buat baris profil yang belum ada untuk seluruh user di auth.users
insert into public.profiles (id, email, display_name, role, approval_status)
select
  u.id,
  lower(coalesce(u.email, '')),
  left(coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(u.email, 'Hafidz'), '@', 1)), 40),
  case
    when lower(coalesce(u.email, '')) in ('kkgpaikablumajang@gmail.com', 'ridwan@hafidzqu.app')
    then 'admin'
    else 'member'
  end,
  case
    when lower(coalesce(u.email, '')) in ('kkgpaikablumajang@gmail.com', 'ridwan@hafidzqu.app')
    then 'approved'
    else 'pending'
  end
from auth.users u
on conflict (id) do update
  set email = coalesce(nullif(excluded.email, ''), public.profiles.email);

-- Pastikan akun admin utama langsung berstatus Admin & Disetujui
update public.profiles p
set email = lower(u.email), role = 'admin', approval_status = 'approved', updated_at = now()
from auth.users u
where p.id = u.id
  and lower(u.email) in ('kkgpaikablumajang@gmail.com', 'ridwan@hafidzqu.app');

-- Segarkan cache skema API Supabase (PostgREST) agar kolom baru langsung terbaca
notify pgrst, 'reload schema';
