-- Migration: 20261203_help_requests_thread.sql
-- Adds jsonb `thread` column to help_requests and updates reply/follow-up procedures
-- so conversational ticket threads persist cleanly in Supabase.

alter table public.help_requests
  add column if not exists thread jsonb;

create or replace function public.guard_student_managed_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if tg_table_name = 'profiles' then
    if new.id is distinct from old.id or new.email is distinct from old.email or new.role is distinct from old.role
      or new.scholarship_status is distinct from old.scholarship_status or new.scholar_type is distinct from old.scholar_type
      or new.requested_scholarship_status is distinct from old.requested_scholarship_status
      or new.requested_scholar_type is distinct from old.requested_scholar_type
      or new.scholar_status is distinct from old.scholar_status or new.requirements_status is distinct from old.requirements_status
      or new.graduated_at is distinct from old.graduated_at or new.added_by_admin is distinct from old.added_by_admin
      or new.created_at is distinct from old.created_at then
      raise exception 'Only an administrator can change account classification or system fields';
    end if;
  elsif tg_table_name = 'applications' then
    if new.student_id is distinct from old.student_id or new.reviewed_by is distinct from old.reviewed_by
      or new.reviewed_at is distinct from old.reviewed_at or new.reviewer_notes is distinct from old.reviewer_notes
      or new.status not in ('Draft', 'Submitted') then
      raise exception 'Only an administrator can change application decisions';
    end if;
  elsif tg_table_name = 'application_requirements' then
    if new.application_id is distinct from old.application_id or new.requirement_id is distinct from old.requirement_id
      or new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at
      or new.notes is distinct from old.notes or new.status not in ('Pending', 'Submitted') then
      raise exception 'Only an administrator can review application requirements';
    end if;
  elsif tg_table_name = 'renewal_documents' then
    if new.student_id is distinct from old.student_id or new.reviewer_id is distinct from old.reviewer_id
      or new.reviewer_notes is distinct from old.reviewer_notes or new.reviewed_at is distinct from old.reviewed_at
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
    if new.student_id is distinct from old.student_id or new.status is distinct from old.status
      or new.resolved_by is distinct from old.resolved_by or new.resolved_at is distinct from old.resolved_at
      or new.admin_reply is distinct from old.admin_reply or new.replied_by is distinct from old.replied_by
      or new.replied_at is distinct from old.replied_at or new.internal_notes is distinct from old.internal_notes then
      raise exception 'Only an administrator can resolve or annotate help requests';
    end if;
  elsif tg_table_name = 'notifications' then
    if new.recipient_id is distinct from old.recipient_id or new.type is distinct from old.type
      or new.title is distinct from old.title or new.message is distinct from old.message
      or new.target_school is distinct from old.target_school or new.priority is distinct from old.priority
      or new.created_at is distinct from old.created_at then
      raise exception 'Students may only mark their own notifications as read';
    end if;
  end if;
  return new;
end $$;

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

  update public.help_requests hr
  set admin_reply = v_clean_reply,
      replied_by = coalesce(p_admin_id, auth.uid()),
      replied_at = now(),
      status = p_status,
      resolved_by = case when p_status = 'Resolved' then coalesce(p_admin_id, auth.uid()) else null end,
      resolved_at = case when p_status = 'Resolved' then now() else null end,
      thread = coalesce(
        hr.thread,
        case
          when hr.message is not null then jsonb_build_array(
            jsonb_build_object(
              'sender', 'student',
              'senderName', coalesce((select p.name from public.profiles p where p.id = hr.student_id), 'Student'),
              'text', hr.message,
              'createdAt', hr.created_at
            )
          )
          else '[]'::jsonb
        end
      ) || jsonb_build_array(
        jsonb_build_object(
          'sender', 'admin',
          'senderName', 'Scholarship Administration',
          'text', v_clean_reply,
          'createdAt', now()
        )
      )
  where hr.id = p_ticket_id
  returning hr.student_id, hr.subject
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

create or replace procedure public.sp_student_followup_help_ticket(
  p_ticket_id bigint,
  p_student_id uuid,
  p_message text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_message text;
  v_student_name text;
  v_updated_id bigint;
begin
  if session_user = 'authenticator' and auth.uid() is distinct from p_student_id and not public.is_admin() then
    raise exception 'Students may only reply to their own help requests';
  end if;

  v_clean_message := trim(coalesce(p_message, ''));
  if v_clean_message = '' then
    raise exception 'Follow-up message cannot be empty';
  end if;

  select coalesce(name, email, 'Student') into v_student_name
  from public.profiles
  where id = p_student_id;

  perform set_config('scholarhub.allow_followup', 'true', true);

  update public.help_requests hr
  set status = 'Pending',
      thread = coalesce(
        hr.thread,
        case
          when hr.message is not null then jsonb_build_array(
            jsonb_build_object(
              'sender', 'student',
              'senderName', coalesce(v_student_name, 'Student'),
              'text', hr.message,
              'createdAt', hr.created_at
            )
          )
          else '[]'::jsonb
        end
      ) || jsonb_build_array(
        jsonb_build_object(
          'sender', 'student',
          'senderName', coalesce(v_student_name, 'Student'),
          'text', v_clean_message,
          'createdAt', now()
        )
      )
  where hr.id = p_ticket_id
    and hr.student_id = p_student_id
  returning hr.id into v_updated_id;

  if v_updated_id is null then
    raise exception 'Help request % not found or unauthorized', p_ticket_id;
  end if;
end;
$$;

create or replace function public.rpc_student_followup_help_ticket(
  p_ticket_id bigint,
  p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  call public.sp_student_followup_help_ticket(p_ticket_id, auth.uid(), p_message);
  return jsonb_build_object('success', true, 'ticket_id', p_ticket_id, 'status', 'Pending');
end;
$$;

revoke all on procedure public.sp_student_followup_help_ticket(bigint, uuid, text) from public, anon;
revoke all on function public.rpc_student_followup_help_ticket(bigint, text) from public, anon;
grant execute on procedure public.sp_student_followup_help_ticket(bigint, uuid, text) to authenticated;
grant execute on function public.rpc_student_followup_help_ticket(bigint, text) to authenticated;
