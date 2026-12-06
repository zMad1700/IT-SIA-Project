-- Allow the trusted renewal-status trigger to update only profiles.requirements_status.
begin;

create or replace function public.guard_student_managed_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then return new; end if;

  if tg_table_name = 'profiles' then
    if new.id is distinct from old.id
      or new.email is distinct from old.email
      or new.role is distinct from old.role
      or new.scholarship_status is distinct from old.scholarship_status
      or new.scholar_type is distinct from old.scholar_type
      or new.requested_scholarship_status is distinct from old.requested_scholarship_status
      or new.requested_scholar_type is distinct from old.requested_scholar_type
      or new.scholar_status is distinct from old.scholar_status
      or (
        new.requirements_status is distinct from old.requirements_status
        and current_setting('scholarhub.allow_renewal_status_sync', true) is distinct from 'true'
      )
      or new.graduated_at is distinct from old.graduated_at
      or new.added_by_admin is distinct from old.added_by_admin
      or new.created_at is distinct from old.created_at then
      raise exception 'Only an administrator can change account classification or system fields';
    end if;
  elsif tg_table_name = 'applications' then
    if new.student_id is distinct from old.student_id
      or new.reviewed_by is distinct from old.reviewed_by
      or new.reviewed_at is distinct from old.reviewed_at
      or new.reviewer_notes is distinct from old.reviewer_notes
      or new.status not in ('Draft', 'Submitted') then
      raise exception 'Only an administrator can change application decisions';
    end if;
  elsif tg_table_name = 'application_requirements' then
    if new.application_id is distinct from old.application_id
      or new.requirement_id is distinct from old.requirement_id
      or new.reviewed_by is distinct from old.reviewed_by
      or new.reviewed_at is distinct from old.reviewed_at
      or new.notes is distinct from old.notes
      or new.status not in ('Pending', 'Submitted') then
      raise exception 'Only an administrator can review application requirements';
    end if;
  elsif tg_table_name = 'renewal_documents' then
    if new.student_id is distinct from old.student_id
      or new.reviewer_id is distinct from old.reviewer_id
      or new.reviewer_notes is distinct from old.reviewer_notes
      or new.reviewed_at is distinct from old.reviewed_at
      or new.status not in ('Pending', 'Rejected') then
      raise exception 'Only an administrator can approve renewal documents';
    end if;
  elsif tg_table_name = 'help_requests' then
    if current_setting('scholarhub.allow_followup', true) = 'true'
      and new.student_id is not distinct from old.student_id
      and new.status = 'Pending'
      and new.resolved_by is not distinct from old.resolved_by
      and new.resolved_at is not distinct from old.resolved_at
      and new.admin_reply is not distinct from old.admin_reply
      and new.replied_by is not distinct from old.replied_by
      and new.replied_at is not distinct from old.replied_at
      and new.internal_notes is not distinct from old.internal_notes then
      return new;
    end if;
    if new.student_id is distinct from old.student_id
      or new.status is distinct from old.status
      or new.resolved_by is distinct from old.resolved_by
      or new.resolved_at is distinct from old.resolved_at
      or new.admin_reply is distinct from old.admin_reply
      or new.replied_by is distinct from old.replied_by
      or new.replied_at is distinct from old.replied_at
      or new.internal_notes is distinct from old.internal_notes then
      raise exception 'Only an administrator can resolve or annotate help requests';
    end if;
  elsif tg_table_name = 'notifications' then
    if new.recipient_id is distinct from old.recipient_id
      or new.type is distinct from old.type
      or new.title is distinct from old.title
      or new.message is distinct from old.message
      or new.target_school is distinct from old.target_school
      or new.priority is distinct from old.priority
      or new.created_at is distinct from old.created_at then
      raise exception 'Students may only mark their own notifications as read';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.sync_student_renewal_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_approved_required_count int;
  v_student_id uuid;
  v_academic_year text;
  v_semester text;
  v_previous_sync_setting text;
begin
  v_student_id := coalesce(new.student_id, old.student_id);
  v_academic_year := coalesce(new.academic_year, old.academic_year, '2026-2027');
  v_semester := coalesce(new.semester, old.semester, '1st Semester');

  select count(*) into v_approved_required_count
  from public.renewal_documents
  where student_id = v_student_id
    and academic_year = v_academic_year
    and semester = v_semester
    and document_type in ('COG', 'COR', 'Student ID')
    and status = 'Approved';

  v_previous_sync_setting := current_setting('scholarhub.allow_renewal_status_sync', true);
  perform set_config('scholarhub.allow_renewal_status_sync', 'true', true);

  update public.profiles
  set requirements_status = case when v_approved_required_count = 3 then 'Complete' else 'Lacking' end,
      updated_at = now()
  where id = v_student_id;

  perform set_config('scholarhub.allow_renewal_status_sync', coalesce(v_previous_sync_setting, 'false'), true);

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

commit;
