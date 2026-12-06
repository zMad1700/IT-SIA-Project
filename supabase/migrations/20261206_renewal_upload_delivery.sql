-- Make student renewal uploads durable, private, and visible to administrators.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'renewal-documents',
  'renewal-documents',
  false,
  2097152,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 2097152,
    allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

alter table public.renewal_documents enable row level security;

drop policy if exists "Renewal docs: student read own" on public.renewal_documents;
drop policy if exists "Renewal docs: student insert own" on public.renewal_documents;
drop policy if exists "Renewal docs: student update own" on public.renewal_documents;
drop policy if exists "Renewal docs: admin manage all" on public.renewal_documents;

create policy "Renewal docs: student read own"
  on public.renewal_documents for select to authenticated
  using (student_id = auth.uid());
create policy "Renewal docs: student insert own"
  on public.renewal_documents for insert to authenticated
  with check (student_id = auth.uid());
create policy "Renewal docs: student update own"
  on public.renewal_documents for update to authenticated
  using (student_id = auth.uid() and status in ('Pending', 'Rejected'))
  with check (student_id = auth.uid());
create policy "Renewal docs: admin manage all"
  on public.renewal_documents for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Renewal docs: student upload" on storage.objects;
drop policy if exists "Renewal docs: student read own" on storage.objects;
drop policy if exists "Renewal docs: admin all" on storage.objects;

create policy "Renewal docs: student upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'renewal-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Renewal docs: student read own"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'renewal-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
create policy "Renewal docs: admin all"
  on storage.objects for all to authenticated
  using (bucket_id = 'renewal-documents' and public.is_admin())
  with check (bucket_id = 'renewal-documents' and public.is_admin());

create or replace function public.notify_admin_of_renewal_upload()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student_name text;
  v_student_school text;
begin
  if tg_op = 'UPDATE' then
    if new.file_url is not distinct from old.file_url
      and new.file_name is not distinct from old.file_name then
      return new;
    end if;
  end if;

  select coalesce(nullif(p.name, ''), p.email), p.school
    into v_student_name, v_student_school
  from public.profiles p
  where p.id = new.student_id;

  insert into public.notifications (
    recipient_id, type, title, message, target_school, priority
  )
  select
    p.id,
    'renewal',
    'New renewal document to review',
    coalesce(v_student_name, 'A student') || ' submitted ' || new.document_type
      || ' for ' || new.semester || ', ' || new.academic_year || '.',
    v_student_school,
    'high'
  from public.profiles p
  where p.role = 'admin';

  return new;
end;
$$;

drop trigger if exists notify_admin_of_renewal_upload on public.renewal_documents;
create trigger notify_admin_of_renewal_upload
  after insert or update on public.renewal_documents
  for each row execute function public.notify_admin_of_renewal_upload();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

commit;
