-- Store the actual graduation date for Old Scholar profiles.
alter table public.profiles
  add column if not exists graduated_at date;
