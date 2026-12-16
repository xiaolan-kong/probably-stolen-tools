-- Apply separately from the static site. No user data is imported from feedback.
begin;

create schema question_private;
revoke all on schema question_private from public, anon, authenticated;
grant usage on schema question_private to service_role;

create table question_private.questions (
  id uuid primary key,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  message text not null check (length(btrim(message)) between 1 and 1500),
  build integer not null check (build > 0),
  created timestamptz not null default now(),
  matched boolean not null, -- original submission bucket, unchanged on follow-up
  rev integer not null default 1 check (rev > 0)
);
create index question_bucket on question_private.questions(matched,created);
create table question_private.revisions (
  question uuid not null references question_private.questions(id) on delete cascade,
  rev integer not null check (rev > 0),
  category text not null check (category in ('待归类','水务','机器与模组','经营交易','治安记录','养殖与水培','搜寻与收藏','人物剧情','物品图鉴','其他机制','网站使用')),
  state text not null check (state in ('已匹配','待核实','研究中','待实测','已答复','已修订')),
  reply text not null default '' check (length(reply) <= 3000),
  evidence text not null default '' check (length(evidence) <= 4000),
  article text not null default '' check (article='' or article ~ '^[A-Za-z0-9_-]{1,96}$'),
  created timestamptz not null default now(),
  primary key(question,rev),
  check (state not in ('待实测','已答复','已修订') or btrim(reply)<>''),
  check (state in ('已答复','已修订') or article=''),
  check (state not in ('已答复','已修订') or (category<>'待归类' and btrim(evidence)<>''))
);
alter table question_private.questions enable row level security;
alter table question_private.revisions enable row level security;
revoke all on all tables in schema question_private from public, anon, authenticated;
grant select, insert on all tables in schema question_private to service_role;
grant update (rev) on question_private.questions to service_role;

-- Explicitly enumerate the fields that the queue can return. No raw token is stored.
create view question_private.summary with (security_invoker = true) as
  select q.id, q.build, q.created, q.rev, u.category, u.state, u.created as updated
  from question_private.questions q
  join question_private.revisions u on u.question=q.id and u.rev=q.rev;
revoke all on question_private.summary from public, anon, authenticated;
grant select on question_private.summary to service_role;

-- Same ID, same receipt and same intent: a network retry is free and has no side effects.
create function public.question_submit(
  p_id uuid, p_token_hash text, p_payload_hash text, p_category text, p_message text,
  p_build integer, p_matched boolean, p_limit integer
) returns boolean language plpgsql security invoker set search_path='' as $$
declare prior question_private.questions%rowtype;
begin
  perform pg_advisory_xact_lock(2026121601);
  select * into prior from question_private.questions where id=p_id;
  if found then
    if prior.token_hash is distinct from p_token_hash or prior.payload_hash is distinct from p_payload_hash then
      raise exception 'question_conflict';
    end if;
    return true;
  end if;
  -- An optional match record does not consume the quota for unresolved questions.
  if p_limit is null or p_limit < 1 or
      (select count(*) from question_private.questions where matched=p_matched and created>now()-interval '24 hours') >= p_limit then
    raise exception 'question_daily_limit';
  end if;
  insert into question_private.questions(id,token_hash,payload_hash,message,build,matched)
    values (p_id,p_token_hash,p_payload_hash,p_message,p_build,p_matched);
  insert into question_private.revisions(question,rev,category,state)
    values (p_id,1,p_category,case when p_matched then '已匹配' else '待核实' end);
  return true;
end;
$$;

-- A receipt may open a previously matched question once. It can never requeue a
-- reviewed submission or alter an existing pending question.
create function public.question_follow(p_id uuid,p_token_hash text,p_build integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare q question_private.questions%rowtype;
begin
  select * into q from question_private.questions where id=p_id and token_hash=p_token_hash for update;
  if not found then raise exception 'question_missing'; end if;
  if q.build is distinct from p_build then raise exception 'question_conflict'; end if;
  if q.matched and q.rev=1 then
    insert into question_private.revisions(question,rev,category,state)
      select question,2,category,'待核实' from question_private.revisions
      where question=p_id and rev=1 and state='已匹配';
    if not found then raise exception 'question_conflict'; end if;
    update question_private.questions set rev=2 where id=p_id;
  end if;
  return true;
end;
$$;

create function public.question_record(p_id uuid,p_token_hash text,p_admin boolean)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare q question_private.questions%rowtype; result jsonb;
begin
  select * into q from question_private.questions where id=p_id and (p_admin or token_hash=p_token_hash);
  if not found then raise exception 'question_missing'; end if;
  select jsonb_build_object('message',q.message,'build',q.build,'created',q.created,'updates',
      jsonb_agg(jsonb_build_object('rev',r.rev,'category',r.category,'state',r.state,
         'reply',r.reply,'article',r.article,'created',r.created)
         || case when p_admin then jsonb_build_object('evidence',r.evidence) else '{}'::jsonb end
         order by r.rev desc))
    into result from question_private.revisions r where r.question=p_id;
  return result;
end;
$$;

create function public.question_index(p_scope text,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.updated desc,s.id desc),'[]'::jsonb)
  from (
    select * from question_private.summary
    where p_scope='all' or (p_scope='matched' and state='已匹配')
       or (p_scope='waiting' and state in ('待核实','研究中','待实测'))
    order by updated desc,id desc limit 50 offset (p_page*50)
  ) s;
$$;

-- Human review is the only action that can add a visible answer. A stale
-- revision must be re-read, including after a reviewer begins manual research.
create function public.question_review(
  p_id uuid,p_rev integer,p_build integer,p_state text,p_category text,p_reply text,p_evidence text,p_article text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare q question_private.questions%rowtype; prior question_private.revisions%rowtype; cat text;
begin
  select * into q from question_private.questions where id=p_id for update;
  if not found then raise exception 'question_missing'; end if;
  if q.rev is distinct from p_rev or q.build is distinct from p_build then raise exception 'question_conflict'; end if;
  select * into strict prior from question_private.revisions where question=p_id and rev=p_rev;
  cat := coalesce(p_category,prior.category);
  if not (
      (prior.state='待核实' and p_state in ('待核实','研究中','待实测','已答复'))
      or (prior.state in ('已匹配','研究中','待实测') and p_state in ('研究中','待实测','已答复'))
      or (prior.state in ('已答复','已修订') and p_state in ('已修订','研究中','待实测'))
     ) or (p_state in ('已答复','已修订') and cat='待归类') then
    raise exception 'question_invalid';
  end if;
  insert into question_private.revisions(question,rev,category,state,reply,evidence,article)
    values (p_id,p_rev+1,cat,p_state,p_reply,p_evidence,p_article);
  update question_private.questions set rev=p_rev+1 where id=p_id;
  return true;
end;
$$;

-- Expose only these service-side RPCs. None are callable by a browser session.
revoke all on function
  public.question_submit(uuid,text,text,text,text,integer,boolean,integer),
  public.question_follow(uuid,text,integer),
  public.question_record(uuid,text,boolean),
  public.question_index(text,integer),
  public.question_review(uuid,integer,integer,text,text,text,text,text)
from public, anon, authenticated;
grant execute on function
  public.question_submit(uuid,text,text,text,text,integer,boolean,integer),
  public.question_follow(uuid,text,integer),
  public.question_record(uuid,text,boolean),
  public.question_index(text,integer),
  public.question_review(uuid,integer,integer,text,text,text,text,text)
to service_role;

commit;
