-- Only the three mandatory renewal documents determine overall compliance.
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

  update public.profiles
  set requirements_status = case when v_approved_required_count = 3 then 'Complete' else 'Lacking' end,
      updated_at = now()
  where id = v_student_id;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
