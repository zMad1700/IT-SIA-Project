-- Persist the complete scholarship application form and keep its attachment private.
begin;

alter table public.applications
  add column if not exists gwa numeric(4,2),
  add column if not exists household_income text,
  add column if not exists statement text,
  add column if not exists file_path text,
  add column if not exists file_name text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'application-files',
  'application-files',
  false,
  5242880,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "Application files: student upload own" on storage.objects;
drop policy if exists "Application files: student read own and admin" on storage.objects;
drop policy if exists "Application files: student delete own" on storage.objects;
drop policy if exists "Application files: admin manage" on storage.objects;

create policy "Application files: student upload own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'application-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Application files: student read own and admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'application-files'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
create policy "Application files: student delete own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'application-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Application files: admin manage"
  on storage.objects for all to authenticated
  using (bucket_id = 'application-files' and public.is_admin())
  with check (bucket_id = 'application-files' and public.is_admin());

drop function if exists public.rpc_submit_application(bigint);
drop function if exists public.rpc_submit_application(bigint, numeric, text, text, text, text);
create function public.rpc_submit_application(
  p_scholarship_id bigint,
  p_gwa numeric default null,
  p_household_income text default null,
  p_statement text default null,
  p_file_path text default null,
  p_file_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student_id uuid := auth.uid();
  v_application_id bigint;
  v_program_title text;
begin
  if v_student_id is null then
    raise exception 'Sign in before submitting an application.';
  end if;
  if public.is_admin() then
    raise exception 'Administrator accounts cannot submit student applications.';
  end if;
  if p_gwa is null or p_gwa < 1 or p_gwa > 5 then
    raise exception 'Enter a valid GWA from 1.00 to 5.00.';
  end if;
  if nullif(trim(p_household_income), '') is null or nullif(trim(p_statement), '') is null then
    raise exception 'Income bracket and statement are required.';
  end if;
  if p_file_path is not null and (
    split_part(p_file_path, '/', 1) <> v_student_id::text
    or p_file_path like '%..%'
  ) then
    raise exception 'Invalid application attachment path.';
  end if;

  select title into v_program_title
  from public.scholarships
  where id = p_scholarship_id and status = 'Open';
  if v_program_title is null then
    raise exception 'This scholarship is not open.';
  end if;

  insert into public.applications (
    student_id, scholarship_id, status, submitted_at, gwa,
    household_income, statement, file_path, file_name,
    reviewer_notes, reviewed_by, reviewed_at
  ) values (
    v_student_id, p_scholarship_id, 'Submitted', now(), p_gwa,
    trim(p_household_income), trim(p_statement), p_file_path, p_file_name,
    null, null, null
  )
  on conflict (student_id, scholarship_id) do update set
    status = 'Submitted',
    submitted_at = excluded.submitted_at,
    gwa = excluded.gwa,
    household_income = excluded.household_income,
    statement = excluded.statement,
    file_path = coalesce(excluded.file_path, applications.file_path),
    file_name = coalesce(excluded.file_name, applications.file_name),
    updated_at = now()
  where applications.status in ('Draft', 'Submitted')
  returning id into v_application_id;

  if v_application_id is null then
    raise exception 'This application is already under review or has a final decision.';
  end if;

  insert into public.application_requirements (application_id, requirement_id)
  select v_application_id, r.id
  from public.requirements r
  where r.scholarship_id = p_scholarship_id
  on conflict (application_id, requirement_id) do nothing;

  insert into public.notifications (recipient_id, type, title, message, priority)
  values (
    v_student_id,
    'application',
    'Scholarship Application Submitted',
    format('Your application for "%s" has been received and is under administrative review.', v_program_title),
    'normal'
  );

  return jsonb_build_object('success', true, 'application_id', v_application_id);
end;
$$;

revoke all on function public.rpc_submit_application(bigint, numeric, text, text, text, text) from public, anon;
grant execute on function public.rpc_submit_application(bigint, numeric, text, text, text, text) to authenticated;

commit;
