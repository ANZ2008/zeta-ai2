alter table public.zeta_jobs drop constraint zeta_jobs_kind_check;
alter table public.zeta_jobs add constraint zeta_jobs_kind_check check(kind in ('pack','pdf','docx','pptx','xlsx','ocr','assessment','solution','rewrite'));
create table public.zeta_usage (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('chat','pack','ocr','assessment','solution','rewrite')),
 model text not null check(length(model)<120),input_tokens integer not null default 0 check(input_tokens>=0),output_tokens integer not null default 0 check(output_tokens>=0),cached_tokens integer not null default 0 check(cached_tokens>=0),duration_ms integer not null default 0 check(duration_ms>=0),created_at timestamptz not null default now()
);
alter table public.zeta_usage enable row level security;
revoke all on public.zeta_usage from anon,authenticated;
grant select,insert on public.zeta_usage to authenticated;
create policy own_usage_read on public.zeta_usage for select to authenticated using((select auth.uid())=user_id);
create policy own_usage_insert on public.zeta_usage for insert to authenticated with check((select auth.uid())=user_id);
create index zeta_usage_owner_date on public.zeta_usage(user_id,created_at desc);
