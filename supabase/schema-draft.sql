-- Чернетка схеми. Застосовувати після створення проєкту Supabase та перевірки політик безпеки.
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null,
  goal text,
  status text not null default 'active',
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  muscle_groups text[] not null default '{}',
  difficulty text,
  equipment text,
  instructions text,
  media_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.programs (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  description text,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);
create table if not exists public.measurements (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  measured_at date not null default current_date,
  weight_kg numeric(6,2),
  waist_cm numeric(6,2),
  hips_cm numeric(6,2),
  notes text,
  created_at timestamptz not null default now()
);
alter table public.clients enable row level security;
alter table public.exercises enable row level security;
alter table public.programs enable row level security;
alter table public.measurements enable row level security;
create policy "тренер керує власними підопічними" on public.clients for all using (auth.uid() = trainer_id) with check (auth.uid() = trainer_id);
create policy "тренер керує власними вправами" on public.exercises for all using (auth.uid() = trainer_id) with check (auth.uid() = trainer_id);
create policy "тренер керує власними програмами" on public.programs for all using (auth.uid() = trainer_id) with check (auth.uid() = trainer_id);
create policy "тренер керує власними вимірюваннями" on public.measurements for all using (auth.uid() = trainer_id) with check (auth.uid() = trainer_id);
