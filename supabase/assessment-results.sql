create table public.zeta_assessment_results (
 user_id uuid not null references auth.users(id) on delete cascade,
 job_id uuid not null references public.zeta_jobs(id) on delete cascade,
 result jsonb not null check(octet_length(result::text)<60000),created_at timestamptz not null default now(),primary key(user_id,job_id)
);
alter table public.zeta_assessment_results enable row level security;
revoke all on public.zeta_assessment_results from anon,authenticated;
grant select,insert on public.zeta_assessment_results to authenticated;
create policy own_results_read on public.zeta_assessment_results for select to authenticated using((select auth.uid())=user_id);
create policy own_results_insert on public.zeta_assessment_results for insert to authenticated with check((select auth.uid())=user_id and exists(select 1 from public.zeta_jobs j where j.id=job_id and j.user_id=(select auth.uid()) and j.kind='assessment' and j.status='completed'));
