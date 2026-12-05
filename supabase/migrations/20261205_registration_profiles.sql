-- Keep Auth signups and application profiles in sync.
-- Registration metadata uses requested_scholarship_status/requested_scholar_type;
-- retain the legacy keys as fallbacks for accounts created by older frontends.

begin;

create or replace function public.is_admin()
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
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_requested_status text;
  v_requested_type text;
begin
  v_requested_status := coalesce(
    case
      when new.raw_user_meta_data ->> 'requested_scholarship_status' in ('Scholar', 'Non-Scholar')
        then new.raw_user_meta_data ->> 'requested_scholarship_status'
      when new.raw_user_meta_data ->> 'scholarship_status' in ('Scholar', 'Non-Scholar')
        then new.raw_user_meta_data ->> 'scholarship_status'
      else null
    end,
    'Non-Scholar'
  );

  v_requested_type := case
    when v_requested_status = 'Scholar'
      and coalesce(
        new.raw_user_meta_data ->> 'requested_scholar_type',
        new.raw_user_meta_data ->> 'scholar_type'
      ) in ('Old scholar', 'New scholar')
    then coalesce(
      new.raw_user_meta_data ->> 'requested_scholar_type',
      new.raw_user_meta_data ->> 'scholar_type'
    )
    else null
  end;

  insert into public.profiles (
    id, email, name, first_name, middle_name, last_name, phone, sex,
    birth_date, purok, barangay, municipality, school, year_level, course,
    scholarship_status, scholar_type, requested_scholarship_status,
    requested_scholar_type, role, added_by_admin
  ) values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'first_name',
    new.raw_user_meta_data ->> 'middle_name',
    new.raw_user_meta_data ->> 'last_name',
    new.raw_user_meta_data ->> 'phone',
    new.raw_user_meta_data ->> 'sex',
    nullif(new.raw_user_meta_data ->> 'birth_date', '')::date,
    new.raw_user_meta_data ->> 'purok',
    new.raw_user_meta_data ->> 'barangay',
    new.raw_user_meta_data ->> 'municipality',
    new.raw_user_meta_data ->> 'school',
    new.raw_user_meta_data ->> 'year_level',
    new.raw_user_meta_data ->> 'course',
    'Non-Scholar',
    null,
    v_requested_status,
    v_requested_type,
    'user',
    false
  ) on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

drop policy if exists "Profiles: own read" on public.profiles;
drop policy if exists "Profiles: admin read" on public.profiles;
drop policy if exists "Profiles: own update" on public.profiles;
drop policy if exists "Profiles: admin manage" on public.profiles;

create policy "Profiles: own read"
  on public.profiles for select
  using (auth.uid() = id);
create policy "Profiles: admin read"
  on public.profiles for select
  using (public.is_admin());
create policy "Profiles: own update"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = 'user');
create policy "Profiles: admin manage"
  on public.profiles for all
  using (public.is_admin())
  with check (public.is_admin());

grant select, update on public.profiles to authenticated;

commit;
