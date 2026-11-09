alter table public.announcements
  add column if not exists category text not null default 'General Advisory',
  add column if not exists target_school text,
  add column if not exists pinned boolean not null default false;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  target_school text,
  priority text not null default 'normal',
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists notifications_recipient_created_idx
  on public.notifications(recipient_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists "Notifications: recipient read" on public.notifications;
drop policy if exists "Notifications: recipient update" on public.notifications;
drop policy if exists "Notifications: recipient delete" on public.notifications;
drop policy if exists "Notifications: admin create" on public.notifications;
drop policy if exists "Notifications: recipient or admin create" on public.notifications;
create policy "Notifications: recipient read"
  on public.notifications for select to authenticated
  using (recipient_id = auth.uid());
create policy "Notifications: recipient update"
  on public.notifications for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy "Notifications: recipient delete"
  on public.notifications for delete to authenticated
  using (recipient_id = auth.uid());
create policy "Notifications: recipient or admin create"
  on public.notifications for insert to authenticated
  with check (recipient_id = auth.uid() or public.is_admin());

alter table public.notifications replica identity full;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
