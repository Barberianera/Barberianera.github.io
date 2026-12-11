-- Barberia Nera customer accounts. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '', phone text not null default '',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
 insert into public.profiles(id,full_name,phone)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),coalesce(new.raw_user_meta_data->>'phone',''))
 on conflict(id) do nothing;
 return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create table if not exists public.appointments (
 id uuid primary key default gen_random_uuid(), booking_ref text unique,
 customer_id uuid not null references auth.users(id) on delete cascade,
 service_name text not null, starts_at timestamptz not null, ends_at timestamptz,
 price_tnd numeric(10,3) not null default 0 check(price_tnd>=0),
 status text not null default 'pending' check(status in ('pending','confirmed','completed','cancelled','cancel_requested','reschedule_requested')),
 reminder_sent_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists appointments_customer_start_idx on public.appointments(customer_id,starts_at desc);
create index if not exists appointments_reminder_idx on public.appointments(starts_at) where reminder_sent_at is null and status='confirmed';

create table if not exists public.appointment_change_requests (
 id uuid primary key default gen_random_uuid(), appointment_id uuid not null references public.appointments(id) on delete cascade,
 customer_id uuid not null references auth.users(id) on delete cascade,
 request_type text not null check(request_type in ('cancel','reschedule')), requested_details text,
 status text not null default 'pending' check(status in ('pending','approved','declined')), created_at timestamptz not null default now()
);
create index if not exists appointment_change_customer_idx on public.appointment_change_requests(customer_id,created_at desc);
create table if not exists public.loyalty_ledger (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references auth.users(id) on delete cascade,
 points integer not null, description text not null default '', created_at timestamptz not null default now()
);
create index if not exists loyalty_customer_idx on public.loyalty_ledger(customer_id,created_at desc);
create table if not exists public.rewards (
 id uuid primary key default gen_random_uuid(), title text not null, description text not null default '',
 points_cost integer not null check(points_cost>0), active boolean not null default true, created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_change_requests enable row level security;
alter table public.loyalty_ledger enable row level security;
alter table public.rewards enable row level security;
drop policy if exists "Customers read own profile" on public.profiles;
create policy "Customers read own profile" on public.profiles for select to authenticated using((select auth.uid())=id);
drop policy if exists "Customers update own profile" on public.profiles;
create policy "Customers update own profile" on public.profiles for update to authenticated using((select auth.uid())=id) with check((select auth.uid())=id);
drop policy if exists "Customers read own appointments" on public.appointments;
create policy "Customers read own appointments" on public.appointments for select to authenticated using((select auth.uid())=customer_id);
-- Deliberately no client write policies for appointments.
drop policy if exists "Customers read own change requests" on public.appointment_change_requests;
create policy "Customers read own change requests" on public.appointment_change_requests for select to authenticated using((select auth.uid())=customer_id);
drop policy if exists "Customers create own change requests" on public.appointment_change_requests;
create policy "Customers create own change requests" on public.appointment_change_requests for insert to authenticated with check(
 (select auth.uid())=customer_id and exists(select 1 from public.appointments a where a.id=appointment_id and a.customer_id=(select auth.uid()))
);
drop policy if exists "Customers read own loyalty points" on public.loyalty_ledger;
create policy "Customers read own loyalty points" on public.loyalty_ledger for select to authenticated using((select auth.uid())=customer_id);
drop policy if exists "Anyone reads active rewards" on public.rewards;
create policy "Anyone reads active rewards" on public.rewards for select to anon,authenticated using(active=true);
grant select,update on public.profiles to authenticated;
grant select on public.appointments to authenticated;
grant select,insert on public.appointment_change_requests to authenticated;
grant select on public.loyalty_ledger to authenticated;
grant select on public.rewards to anon,authenticated;
insert into public.rewards(title,description,points_cost)
select 'Avantage fidélité','Une récompense à définir avec le salon.',100
where not exists(select 1 from public.rewards where title='Avantage fidélité');