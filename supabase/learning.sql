create table if not exists public.zeta_documents (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 160), subject text not null default 'عام',
 pages jsonb not null check(jsonb_typeof(pages)='array' and octet_length(pages::text)<500000),
 source_path text, created_at timestamptz not null default now()
);
create table if not exists public.zeta_jobs (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 document_id uuid references public.zeta_documents(id) on delete set null,
 kind text not null check(kind in ('pack','pdf','docx','pptx','xlsx','ocr')),
 status text not null default 'queued' check(status in ('queued','running','completed','failed')),
 input jsonb not null check(octet_length(input::text)<160000), result jsonb,
 artifact_path text, error text, attempts integer not null default 0 check(attempts between 0 and 3),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists zeta_documents_owner on public.zeta_documents(user_id,created_at desc);
create index if not exists zeta_jobs_owner on public.zeta_jobs(user_id,created_at desc);
alter table public.zeta_documents enable row level security;
alter table public.zeta_jobs enable row level security;
grant select,insert,update,delete on public.zeta_documents,public.zeta_jobs to authenticated;
revoke all on public.zeta_documents,public.zeta_jobs from anon;
create policy documents_owner on public.zeta_documents for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy jobs_owner on public.zeta_jobs for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id and (document_id is null or exists(select 1 from public.zeta_documents d where d.id=document_id and d.user_id=(select auth.uid()))));
create or replace function public.zeta_limit_learning() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,17));
 if tg_table_name='zeta_jobs' then
  if (select count(*) from public.zeta_jobs where user_id=new.user_id and created_at>now()-interval '15 minutes')>=8 then raise exception 'JOB_LIMIT'; end if;
  if (select count(*) from public.zeta_jobs where user_id=new.user_id)>=150 then raise exception 'LIBRARY_LIMIT'; end if;
 else
  if (select count(*) from public.zeta_documents where user_id=new.user_id)>=30 then raise exception 'DOCUMENT_LIMIT'; end if;
 end if;
 return new;
end $$;
revoke all on function public.zeta_limit_learning() from public;
create trigger zeta_job_limit before insert on public.zeta_jobs for each row execute function public.zeta_limit_learning();
create trigger zeta_document_limit before insert on public.zeta_documents for each row execute function public.zeta_limit_learning();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('zeta-private','zeta-private',false,10485760,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy zeta_files_read on storage.objects for select to authenticated using(bucket_id='zeta-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy zeta_files_create on storage.objects for insert to authenticated with check(bucket_id='zeta-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy zeta_files_update on storage.objects for update to authenticated using(bucket_id='zeta-private' and (storage.foldername(name))[1]=(select auth.uid())::text) with check(bucket_id='zeta-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy zeta_files_delete on storage.objects for delete to authenticated using(bucket_id='zeta-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
