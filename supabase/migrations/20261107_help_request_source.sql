-- Separate Help Center tickets from academic update and account recovery requests.
alter table public.help_requests
  add column if not exists source text not null default 'help-center';

update public.help_requests
set source = case
  when lower(subject) like 'academic advancement request:%' then 'academic-update'
  when lower(subject) like 'urgent: account password recovery%' then 'account-recovery'
  else source
end
where source = 'help-center';

alter table public.help_requests
  drop constraint if exists help_requests_source_check;

alter table public.help_requests
  add constraint help_requests_source_check
  check (source in ('help-center', 'academic-update', 'account-recovery'));
