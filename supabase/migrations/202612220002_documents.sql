create table public.tl_documents (
 workspace text not null, id uuid not null, content text not null check(length(content)<=7000000),
 primary key(workspace,id)
);
alter table public.tl_documents enable row level security;
revoke all on public.tl_documents from public,anon,authenticated;
grant select,insert,delete on public.tl_documents to service_role;
create function public.tl_commit(p_workspace text,p_revision integer,p_payload jsonb,p_file uuid,p_content text,p_delete uuid[])
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.tl_hiring set payload=p_payload, revision=revision+1 where workspace=p_workspace and revision=p_revision;
 if not found then return false; end if;
 if p_file is not null then
 insert into public.tl_documents values(p_workspace,p_file,p_content);
 end if;
 delete from public.tl_documents where workspace=p_workspace and id=any(p_delete);
 return true;
end $$;
revoke all on function public.tl_commit(text,integer,jsonb,uuid,text,uuid[]) from public,anon,authenticated;
grant execute on function public.tl_commit(text,integer,jsonb,uuid,text,uuid[]) to service_role;
