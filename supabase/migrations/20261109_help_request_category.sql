alter table public.help_requests
  add column if not exists category text not null default 'General Concern';
