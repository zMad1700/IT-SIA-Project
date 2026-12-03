-- Migration: 20261203_indexing_functions_transactions_procedures.sql
-- Adds composite query indexes, RPC query/reporting functions, atomic stored procedures,
-- and transactional RPC wrappers for ScholarHub workflows.

-- ============================================================================
-- 1. INDEXING (Composite & Filtered Indexes for Common Portal Queries)
-- ============================================================================

create index if not exists profiles_roster_filter_idx
  on public.profiles(role, scholarship_status, scholar_status, school);

create index if not exists help_requests_inbox_idx
  on public.help_requests(source, status, archived_at);

create index if not exists renewal_documents_term_status_idx
  on public.renewal_documents(academic_year, semester, status);

create index if not exists announcements_feed_sort_idx
  on public.announcements(pinned desc, created_at desc);

create index if not exists applications_status_submitted_idx
  on public.applications(status, submitted_at desc);

-- ============================================================================
-- 2. REPORTING & QUERY FUNCTIONS
-- ============================================================================

create or replace function public.get_term_roster_summary(
  p_academic_year text,
  p_semester text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if session_user = 'authenticator' and not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  select jsonb_build_object(
    'academic_year', p_academic_year,
    'semester', p_semester,
    'total_scholars', count(*),
    'old_scholars', count(*) filter (where scholar_status = 'Old scholar'),
    'active_scholars', count(*) filter (where scholar_status = 'Active'),
    'new_scholars', count(*) filter (where is_new_this_term and scholar_status = 'Active'),
    'inactive_scholars', count(*) filter (where scholar_status = 'Non-active'),
    'pending_help_requests', (
      select count(*)
      from public.help_requests
      where source = 'help-center'
        and status = 'Pending'
        and archived_at is null
    )
  )
  into v_result
  from public.scholar_term_records
  where academic_year = p_academic_year
    and semester = p_semester;

  return coalesce(v_result, jsonb_build_object(
    'academic_year', p_academic_year,
    'semester', p_semester,
    'total_scholars', 0,
    'old_scholars', 0,
    'active_scholars', 0,
    'new_scholars', 0,
    'inactive_scholars', 0,
    'pending_help_requests', 0
  ));
end;
$$;

create or replace function public.get_student_renewal_progress(
  p_student_id uuid,
  p_academic_year text default '2026-2027',
  p_semester text default '1st Semester'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if session_user = 'authenticator' and auth.uid() is distinct from p_student_id and not public.is_admin() then
    raise exception 'Unauthorized to inspect another student renewal progress';
  end if;

  select jsonb_build_object(
    'student_id', p_student_id,
    'academic_year', p_academic_year,
    'semester', p_semester,
    'mandatory_submitted', count(*) filter (where document_type in ('COG', 'COR', 'Student ID')),
    'mandatory_approved', count(*) filter (where document_type in ('COG', 'COR', 'Student ID') and status = 'Approved'),
    'mandatory_rejected', count(*) filter (where document_type in ('COG', 'COR', 'Student ID') and status = 'Rejected'),
    'mandatory_pending', count(*) filter (where document_type in ('COG', 'COR', 'Student ID') and status = 'Pending'),
    'optional_submitted', count(*) filter (where document_type = 'Barangay Clearance'),
    'requirements_status', coalesce(
      (select requirements_status from public.profiles where id = p_student_id),
      'Lacking'
    )
  )
  into v_result
  from public.renewal_documents
  where student_id = p_student_id
    and academic_year = p_academic_year
    and semester = p_semester;

  return v_result;
end;
$$;

-- ============================================================================
-- 3. STORED PROCEDURES (Multi-Table Atomic Business Workflows via CALL)
-- Note: Procedures contain no internal COMMIT/ROLLBACK so they run atomically
-- both when invoked directly via `CALL` and inside transactional RPC wrappers.
-- ============================================================================

create or replace procedure public.sp_review_application(
  p_application_id bigint,
  p_reviewer_id uuid,
  p_status text,
  p_reviewer_notes text default null
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student_id uuid;
  v_program_title text;
  v_notif_title text;
  v_notif_message text;
begin
  if session_user = 'authenticator' and not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  if p_status not in ('Draft', 'Submitted', 'Under review', 'Approved', 'Rejected') then
    raise exception 'Invalid application status: %', p_status;
  end if;

  update public.applications
  set status = p_status,
      reviewed_by = coalesce(p_reviewer_id, auth.uid()),
      reviewed_at = now(),
      reviewer_notes = coalesce(nullif(trim(p_reviewer_notes), ''), reviewer_notes)
  where id = p_application_id
  returning student_id into v_student_id;

  if v_student_id is null then
    raise exception 'Application % not found', p_application_id;
  end if;

  select s.title
  into v_program_title
  from public.applications a
  join public.scholarships s on s.id = a.scholarship_id
  where a.id = p_application_id;

  if p_status = 'Approved' then
    update public.profiles
    set scholarship_status = 'Scholar',
        scholar_status = 'Active',
        scholar_type = coalesce(scholar_type, 'Old scholar')
    where id = v_student_id;
  end if;

  v_notif_title := case
    when p_status = 'Approved' then 'Scholarship Grant Approved!'
    when p_status = 'Rejected' then 'Application Decision Update'
    else 'Document Resubmission Requested'
  end;

  v_notif_message := case
    when nullif(trim(p_reviewer_notes), '') is not null
      then format('Status for "%s" updated to %s. Coordinator notes: "%s"', coalesce(v_program_title, 'Scholarship'), p_status, trim(p_reviewer_notes))
    else format('Your application status for "%s" is now %s.', coalesce(v_program_title, 'Scholarship'), p_status)
  end;

  insert into public.notifications (recipient_id, type, title, message, priority)
  values (
    v_student_id,
    'application',
    v_notif_title,
    v_notif_message,
    case when p_status = 'Approved' then 'high' else 'normal' end
  );
end;
$$;

create or replace procedure public.sp_review_renewal_document(
  p_doc_id bigint,
  p_reviewer_id uuid,
  p_status text,
  p_reviewer_notes text default null
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doc record;
  v_approved_required_count int;
  v_new_requirements_status text;
  v_notif_message text;
begin
  if session_user = 'authenticator' and not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  if p_status not in ('Approved', 'Rejected') then
    raise exception 'Invalid renewal document review status: %', p_status;
  end if;

  update public.renewal_documents
  set status = p_status,
      reviewer_notes = nullif(trim(p_reviewer_notes), ''),
      reviewed_at = now(),
      reviewer_id = coalesce(p_reviewer_id, auth.uid())
  where id = p_doc_id
  returning student_id, document_type, academic_year, semester
  into v_doc;

  if v_doc.student_id is null then
    raise exception 'Renewal document % not found', p_doc_id;
  end if;

  select count(*)
  into v_approved_required_count
  from public.renewal_documents
  where student_id = v_doc.student_id
    and academic_year = v_doc.academic_year
    and semester = v_doc.semester
    and document_type in ('COG', 'COR', 'Student ID')
    and status = 'Approved';

  v_new_requirements_status := case
    when v_approved_required_count >= 3 then 'Complete'
    else 'Lacking'
  end;

  update public.profiles
  set requirements_status = v_new_requirements_status
  where id = v_doc.student_id;

  v_notif_message := case
    when nullif(trim(p_reviewer_notes), '') is not null
      then format('Reviewer Remarks: "%s"', trim(p_reviewer_notes))
    when p_status = 'Approved'
      then format('Your %s has been officially verified and approved.', v_doc.document_type)
    else format('Your %s was not approved. Please re-upload a clear copy.', v_doc.document_type)
  end;

  insert into public.notifications (recipient_id, type, title, message, priority)
  values (
    v_doc.student_id,
    case when p_status = 'Approved' then 'verified' else 'warning' end,
    format('Document %s: %s', p_status, v_doc.document_type),
    v_notif_message,
    case when p_status = 'Approved' then 'normal' else 'high' end
  );
end;
$$;

create or replace procedure public.sp_reply_help_ticket(
  p_ticket_id bigint,
  p_admin_id uuid,
  p_reply text,
  p_status text default 'Resolved'
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket record;
  v_clean_reply text;
begin
  if session_user = 'authenticator' and not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  v_clean_reply := trim(coalesce(p_reply, ''));
  if v_clean_reply = '' then
    raise exception 'Reply message cannot be empty';
  end if;

  if p_status not in ('Pending', 'Resolved') then
    raise exception 'Invalid help request status: %', p_status;
  end if;

  update public.help_requests
  set admin_reply = v_clean_reply,
      replied_by = coalesce(p_admin_id, auth.uid()),
      replied_at = now(),
      status = p_status,
      resolved_by = case when p_status = 'Resolved' then coalesce(p_admin_id, auth.uid()) else null end,
      resolved_at = case when p_status = 'Resolved' then now() else null end
  where id = p_ticket_id
  returning student_id, subject
  into v_ticket;

  if v_ticket.student_id is null then
    raise exception 'Help request % not found', p_ticket_id;
  end if;

  insert into public.notifications (recipient_id, type, title, message, priority)
  values (
    v_ticket.student_id,
    'help',
    format('Support Ticket Updated: %s', v_ticket.subject),
    format('Admin reply: "%s%s"', left(v_clean_reply, 100), case when char_length(v_clean_reply) > 100 then '...' else '' end),
    'normal'
  );
end;
$$;

create or replace procedure public.sp_advance_academic_term(
  p_source_year text,
  p_source_sem text,
  p_target_year text,
  p_target_sem text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_promote_year boolean := (p_source_sem = 'Second Semester' and p_target_sem = 'First Semester');
  v_inserted_count int;
begin
  if session_user = 'authenticator' and not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  if not exists (
    select 1 from public.scholar_term_records
    where academic_year = p_source_year and semester = p_source_sem
  ) then
    raise exception 'Source academic term % (%) has no roster records', p_source_sem, p_source_year;
  end if;

  insert into public.scholar_term_records (
    student_id, academic_year, semester, school, year_level, course,
    scholar_type, is_new_this_term, scholar_status, requirements_status,
    graduated_at, randomized_for_demo
  )
  select
    student_id,
    p_target_year,
    p_target_sem,
    school,
    case
      when v_promote_year and scholar_status = 'Active' then
        case year_level
          when '1st Year' then '2nd Year'
          when '2nd Year' then '3rd Year'
          when '3rd Year' then '4th Year'
          else year_level
        end
      else year_level
    end,
    course,
    scholar_type,
    false,
    scholar_status,
    requirements_status,
    graduated_at,
    false
  from public.scholar_term_records
  where academic_year = p_source_year
    and semester = p_source_sem
  on conflict (student_id, academic_year, semester) do nothing;

  get diagnostics v_inserted_count = row_count;

  if v_inserted_count > 0 then
    update public.profiles p
    set school = t.school,
        year_level = t.year_level,
        course = t.course,
        scholar_type = t.scholar_type,
        scholar_status = t.scholar_status,
        requirements_status = t.requirements_status,
        graduated_at = t.graduated_at
    from public.scholar_term_records t
    where t.student_id = p.id
      and t.academic_year = p_target_year
      and t.semester = p_target_sem;
  end if;
end;
$$;

create or replace procedure public.sp_publish_announcement(
  p_author_id uuid,
  p_message text,
  p_category text default 'General Advisory',
  p_target_school text default null,
  p_pinned boolean default false
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_message text;
  v_clean_category text;
  v_clean_school text;
  v_title text;
  v_preview text;
begin
  if session_user = 'authenticator' and not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;

  v_clean_message := trim(coalesce(p_message, ''));
  if v_clean_message = '' then
    raise exception 'Announcement message cannot be empty';
  end if;

  v_clean_category := coalesce(nullif(trim(p_category), ''), 'General Advisory');
  v_clean_school := nullif(trim(p_target_school), '');

  insert into public.announcements (author_id, message, category, target_school, pinned)
  values (coalesce(p_author_id, auth.uid()), v_clean_message, v_clean_category, v_clean_school, coalesce(p_pinned, false));

  v_title := case when coalesce(p_pinned, false) then '[PINNED] ' || v_clean_category else v_clean_category end;
  v_preview := left(v_clean_message, 110) || case when char_length(v_clean_message) > 110 then '...' else '' end;

  insert into public.notifications (recipient_id, type, title, message, target_school, priority)
  select
    p.id,
    'announcement',
    v_title,
    v_preview,
    v_clean_school,
    case when coalesce(p_pinned, false) then 'high' else 'normal' end
  from public.profiles p
  where p.role = 'user'
    and (
      v_clean_school is null
      or lower(trim(coalesce(p.school, ''))) = lower(v_clean_school)
    );
end;
$$;

create or replace procedure public.sp_submit_application(
  p_student_id uuid,
  p_scholarship_id bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app_id bigint;
  v_program_title text;
begin
  if session_user = 'authenticator' and auth.uid() is distinct from p_student_id and not public.is_admin() then
    raise exception 'Students may only submit their own scholarship applications';
  end if;

  select title into v_program_title
  from public.scholarships
  where id = p_scholarship_id and status = 'Open';

  if v_program_title is null then
    raise exception 'Scholarship program % is not open or does not exist', p_scholarship_id;
  end if;

  insert into public.applications (student_id, scholarship_id, status, submitted_at)
  values (p_student_id, p_scholarship_id, 'Submitted', now())
  returning id into v_app_id;

  insert into public.application_requirements (application_id, requirement_id)
  select v_app_id, r.id
  from public.requirements r
  where r.scholarship_id = p_scholarship_id
  on conflict (application_id, requirement_id) do nothing;

  insert into public.notifications (recipient_id, type, title, message, priority)
  values (
    p_student_id,
    'application',
    'Scholarship Application Submitted',
    format('Your application for "%s" has been received and is under administrative review.', v_program_title),
    'normal'
  );
end;
$$;

-- ============================================================================
-- 4. TRANSACTIONAL RPC FUNCTIONS (Callable from Supabase JS via .rpc())
-- PostgreSQL executes each function inside a single atomic transaction:
-- if any step inside the called PROCEDURE fails, all writes roll back.
-- ============================================================================

create or replace function public.rpc_review_application(
  p_application_id bigint,
  p_status text,
  p_reviewer_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  call public.sp_review_application(p_application_id, auth.uid(), p_status, p_reviewer_notes);
  return jsonb_build_object('success', true, 'application_id', p_application_id, 'status', p_status);
end;
$$;

create or replace function public.rpc_review_renewal_document(
  p_doc_id bigint,
  p_status text,
  p_reviewer_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student_id uuid;
  v_req_status text;
begin
  call public.sp_review_renewal_document(p_doc_id, auth.uid(), p_status, p_reviewer_notes);

  select rd.student_id, p.requirements_status
  into v_student_id, v_req_status
  from public.renewal_documents rd
  join public.profiles p on p.id = rd.student_id
  where rd.id = p_doc_id;

  return jsonb_build_object(
    'success', true,
    'doc_id', p_doc_id,
    'status', p_status,
    'student_id', v_student_id,
    'requirements_status', v_req_status
  );
end;
$$;

create or replace function public.rpc_reply_help_ticket(
  p_ticket_id bigint,
  p_reply text,
  p_status text default 'Resolved'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  call public.sp_reply_help_ticket(p_ticket_id, auth.uid(), p_reply, p_status);
  return jsonb_build_object('success', true, 'ticket_id', p_ticket_id, 'status', p_status);
end;
$$;

create or replace function public.rpc_advance_academic_term(
  p_source_year text,
  p_source_sem text,
  p_target_year text,
  p_target_sem text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  call public.sp_advance_academic_term(p_source_year, p_source_sem, p_target_year, p_target_sem);

  select count(*) into v_count
  from public.scholar_term_records
  where academic_year = p_target_year and semester = p_target_sem;

  return jsonb_build_object(
    'success', true,
    'academic_year', p_target_year,
    'semester', p_target_sem,
    'record_count', v_count
  );
end;
$$;

create or replace function public.rpc_publish_announcement(
  p_message text,
  p_category text default 'General Advisory',
  p_target_school text default null,
  p_pinned boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recipient_count int;
begin
  call public.sp_publish_announcement(auth.uid(), p_message, p_category, p_target_school, p_pinned);

  select count(*) into v_recipient_count
  from public.profiles p
  where p.role = 'user'
    and (
      nullif(trim(p_target_school), '') is null
      or lower(trim(coalesce(p.school, ''))) = lower(trim(p_target_school))
    );

  return jsonb_build_object('success', true, 'recipient_count', v_recipient_count);
end;
$$;

create or replace function public.rpc_submit_application(
  p_scholarship_id bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app_id bigint;
begin
  call public.sp_submit_application(auth.uid(), p_scholarship_id);

  select id into v_app_id
  from public.applications
  where student_id = auth.uid() and scholarship_id = p_scholarship_id;

  return jsonb_build_object('success', true, 'application_id', v_app_id);
end;
$$;

-- Restrict RPC & Procedure execution to authenticated sessions (and postgres in SQL Editor).
revoke all on function public.get_term_roster_summary(text, text) from public, anon;
revoke all on function public.get_student_renewal_progress(uuid, text, text) from public, anon;
revoke all on function public.rpc_review_application(bigint, text, text) from public, anon;
revoke all on function public.rpc_review_renewal_document(bigint, text, text) from public, anon;
revoke all on function public.rpc_reply_help_ticket(bigint, text, text) from public, anon;
revoke all on function public.rpc_advance_academic_term(text, text, text, text) from public, anon;
revoke all on function public.rpc_publish_announcement(text, text, text, boolean) from public, anon;
revoke all on function public.rpc_submit_application(bigint) from public, anon;

revoke all on procedure public.sp_review_application(bigint, uuid, text, text) from public, anon;
revoke all on procedure public.sp_review_renewal_document(bigint, uuid, text, text) from public, anon;
revoke all on procedure public.sp_reply_help_ticket(bigint, uuid, text, text) from public, anon;
revoke all on procedure public.sp_advance_academic_term(text, text, text, text) from public, anon;
revoke all on procedure public.sp_publish_announcement(uuid, text, text, text, boolean) from public, anon;
revoke all on procedure public.sp_submit_application(uuid, bigint) from public, anon;

grant execute on function public.get_term_roster_summary(text, text) to authenticated;
grant execute on function public.get_student_renewal_progress(uuid, text, text) to authenticated;
grant execute on function public.rpc_review_application(bigint, text, text) to authenticated;
grant execute on function public.rpc_review_renewal_document(bigint, text, text) to authenticated;
grant execute on function public.rpc_reply_help_ticket(bigint, text, text) to authenticated;
grant execute on function public.rpc_advance_academic_term(text, text, text, text) to authenticated;
grant execute on function public.rpc_publish_announcement(text, text, text, boolean) to authenticated;
grant execute on function public.rpc_submit_application(bigint) to authenticated;

grant execute on procedure public.sp_review_application(bigint, uuid, text, text) to authenticated;
grant execute on procedure public.sp_review_renewal_document(bigint, uuid, text, text) to authenticated;
grant execute on procedure public.sp_reply_help_ticket(bigint, uuid, text, text) to authenticated;
grant execute on procedure public.sp_advance_academic_term(text, text, text, text) to authenticated;
grant execute on procedure public.sp_publish_announcement(uuid, text, text, text, boolean) to authenticated;
grant execute on procedure public.sp_submit_application(uuid, bigint) to authenticated;
