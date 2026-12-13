-- Run only on a new, dedicated Dungeon 404 experiment.
begin;
create table public.d404_workspaces (
 id uuid primary key default gen_random_uuid(),
 revision bigint not null default 0 check(revision >= 0),
 document jsonb not null check(jsonb_typeof(document)='object' and document->>'schema'='1')
);
create table public.d404_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 workspace uuid not null references public.d404_workspaces(id) on delete cascade,
 role text not null check(role in ('admin','teacher','student')),
 crawler text,
 classes text[] not null default '{}',
 check((role='student' and crawler is not null) or (role<>'student' and crawler is null))
);
create index d404_members_workspace on public.d404_members(workspace);
create unique index d404_unique_crawler on public.d404_members(workspace,crawler) where role='student';
alter table public.d404_workspaces enable row level security;
alter table public.d404_members enable row level security;
revoke all on public.d404_workspaces,public.d404_members from public,anon,authenticated;
grant select on public.d404_members to authenticated;
grant select,insert,update,delete on public.d404_workspaces,public.d404_members to service_role;
create policy own_membership on public.d404_members for select to authenticated using (user_id=(select auth.uid()));
commit;
