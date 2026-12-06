-- MIKA Professora — revisão espaçada: cada aula ganha revisões em 1, 3 e 7 dias.
-- Owner-only; writes only through SECURITY DEFINER RPCs with ownership + MFA checks.
create table if not exists public.myryra_lesson_reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.mika_teacher_sessions(id) on delete cascade,
  stage smallint not null check (stage between 1 and 3),
  due_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (session_id, stage)
);
create index if not exists lesson_reviews_owner_due_idx on public.myryra_lesson_reviews (owner_id, due_at) where completed_at is null;
alter table public.myryra_lesson_reviews enable row level security;
revoke all on public.myryra_lesson_reviews from anon, authenticated;
grant select on public.myryra_lesson_reviews to authenticated;
drop policy if exists lesson_reviews_owner_select on public.myryra_lesson_reviews;
create policy lesson_reviews_owner_select on public.myryra_lesson_reviews
  for select to authenticated using (owner_id = (select auth.uid()));

create or replace function public.myryra_schedule_lesson_reviews(p_session_id uuid)
returns integer
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); v_count integer;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  if not exists (select 1 from public.mika_teacher_sessions s where s.id = p_session_id and s.owner_id = v_user) then
    raise exception 'Session not found' using errcode = 'P0002';
  end if;
  insert into public.myryra_lesson_reviews (owner_id, session_id, stage, due_at)
  select v_user, p_session_id, x.stage, now() + make_interval(days => x.days)
  from (values (1::smallint, 1), (2::smallint, 3), (3::smallint, 7)) as x(stage, days)
  on conflict (session_id, stage) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

-- Completing a review; "retry" moves it to tomorrow instead of closing it.
create or replace function public.myryra_complete_lesson_review(p_review_id uuid, p_retry boolean default false)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); v_count integer;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  if p_retry then
    update public.myryra_lesson_reviews set due_at = now() + interval '1 day'
     where id = p_review_id and owner_id = v_user and completed_at is null;
  else
    update public.myryra_lesson_reviews set completed_at = now()
     where id = p_review_id and owner_id = v_user and completed_at is null;
  end if;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

revoke execute on function public.myryra_schedule_lesson_reviews(uuid) from public, anon;
revoke execute on function public.myryra_complete_lesson_review(uuid, boolean) from public, anon;
grant execute on function public.myryra_schedule_lesson_reviews(uuid) to authenticated;
grant execute on function public.myryra_complete_lesson_review(uuid, boolean) to authenticated;
