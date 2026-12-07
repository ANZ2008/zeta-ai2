create table public.zeta_workspaces (
 user_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 2097152),
 revision bigint not null default 0 check (revision >= 0),
 updated_at timestamptz not null default now()
);
alter table public.zeta_workspaces enable row level security;
revoke all on public.zeta_workspaces from anon, authenticated;
grant select, insert, update, delete on public.zeta_workspaces to authenticated;
create policy "read_own_workspace" on public.zeta_workspaces for select to authenticated using ((select auth.uid()) = user_id);
create policy "create_own_workspace" on public.zeta_workspaces for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update_own_workspace" on public.zeta_workspaces for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete_own_workspace" on public.zeta_workspaces for delete to authenticated using ((select auth.uid()) = user_id);
