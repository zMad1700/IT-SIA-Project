-- Prevent students from editing admin-assigned scholarship classifications,
-- application decisions, renewal reviews, or support-team notes via PostgREST.

alter table public.profiles add column if not exists requested_scholarship_status text;
alter table public.profiles add column if not exists requested_scholar_type text;
update public.profiles set requested_scholarship_status = scholarship_status where requested_scholarship_status is null;
update public.profiles set requested_scholar_type = scholar_type where requested_scholar_type is null and scholar_type is not null;
alter table public.profiles drop constraint if exists profiles_requested_scholarship_status_check;
alter table public.profiles add constraint profiles_requested_scholarship_status_check
  check (requested_scholarship_status is null or requested_scholarship_status in ('Scholar', 'Non-Scholar'));
alter table public.profiles drop constraint if exists profiles_requested_scholar_type_check;
alter table public.profiles add constraint profiles_requested_scholar_type_check
  check (requested_scholar_type is null or requested_scholar_type in ('Old scholar', 'New scholar'));
alter table public.help_requests add column if not exists internal_notes text;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id,email,name,first_name,middle_name,last_name,phone,sex,birth_date,purok,barangay,municipality,school,year_level,course,scholarship_status,scholar_type,requested_scholarship_status,requested_scholar_type)
  values (new.id,new.email,coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),new.raw_user_meta_data ->> 'first_name',new.raw_user_meta_data ->> 'middle_name',new.raw_user_meta_data ->> 'last_name',new.raw_user_meta_data ->> 'phone',new.raw_user_meta_data ->> 'sex',nullif(new.raw_user_meta_data ->> 'birth_date','')::date,new.raw_user_meta_data ->> 'purok',new.raw_user_meta_data ->> 'barangay',new.raw_user_meta_data ->> 'municipality',new.raw_user_meta_data ->> 'school',new.raw_user_meta_data ->> 'year_level',new.raw_user_meta_data ->> 'course','Non-Scholar',null,case when new.raw_user_meta_data ->> 'scholarship_status' = 'Scholar' then 'Scholar' else 'Non-Scholar' end,case when new.raw_user_meta_data ->> 'scholar_type' in ('Old scholar','New scholar') then new.raw_user_meta_data ->> 'scholar_type' else null end);
  return new;
end $$;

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

create or replace function public.guard_student_insert_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if tg_table_name = 'applications' then
    if new.student_id <> auth.uid() or new.status not in ('Draft', 'Submitted') or new.reviewed_by is not null
      or new.reviewed_at is not null or new.reviewer_notes is not null then
      raise exception 'Application review fields are administrator-controlled';
    end if;
  elsif tg_table_name = 'application_requirements' then
    if new.status not in ('Pending', 'Submitted') or new.reviewed_by is not null or new.reviewed_at is not null or new.notes is not null then
      raise exception 'Requirement review fields are administrator-controlled';
    end if;
  elsif tg_table_name = 'renewal_documents' then
    if new.student_id <> auth.uid() or new.status <> 'Pending' or new.reviewer_id is not null
      or new.reviewer_notes is not null or new.reviewed_at is not null then
      raise exception 'Renewal review fields are administrator-controlled';
    end if;
  elsif tg_table_name = 'help_requests' then
    if new.student_id <> auth.uid() or new.status <> 'Pending' or new.resolved_by is not null
      or new.resolved_at is not null or new.admin_reply is not null or new.replied_by is not null
      or new.replied_at is not null or new.internal_notes is not null then
      raise exception 'Help request review fields are administrator-controlled';
    end if;
  end if;
  return new;
end $$;

do $$ declare tab text; begin
  foreach tab in array array['profiles','applications','application_requirements','renewal_documents','help_requests','notifications'] loop
    execute format('drop trigger if exists %I on public.%I', tab || '_guard_student_fields', tab);
    execute format('create trigger %I before update on public.%I for each row execute procedure public.guard_student_managed_fields()', tab || '_guard_student_fields', tab);
  end loop;
  foreach tab in array array['applications','application_requirements','renewal_documents','help_requests'] loop
    execute format('drop trigger if exists %I on public.%I', tab || '_guard_student_insert', tab);
    execute format('create trigger %I before insert on public.%I for each row execute procedure public.guard_student_insert_fields()', tab || '_guard_student_insert', tab);
  end loop;
end $$;

drop policy if exists "Applications: student update" on public.applications;
create policy "Applications: student update" on public.applications for update
  using (student_id = auth.uid() and status in ('Draft','Submitted'))
  with check (student_id = auth.uid() and status in ('Draft','Submitted'));
drop policy if exists "Application requirements: student update" on public.application_requirements;
create policy "Application requirements: student update" on public.application_requirements for update
  using (status in ('Pending','Submitted') and exists (select 1 from public.applications a where a.id = application_id and a.student_id = auth.uid()))
  with check (status in ('Pending','Submitted') and exists (select 1 from public.applications a where a.id = application_id and a.student_id = auth.uid()));
