-- Allow the roster status dropdown to mark graduated scholars explicitly.
alter table public.profiles
  drop constraint if exists profiles_scholar_status_check;

alter table public.profiles
  add constraint profiles_scholar_status_check
  check (scholar_status in ('Active', 'Old scholar', 'Non-active'));
