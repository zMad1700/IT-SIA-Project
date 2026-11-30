-- Distinguish registered non-scholars from students on the official scholar roster.
alter table public.profiles add column if not exists scholarship_status text;

update public.profiles
set scholarship_status = case when scholar_type is not null then 'Scholar' else 'Non-Scholar' end
where scholarship_status is null;

alter table public.profiles alter column scholarship_status set default 'Non-Scholar';
alter table public.profiles alter column scholarship_status set not null;
alter table public.profiles drop constraint if exists profiles_scholarship_status_check;
alter table public.profiles add constraint profiles_scholarship_status_check
  check (scholarship_status in ('Scholar', 'Non-Scholar'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (
    id, email, name, first_name, middle_name, last_name, phone, sex, birth_date,
    purok, barangay, municipality, school, year_level, course, scholarship_status, scholar_type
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
    coalesce(
      new.raw_user_meta_data ->> 'scholarship_status',
      case when new.raw_user_meta_data ->> 'scholar_type' is not null then 'Scholar' else 'Non-Scholar' end
    ),
    new.raw_user_meta_data ->> 'scholar_type'
  );
  return new;
end;
$$;
