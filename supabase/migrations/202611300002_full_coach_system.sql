-- FitCoach Studio: повна система обліку тренера
-- Додаткові таблиці та поля поверх initial_schema.
-- Безпечний повторний запуск: IF NOT EXISTS / ADD COLUMN IF NOT EXISTS.

alter table public.measurements
  add column if not exists body_fat_percent numeric(5,2) check (body_fat_percent is null or (body_fat_percent >= 0 and body_fat_percent <= 100)),
  add column if not exists arm_cm numeric(6,2) check (arm_cm is null or arm_cm > 0),
  add column if not exists thigh_cm numeric(6,2) check (thigh_cm is null or thigh_cm > 0),
  add column if not exists wellbeing text,
  add column if not exists progress_photo_url text;

alter table public.training_sessions
  add column if not exists rpe smallint check (rpe is null or (rpe between 1 and 10)),
  add column if not exists energy_before smallint check (energy_before is null or (energy_before between 1 and 10)),
  add column if not exists energy_after smallint check (energy_after is null or (energy_after between 1 and 10)),
  add column if not exists attendance text not null default 'scheduled'
    check (attendance in ('scheduled','attended','missed','cancelled'));

create table if not exists public.session_exercises (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.training_sessions(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete set null,
  exercise_title text not null,
  sort_order integer not null default 0,
  sets_completed integer check (sets_completed is null or sets_completed > 0),
  reps_completed text,
  weight_kg numeric(7,2) check (weight_kg is null or weight_kg >= 0),
  rpe smallint check (rpe is null or rpe between 1 and 10),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists session_exercises_session_idx
  on public.session_exercises(session_id, sort_order);

create table if not exists public.client_packages (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  total_sessions integer not null check (total_sessions > 0),
  price numeric(10,2) not null default 0 check (price >= 0),
  purchased_at date not null default current_date,
  valid_until date,
  status text not null default 'active' check (status in ('active','completed','expired','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists client_packages_client_idx
  on public.client_packages(client_id, purchased_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  package_id uuid references public.client_packages(id) on delete set null,
  paid_at date not null default current_date,
  amount numeric(10,2) not null check (amount >= 0),
  currency text not null default 'UAH',
  payment_method text,
  status text not null default 'paid' check (status in ('paid','pending','refunded')),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists payments_trainer_date_idx
  on public.payments(trainer_id, paid_at desc);
create index if not exists payments_client_idx
  on public.payments(client_id, paid_at desc);

alter table public.session_exercises enable row level security;
alter table public.client_packages enable row level security;
alter table public.payments enable row level security;

drop policy if exists "trainer owns session exercises" on public.session_exercises;
create policy "trainer owns session exercises" on public.session_exercises
  for all to authenticated
  using (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.training_sessions s
      where s.id = session_id and s.trainer_id = (select auth.uid())
    )
  )
  with check (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.training_sessions s
      where s.id = session_id and s.trainer_id = (select auth.uid())
    )
  );

drop policy if exists "trainer owns client packages" on public.client_packages;
create policy "trainer owns client packages" on public.client_packages
  for all to authenticated
  using (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.clients c
      where c.id = client_id and c.trainer_id = (select auth.uid())
    )
  )
  with check (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.clients c
      where c.id = client_id and c.trainer_id = (select auth.uid())
    )
  );

drop policy if exists "trainer owns payments" on public.payments;
create policy "trainer owns payments" on public.payments
  for all to authenticated
  using (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.clients c
      where c.id = client_id and c.trainer_id = (select auth.uid())
    )
  )
  with check (
    trainer_id = (select auth.uid()) and exists (
      select 1 from public.clients c
      where c.id = client_id and c.trainer_id = (select auth.uid())
    )
  );

-- Підтримуємо updated_at для пакетів.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists client_packages_updated_at on public.client_packages;
create trigger client_packages_updated_at
  before update on public.client_packages
  for each row execute procedure public.set_updated_at();
