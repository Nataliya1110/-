-- FitCoach Studio: базова схема Supabase
-- Виконати в Supabase SQL Editor або через Supabase CLI.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  goal text,
  status text not null default 'active' check (status in ('active','paused','archived')),
  phone text,
  email text,
  birth_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clients_trainer_created_idx on public.clients(trainer_id, created_at desc);

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid references auth.users(id) on delete cascade,
  title text not null,
  muscle_groups text[] not null default '{}',
  difficulty text check (difficulty in ('beginner','intermediate','advanced')),
  equipment text,
  instructions text,
  media_url text,
  created_at timestamptz not null default now()
);
create index if not exists exercises_trainer_idx on public.exercises(trainer_id);

create table if not exists public.programs (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  description text,
  status text not null default 'draft' check (status in ('draft','active','completed','archived')),
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists programs_trainer_idx on public.programs(trainer_id);

create table if not exists public.program_exercises (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  program_id uuid not null references public.programs(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete set null,
  day_number integer not null default 1 check (day_number > 0),
  sort_order integer not null default 0,
  sets integer check (sets is null or sets > 0),
  reps text,
  rest_seconds integer check (rest_seconds is null or rest_seconds >= 0),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists program_exercises_program_idx on public.program_exercises(program_id, day_number, sort_order);

create table if not exists public.measurements (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  measured_at date not null default current_date,
  weight_kg numeric(6,2) check (weight_kg is null or weight_kg > 0),
  height_cm numeric(6,2) check (height_cm is null or height_cm > 0),
  waist_cm numeric(6,2) check (waist_cm is null or waist_cm > 0),
  hips_cm numeric(6,2) check (hips_cm is null or hips_cm > 0),
  chest_cm numeric(6,2) check (chest_cm is null or chest_cm > 0),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists measurements_client_date_idx on public.measurements(client_id, measured_at desc);

create table if not exists public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  program_id uuid references public.programs(id) on delete set null,
  scheduled_at timestamptz,
  completed_at timestamptz,
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  status text not null default 'planned' check (status in ('planned','completed','cancelled')),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists sessions_trainer_date_idx on public.training_sessions(trainer_id, scheduled_at);

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.exercises enable row level security;
alter table public.programs enable row level security;
alter table public.program_exercises enable row level security;
alter table public.measurements enable row level security;
alter table public.training_sessions enable row level security;

drop policy if exists "profile owner access" on public.profiles;
create policy "profile owner access" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "trainer owns clients" on public.clients;
create policy "trainer owns clients" on public.clients for all to authenticated
  using (trainer_id = (select auth.uid())) with check (trainer_id = (select auth.uid()));

drop policy if exists "trainer reads own and shared exercises" on public.exercises;
create policy "trainer reads own and shared exercises" on public.exercises for select to authenticated
  using (trainer_id is null or trainer_id = (select auth.uid()));
drop policy if exists "trainer manages own exercises" on public.exercises;
create policy "trainer manages own exercises" on public.exercises for all to authenticated
  using (trainer_id = (select auth.uid())) with check (trainer_id = (select auth.uid()));

drop policy if exists "trainer owns programs" on public.programs;
create policy "trainer owns programs" on public.programs for all to authenticated
  using (trainer_id = (select auth.uid())) with check (trainer_id = (select auth.uid()));

drop policy if exists "trainer owns program exercises" on public.program_exercises;
create policy "trainer owns program exercises" on public.program_exercises for all to authenticated
  using (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.programs p where p.id = program_id and p.trainer_id = (select auth.uid())
    )
  )
  with check (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.programs p where p.id = program_id and p.trainer_id = (select auth.uid())
    )
  );

drop policy if exists "trainer owns measurements" on public.measurements;
create policy "trainer owns measurements" on public.measurements for all to authenticated
  using (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.clients c where c.id = client_id and c.trainer_id = (select auth.uid())
    )
  )
  with check (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.clients c where c.id = client_id and c.trainer_id = (select auth.uid())
    )
  );

drop policy if exists "trainer owns sessions" on public.training_sessions;
create policy "trainer owns sessions" on public.training_sessions for all to authenticated
  using (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.clients c where c.id = client_id and c.trainer_id = (select auth.uid())
    )
  )
  with check (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.clients c where c.id = client_id and c.trainer_id = (select auth.uid())
    )
  );

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

